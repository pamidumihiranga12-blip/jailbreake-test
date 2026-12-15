'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { SqliteDatabase } = require('../src/main/database/sqliteDatabase');
const { createRepositories } = require('../src/main/database/repositories');
const { checkCompatibility } = require('../src/main/services/compatibilityEngine');

async function setup() {
  const db = new SqliteDatabase(':memory:');
  await db.init();
  return { db, repos: createRepositories(db) };
}

test('compatibility engine matches verified upstream matrix accurately', async () => {
  const { db, repos } = await setup();

  // iPhone 11 (A13) on iOS 26.0.1 -> Dopamine 3.x
  const r1 = checkCompatibility({ repos, productType: 'iPhone12,1', iosVersion: '26.0.1' });
  assert.equal(r1.ok, true);
  assert.equal(r1.result.overallStatus, 'supported');
  assert.ok(r1.result.matchedMethods.some((m) => m.methodName.includes('Dopamine')));
  assert.equal(r1.result.catalogVerifiedAt, '2026-12-15');
  assert.ok(r1.result.sources.length > 0);

  // iPhone 11 (A13) on iOS 26.1 -> Unsupported
  const r2 = checkCompatibility({ repos, productType: 'iPhone12,1', iosVersion: '26.1' });
  assert.equal(r2.result.overallStatus, 'unsupported');

  // iPhone 15 Pro (A17) on iOS 17.3.1 -> Supported (Dopamine)
  const r3 = checkCompatibility({ repos, productType: 'iPhone16,1', iosVersion: '17.3.1' });
  assert.equal(r3.result.overallStatus, 'supported');
  assert.ok(r3.result.matchedMethods.some((m) => m.tool && m.tool.id === 'dopamine'));

  // iPhone 15 Pro (A17) on iOS 17.4 -> Unsupported
  const r4 = checkCompatibility({ repos, productType: 'iPhone16,1', iosVersion: '17.4' });
  assert.equal(r4.result.overallStatus, 'unsupported');

  // iPhone 16 Pro (A18 Pro) on iOS 18.0 -> Unsupported
  const r5 = checkCompatibility({ repos, productType: 'iPhone17,1', iosVersion: '18.0' });
  assert.equal(r5.result.overallStatus, 'unsupported');

  // iPhone X (A11) on iOS 16.7 build 20H18 -> matches RC TrollStore rule + sideload + palera1n partial
  const r6 = checkCompatibility({ repos, productType: 'iPhone10,3', iosVersion: '16.7', buildNumber: '20H18' });
  assert.equal(r6.result.overallStatus, 'supported');
  assert.ok(r6.result.matchedMethods.some((m) => m.buildConstraint === '20H18'));
  assert.ok(r6.result.matchedMethods.some((m) => m.supportLevel === 'partial' && m.tool && m.tool.id === 'palera1n'));

  // iPhone X (A11) on iOS 16.7 build 20H19 -> does NOT match 20H18 RC rule
  const r7 = checkCompatibility({ repos, productType: 'iPhone10,3', iosVersion: '16.7', buildNumber: '20H19' });
  assert.equal(r7.result.matchedMethods.some((m) => m.buildConstraint === '20H18'), false);

  // Yellow iPhone 14 on iOS 16.3 build 20D50 -> emits TrollInstallerX-20D50 advisory
  const r8 = checkCompatibility({ repos, productType: 'iPhone14,7', iosVersion: '16.3', buildNumber: '20D50' });
  assert.equal(r8.result.overallStatus, 'supported');
  assert.ok(r8.result.advisories.some((a) => a.message.includes('20D50')));

  // iPhone 7 (A10) on iOS 15.8.8 -> Dopamine + palera1n
  const r9 = checkCompatibility({ repos, productType: 'iPhone9,1', iosVersion: '15.8.8' });
  assert.equal(r9.result.overallStatus, 'supported');
  assert.ok(r9.result.matchedMethods.length >= 2);

  // iPhone 5s (A7) on iOS 12.5.8 -> Amethyst
  const r10 = checkCompatibility({ repos, productType: 'iPhone6,1', iosVersion: '12.5.8' });
  assert.equal(r10.result.overallStatus, 'supported');
  assert.ok(r10.result.matchedMethods.some((m) => m.tool && m.tool.id === 'amethyst'));

  // History persisted in SQLite
  assert.equal(repos.compat.listHistory(50).length, 10);

  // Unknown iPhone ID handled honestly
  const rUnknown = checkCompatibility({ repos, productType: 'iPhone99,1', iosVersion: '20.0' });
  assert.equal(rUnknown.ok, true);
  assert.equal(rUnknown.result.overallStatus, 'unknown');

  // Invalid version rejected
  const rBad = checkCompatibility({ repos, productType: 'iPhone12,1', iosVersion: 'abc' });
  assert.equal(rBad.ok, false);

  db.close();
});
