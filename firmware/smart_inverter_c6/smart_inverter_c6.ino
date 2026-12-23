/*
 * Smart Inverter Monitoring - ESP32-C6 solar / hybrid IPS gateway
 * Board: ESP32-C6 DevKit-C N16R8
 *
 * What it does
 *  - reads the inverter over RS485 (Modbus RTU, user-supplied register map)
 *  - reads local DC voltage / current, battery temperature, optional lux
 *  - drives an auto-cut relay from configurable protections
 *  - serves a small JSON API for the web dashboard and the Android app
 *  - publishes the same JSON over MQTT
 *  - provisions Wi-Fi through a setup access point (no cloud dependency)
 *
 * Libraries (Arduino Library Manager):
 *  - PubSubClient (Nick O'Leary)
 *  - ArduinoJson 7 (Benoit Blanchon)
 *  - OneWire + DallasTemperature (Paul Stoffregen / Miles Burton)
 *  - optional: BH1750, LiquidCrystal_I2C
 */
#include <WiFi.h>
#include <WebServer.h>
#include <ESPmDNS.h>
#include <Preferences.h>
#include <PubSubClient.h>
#include <ArduinoJson.h>
#include <OneWire.h>
#include <DallasTemperature.h>
#include <time.h>
#include <math.h>

#include "config.h"
#include "inverter_modbus.h"

#if ENABLE_BH1750 || ENABLE_LCD
#include <Wire.h>
#endif
#if ENABLE_BH1750
#include <BH1750.h>
BH1750 lightMeter;
float ambientLux = NAN;
#endif
#if ENABLE_LCD
#include <LiquidCrystal_I2C.h>
LiquidCrystal_I2C lcd(0x27, 16, 2);
#endif

// ---------------------------------------------------------------------------
// Globals
// ---------------------------------------------------------------------------
HardwareSerial rs485(1);
ModbusRTU modbus(rs485, RS485_DE_RE_PIN);
InverterData inverter;

WebServer server(HTTP_PORT);
WiFiClient wifiClient;
PubSubClient mqtt(wifiClient);
Preferences prefs;

OneWire oneWire(PIN_DS18B20);
DallasTemperature tempSensor(&oneWire);

char wifiSsid[33] = WIFI_SSID;
char wifiPass[65] = WIFI_PASS;

bool setupMode = false;
bool relayOn = true;
bool relayTripped = false;
const char* tripReason = "";

float dcVoltage = NAN;
float dcCurrent = NAN;
float dcPower = NAN;
float batteryTemp = NAN;

uint32_t lastSampleMs = 0;
uint32_t lastInverterMs = 0;
uint32_t lastPublishMs = 0;
uint32_t lastHistoryMs = 0;

// Ring buffer of recent telemetry (one sample per minute).
struct HistorySample {
  uint32_t epoch;
  float pv, grid, battery, load, backup, inverter, soc, battV;
  float pvDaily, impDaily, expDaily, loadDaily, backupDaily, acDaily;
};
HistorySample history[HISTORY_CAPACITY];
size_t histHead = 0;
size_t histCount = 0;

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
String isoTime(time_t t) {
  struct tm tmNow;
  gmtime_r(&t, &tmNow);
  char buf[24];
  strftime(buf, sizeof(buf), "%Y-%m-%dT%H:%M:%SZ", &tmNow);
  return String(buf);
}

uint32_t parseIsoEpoch(const String& s) {
  if (s.isEmpty()) return 0;
  struct tm tmValue = {};
  if (strptime(s.c_str(), "%Y-%m-%dT%H:%M:%SZ", &tmValue) == nullptr) return 0;
  return (uint32_t)timegm(&tmValue);
}

bool clockValid() { return time(nullptr) > 1700000000; }

float metric(const InverterData& d, MetricId id) {
  return d.valid[id] ? d.value[id] : NAN;
}

// ---------------------------------------------------------------------------
// Relay / protections
// ---------------------------------------------------------------------------
void setRelay(bool on) {
  relayOn = on;
  digitalWrite(PIN_RELAY, RELAY_ACTIVE_LOW ? (on ? LOW : HIGH) : (on ? HIGH : LOW));
}

