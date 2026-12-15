'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { SqliteDatabase } = require('../src/main/database/sqliteDatabase');
const { createRepositories } = require('../src/main/database/repositories');
const { createToolManager } = require('../src/main/services/toolManager');
const { inspectBackupDirectory } = require('../src/main/services/backupService');
const { buildXmlPlist } = require('../src/main/services/deviceDetection/plistCodec');
const { encodeUsbmuxdPacket, decodeUsbmuxdPacket } = require('../src/main/services/deviceDetection/usbmuxdClient');
const { parseAppleUsbIdsFromText } = require('../src/main/services/deviceDetection/usbProbe');
const { StructuredLogger } = require('../src/main/services/logger');
const { assertInsideDirectory, assertSafeExternalUrl } = require('../src/main/services/securityGuard');

test('toolManager computes real SHA-256 and detects matches & mismatches', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'jb-tool-test-'));
  const sampleFile = path.join(tmpDir, 'sample.ipa');
  const payload = Buffer.from('verified-test-payload-for-sha256');
  fs.writeFileSync(sampleFile, payload);
  const expectedSha256 = crypto.createHash('sha256').update(payload).digest('hex');

  const db = new SqliteDatabase(':memory:');
  await db.init();
  const repos = createRepositories(db);
  const tm = createToolManager({ repos, defaultDownloadDir: tmpDir });

  // Verified match with explicit hash
  const m1 = await tm.verifyLocalFile({ filePath: sampleFile, expectedHash: expectedSha256, algorithm: 'sha256' });
  assert.equal(m1.ok, true);
  assert.equal(m1.result.matchStatus, 'verified_match');

  // Mismatch against Dopamine's real official digest
  const m2 = await tm.verifyLocalFile({ filePath: sampleFile, toolId: 'dopamine' });
  assert.equal(m2.ok, true);
  assert.equal(m2.result.matchStatus, 'mismatch');
  assert.equal(m2.result.expectedHash, '3664edd737cc672af5d9036d2d1513fb1d50784f0c0cfd49cc6e651b8c665e14');

  // No reference hash (Taurine)
  const m3 = await tm.verifyLocalFile({ filePath: sampleFile, toolId: 'taurine' });
  assert.equal(m3.ok, true);
  assert.equal(m3.result.matchStatus, 'no_reference');

  assert.equal(repos.verifiedFiles.listRecent(10).length, 3);
  db.close();
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

test('backupService parses real Apple MobileSync XML plists and redacts folder UDID', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'jb-bk-test-'));
  const backupFolder = path.join(tmpDir, '00008030-0011223344556677');
  fs.mkdirSync(backupFolder, { recursive: true });

  fs.writeFileSync(
    path.join(backupFolder, 'Info.plist'),
    buildXmlPlist({
      'Product Type': 'iPhone12,1',
      'Product Version': '18.7.1',
      'Build Version': '22H31',
      'Last Backup Date': new Date('2026-12-10T10:00:00Z'),
      'Serial Number': 'SENSITIVE_SHOULD_NOT_APPEAR',
    })
  );
  fs.writeFileSync(
    path.join(backupFolder, 'Manifest.plist'),
    buildXmlPlist({
      IsEncrypted: true,
      Lockdown: { ProductType: 'iPhone12,1', ProductVersion: '18.7.1' },
    })
  );
  fs.writeFileSync(
    path.join(backupFolder, 'Status.plist'),
    buildXmlPlist({ SnapshotState: 'finished', Version: '3.3', Date: new Date('2026-12-10T10:05:00Z') })
  );
  fs.writeFileSync(path.join(backupFolder, 'Manifest.db'), Buffer.from('placeholder'));

  const res = inspectBackupDirectory(tmpDir);
  assert.equal(res.ok, true);
  assert.equal(res.exists, true);
  assert.equal(res.backups.length, 1);

  const bk = res.backups[0];
  assert.equal(bk.modelName, 'iPhone 11');
  assert.equal(bk.iosVersion, '18.7.1');
  assert.equal(bk.isEncrypted, true);
  assert.equal(bk.snapshotState, 'finished');
  assert.equal(bk.healthStatus, 'healthy');
  assert.ok(!bk.folderIdRedacted.includes('00112233'));
  assert.ok(!JSON.stringify(bk).includes('SENSITIVE_SHOULD_NOT_APPEAR'));

  fs.rmSync(tmpDir, { recursive: true, force: true });
});

