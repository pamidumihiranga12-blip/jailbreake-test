'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { Readable } = require('node:stream');
const fs = require('fs');
const path = require('path');
const handler = require('../api/jb');

function invokeHandler({ method = 'GET', url = '/api/jb', query = {}, body = undefined }) {
  return new Promise((resolve, reject) => {
    const raw = body !== undefined ? Buffer.from(JSON.stringify(body)) : Buffer.alloc(0);
    const req = Readable.from(raw.length ? [raw] : []);
    req.method = method;
    req.url = url;
    req.query = query;
    req.headers = body !== undefined ? { 'content-type': 'application/json' } : {};
    if (body !== undefined) req.body = body;

    const headers = {};
    const res = {
      statusCode: 200,
      setHeader(k, v) { headers[k.toLowerCase()] = v; },
      end(chunk) {
        const text = chunk ? chunk.toString('utf8') : '';
        let json = null;
        try { json = JSON.parse(text); } catch { /* ignore */ }
        resolve({ statusCode: this.statusCode, headers, text, json });
      },
    };
    Promise.resolve(handler(req, res)).catch(reject);
  });
}

test('vercel.json is valid and includes sql-wasm.wasm + jb-api/api rewrites', () => {
  const cfg = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'vercel.json'), 'utf8'));
  assert.equal(cfg.outputDirectory, 'dist');
  assert.ok(cfg.functions['api/jb.js'].includeFiles.includes('sql-wasm.wasm'));
  assert.ok(cfg.rewrites.some((r) => r.source === '/jb-api/:path*' && r.destination === '/api/jb?__jb_path=:path*'));
});

test('api/jb.js serverless handler runs real SQLite compatibility checks and stays honest on USB', async () => {
  // GET /app/info via Vercel string rewrite param
  const info = await invokeHandler({ method: 'GET', url: '/api/jb?__jb_path=app/info', query: { __jb_path: 'app/info' } });
  assert.equal(info.statusCode, 200);
  assert.equal(info.json.ok, true);
  assert.equal(info.json.info.mode, 'vercel-serverless');

  // POST /compat/check via Vercel array segment param
  const compat = await invokeHandler({
    method: 'POST',
    url: '/api/jb',
    query: { __jb_path: ['compat', 'check'] },
    body: { productType: 'iPhone12,1', iosVersion: '26.0.1' },
  });
  assert.equal(compat.statusCode, 200);
  assert.equal(compat.json.result.overallStatus, 'supported');
  assert.ok(compat.json.result.matchedMethods.some((m) => m.methodName.includes('Dopamine')));

  // POST /device/scan must honestly report no USB access
  const scan = await invokeHandler({ method: 'POST', url: '/jb-api/device/scan', query: { __jb_path: 'device/scan' }, body: {} });
  assert.equal(scan.statusCode, 200);
  assert.equal(scan.json.device.connected, false);
  assert.equal(scan.json.device.jailbreakStatus, 'unverified');
  assert.ok(scan.json.device.unavailableReasons.model.includes('USB'));

  // GET /tools returns all 13 verified tools
  const tools = await invokeHandler({ method: 'GET', url: '/jb-api/tools', query: { __jb_path: 'tools' } });
  assert.equal(tools.statusCode, 200);
  assert.equal(tools.json.tools.length, 13);

  // POST /tools/verify-file honestly points to browser Web Crypto API
  const vf = await invokeHandler({ method: 'POST', url: '/jb-api/tools/verify-file', query: { __jb_path: 'tools/verify-file' }, body: { filePath: '/etc/passwd' } });
  assert.equal(vf.json.ok, false);
  assert.ok(vf.json.error.includes('Web Crypto'));
});
