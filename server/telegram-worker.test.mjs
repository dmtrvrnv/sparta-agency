import test from 'node:test';
import assert from 'node:assert/strict';
import worker from './telegram-worker.mjs';

const origin = 'https://dmtrvrnv.github.io';
const payload = { name: 'Тест', phone: '+70000000000', message: '', website: '', consent: true, consentVersion: 'test-v1' };
const env = () => ({ ALLOWED_ORIGIN: origin, FORM_ENABLED: 'true', TELEGRAM_BOT_TOKEN: 'test-token', TELEGRAM_CHAT_ID: 'test-chat', CONSENT_VERSION: 'test-v1', CONTACT_RATE_LIMITER: { limit: async () => ({ success: true }) } });
const request = (body = payload, requestOrigin = origin) => new Request('https://worker.example/contact', { method: 'POST', headers: { Origin: requestOrigin, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

test('rejects foreign origins before any delivery', async () => {
  const response = await worker.fetch(request(payload, 'https://example.com'), env());
  assert.equal(response.status, 403);
  assert.equal(response.headers.get('Access-Control-Allow-Origin'), null);
});
test('supports CORS preflight', async () => {
  const response = await worker.fetch(new Request('https://worker.example/contact', { method: 'OPTIONS', headers: { Origin: origin } }), env());
  assert.equal(response.status, 204);
  assert.equal(response.headers.get('Access-Control-Allow-Origin'), origin);
});
test('fails closed until enabled and configured', async () => {
  for (const change of [{ FORM_ENABLED: 'false' }, { TELEGRAM_BOT_TOKEN: '' }, { CONSENT_VERSION: '' }, { CONTACT_RATE_LIMITER: null }]) {
    assert.equal((await worker.fetch(request(), { ...env(), ...change })).status, 503);
  }
});
test('rejects invalid input, spam traps, oversized bodies and missing consent', async () => {
  for (const change of [{ name: ' ' }, { name: 'Тест\nподмена' }, { phone: '123' }, { phone: 'abc70000000000' }, { website: 'spam' }, { consent: false }, { consentVersion: 'old-v0' }, { message: 'x'.repeat(9000) }]) {
    assert.equal((await worker.fetch(request({ ...payload, ...change }), env())).status, 400);
  }
});
test('enforces the rate limit without contacting Telegram', async (t) => {
  const send = t.mock.method(globalThis, 'fetch', async () => { throw new Error('must not send'); });
  const response = await worker.fetch(request(), { ...env(), CONTACT_RATE_LIMITER: { limit: async () => ({ success: false }) } });
  assert.equal(response.status, 429);
  assert.equal(send.mock.calls.length, 0);
});
test('reports success only after Telegram accepts the message', async (t) => {
  const send = t.mock.method(globalThis, 'fetch', async () => Response.json({ ok: true }));
  const response = await worker.fetch(request(), env());
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { ok: true });
  const [url, options] = send.mock.calls[0].arguments;
  assert.equal(url, 'https://api.telegram.org/bottest-token/sendMessage');
  const body = JSON.parse(options.body);
  assert.equal(body.chat_id, 'test-chat');
  assert.match(body.text, /Телефон: \+70000000000/);
  assert.equal(body.parse_mode, undefined);
});
test('does not expose Telegram errors or credentials to the browser', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => Response.json({ ok: false, description: 'secret-debug-value' }, { status: 400 }));
  const response = await worker.fetch(request(), env());
  assert.equal(response.status, 502);
  assert.equal((await response.text()).includes('secret-debug-value'), false);
});
test('handles network failures without reporting success', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => { throw new Error('network-failed'); });
  assert.equal((await worker.fetch(request(), env())).status, 502);
});
