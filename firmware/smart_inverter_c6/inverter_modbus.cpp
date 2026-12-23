#include "inverter_modbus.h"

// ---------------------------------------------------------------------------
// Modbus RTU
// ---------------------------------------------------------------------------
void ModbusRTU::begin(uint32_t baud, int8_t rxPin, int8_t txPin) {
  _serial.begin(baud, SERIAL_8N1, rxPin, txPin);
  if (_deRe >= 0) {
    pinMode(_deRe, OUTPUT);
    digitalWrite(_deRe, LOW);  // listen by default
  }
}

uint16_t ModbusRTU::crc16(const uint8_t* data, uint16_t len) {
  uint16_t crc = 0xFFFF;
  for (uint16_t i = 0; i < len; i++) {
    crc ^= data[i];
    for (uint8_t bit = 0; bit < 8; bit++) {
      if (crc & 1) crc = (crc >> 1) ^ 0xA001;
      else crc >>= 1;
    }
  }
  return crc;
}

size_t ModbusRTU::readExact(uint8_t* dst, size_t n, uint32_t deadline) {
  size_t got = 0;
  while (got < n && (int32_t)(deadline - millis()) > 0) {
    int c = _serial.read();
    if (c >= 0) {
      dst[got++] = (uint8_t)c;
    } else {
      delay(1);
    }
  }
  return got;
}

bool ModbusRTU::readHoldingRegisters(uint8_t unit, uint16_t start,
                                    uint16_t count, uint16_t* out,
                                    uint32_t timeoutMs) {
  if (count == 0 || count > 125 || out == nullptr) return false;

  _transactions++;

  uint8_t req[8] = {
      unit, 0x03,
      (uint8_t)(start >> 8), (uint8_t)(start & 0xFF),
      (uint8_t)(count >> 8), (uint8_t)(count & 0xFF),
      0, 0};
  uint16_t crc = crc16(req, 6);
  req[6] = (uint8_t)(crc & 0xFF);
  req[7] = (uint8_t)(crc >> 8);

  while (_serial.available()) _serial.read();

  if (_deRe >= 0) digitalWrite(_deRe, HIGH);
  _serial.write(req, sizeof(req));
  _serial.flush();
  delayMicroseconds(250);  // let the final stop bit leave the UART
  if (_deRe >= 0) digitalWrite(_deRe, LOW);

  uint32_t deadline = millis() + timeoutMs;

  uint8_t header[3];
  if (readExact(header, 3, deadline) != 3) { _failures++; return false; }
  if (header[0] != unit) { _failures++; return false; }
  if (header[1] & 0x80) { _failures++; return false; }   // Modbus exception
  if (header[1] != 0x03) { _failures++; return false; }

  uint8_t byteCount = header[2];
  if (byteCount != count * 2) { _failures++; return false; }

  uint8_t payload[250];
  if (readExact(payload, byteCount, deadline) != byteCount) { _failures++; return false; }

  uint8_t crcBytes[2];
  if (readExact(crcBytes, 2, deadline) != 2) { _failures++; return false; }

  uint8_t frame[3 + 250];
  memcpy(frame, header, 3);
  memcpy(frame + 3, payload, byteCount);
  uint16_t crcCalc = crc16(frame, 3 + byteCount);
  uint16_t crcRecv = (uint16_t)crcBytes[0] | ((uint16_t)crcBytes[1] << 8);
  if (crcCalc != crcRecv) { _failures++; return false; }

  for (uint16_t i = 0; i < count; i++) {
    out[i] = ((uint16_t)payload[i * 2] << 8) | payload[i * 2 + 1];
  }
  return true;
}

// ---------------------------------------------------------------------------
// Inverter metrics
// ---------------------------------------------------------------------------
void InverterData::clear() {
  for (uint8_t i = 0; i < M_COUNT; i++) {
    value[i] = 0;
    valid[i] = false;
  }
  online = false;
}

static uint8_t registerCount(RegisterType type) {
  return (type == REG_U32 || type == REG_S32) ? 2 : 1;
}

void inverterBegin(ModbusRTU& modbus) {
  (void)modbus;  // the RS485 bus itself is initialised by the caller
}

bool inverterPoll(ModbusRTU& modbus, InverterData& data) {
  if (INVERTER_REGISTER_COUNT == 0) {
    data.online = false;
    return false;
  }

  bool anyOk = false;
  size_t i = 0;
  while (i < INVERTER_REGISTER_COUNT) {
    uint16_t blockStart = INVERTER_REGISTERS[i].address;
    uint16_t blockEnd = blockStart + registerCount(INVERTER_REGISTERS[i].type);
    size_t j = i + 1;

    while (j < INVERTER_REGISTER_COUNT) {
      uint16_t addr = INVERTER_REGISTERS[j].address;
      uint16_t addrEnd = addr + registerCount(INVERTER_REGISTERS[j].type);
      uint16_t newEnd = blockEnd > addrEnd ? blockEnd : addrEnd;
      if (addr > blockEnd + INVERTER_BLOCK_GAP) break;
      if (newEnd - blockStart > INVERTER_BLOCK_MAX) break;
      blockEnd = newEnd;
      j++;
    }

    uint16_t count = blockEnd - blockStart;
    uint16_t regs[INVERTER_BLOCK_MAX];
    if (modbus.readHoldingRegisters(INVERTER_UNIT_ID, blockStart, count, regs)) {
      anyOk = true;
      for (size_t k = i; k < j; k++) {
        const RegisterSpec& spec = INVERTER_REGISTERS[k];
        uint16_t off = spec.address - blockStart;
        if (off + registerCount(spec.type) > count) continue;
        if (spec.metric >= M_COUNT) continue;

        float raw = 0;
        switch (spec.type) {
          case REG_U16: raw = (float)regs[off]; break;
          case REG_S16: raw = (float)(int16_t)regs[off]; break;
          case REG_U32:
            raw = (float)(((uint32_t)regs[off] << 16) | regs[off + 1]);
            break;
          case REG_S32:
            raw = (float)(int32_t)(((uint32_t)regs[off] << 16) | regs[off + 1]);
            break;
        }
        data.value[spec.metric] = raw * spec.scale;
        data.valid[spec.metric] = true;
      }
    }
    i = j;
  }

  data.online = anyOk;
  data.lastReadMs = millis();
  if (anyOk) data.okReads++;
  else data.failedReads++;
  return anyOk;
}
