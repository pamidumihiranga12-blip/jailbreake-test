'use strict';

const net = require('net');
const { buildXmlPlist, parseXmlPlist } = require('./plistCodec');

const USBMUXD_PORT = 27015;
const USBMUXD_HOST = '127.0.0.1';
const USBMUXD_UNIX_SOCKET = '/var/run/usbmuxd';

const USBMUXD_PROTOCOL_PLIST = 1;
const USBMUXD_MESSAGE_PLIST = 8;

/**
 * Encode a usbmuxd plist packet:
 * [uint32LE length][uint32LE version=1][uint32LE messageType=8][uint32LE tag][XML plist payload]
 */
function encodeUsbmuxdPacket(payloadObj, tag = 1) {
  const xml = buildXmlPlist(payloadObj);
  const body = Buffer.from(xml, 'utf8');
  const header = Buffer.alloc(16);
  header.writeUInt32LE(16 + body.length, 0);
  header.writeUInt32LE(USBMUXD_PROTOCOL_PLIST, 4);
  header.writeUInt32LE(USBMUXD_MESSAGE_PLIST, 8);
  header.writeUInt32LE(tag, 12);
  return Buffer.concat([header, body]);
}

/**
 * Decode a single complete usbmuxd plist packet from a buffer.
 * Returns null if buffer doesn't yet contain the full packet.
 */
function decodeUsbmuxdPacket(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 16) return null;
  const totalLen = buffer.readUInt32LE(0);
  if (totalLen < 16 || buffer.length < totalLen) return null;
  const version = buffer.readUInt32LE(4);
  const messageType = buffer.readUInt32LE(8);
  const tag = buffer.readUInt32LE(12);
  const body = buffer.subarray(16, totalLen).toString('utf8');
  let payload = null;
  if (version === USBMUXD_PROTOCOL_PLIST || messageType === USBMUXD_MESSAGE_PLIST) {
    payload = parseXmlPlist(body);
  }
  return { totalLen, version, messageType, tag, payload, rest: buffer.subarray(totalLen) };
}

/**
 * Query Apple Mobile Device Service (usbmuxd) via TCP (Windows) or Unix socket (Linux/macOS)
 * using the genuine Apple ListDevices plist message.
 */
function listUsbmuxdDevices({ timeoutMs = 2000 } = {}) {
  return new Promise((resolve) => {
    const connectOpts =
      process.platform === 'win32'
        ? { host: USBMUXD_HOST, port: USBMUXD_PORT }
        : { path: USBMUXD_UNIX_SOCKET };

    let settled = false;
    let rxBuffer = Buffer.alloc(0);

    const finish = (result) => {
      if (settled) return;
      settled = true;
      try {
        socket.destroy();
      } catch {
        // ignore
      }
      resolve(result);
    };

    const socket = net.createConnection(connectOpts);
    socket.setTimeout(timeoutMs);

    socket.on('connect', () => {
      const packet = encodeUsbmuxdPacket(
        {
          MessageType: 'ListDevices',
          ClientVersionString: 'iOSJailbreakAssistant-1.0.0',
          ProgName: 'iOSJailbreakAssistant',
        },
        1
      );
      socket.write(packet);
    });

    socket.on('data', (chunk) => {
      rxBuffer = Buffer.concat([rxBuffer, chunk]);
      try {
        const decoded = decodeUsbmuxdPacket(rxBuffer);
        if (!decoded) return;
        const deviceList = decoded.payload && Array.isArray(decoded.payload.DeviceList)
          ? decoded.payload.DeviceList
          : [];
        const devices = deviceList
          .filter((entry) => entry && entry.Properties)
          .map((entry) => ({
            deviceId: entry.DeviceID,
            serialNumber: entry.Properties.SerialNumber || null,
            productIdHex: entry.Properties.ProductID
              ? Number(entry.Properties.ProductID).toString(16).toUpperCase().padStart(4, '0')
              : null,
            connectionType: entry.Properties.ConnectionType || 'USB',
          }));
        finish({
          available: true,
          endpoint: process.platform === 'win32' ? `${USBMUXD_HOST}:${USBMUXD_PORT}` : USBMUXD_UNIX_SOCKET,
          devices,
          error: null,
        });
      } catch (err) {
        finish({
          available: false,
          endpoint: process.platform === 'win32' ? `${USBMUXD_HOST}:${USBMUXD_PORT}` : USBMUXD_UNIX_SOCKET,
          devices: [],
          error: `usbmuxd parse error: ${err.message}`,
        });
      }
    });

    socket.on('timeout', () => {
      finish({
        available: false,
        endpoint: process.platform === 'win32' ? `${USBMUXD_HOST}:${USBMUXD_PORT}` : USBMUXD_UNIX_SOCKET,
        devices: [],
        error: 'Connection to Apple Mobile Device Service (usbmuxd) timed out.',
      });
    });

    socket.on('error', (err) => {
      finish({
        available: false,
        endpoint: process.platform === 'win32' ? `${USBMUXD_HOST}:${USBMUXD_PORT}` : USBMUXD_UNIX_SOCKET,
        devices: [],
        error:
          err.code === 'ECONNREFUSED' || err.code === 'ENOENT'
            ? process.platform === 'win32'
              ? 'Apple Mobile Device Service (127.0.0.1:27015) is not running. Install iTunes or Apple Devices.'
              : 'usbmuxd daemon socket (/var/run/usbmuxd) is not running.'
            : `usbmuxd socket error: ${err.message}`,
      });
    });
  });
}

module.exports = {
  USBMUXD_HOST,
  USBMUXD_PORT,
  encodeUsbmuxdPacket,
  decodeUsbmuxdPacket,
  listUsbmuxdDevices,
};
