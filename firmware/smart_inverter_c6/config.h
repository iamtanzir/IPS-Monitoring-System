#pragma once
// ============================================================================
// Smart Inverter Monitoring - ESP32-C6 gateway configuration
// Board: ESP32-C6 DevKit-C N16R8 (16 MB flash, 8 MB PSRAM)
// ============================================================================

// ------------------------------- identity -----------------------------------
#define DEVICE_ID "ESP32_C6_HYBRID_IPS_N16R8"
#define FW_VERSION "2.0.0"

// ------------------------------- Wi-Fi --------------------------------------
// Leave empty to provision through the setup access point on first boot:
// connect to "Smart-Inverter-Setup" and open http://192.168.4.1/setup.
// Values saved there are stored in NVS and override these defaults.
#define WIFI_SSID ""
#define WIFI_PASS ""
#define WIFI_CONNECT_TIMEOUT_MS 20000

// ------------------------------- MQTT ---------------------------------------
#define MQTT_HOST "broker.hivemq.com"   // replace with your own broker in production
#define MQTT_PORT 1883
#define MQTT_PREFIX "ips/global/smart-inverter"
#define MQTT_CLIENT_ID "smart-inverter-c6"
#define MQTT_USER ""                    // optional
#define MQTT_PASS ""                    // optional

// --------------------------- RS485 / inverter --------------------------------
#define RS485_RX_PIN 12
#define RS485_TX_PIN 13
#define RS485_DE_RE_PIN 4
#define RS485_BAUD 9600
#define INVERTER_UNIT_ID 1
#define INVERTER_POLL_MS 5000

// Max registers per Modbus request and max address gap merged into one block.
#define INVERTER_BLOCK_MAX 32
#define INVERTER_BLOCK_GAP 8

// ------------------------------ local pins -----------------------------------
#define PIN_VOLTAGE_SENSE 2     // ADC1_CH2, 0-25 V divider module
#define PIN_ACS712 1            // ADC1_CH1, current sensor (needs 1k/2k divider to 3.3 V)
#define PIN_DS18B20 18          // 1-Wire, 4.7k pull-up to 3.3 V
#define PIN_RELAY 5             // opto-coupled relay (auto-cut)
#define PIN_I2C_SDA 6           // LCD1602-PCF8574 + BH1750
#define PIN_I2C_SCL 7

#define RELAY_ACTIVE_LOW 1
#define LOAD_STATE_ON 1

// --------------------------- sensor calibration ------------------------------
// Tune against a multimeter (see docs).
#define VOLTAGE_DIVIDER_RATIO 5.0f   // V measured / V at pin
#define ACS712_SENSITIVITY 0.066f    // V per A: 30A=0.066, 20A=0.100, 5A=0.185
#define ACS712_ZERO_V 1.65f

// ------------------------------ protections ----------------------------------
// Set these for YOUR battery chemistry. Defaults suit a 12 V lead-acid bank.
#define PROTECT_DC_MIN_V 10.8f
#define PROTECT_DC_MAX_V 14.4f
#define PROTECT_DC_MAX_A 20.0f
#define PROTECT_MAX_TEMP_C 50.0f

// ------------------------------ web server -----------------------------------
#define HTTP_PORT 80
#define HISTORY_CAPACITY 2880        // one sample/minute = 48 h ring buffer
#define SAMPLE_INTERVAL_MS 2000
#define HISTORY_INTERVAL_MS 60000
#define PUBLISH_INTERVAL_MS 5000

// ---------------------------- feature flags ----------------------------------
#define ENABLE_BH1750 0
#define ENABLE_LCD 0

// ============================================================================
// Inverter register map
// ----------------------------------------------------------------------------
// Fill this from YOUR inverter model's Modbus communication document.
// The list below is intentionally empty: guessing register addresses would
// produce plausible-looking but wrong numbers. Keep entries sorted by address.
//
// Example (verify every line before enabling - not real addresses):
//   {0x3000, REG_U16, 0.1f,  M_GRID_VOLTAGE},
//   {0x3002, REG_U16, 1.0f,  M_GRID_POWER},
//   {0x3008, REG_U16, 0.01f, M_BATTERY_SOC},
// ============================================================================

enum MetricId : uint8_t {
  M_PV_VOLTAGE,
  M_PV_CURRENT,
  M_PV_POWER,
  M_GRID_VOLTAGE,
  M_GRID_CURRENT,
  M_GRID_POWER,
  M_BATTERY_VOLTAGE,
  M_BATTERY_CURRENT,
  M_BATTERY_POWER,
  M_BATTERY_SOC,
  M_LOAD_POWER,
  M_BACKUP_LOAD_POWER,
  M_INVERTER_POWER,
  M_PV_DAILY_KWH,
  M_GRID_IMPORT_DAILY_KWH,
  M_GRID_EXPORT_DAILY_KWH,
  M_LOAD_DAILY_KWH,
  M_BACKUP_DAILY_KWH,
  M_AC_COUPLED_DAILY_KWH,
  M_COUNT
};

enum RegisterType : uint8_t {
  REG_U16,   // 1 register, unsigned
  REG_S16,   // 1 register, signed
  REG_U32,   // 2 registers, big-endian unsigned
  REG_S32    // 2 registers, big-endian signed
};

struct RegisterSpec {
  uint16_t address;
  RegisterType type;
  float scale;
  MetricId metric;
};

static const RegisterSpec INVERTER_REGISTERS[] = {
  // TODO: add your inverter's registers here.
};

static const size_t INVERTER_REGISTER_COUNT =
    sizeof(INVERTER_REGISTERS) / sizeof(INVERTER_REGISTERS[0]);
