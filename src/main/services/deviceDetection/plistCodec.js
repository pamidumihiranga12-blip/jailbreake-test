'use strict';

const plist = require('plist');
const bplistParser = require('bplist-parser');

/**
 * Parse an Apple property list buffer or string (supports both XML and binary bplist00).
 */
function parsePlistBuffer(buffer) {
  if (!buffer || !Buffer.isBuffer(buffer) || buffer.length === 0) {
    throw new Error('Empty plist data.');
  }
  const magic = buffer.subarray(0, 6).toString('ascii');
  if (magic === 'bplist') {
    const parsed = bplistParser.parseBuffer(buffer);
    if (!Array.isArray(parsed) || parsed.length === 0) {
      throw new Error('Binary plist returned no root object.');
    }
    return parsed[0];
  }
  const text = buffer.toString('utf8').trim();
  if (!text) throw new Error('Blank XML plist.');
  return plist.parse(text);
}

function parseXmlPlist(xmlString) {
  if (typeof xmlString !== 'string' || !xmlString.trim()) {
    throw new Error('Empty XML plist string.');
  }
  return plist.parse(xmlString.trim());
}

function buildXmlPlist(obj) {
  return plist.build(obj);
}

/**
 * Parse colon-delimited key: value output from `ideviceinfo` or `irecovery -q`.
 */
function parseKeyValueOutput(text) {
  const result = {};
  if (typeof text !== 'string') return result;
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith(' ')) continue;
    const sepIndex = line.indexOf(':');
    if (sepIndex <= 0) continue;
    const key = line.slice(0, sepIndex).trim();
    const val = line.slice(sepIndex + 1).trim();
    if (key && /^[A-Za-z0-9_]+$/.test(key)) {
      result[key] = val;
    }
  }
  return result;
}

module.exports = {
  parsePlistBuffer,
  parseXmlPlist,
  buildXmlPlist,
  parseKeyValueOutput,
};