void trip(const char* reason) {
  if (relayTripped) return;
  relayTripped = true;
  tripReason = reason;
  setRelay(false);
  Serial.printf("[SAFETY] Load cut: %s\n", reason);
}

void resetTrip() {
  relayTripped = false;
  tripReason = "";
  setRelay(true);
  Serial.println("[SAFETY] Trip reset, load reconnected");
}

void evaluateProtections() {
  if (relayTripped) return;
  if (!isnan(dcVoltage)) {
    if (dcVoltage > PROTECT_DC_MAX_V) { trip("DC over-voltage"); return; }
    if (dcVoltage > 1.0f && dcVoltage < PROTECT_DC_MIN_V) { trip("DC under-voltage"); return; }
  }
  if (!isnan(dcCurrent) && fabsf(dcCurrent) > PROTECT_DC_MAX_A) { trip("over-current"); return; }
  if (!isnan(batteryTemp) && batteryTemp > PROTECT_MAX_TEMP_C) { trip("over-temperature"); }
}

// ---------------------------------------------------------------------------
// Sensors
// ---------------------------------------------------------------------------
void sampleSensors() {
  uint32_t mv = analogReadMilliVolts(PIN_VOLTAGE_SENSE);
  dcVoltage = (mv / 1000.0f) * VOLTAGE_DIVIDER_RATIO;

  uint32_t cmv = analogReadMilliVolts(PIN_ACS712);
  float sensorVolt = cmv / 1000.0f;
  dcCurrent = (sensorVolt - ACS712_ZERO_V) / ACS712_SENSITIVITY;
  if (fabsf(dcCurrent) < 0.15f) dcCurrent = 0;

  dcPower = dcVoltage * dcCurrent;

  tempSensor.requestTemperatures();
  float temp = tempSensor.getTempCByIndex(0);
  batteryTemp = (temp == DEVICE_DISCONNECTED_C) ? NAN : temp;

#if ENABLE_BH1750
  ambientLux = lightMeter.readLightLevel();
#endif
}

#if ENABLE_LCD
void updateLcd() {
  char line1[17];
  char line2[17];
  snprintf(line1, sizeof(line1), "PV %4dW  Bat %4.1fV", (int)(dcPower > 0 ? dcPower : 0), dcVoltage);
  snprintf(line2, sizeof(line2), "%s %-5s %4.1fC",
           relayTripped ? "CUT " : "ON  ",
           inverter.online ? "RS485" : "noinv",
           isnan(batteryTemp) ? 0.0f : batteryTemp);
  lcd.setCursor(0, 0);
  lcd.print(line1);
  lcd.setCursor(0, 1);
  lcd.print(line2);
}
#endif