test('usbmuxdClient encodes and decodes binary header + XML plist packets', () => {
  const pkt = encodeUsbmuxdPacket({ MessageType: 'ListDevices', ProgName: 'test' }, 42);
  const decoded = decodeUsbmuxdPacket(pkt);
  assert.ok(decoded);
  assert.equal(decoded.version, 1);
  assert.equal(decoded.messageType, 8);
  assert.equal(decoded.tag, 42);
  assert.equal(decoded.payload.MessageType, 'ListDevices');
  assert.equal(decoded.rest.length, 0);
});

test('usbProbe parses Windows PnP VID/PID and Linux lsusb IDs for Normal, Recovery, DFU', () => {
  const winSample = `
    USB\\VID_05AC&PID_1227\\CPID:8015_CPRV:11
    USB\\VID_05AC&PID_1281\\SDOM:01
    USB\\VID_05AC&PID_12A8\\0000803000112233
  `;
  const winParsed = parseAppleUsbIdsFromText(winSample);
  assert.equal(winParsed.length, 3);
  assert.equal(winParsed.find((d) => d.productId === '1227').mode, 'dfu');
  assert.equal(winParsed.find((d) => d.productId === '1281').mode, 'recovery');
  assert.equal(winParsed.find((d) => d.productId === '12A8').mode, 'normal');

  const linuxSample = 'Bus 001 Device 005: ID 05ac:1227 Apple, Inc. Mobile Device (DFU Mode)';
  const linuxParsed = parseAppleUsbIdsFromText(linuxSample);
  assert.equal(linuxParsed.length, 1);
  assert.equal(linuxParsed[0].mode, 'dfu');
});

test('SQLite file persistence, structured logging redaction, and securityGuard work', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'jb-db-test-'));
  const dbPath = path.join(tmpDir, 'test.sqlite');
  const logPath = path.join(tmpDir, 'app.jsonl');

  const db1 = new SqliteDatabase(dbPath);
  await db1.init();
  const repos1 = createRepositories(db1);
  const logger = new StructuredLogger(repos1.logs, logPath);

  repos1.settings.set('autoRefreshIntervalSec', 30);
  repos1.checklist.setItem('bk-battery', true);
  logger.info('device', 'Tested UDID 00008030-0011223344556677', {
    SerialNumber: 'C02XYZ123456',
    UniqueDeviceID: '00008030-0011223344556677',
    note: 'safe',
  });
  const csv = logger.exportAsCsv({});
  assert.ok(csv.includes('timestamp,level,module,message,context'));
  assert.ok(!csv.includes('C02XYZ123456'));
  assert.ok(!csv.includes('0011223344556677'));
  db1.close();

  // Reopen from disk and confirm real SQLite persistence
  const db2 = new SqliteDatabase(dbPath);
  await db2.init();
  const repos2 = createRepositories(db2);
  assert.equal(repos2.settings.getAll().autoRefreshIntervalSec, 30);
  const batt = repos2.checklist.getAll().find((i) => i.id === 'bk-battery');
  assert.equal(batt.completed, true);
  assert.equal(repos2.logs.query({ level: 'info' }).length, 1);

  assert.throws(() => assertInsideDirectory('/etc/passwd', tmpDir));
  assert.throws(() => assertSafeExternalUrl('https://evil.example.com/payload'));

  db2.resetUserData();
  assert.equal(repos2.logs.query({}).length, 0);
  assert.equal(repos2.checklist.getAll().find((i) => i.id === 'bk-battery').completed, false);
  assert.ok(repos2.tools.list().length >= 10); // Catalog preserved

  db2.close();
  fs.rmSync(tmpDir, { recursive: true, force: true });
});
