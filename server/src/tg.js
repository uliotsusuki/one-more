/* Telegram: проверка подписи initData и сообщения от бота. */
/* Проверка подписи Telegram initData: https://core.telegram.org/bots/webapps#validating-data-received-via-the-mini-app */
export async function checkInitData(initData, botToken, maxAgeSec = 86400) {
  if (!initData || !botToken) return null;
  const params = new URLSearchParams(initData);
  const hash = params.get('hash');
  if (!hash) return null;
  params.delete('hash');
  const dcs = [...params.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([k, v]) => `${k}=${v}`).join('\n');
  const enc = new TextEncoder();
  const hmac = async (key, data) => new Uint8Array(await crypto.subtle.sign('HMAC', await crypto.subtle.importKey('raw', key, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']), enc.encode(data)));
  const secret = await hmac(enc.encode('WebAppData'), botToken);
  const sig = [...(await hmac(secret, dcs))].map((x) => x.toString(16).padStart(2, '0')).join('');
  if (!timingSafeEqual(sig, hash)) return null;
  const age = Date.now() / 1000 - Number(params.get('auth_date') || 0);
  if (!(age >= -60 && age < maxAgeSec)) return null;
  try { return JSON.parse(params.get('user') || '{}'); } catch { return {}; }
}

export function timingSafeEqual(a, b) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
/* сообщение пользователю от бота; { ok, blocked } — blocked: пользователь остановил бота */
export async function botSend(env, chatId, text) {
  if (!env.BOT_TOKEN || !chatId) return { ok: false };
  try {
    const r = await fetch(`https://api.telegram.org/bot${env.BOT_TOKEN}/sendMessage`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ chat_id: /^-?\d+$/.test(String(chatId)) ? Number(chatId) : chatId, text: String(text).slice(0, 4000) }) });
    const j = await r.json().catch(() => ({}));
    return { ok: !!j.ok, blocked: r.status === 403 };
  } catch (e) { return { ok: false }; }
}
export async function botCall(env, method, params) {
  if (!env.BOT_TOKEN) return { ok: false };
  try { const r = await fetch(`https://api.telegram.org/bot${env.BOT_TOKEN}/${method}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(params) }); return await r.json(); } catch (e) { return { ok: false }; }
}