// ---------------------------------------------------------------------------
// Wi-Fi provisioning
// ---------------------------------------------------------------------------
const char SETUP_PAGE[] PROGMEM = R"HTML(<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Smart Inverter Monitoring - Setup</title>
<style>
body{margin:0;min-height:100vh;display:grid;place-items:center;background:#0f1216;color:#e9edf3;font-family:system-ui,"Segoe UI","Nirmala UI",sans-serif}
main{width:min(420px,92vw);background:#171b21;border:1px solid #242b36;border-radius:20px;padding:26px}
h1{font-size:19px;margin:0 0 4px}p{color:#8b96a7;font-size:13px;margin:0 0 18px}
label{display:block;font-size:12px;color:#b8c1ce;margin:14px 0 6px}
input{width:100%;box-sizing:border-box;padding:12px;border-radius:10px;border:1px solid #2a3340;background:#0f1216;color:#e9edf3;font-size:15px}
button{width:100%;margin-top:20px;padding:12px;border:0;border-radius:10px;background:#f6b73c;color:#1c1405;font-weight:700;font-size:15px;cursor:pointer}
small{display:block;margin-top:14px;color:#5f6a7a;font-size:11px;line-height:1.5}
</style></head><body><main>
<h1>Smart Inverter Monitoring</h1>
<p>Connect the gateway to your home Wi-Fi.</p>
<form method="post" action="/api/wifi">
<label for="ssid">Wi-Fi name (SSID)</label>
<input id="ssid" name="ssid" required maxlength="32" autocomplete="off">
<label for="pass">Wi-Fi password</label>
<input id="pass" name="pass" type="password" maxlength="64" autocomplete="off">
<button type="submit">Save &amp; reboot</button>
</form>
<small>Your credentials stay on this device (NVS). Nothing is sent to a manufacturer cloud.</small>
</main></body></html>)HTML";

void loadPrefs() {
  prefs.begin("smart-inverter", true);
  String ssid = prefs.getString("ssid", WIFI_SSID);
  String pass = prefs.getString("pass", WIFI_PASS);
  prefs.end();
  ssid.toCharArray(wifiSsid, sizeof(wifiSsid));
  pass.toCharArray(wifiPass, sizeof(wifiPass));
}

void saveWifi(const String& ssid, const String& pass) {
  prefs.begin("smart-inverter", false);
  prefs.putString("ssid", ssid);
  prefs.putString("pass", pass);
  prefs.end();
}

bool connectWifi(uint32_t timeoutMs) {
  if (wifiSsid[0] == '\0') return false;
  WiFi.mode(WIFI_STA);
  WiFi.begin(wifiSsid, wifiPass);
  uint32_t start = millis();
  while (WiFi.status() != WL_CONNECTED && millis() - start < timeoutMs) {
    delay(250);
    Serial.print('.');
  }
  Serial.println();
  return WiFi.status() == WL_CONNECTED;
}

void maintainWifi() {
  if (WiFi.status() == WL_CONNECTED) return;
  static uint32_t lastAttempt = 0;
  if (millis() - lastAttempt < 15000) return;
  lastAttempt = millis();
  if (wifiSsid[0] == '\0') return;
  Serial.println("[WiFi] reconnecting...");
  WiFi.disconnect();
  WiFi.begin(wifiSsid, wifiPass);
}

void startSetupPortal() {
  setupMode = true;
  WiFi.mode(WIFI_AP);
  WiFi.softAP("Smart-Inverter-Setup");
  Serial.print("[SETUP] AP 'Smart-Inverter-Setup' - open http://");
  Serial.println(WiFi.softAPIP());
}

// ---------------------------------------------------------------------------
// MQTT
// ---------------------------------------------------------------------------
String buildTelemetryJson();
String statusJson();

void addIfValid(JsonDocument& doc, const InverterData& d, MetricId id, const char* key) {
  if (d.valid[id]) doc[key] = d.value[id];
}

void mqttCallback(char* topic, byte* payload, unsigned int length) {
  (void)topic;
  JsonDocument doc;
  if (deserializeJson(doc, payload, length) != DeserializationError::Ok) return;
  if (doc["reset_relay"].is<bool>() && doc["reset_relay"].as<bool>()) resetTrip();
  if (doc["load"].is<bool>()) setRelay(doc["load"].as<bool>());
}

void mqttLoop() {
  if (setupMode || WiFi.status() != WL_CONNECTED) return;
  if (mqtt.connected()) { mqtt.loop(); return; }

  static uint32_t lastAttempt = 0;
  if (millis() - lastAttempt < 5000) return;
  lastAttempt = millis();

  String statusTopic = String(MQTT_PREFIX) + "/status";
  bool ok;
  if (strlen(MQTT_USER) > 0) {
    ok = mqtt.connect(MQTT_CLIENT_ID, MQTT_USER, MQTT_PASS,
                      statusTopic.c_str(), 1, true, "offline");
  } else {
    ok = mqtt.connect(MQTT_CLIENT_ID, nullptr, nullptr,
                      statusTopic.c_str(), 1, true, "offline");
  }
  if (ok) {
    mqtt.subscribe((String(MQTT_PREFIX) + "/control").c_str());
    mqtt.publish(statusTopic.c_str(), "online", true);
    Serial.println("[MQTT] connected");
  }
}

void publishTelemetry() {
  if (!mqtt.connected()) return;
  String payload = buildTelemetryJson();
  mqtt.publish((String(MQTT_PREFIX) + "/telemetry").c_str(), payload.c_str());
}

// ---------------------------------------------------------------------------
// JSON
// ---------------------------------------------------------------------------
String buildTelemetryJson() {
  JsonDocument doc;
  if (clockValid()) doc["ts"] = isoTime(time(nullptr));
  doc["device_id"] = DEVICE_ID;
  doc["firmware"] = FW_VERSION;

  addIfValid(doc, inverter, M_PV_VOLTAGE, "pv_voltage_v");
  addIfValid(doc, inverter, M_PV_CURRENT, "pv_current_a");
  addIfValid(doc, inverter, M_PV_POWER, "pv_power_w");
  addIfValid(doc, inverter, M_GRID_VOLTAGE, "grid_voltage_v");
  addIfValid(doc, inverter, M_GRID_CURRENT, "grid_current_a");
  addIfValid(doc, inverter, M_GRID_POWER, "grid_power_w");
  addIfValid(doc, inverter, M_BATTERY_VOLTAGE, "battery_voltage");
  addIfValid(doc, inverter, M_BATTERY_CURRENT, "battery_current_a");
  addIfValid(doc, inverter, M_BATTERY_POWER, "battery_power_w");
  addIfValid(doc, inverter, M_BATTERY_SOC, "battery_soc");
  addIfValid(doc, inverter, M_LOAD_POWER, "load_power_w");
  addIfValid(doc, inverter, M_BACKUP_LOAD_POWER, "backup_load_w");
  addIfValid(doc, inverter, M_INVERTER_POWER, "inverter_power_w");
  addIfValid(doc, inverter, M_PV_DAILY_KWH, "pv_daily_kwh");
  addIfValid(doc, inverter, M_GRID_IMPORT_DAILY_KWH, "grid_import_daily_kwh");
  addIfValid(doc, inverter, M_GRID_EXPORT_DAILY_KWH, "grid_export_daily_kwh");
  addIfValid(doc, inverter, M_LOAD_DAILY_KWH, "load_daily_kwh");
  addIfValid(doc, inverter, M_BACKUP_DAILY_KWH, "backup_daily_kwh");
  addIfValid(doc, inverter, M_AC_COUPLED_DAILY_KWH, "ac_coupled_daily_kwh");

  if (!isnan(dcVoltage)) doc["dc_voltage_v"] = dcVoltage;
  if (!isnan(dcCurrent)) doc["dc_current_a"] = dcCurrent;
  if (!isnan(dcPower)) doc["dc_power_w"] = dcPower;
  if (!isnan(batteryTemp)) doc["battery_temp_c"] = batteryTemp;
#if ENABLE_BH1750
  if (!isnan(ambientLux)) doc["ambient_lux"] = ambientLux;
#endif

  doc["relay_on"] = relayOn;
  doc["relay_tripped"] = relayTripped;
  if (relayTripped) doc["trip_reason"] = tripReason;
  doc["inverter_online"] = inverter.online;

  String out;
  serializeJson(doc, out);
  return out;
}

String statusJson() {
  JsonDocument doc;
  doc["device_id"] = DEVICE_ID;
  doc["firmware"] = FW_VERSION;
  doc["uptime_s"] = millis() / 1000;
  doc["wifi_connected"] = WiFi.status() == WL_CONNECTED;
  doc["ip"] = setupMode ? WiFi.softAPIP().toString() : WiFi.localIP().toString();
  doc["rssi"] = WiFi.status() == WL_CONNECTED ? WiFi.RSSI() : 0;
  doc["free_heap"] = ESP.getFreeHeap();
  doc["inverter_online"] = inverter.online;
  doc["inverter_reads_ok"] = inverter.okReads;
  doc["inverter_reads_failed"] = inverter.failedReads;
  doc["modbus_tx"] = modbus.transactions();
  doc["modbus_fail"] = modbus.failures();
  doc["relay_on"] = relayOn;
  doc["relay_tripped"] = relayTripped;
  doc["trip_reason"] = tripReason;
  doc["history_samples"] = histCount;
  doc["clock_valid"] = clockValid();
  String out;
  serializeJson(doc, out);
  return out;
}

String historySampleJson(const HistorySample& s) {
  JsonDocument doc;
  doc["ts"] = isoTime((time_t)s.epoch);
  if (!isnan(s.pv)) doc["pv_power_w"] = s.pv;
  if (!isnan(s.grid)) doc["grid_power_w"] = s.grid;
  if (!isnan(s.battery)) doc["battery_power_w"] = s.battery;
  if (!isnan(s.load)) doc["load_power_w"] = s.load;
  if (!isnan(s.backup)) doc["backup_load_w"] = s.backup;
  if (!isnan(s.inverter)) doc["inverter_power_w"] = s.inverter;
  if (!isnan(s.soc)) doc["battery_soc"] = s.soc;
  if (!isnan(s.battV)) doc["battery_voltage"] = s.battV;
  if (!isnan(s.pvDaily)) doc["pv_daily_kwh"] = s.pvDaily;
  if (!isnan(s.impDaily)) doc["grid_import_daily_kwh"] = s.impDaily;
  if (!isnan(s.expDaily)) doc["grid_export_daily_kwh"] = s.expDaily;
  if (!isnan(s.loadDaily)) doc["load_daily_kwh"] = s.loadDaily;
  if (!isnan(s.backupDaily)) doc["backup_daily_kwh"] = s.backupDaily;
  if (!isnan(s.acDaily)) doc["ac_coupled_daily_kwh"] = s.acDaily;
  String out;
  serializeJson(doc, out);
  return out;
}

// ---------------------------------------------------------------------------
// History
// ---------------------------------------------------------------------------
void recordHistory() {
  if (!clockValid()) return;
  HistorySample& s = history[histHead];
  s.epoch = (uint32_t)time(nullptr);
  s.pv = metric(inverter, M_PV_POWER);
  s.grid = metric(inverter, M_GRID_POWER);
  s.battery = metric(inverter, M_BATTERY_POWER);
  s.load = metric(inverter, M_LOAD_POWER);
  s.backup = metric(inverter, M_BACKUP_LOAD_POWER);
  s.inverter = metric(inverter, M_INVERTER_POWER);
  s.soc = metric(inverter, M_BATTERY_SOC);
  s.battV = metric(inverter, M_BATTERY_VOLTAGE);
  s.pvDaily = metric(inverter, M_PV_DAILY_KWH);
  s.impDaily = metric(inverter, M_GRID_IMPORT_DAILY_KWH);
  s.expDaily = metric(inverter, M_GRID_EXPORT_DAILY_KWH);
  s.loadDaily = metric(inverter, M_LOAD_DAILY_KWH);
  s.backupDaily = metric(inverter, M_BACKUP_DAILY_KWH);
  s.acDaily = metric(inverter, M_AC_COUPLED_DAILY_KWH);
  histHead = (histHead + 1) % HISTORY_CAPACITY;
  if (histCount < HISTORY_CAPACITY) histCount++;
}

// ---------------------------------------------------------------------------
// HTTP API
// ---------------------------------------------------------------------------
void sendJson(int code, const String& body) {
  server.sendHeader("Access-Control-Allow-Origin", "*");
  server.sendHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  server.sendHeader("Access-Control-Allow-Headers", "Content-Type");
  server.sendHeader("Cache-Control", "no-store");
  server.send(code, "application/json", body);
}

void handleHistory() {
  uint32_t from = parseIsoEpoch(server.arg("from"));
  uint32_t to = parseIsoEpoch(server.arg("to"));
  if (to == 0) to = UINT32_MAX;

  String out = "[";
  out.reserve(histCount * 160);
  bool first = true;
  size_t start = (histHead + HISTORY_CAPACITY - histCount) % HISTORY_CAPACITY;
  for (size_t n = 0; n < histCount; n++) {
    const HistorySample& s = history[(start + n) % HISTORY_CAPACITY];
    if (s.epoch < from || s.epoch > to) continue;
    if (!first) out += ',';
    first = false;
    out += historySampleJson(s);
  }
  out += ']';
  sendJson(200, out);
}

void handleControl() {
  JsonDocument doc;
  if (deserializeJson(doc, server.arg("plain")) != DeserializationError::Ok) {
    sendJson(400, "{\"error\":\"invalid json\"}");
    return;
  }
  if (doc["reset_relay"].is<bool>() && doc["reset_relay"].as<bool>()) resetTrip();
  if (doc["load"].is<bool>()) setRelay(doc["load"].as<bool>());
  sendJson(200, buildTelemetryJson());
}

void handleWifiSave() {
  String ssid = server.arg("ssid");
  String pass = server.arg("pass");
  if (ssid.isEmpty()) {
    server.send(400, "text/plain; charset=utf-8", "SSID required");
    return;
  }
  saveWifi(ssid, pass);
  server.send(200, "text/html; charset=utf-8",
              "<meta name='viewport' content='width=device-width'><p style='font-family:system-ui;padding:24px'>Saved. Rebooting and joining your Wi-Fi…</p>");
  delay(800);
  ESP.restart();
}

void registerRoutes() {
  server.on("/", HTTP_GET, []() {
    if (setupMode) server.send(200, "text/html; charset=utf-8", SETUP_PAGE);
    else sendJson(200, statusJson());
  });
  server.on("/setup", HTTP_GET, []() {
    server.send(200, "text/html; charset=utf-8", SETUP_PAGE);
  });
  server.on("/api/wifi", HTTP_POST, handleWifiSave);
  server.on("/api/telemetry", HTTP_GET, []() { sendJson(200, buildTelemetryJson()); });
  server.on("/api/history", HTTP_GET, handleHistory);
  server.on("/api/status", HTTP_GET, []() { sendJson(200, statusJson()); });
  server.on("/api/control", HTTP_POST, handleControl);

  const char* paths[] = {"/api/telemetry", "/api/history", "/api/status", "/api/control", "/api/wifi"};
  for (size_t i = 0; i < sizeof(paths) / sizeof(paths[0]); i++) {
    server.on(paths[i], HTTP_OPTIONS, []() {
      server.sendHeader("Access-Control-Allow-Origin", "*");
      server.sendHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
      server.sendHeader("Access-Control-Allow-Headers", "Content-Type");
      server.send(204);
    });
  }

  server.onNotFound([]() { sendJson(404, "{\"error\":\"not found\"}"); });
}

// ---------------------------------------------------------------------------
// setup / loop
// ---------------------------------------------------------------------------
void setup() {
  Serial.begin(115200);
  delay(300);
  Serial.println("\nSmart Inverter Monitoring ESP32-C6 gateway " FW_VERSION);

  pinMode(PIN_RELAY, OUTPUT);
  setRelay(LOAD_STATE_ON == 1);

  loadPrefs();
  tempSensor.begin();

  modbus.begin(RS485_BAUD, RS485_RX_PIN, RS485_TX_PIN);
  inverter.clear();

#if ENABLE_BH1750 || ENABLE_LCD
  Wire.begin(PIN_I2C_SDA, PIN_I2C_SCL);
#endif
#if ENABLE_BH1750
  lightMeter.begin(BH1750::CONTINUOUS_HIGH_RES_MODE);
#endif
#if ENABLE_LCD
  lcd.init();
  lcd.backlight();
#endif

  if (connectWifi(WIFI_CONNECT_TIMEOUT_MS)) {
    configTime(0, 0, "pool.ntp.org", "time.google.com");
    MDNS.begin("solar-esp32");
    mqtt.setServer(MQTT_HOST, MQTT_PORT);
    mqtt.setCallback(mqttCallback);
    mqtt.setBufferSize(1024);
    Serial.print("[WiFi] connected, IP: ");
    Serial.println(WiFi.localIP());
  } else if (wifiSsid[0] == '\0') {
    startSetupPortal();
  } else {
    Serial.println("[WiFi] connect failed - will retry in background");
    WiFi.mode(WIFI_STA);
    WiFi.begin(wifiSsid, wifiPass);
  }

  registerRoutes();
  server.begin();
  Serial.println("[HTTP] server started");
}

void loop() {
  server.handleClient();
  if (!setupMode) {
    maintainWifi();
    mqttLoop();
  }

  uint32_t now = millis();

  if (now - lastSampleMs >= SAMPLE_INTERVAL_MS) {
    lastSampleMs = now;
    sampleSensors();
    evaluateProtections();
#if ENABLE_LCD
    updateLcd();
#endif
  }

  if (now - lastInverterMs >= INVERTER_POLL_MS) {
    lastInverterMs = now;
    inverterPoll(modbus, inverter);
  }

  if (now - lastPublishMs >= PUBLISH_INTERVAL_MS) {
    lastPublishMs = now;
    publishTelemetry();
  }

  if (now - lastHistoryMs >= HISTORY_INTERVAL_MS) {
    lastHistoryMs = now;
    recordHistory();
  }

  delay(2);
}
