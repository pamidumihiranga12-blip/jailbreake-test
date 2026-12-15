'use strict';

/**
 * Verified Apple iPhone hardware catalog mapping ProductType identifiers to marketing names,
 * SoC families, CPU architecture, checkm8 bootROM vulnerability status, and button layout
 * (used for accurate Recovery / DFU guidance).
 *
 * Sources:
 * - https://theapplewiki.com/wiki/Models
 * - https://gist.github.com/adamawolf/3048717
 * - https://en.wikipedia.org/wiki/List_of_iPhone_models
 * Last verified: 2026-12-15
 */
const IPHONE_CATALOG = [
  // A7 / A8 (arm64, checkm8 vulnerable)
  { id: 'iPhone6,1', name: 'iPhone 5s (GSM)', soc: 'A7', arch: 'arm64', year: 2013, maxIos: '12.5.8', minIos: '7.0', checkm8: true, buttonLayout: 'home-mechanical' },
  { id: 'iPhone6,2', name: 'iPhone 5s (Global)', soc: 'A7', arch: 'arm64', year: 2013, maxIos: '12.5.8', minIos: '7.0', checkm8: true, buttonLayout: 'home-mechanical' },
  { id: 'iPhone7,1', name: 'iPhone 6 Plus', soc: 'A8', arch: 'arm64', year: 2014, maxIos: '12.5.8', minIos: '8.0', checkm8: true, buttonLayout: 'home-mechanical' },
  { id: 'iPhone7,2', name: 'iPhone 6', soc: 'A8', arch: 'arm64', year: 2014, maxIos: '12.5.8', minIos: '8.0', checkm8: true, buttonLayout: 'home-mechanical' },

  // A9 (arm64, checkm8 vulnerable)
  { id: 'iPhone8,1', name: 'iPhone 6s', soc: 'A9', arch: 'arm64', year: 2015, maxIos: '15.8.8', minIos: '9.0', checkm8: true, buttonLayout: 'home-mechanical' },
  { id: 'iPhone8,2', name: 'iPhone 6s Plus', soc: 'A9', arch: 'arm64', year: 2015, maxIos: '15.8.8', minIos: '9.0', checkm8: true, buttonLayout: 'home-mechanical' },
  { id: 'iPhone8,4', name: 'iPhone SE (1st generation)', soc: 'A9', arch: 'arm64', year: 2016, maxIos: '15.8.8', minIos: '9.3', checkm8: true, buttonLayout: 'home-mechanical' },

  // A10 (arm64, checkm8 vulnerable)
  { id: 'iPhone9,1', name: 'iPhone 7 (Global)', soc: 'A10', arch: 'arm64', year: 2016, maxIos: '15.8.8', minIos: '10.0', checkm8: true, buttonLayout: 'home-haptic' },
  { id: 'iPhone9,2', name: 'iPhone 7 Plus (Global)', soc: 'A10', arch: 'arm64', year: 2016, maxIos: '15.8.8', minIos: '10.0', checkm8: true, buttonLayout: 'home-haptic' },
  { id: 'iPhone9,3', name: 'iPhone 7 (GSM)', soc: 'A10', arch: 'arm64', year: 2016, maxIos: '15.8.8', minIos: '10.0', checkm8: true, buttonLayout: 'home-haptic' },
  { id: 'iPhone9,4', name: 'iPhone 7 Plus (GSM)', soc: 'A10', arch: 'arm64', year: 2016, maxIos: '15.8.8', minIos: '10.0', checkm8: true, buttonLayout: 'home-haptic' },

  // A11 (arm64, checkm8 vulnerable, SEP passcode caveat on palera1n)
  { id: 'iPhone10,1', name: 'iPhone 8 (Global)', soc: 'A11', arch: 'arm64', year: 2017, maxIos: '16.7.16', minIos: '11.0', checkm8: true, buttonLayout: 'faceid-modern' },
  { id: 'iPhone10,2', name: 'iPhone 8 Plus (Global)', soc: 'A11', arch: 'arm64', year: 2017, maxIos: '16.7.16', minIos: '11.0', checkm8: true, buttonLayout: 'faceid-modern' },
  { id: 'iPhone10,3', name: 'iPhone X (Global)', soc: 'A11', arch: 'arm64', year: 2017, maxIos: '16.7.16', minIos: '11.0', checkm8: true, buttonLayout: 'faceid-modern' },
  { id: 'iPhone10,4', name: 'iPhone 8 (GSM)', soc: 'A11', arch: 'arm64', year: 2017, maxIos: '16.7.16', minIos: '11.0', checkm8: true, buttonLayout: 'faceid-modern' },
  { id: 'iPhone10,5', name: 'iPhone 8 Plus (GSM)', soc: 'A11', arch: 'arm64', year: 2017, maxIos: '16.7.16', minIos: '11.0', checkm8: true, buttonLayout: 'faceid-modern' },
  { id: 'iPhone10,6', name: 'iPhone X (GSM)', soc: 'A11', arch: 'arm64', year: 2017, maxIos: '16.7.16', minIos: '11.0', checkm8: true, buttonLayout: 'faceid-modern' },

  // A12 (arm64e, PAC)
  { id: 'iPhone11,2', name: 'iPhone XS', soc: 'A12', arch: 'arm64e', year: 2018, maxIos: '18.7.12', minIos: '12.0', checkm8: false, buttonLayout: 'faceid-modern' },
  { id: 'iPhone11,4', name: 'iPhone XS Max (China)', soc: 'A12', arch: 'arm64e', year: 2018, maxIos: '18.7.12', minIos: '12.0', checkm8: false, buttonLayout: 'faceid-modern' },
  { id: 'iPhone11,6', name: 'iPhone XS Max', soc: 'A12', arch: 'arm64e', year: 2018, maxIos: '18.7.12', minIos: '12.0', checkm8: false, buttonLayout: 'faceid-modern' },
  { id: 'iPhone11,8', name: 'iPhone XR', soc: 'A12', arch: 'arm64e', year: 2018, maxIos: '18.7.12', minIos: '12.0', checkm8: false, buttonLayout: 'faceid-modern' },

  // A13 (arm64e, PAC) — iOS 26.0 - 26.0.1 supported by Dopamine 3.x
  { id: 'iPhone12,1', name: 'iPhone 11', soc: 'A13', arch: 'arm64e', year: 2019, maxIos: '27.3', minIos: '13.0', checkm8: false, buttonLayout: 'faceid-modern' },
  { id: 'iPhone12,3', name: 'iPhone 11 Pro', soc: 'A13', arch: 'arm64e', year: 2019, maxIos: '27.3', minIos: '13.0', checkm8: false, buttonLayout: 'faceid-modern' },
  { id: 'iPhone12,5', name: 'iPhone 11 Pro Max', soc: 'A13', arch: 'arm64e', year: 2019, maxIos: '27.3', minIos: '13.0', checkm8: false, buttonLayout: 'faceid-modern' },
  { id: 'iPhone12,8', name: 'iPhone SE (2nd generation)', soc: 'A13', arch: 'arm64e', year: 2020, maxIos: '27.3', minIos: '13.4', checkm8: false, buttonLayout: 'faceid-modern' },

  // A14 (arm64e)
  { id: 'iPhone13,1', name: 'iPhone 12 mini', soc: 'A14', arch: 'arm64e', year: 2020, maxIos: '27.3', minIos: '14.1', checkm8: false, buttonLayout: 'faceid-modern' },
  { id: 'iPhone13,2', name: 'iPhone 12', soc: 'A14', arch: 'arm64e', year: 2020, maxIos: '27.3', minIos: '14.1', checkm8: false, buttonLayout: 'faceid-modern' },
  { id: 'iPhone13,3', name: 'iPhone 12 Pro', soc: 'A14', arch: 'arm64e', year: 2020, maxIos: '27.3', minIos: '14.1', checkm8: false, buttonLayout: 'faceid-modern' },
  { id: 'iPhone13,4', name: 'iPhone 12 Pro Max', soc: 'A14', arch: 'arm64e', year: 2020, maxIos: '27.3', minIos: '14.1', checkm8: false, buttonLayout: 'faceid-modern' },

  // A15 (arm64e, SPTM absent, PPL)
  { id: 'iPhone14,2', name: 'iPhone 13 Pro', soc: 'A15', arch: 'arm64e', year: 2021, maxIos: '27.3', minIos: '15.0', checkm8: false, buttonLayout: 'faceid-modern' },
  { id: 'iPhone14,3', name: 'iPhone 13 Pro Max', soc: 'A15', arch: 'arm64e', year: 2021, maxIos: '27.3', minIos: '15.0', checkm8: false, buttonLayout: 'faceid-modern' },
  { id: 'iPhone14,4', name: 'iPhone 13 mini', soc: 'A15', arch: 'arm64e', year: 2021, maxIos: '27.3', minIos: '15.0', checkm8: false, buttonLayout: 'faceid-modern' },
  { id: 'iPhone14,5', name: 'iPhone 13', soc: 'A15', arch: 'arm64e', year: 2021, maxIos: '27.3', minIos: '15.0', checkm8: false, buttonLayout: 'faceid-modern' },
  { id: 'iPhone14,6', name: 'iPhone SE (3rd generation)', soc: 'A15', arch: 'arm64e', year: 2022, maxIos: '27.3', minIos: '15.4', checkm8: false, buttonLayout: 'faceid-modern' },
  { id: 'iPhone14,7', name: 'iPhone 14', soc: 'A15', arch: 'arm64e', year: 2022, maxIos: '27.3', minIos: '16.0', checkm8: false, buttonLayout: 'faceid-modern' },
  { id: 'iPhone14,8', name: 'iPhone 14 Plus', soc: 'A15', arch: 'arm64e', year: 2022, maxIos: '27.3', minIos: '16.0', checkm8: false, buttonLayout: 'faceid-modern' },

  // A16 (arm64e)
  { id: 'iPhone15,2', name: 'iPhone 14 Pro', soc: 'A16', arch: 'arm64e', year: 2022, maxIos: '27.3', minIos: '16.0', checkm8: false, buttonLayout: 'faceid-modern' },
  { id: 'iPhone15,3', name: 'iPhone 14 Pro Max', soc: 'A16', arch: 'arm64e', year: 2022, maxIos: '27.3', minIos: '16.0', checkm8: false, buttonLayout: 'faceid-modern' },
  { id: 'iPhone15,4', name: 'iPhone 15', soc: 'A16', arch: 'arm64e', year: 2023, maxIos: '27.3', minIos: '17.0', checkm8: false, buttonLayout: 'faceid-modern' },
  { id: 'iPhone15,5', name: 'iPhone 15 Plus', soc: 'A16', arch: 'arm64e', year: 2023, maxIos: '27.3', minIos: '17.0', checkm8: false, buttonLayout: 'faceid-modern' },

  // A17 Pro (arm64e, SPTM)
  { id: 'iPhone16,1', name: 'iPhone 15 Pro', soc: 'A17', arch: 'arm64e', year: 2023, maxIos: '27.3', minIos: '17.0', checkm8: false, buttonLayout: 'faceid-modern' },
  { id: 'iPhone16,2', name: 'iPhone 15 Pro Max', soc: 'A17', arch: 'arm64e', year: 2023, maxIos: '27.3', minIos: '17.0', checkm8: false, buttonLayout: 'faceid-modern' },

  // A18 / A18 Pro (arm64e, no public jailbreak as of 2026-12-15)
  { id: 'iPhone17,1', name: 'iPhone 16 Pro', soc: 'A18 Pro', arch: 'arm64e', year: 2024, maxIos: '27.3', minIos: '18.0', checkm8: false, buttonLayout: 'faceid-modern' },
  { id: 'iPhone17,2', name: 'iPhone 16 Pro Max', soc: 'A18 Pro', arch: 'arm64e', year: 2024, maxIos: '27.3', minIos: '18.0', checkm8: false, buttonLayout: 'faceid-modern' },
  { id: 'iPhone17,3', name: 'iPhone 16', soc: 'A18', arch: 'arm64e', year: 2024, maxIos: '27.3', minIos: '18.0', checkm8: false, buttonLayout: 'faceid-modern' },
  { id: 'iPhone17,4', name: 'iPhone 16 Plus', soc: 'A18', arch: 'arm64e', year: 2024, maxIos: '27.3', minIos: '18.0', checkm8: false, buttonLayout: 'faceid-modern' },
  { id: 'iPhone17,5', name: 'iPhone 16e', soc: 'A18', arch: 'arm64e', year: 2025, maxIos: '27.3', minIos: '18.3', checkm8: false, buttonLayout: 'faceid-modern' },

  // A19 / A19 Pro (arm64e, no public jailbreak as of 2026-12-15)
  { id: 'iPhone18,1', name: 'iPhone 17 Pro', soc: 'A19 Pro', arch: 'arm64e', year: 2025, maxIos: '27.3', minIos: '26.0', checkm8: false, buttonLayout: 'faceid-modern' },
  { id: 'iPhone18,2', name: 'iPhone 17 Pro Max', soc: 'A19 Pro', arch: 'arm64e', year: 2025, maxIos: '27.3', minIos: '26.0', checkm8: false, buttonLayout: 'faceid-modern' },
  { id: 'iPhone18,3', name: 'iPhone 17', soc: 'A19', arch: 'arm64e', year: 2025, maxIos: '27.3', minIos: '26.0', checkm8: false, buttonLayout: 'faceid-modern' },
  { id: 'iPhone18,4', name: 'iPhone Air', soc: 'A19 Pro', arch: 'arm64e', year: 2025, maxIos: '27.3', minIos: '26.0', checkm8: false, buttonLayout: 'faceid-modern' },
  { id: 'iPhone18,5', name: 'iPhone 17e', soc: 'A19', arch: 'arm64e', year: 2026, maxIos: '27.3', minIos: '26.3', checkm8: false, buttonLayout: 'faceid-modern' },

  // A20 / 2026 lineup (arm64e, no public jailbreak as of 2026-12-15)
  { id: 'iPhone19,2', name: 'iPhone 18 Pro', soc: 'A20 Pro', arch: 'arm64e', year: 2026, maxIos: '27.3', minIos: '27.0', checkm8: false, buttonLayout: 'faceid-modern' },
  { id: 'iPhone19,3', name: 'iPhone 18 Pro Max', soc: 'A20 Pro', arch: 'arm64e', year: 2026, maxIos: '27.3', minIos: '27.0', checkm8: false, buttonLayout: 'faceid-modern' },
  { id: 'iPhone19,4', name: 'iPhone Duo', soc: 'A20 Pro', arch: 'arm64e', year: 2026, maxIos: '27.3', minIos: '27.0', checkm8: false, buttonLayout: 'faceid-modern' },
];

const CATALOG_BY_ID = new Map(IPHONE_CATALOG.map((d) => [d.id, d]));

function lookupDeviceByProductType(productType) {
  if (!productType || typeof productType !== 'string') return null;
  return CATALOG_BY_ID.get(productType.trim()) || null;
}

function getSocGroup(soc) {
  if (!soc) return 'unknown';
  if (['A7', 'A8'].includes(soc)) return 'A7-A8';
  if (['A9', 'A10'].includes(soc)) return 'A9-A10';
  if (soc === 'A11') return 'A11';
  if (soc === 'A12') return 'A12';
  if (soc === 'A13') return 'A13';
  if (['A14', 'A15', 'A16', 'A17'].includes(soc)) return 'A14-A17';
  if (soc.startsWith('A18') || soc.startsWith('A19') || soc.startsWith('A20')) return 'A18+';
  return 'unknown';
}

module.exports = {
  IPHONE_CATALOG,
  lookupDeviceByProductType,
  getSocGroup,
};
