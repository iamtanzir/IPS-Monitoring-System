# Smart Inverter Monitoring - ESP32-C6 gateway firmware

Arduino firmware for the **ESP32-C6 DevKit-C N16R8** gateway described in
`AGENTS.md`. It bridges a hybrid inverter (RS485/Modbus), local DC sensors and
an auto-cut relay, then exposes the data three ways:

- **Local JSON API** for the `dashboard/` web app and the Android companion app
- **MQTT** for remote telemetry and control
- **Setup access point** for Wi-Fi provisioning (no cloud account needed)

## Hardware

| Signal | ESP32-C6 pin | Notes |
| :--- | :--- | :--- |
| DC voltage sense | GPIO 2 | 0-25 V divider module (3.3 V max at pin) |
| Current sense (ACS712) | GPIO 1 | **1k/2k divider** - ACS712 outputs up to 5 V |
| DS18B20 temperature | GPIO 18 | 4.7 kΩ pull-up to 3.3 V |
| I2C (LCD / BH1750) | GPIO 6 (SDA), GPIO 7 (SCL) | optional, disabled by default |
| RS485 RX / TX | GPIO 12 / 13 | TTL-to-RS485 module |
| RS485 DE/RE | GPIO 4 | tied together on most modules |
| Auto-cut relay | GPIO 5 | opto-coupled relay, active-low by default |

Power the board from the LM2596 5 V rail (VIN/GND). All GPIOs are 3.3 V
tolerant only.

## Libraries

Install with the Arduino Library Manager:

- **PubSubClient** - Nick O'Leary
- **ArduinoJson 7** - Benoit Blanchon
- **OneWire** + **DallasTemperature** - Paul Stoffregen / Miles Burton

Optional (`config.h` flags, default off): **BH1750**, **LiquidCrystal_I2C**.

Board support: `esp32` core 3.x, board *ESP32C6 Dev Module*.

## Inverter register map (required)

`config.h` ships with an **empty** `INVERTER_REGISTERS` table on purpose.
Every inverter model has its own Modbus addresses; guessing them would show
convincing but wrong numbers. Open your inverter's Modbus communication
document, then add entries sorted by address:

```cpp
static const RegisterSpec INVERTER_REGISTERS[] = {
  {0x3000, REG_U16, 0.1f,  M_GRID_VOLTAGE},
  {0x3002, REG_U16, 1.0f,  M_GRID_POWER},
  // ...
};
```

`REG_U16` / `REG_S16` read one register, `REG_U32` / `REG_S32` read two
(big-endian). `scale` is applied to the raw value. Adjacent registers are
merged into one Modbus request (max 32 registers, gap 8).

Until the map is filled, inverter fields are simply absent from the JSON and
the local sensor values still work.

## Build and flash

```bash
arduino-cli core install esp32:esp32
arduino-cli lib install PubSubClient ArduinoJson OneWire DallasTemperature
arduino-cli compile --fqbn esp32:esp32:esp32c6 firmware/smart_inverter_c6
arduino-cli upload  --fqbn esp32:esp32:esp32c6 -p <PORT> firmware/smart_inverter_c6
```

First boot with no Wi-Fi configured starts the **Smart-Inverter-Setup** access
point. Connect to it and open <http://192.168.4.1/setup> to enter your router
credentials. They are stored in NVS on the device.

## HTTP API (CORS enabled)

| Endpoint | Method | Returns |
| :--- | :--- | :--- |
| `/api/telemetry` | GET | latest reading (same field names the dashboard expects) |
| `/api/history?from=ISO&to=ISO` | GET | ring buffer of readings (48 h at 1/min) |
| `/api/status` | GET | Wi-Fi, heap, relay, Modbus counters |
| `/api/control` | POST | `{"reset_relay":true}` or `{"load":false}` |
| `/api/wifi` | POST | form `ssid` + `pass`, saves and reboots |

## MQTT

- `<MQTT_PREFIX>/telemetry` - JSON telemetry
- `<MQTT_PREFIX>/control` - `{"reset_relay":true}` / `{"load":false}`
- `<MQTT_PREFIX>/status` - retained `online` / `offline` (last will)

The default broker is the public HiveMQ broker; use your own broker in
production.

## Protections

The relay cuts the load when the DC bus leaves the configured window, current
exceeds the limit, or battery temperature is too high. It stays latched until
you reset it from the app, MQTT or the API. Thresholds in `config.h` must match
your battery chemistry - the defaults are for a 12 V lead-acid bank.

## Known limits

- The Android app's BLE pairing screen is still a UI simulation; this firmware
  provisions Wi-Fi through the setup AP. BLE provisioning is on the roadmap.
- The inverter register map must come from your inverter's documentation.
- AC-side sensing is not part of this firmware - only the inverter's Modbus
  values and the DC sensors.
