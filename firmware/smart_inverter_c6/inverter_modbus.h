#pragma once
#include <Arduino.h>
#include "config.h"

// ---------------------------------------------------------------------------
// Minimal Modbus RTU master (function 0x03) for a TTL-to-RS485 converter.
// No external library: the framing is small and hand-rolling it keeps the
// firmware reproducible.
// ---------------------------------------------------------------------------
class ModbusRTU {
 public:
  ModbusRTU(HardwareSerial& serial, int8_t deRePin)
      : _serial(serial), _deRe(deRePin) {}

  void begin(uint32_t baud, int8_t rxPin, int8_t txPin);
  bool readHoldingRegisters(uint8_t unit, uint16_t start, uint16_t count,
                            uint16_t* out, uint32_t timeoutMs = 600);
  static uint16_t crc16(const uint8_t* data, uint16_t len);
  uint32_t transactions() const { return _transactions; }
  uint32_t failures() const { return _failures; }

 private:
  HardwareSerial& _serial;
  int8_t _deRe;
  uint32_t _transactions = 0;
  uint32_t _failures = 0;
  size_t readExact(uint8_t* dst, size_t n, uint32_t deadline);
};

// ---------------------------------------------------------------------------
// Inverter metrics decoded from the register map in config.h
// ---------------------------------------------------------------------------
struct InverterData {
  float value[M_COUNT] = {0};
  bool valid[M_COUNT] = {false};
  bool online = false;
  uint32_t lastReadMs = 0;
  uint32_t okReads = 0;
  uint32_t failedReads = 0;
  void clear();
};

void inverterBegin(ModbusRTU& modbus);
bool inverterPoll(ModbusRTU& modbus, InverterData& data);
