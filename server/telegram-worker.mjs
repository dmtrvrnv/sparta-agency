// Размещается отдельно от GitHub Pages. Секреты задаются в настройках Worker.
const MAX_BYTES = 8192;

async function readJson(request) {
  const reader = request.body?.getReader();
  if (!reader) throw new Error('invalid-body');
  const chunks = [];
  let size = 0;
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_BYTES) { await reader.cancel(); throw new Error('body-too-large'); }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  return JSON.parse(new TextDecoder().decode(bytes));
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin');
    const allowed = env.ALLOWED_ORIGIN;
    const headers = {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'Vary': 'Origin',
      'X-Content-Type-Options': 'nosniff'
    };
    const reply = (status, error) => new Response(JSON.stringify(error ? { ok: false, error } : { ok: true }), { status, headers });
    if (!allowed || origin !== allowed) return reply(403, 'origin-not-allowed');
    headers['Access-Control-Allow-Origin'] = allowed;
    headers['Access-Control-Allow-Methods'] = 'POST, OPTIONS';
    headers['Access-Control-Allow-Headers'] = 'Content-Type';
    if (new URL(request.url).pathname !== '/contact') return reply(404, 'not-found');
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
    if (request.method !== 'POST') return reply(405, 'method-not-allowed');
    if (env.FORM_ENABLED !== 'true' || !env.TELEGRAM_BOT_TOKEN || !env.TELEGRAM_CHAT_ID || !env.CONSENT_VERSION || !env.CONTACT_RATE_LIMITER) return reply(503, 'not-configured');
    if (!request.headers.get('Content-Type')?.toLowerCase().startsWith('application/json')) return reply(415, 'json-required');
    let data;
    try { data = await readJson(request); } catch { return reply(400, 'invalid-body'); }
    if (!data || typeof data !== 'object' || Array.isArray(data)) return reply(400, 'invalid-body');
    if (typeof data.website !== 'string' || data.website) return reply(400, 'invalid-form');
    if (typeof data.name !== 'string' || typeof data.phone !== 'string' || typeof data.message !== 'string') return reply(400, 'invalid-fields');
    const name = data.name.trim();
    const phone = data.phone.trim();
    const message = data.message.trim();
    const digits = phone.replace(/\D/g, '');
    if (name.length < 2 || name.length > 80 || /[\r\n\x00-\x1f]/.test(name) || phone.length > 30 || !/^[+\d\s().-]+$/.test(phone) || digits.length < 10 || digits.length > 15 || message.length > 500) return reply(400, 'invalid-fields');
    if (data.consent !== true || data.consentVersion !== env.CONSENT_VERSION) return reply(400, 'consent-required');
    try {
      // Анонимная форма: ограничиваем частоту по сетевому адресу; логов с контактами нет.
      const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
      const { success } = await env.CONTACT_RATE_LIMITER.limit({ key: `contact:${ip}` });
      if (!success) return reply(429, 'rate-limit');
      const text = [
        'Новая заявка с сайта «Спарта»',
        `Имя: ${name}`,
        `Телефон: ${phone}`,
        `Вопрос: ${message || 'Не указан'}`,
        '',
        `Согласие: ${env.CONSENT_VERSION}`,
        `Получено: ${new Date().toISOString()}`
      ].join('\n');
      const result = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(10000),
        body: JSON.stringify({ chat_id: env.TELEGRAM_CHAT_ID, text, protect_content: true })
      });
      const body = await result.json();
      if (!result.ok || body.ok !== true) return reply(502, 'delivery-failed');
      return reply(200);
    } catch { return reply(502, 'delivery-failed'); }
  }
};
