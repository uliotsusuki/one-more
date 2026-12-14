/* Модерация без Cloudflare и Telegram: KV и Bot API подменены. Запуск: npm test */
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
import worker from './src/index.js';
import { runBroadcasts } from './src/moderation.js';

const BOT = '123456:TEST-token';
const kv = new Map();
const DB = {
  async get(k) { return kv.has(k) ? kv.get(k) : null; },
  async put(k, v) { kv.set(k, String(v)); },
  async delete(k) { kv.delete(k); },
  async list({ prefix = '' } = {}) { return { keys: [...kv.keys()].filter((k) => k.startsWith(prefix)).sort().map((name) => ({ name })), list_complete: true }; },
};
const env = { BOT_TOKEN: BOT, ADMIN_KEY: 'owner-secret-key', ADMIN_NAME: 'Владелец', ALLOWED_ORIGIN: 'https://uliotsusuki.github.io', DB };
const sent = [];
globalThis.fetch = async (url, init) => {
  if (String(url).startsWith('https://api.telegram.org/')) { const b = JSON.parse(init.body); sent.push({ method: String(url).split('/').pop(), ...b }); return new Response(JSON.stringify({ ok: b.chat_id !== 999 }), { status: b.chat_id === 999 ? 403 : 200 }); }
  throw new Error('unexpected fetch ' + url);
};
function sign(user) {
  const f = { auth_date: String(Math.floor(Date.now() / 1000)), user: JSON.stringify(user) };
  const dcs = Object.keys(f).sort().map((k) => `${k}=${f[k]}`).join('\n');
  const secret = crypto.createHmac('sha256', 'WebAppData').update(BOT).digest();
  return new URLSearchParams({ ...f, hash: crypto.createHmac('sha256', secret).update(dcs).digest('hex') }).toString();
}
const anya = { id: 42, first_name: 'Аня', username: 'anya' }, bob = { id: 77, first_name: 'Боб' };
const call = (path, body, init = {}) => worker.fetch(new Request('https://api.example' + path, { method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json', Origin: 'https://uliotsusuki.github.io', ...(init.headers || {}) }, body: body ? JSON.stringify(body) : undefined }), env, { waitUntil: (p) => p });
const asAdmin = (key = 'owner-secret-key') => ({ headers: { Authorization: 'Bearer ' + key } });

// 1) из мини-приложения
assert.equal((await call('/profile', { initData: sign(anya), change: 'new', profile: { name: 'Аня', age: '27', g: 'f', city: 'Казань', bio: 'Пишите в t.me/anya', tags: ['Кофе'], photos: ['data:image/jpeg;base64,AAAA'] } })).status, 200);
assert.equal((await call('/profile', { initData: sign(bob), change: 'new', profile: { name: 'Боб', age: '30', g: 'm', city: 'Москва', bio: 'Привет', tags: [], photos: ['data:image/jpeg;base64,BBBB'] } })).status, 200);
assert.equal((await call('/report', { initData: sign(anya), reason: 'Мошенничество', source: 'chat', target: { id: 77, name: 'Боб' }, chat: [{ from: 'target', text: 'Скинь 5000 на карту', at: 1 }] })).status, 200);
assert.equal((await call('/support', { initData: sign(anya), topic: 'Оплата', text: 'Не прошла оплата звёздами' })).status, 200);
assert.equal((await call('/seen', { initData: sign(anya) })).status, 200);
assert.equal((await call('/report', { initData: 'user=%7B%7D&hash=00', reason: 'x' })).status, 401, 'без подписи — 401');
assert.equal([...kv.keys()].filter((k) => k.startsWith('in:')).length, 4, 'каждая отправка — свой ключ');

// 2) админка
assert.equal((await call('/admin/all', null, asAdmin('wrong'))).status, 401);
let r = await call('/admin/all', null, asAdmin());
assert.equal(r.status, 200);
let all = await r.json();
assert.equal(all.me.role, 'admin');
assert.equal(all.reports.length, 1); assert.equal(all.tickets.length, 1); assert.equal(all.queue.length, 2); assert.equal(all.users.length, 2);
assert.ok(all.queue.find((q) => q.user.id === 42).flags.includes('Ссылка в описании'), 'автопроверка нашла ссылку');
assert.equal(all.stats.dau.at(-1), 1, 'DAU сегодня');
assert.equal([...kv.keys()].filter((k) => k.startsWith('in:')).length, 0, 'входящие влиты');

// 3) ответ на обращение уходит в Telegram
const tk = all.tickets[0];
r = await call('/admin/act', { kind: 'tickets', id: tk.id, action: 'reply', payload: { text: 'Проверили, Premium начислен' } }, asAdmin());
assert.equal(r.status, 200); assert.equal((await r.json()).delivered, true);
assert.ok(sent.some((m) => m.chat_id === 42 && /Premium начислен/.test(m.text)));

// 4) бан по жалобе → бот пишет, /me сообщает о бане
r = await call('/admin/act', { kind: 'reports', id: all.reports[0].id, action: 'ban', payload: { duration: '7d', reason: 'Мошенничество' } }, asAdmin());
assert.equal(r.status, 200);
assert.ok(sent.some((m) => m.chat_id === 77 && /заблокирован/.test(m.text)));
const me = await (await call('/me', { initData: sign(bob) })).json();
assert.equal(me.banned, true);

// 5) модератор: ключ выдаётся один раз, прав на настройки нет
r = await call('/admin/act', { kind: 'staff', action: 'add', payload: { name: 'Мария', username: '@maria', role: 'moderator' } }, asAdmin());
const { key } = await r.json();
assert.ok(key && key.length > 20);
all = await (await call('/admin/all', null, asAdmin())).json();
assert.ok(all.staff.every((s) => !s.keyHash), 'хеши ключей не уходят в браузер');
const mod = await (await call('/admin/me', null, asAdmin(key))).json();
assert.equal(mod.role, 'moderator');
assert.equal((await call('/admin/act', { kind: 'settings', action: 'save', payload: { freeLikes: 1 } }, asAdmin(key))).status, 403);
assert.equal((await call('/admin/act', { kind: 'users', id: 42, action: 'premium', payload: { days: 30 } }, asAdmin(key))).status, 403);
assert.equal((await call('/admin/act', { kind: 'queue', id: all.queue[0].id, action: 'approve' }, asAdmin(key))).status, 200);
const modAll = await (await call('/admin/all', null, asAdmin(key))).json();
assert.equal(modAll.payments.length, 0); assert.equal(modAll.audit.length, 0);

// 6) рассылка: Аня получает, заблокировавший бота помечается
const users = JSON.parse(kv.get('users'));
users.push({ id: 999, name: 'Ушёл', g: 'f', city: 'Казань', status: 'active', seenAt: Date.now(), lang: 'ru' });
kv.set('users', JSON.stringify(users));
sent.length = 0;
r = await call('/admin/act', { kind: 'broadcasts', action: 'create', payload: { text: 'Привет, Казань!', segment: { gender: 'f', city: 'Казань', lang: 'all', plan: 'all', activity: 'all' } } }, asAdmin());
assert.equal(r.status, 200);
await runBroadcasts(env);
const b = JSON.parse(kv.get('broadcasts'))[0];
assert.equal(b.status, 'sent');
assert.deepEqual([b.report.delivered, b.report.blocked], [1, 1]);
assert.ok(JSON.parse(kv.get('users')).find((u) => u.id === 999).botBlocked);
assert.ok(JSON.parse(kv.get('audit')).length >= 5, 'журнал действий пишется');

console.log('Модерация: все проверки пройдены');
