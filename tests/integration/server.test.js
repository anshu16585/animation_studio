import { test } from 'node:test';
import assert from 'node:assert/strict';
import { networkInterfaces } from 'node:os';
import { connect } from 'node:net';
import { startServer, call } from '../helpers/server.js';

test('AC-2: health reports a missing integration and a missing key, and the page still loads', async () => {
  const s = await startServer({ env: { ANTHROPIC_API_KEY: '' }, sdkInstalled: () => false });
  try {
    const h = await call(s.port, { path: '/api/health' });
    assert.equal(h.status, 200);
    assert.deepEqual(h.json, { sdk: false, apiKey: false, output: s.config.outputDir });
    const page = await call(s.port, { path: '/' });
    assert.equal(page.status, 200);
    assert.match(page.headers['content-type'], /text\/html/);
    assert.equal(page.headers['cache-control'], 'no-store');
  } finally { await s.close(); }
});

test('health reports the integration and key when both are present', async () => {
  const s = await startServer({ env: { ANTHROPIC_API_KEY: 'sk-test' }, sdkInstalled: () => true });
  try {
    const h = await call(s.port, { path: '/api/health' });
    assert.equal(h.json.sdk, true);
    assert.equal(h.json.apiKey, true);
    assert.ok(!h.text.includes('sk-test'), 'the key itself is never sent to the browser');
  } finally { await s.close(); }
});

test('AC-6: foreign Host or Origin is refused with 403; own Host and Origin succeed', async () => {
  const s = await startServer();
  try {
    const own = await call(s.port, { path: '/api/health', headers: { origin: `http://127.0.0.1:${s.port}` } });
    assert.equal(own.status, 200);
    const ownLocalhost = await call(s.port, { path: '/api/health', headers: { host: `localhost:${s.port}`, origin: `http://localhost:${s.port}` } });
    assert.equal(ownLocalhost.status, 200);
    const badHost = await call(s.port, { path: '/api/health', headers: { host: `evil.test:${s.port}` } });
    assert.equal(badHost.status, 403);
    assert.ok(badHost.json.error);
    const badOrigin = await call(s.port, { path: '/api/health', headers: { origin: 'https://example.com' } });
    assert.equal(badOrigin.status, 403);
    const wrongPort = await call(s.port, { path: '/api/health', headers: { origin: `http://127.0.0.1:${s.port + 1}` } });
    assert.equal(wrongPort.status, 403);
  } finally { await s.close(); }
});

/** Sends a raw HTTP request line (one a browser could never send) and returns the status code. */
function rawRequest(port, target) {
  return new Promise((resolve, reject) => {
    const socket = connect(port, '127.0.0.1', () => socket.write(`GET ${target} HTTP/1.1\r\nHost: 127.0.0.1:${port}\r\nConnection: close\r\n\r\n`));
    let data = '';
    socket.on('data', (d) => { data += d; });
    socket.on('end', () => resolve(Number(data.split(' ')[1])));
    socket.on('error', reject);
    socket.setTimeout(5000, () => { socket.destroy(); reject(new Error('no response within 5 s')); });
  });
}

test('a request whose address cannot be parsed gets 400 and the server keeps running', async () => {
  const s = await startServer();
  try {
    assert.equal(await rawRequest(s.port, 'http://[bad/x'), 400);
    assert.equal((await call(s.port, { path: '/api/health' })).status, 200);
  } finally { await s.close(); }
});

test('unknown API route returns 404 in the error shape', async () => {
  const s = await startServer();
  try {
    const r = await call(s.port, { path: '/api/nope' });
    assert.equal(r.status, 404);
    assert.equal(typeof r.json.error, 'string');
  } finally { await s.close(); }
});

test('static serving refuses paths outside the public folder', async () => {
  const s = await startServer();
  try {
    const r = await call(s.port, { path: '/../package.json' });
    assert.equal(r.status, 404);
    const enc = await call(s.port, { path: '/%2e%2e/package.json' });
    assert.equal(enc.status, 404);
  } finally { await s.close(); }
});

test('AC-7: the server is not reachable on a non-loopback address', async () => {
  const addrs = Object.values(networkInterfaces()).flat().filter((a) => a && a.family === 'IPv4' && !a.internal);
  assert.ok(addrs.length > 0, 'precondition: this check needs at least one non-loopback IPv4 address');
  const s = await startServer();
  try {
    const result = await new Promise((resolve) => {
      const sock = connect({ host: addrs[0].address, port: s.port });
      sock.once('connect', () => { sock.destroy(); resolve('connected'); });
      sock.once('error', (e) => resolve(e.code));
    });
    assert.notEqual(result, 'connected');
    const local = await call(s.port, { path: '/api/health' });
    assert.equal(local.status, 200);
  } finally { await s.close(); }
});

test('AC-18: the shell key wins over .env; .env is used when the shell has none; neither → apiKey false', async () => {
  const both = await startServer({ env: { ANTHROPIC_API_KEY: 'sk-shell' }, dotenv: 'ANTHROPIC_API_KEY=sk-file\n' });
  try {
    assert.equal(both.config.apiKey, 'sk-shell');
    assert.equal(both.config.apiKeySource, 'shell');
  } finally { await both.close(); }
  const fileOnly = await startServer({ env: { ANTHROPIC_API_KEY: '' }, dotenv: 'ANTHROPIC_API_KEY="sk-file"\n' });
  try {
    assert.equal(fileOnly.config.apiKey, 'sk-file');
    assert.equal(fileOnly.config.apiKeySource, '.env');
    assert.equal((await call(fileOnly.port, { path: '/api/health' })).json.apiKey, true);
  } finally { await fileOnly.close(); }
  const neither = await startServer({ env: { ANTHROPIC_API_KEY: '' }, dotenv: '# no key\n' });
  try {
    assert.equal((await call(neither.port, { path: '/api/health' })).json.apiKey, false);
  } finally { await neither.close(); }
});
