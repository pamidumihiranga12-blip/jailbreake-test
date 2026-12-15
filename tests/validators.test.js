'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  validateProductType,
  validateIosVersion,
  validateBuildNumber,
  validateHash,
  isAllowedExternalUrl,
  isAllowedDownloadUrl,
  sanitizeFilename,
  sanitizeSettingValue,
} = require('../src/shared/validators');
const { compareVersions, isVersionInRange, matchesBuildConstraint, compareReleaseTags } = require('../src/shared/versionUtils');
const { lookupDeviceByProductType, getSocGroup } = require('../src/shared/deviceCatalog');

test('validateProductType accepts valid Apple identifiers and rejects malformed input', () => {
  assert.equal(validateProductType('iPhone14,2').valid, true);
  assert.equal(validateProductType('iPhone19,3').valid, true);
  assert.equal(validateProductType('iPhone; rm -rf /').valid, false);
  assert.equal(validateProductType('SamsungS24').valid, false);
  assert.equal(validateProductType('').valid, false);
});

test('validateIosVersion & versionUtils compare accurately', () => {
  assert.equal(validateIosVersion('16.6.1').valid, true);
  assert.equal(validateIosVersion('26.0.1').valid, true);
  assert.equal(validateIosVersion('17.0').valid, true);
  assert.equal(validateIosVersion('16.x').valid, false);
  assert.equal(compareVersions('16.7', '16.7.1'), -1);
  assert.equal(compareVersions('18.7.1', '18.7.1'), 0);
  assert.equal(compareVersions('26.0.1', '18.7.12'), 1);
  assert.equal(isVersionInRange('16.6.1', '15.0', '16.6.1'), true);
  assert.equal(isVersionInRange('17.4', '15.0', '17.3.1'), false);
});

test('validateBuildNumber and build constraints handle RC builds cleanly', () => {
  assert.equal(validateBuildNumber('20h18').value, '20H18');
  assert.equal(validateBuildNumber('', true).valid, true);
  assert.equal(validateBuildNumber('invalid!').valid, false);
  assert.equal(matchesBuildConstraint('20H18', '20H18'), true);
  assert.equal(matchesBuildConstraint('20H19', '20H18'), false);
  assert.equal(matchesBuildConstraint('', '20H18'), false);
  assert.equal(matchesBuildConstraint('20H19', '!20H18'), true);
  assert.equal(matchesBuildConstraint('20H18', '!20H18'), false);
});

test('compareReleaseTags compares GitHub release tags', () => {
  assert.equal(compareReleaseTags('3.0.12', '3.0.13'), -1);
  assert.equal(compareReleaseTags('v2.4', '2.4'), 0);
  assert.equal(compareReleaseTags('v3.0.0-beta.4', '2.4'), 1);
});

test('validateHash validates SHA-256 and SHA-1 formats', () => {
  assert.equal(
    validateHash('sha256:3664edd737cc672af5d9036d2d1513fb1d50784f0c0cfd49cc6e651b8c665e14', 'sha256').valid,
    true
  );
  assert.equal(validateHash('not-a-hash', 'sha256').valid, false);
  assert.equal(validateHash('2b16ad303c06c6ba06b19621071a11dbfd8fed64', 'sha1').valid, true);
});

test('URL allowlists block http, javascript, file, and unknown domains', () => {
  assert.equal(isAllowedExternalUrl('https://ios.cfw.guide/installing-dopamine/'), true);
  assert.equal(isAllowedExternalUrl('https://github.com/opa334/Dopamine/releases'), true);
  assert.equal(isAllowedExternalUrl('http://ios.cfw.guide/'), false);
  assert.equal(isAllowedExternalUrl('https://evil-jailbreak.example.com/tool.exe'), false);
  assert.equal(isAllowedExternalUrl('javascript:alert(1)'), false);
  assert.equal(isAllowedExternalUrl('file:///C:/Windows/System32/cmd.exe'), false);

  assert.equal(isAllowedDownloadUrl('https://github.com/opa334/Dopamine/releases/download/3.0.13/Dopamine.ipa'), true);
  assert.equal(isAllowedDownloadUrl('https://objects.githubusercontent.com/some-asset'), true);
  assert.equal(isAllowedDownloadUrl('https://unknown-mirror.org/Dopamine.ipa'), false);
});

test('sanitizeFilename and sanitizeSettingValue reject unsafe values', () => {
  assert.equal(sanitizeFilename('../../evil.exe'), 'evil.exe');
  assert.ok(!sanitizeFilename('../foo/bar.ipa').includes('..'));
  assert.ok(!sanitizeFilename('..\\..\\Windows\\cmd.exe').includes('\\'));
  assert.equal(sanitizeSettingValue('autoRefreshIntervalSec', 2).valid, false);
  assert.equal(sanitizeSettingValue('autoRefreshIntervalSec', 15).valid, true);
  assert.equal(sanitizeSettingValue('unknownKey', 'x').valid, false);
});

test('deviceCatalog resolves modern and legacy iPhones accurately', () => {
  const ip11 = lookupDeviceByProductType('iPhone12,1');
  assert.equal(ip11.name, 'iPhone 11');
  assert.equal(getSocGroup(ip11.soc), 'A13');
  assert.equal(ip11.checkm8, false);

  const ipX = lookupDeviceByProductType('iPhone10,3');
  assert.equal(ipX.soc, 'A11');
  assert.equal(ipX.checkm8, true);

  const ip16Pro = lookupDeviceByProductType('iPhone17,1');
  assert.equal(ip16Pro.name, 'iPhone 16 Pro');
  assert.equal(getSocGroup(ip16Pro.soc), 'A18+');

  const ip18Pro = lookupDeviceByProductType('iPhone19,2');
  assert.equal(ip18Pro.name, 'iPhone 18 Pro');
  assert.equal(getSocGroup(ip18Pro.soc), 'A18+');
});
