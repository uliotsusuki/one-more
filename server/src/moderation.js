/* Модерация One More: жалобы, обращения в поддержку, анкеты на проверку, пользователи, платежи, рассылки, настройки,
   роли и журнал действий. Хранилище — Cloudflare KV (привязка DB).
   Входящие от пользователей пишутся отдельными ключами in:* (одновременные жалобы не затирают друг друга)
   и вливаются в общие списки, когда админка открывает данные. Списки меняют только сотрудники. */
import { botSend, botCall, timingSafeEqual } from './tg.js';
import { clip } from './ai.js';

const DAY = 864e5;
const COL = ['reports', 'tickets', 'queue', 'users', 'payments', 'broadcasts', 'audit', 'staff'];
const DEF_SETTINGS = { freeLikes: 35, autoHide: 3, prices: { p7: 149, p30: 399, p90: 899, p365: 2490 }, superPacks: { s5: 199, s15: 499, s30: 899 }, boost: 99,
  texts: { welcome: 'Привет! Это One More — знакомства прямо в Telegram.', rules: 'Только 18+. Настоящие фото. Без оскорблений, рекламы и просьб о деньгах.' }, referral: { inviter: 3, invitee: 1 }, blacklist: 'казино\nинвест\nзаработок' };
const rid = (p) => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const today = (t = Date.now()) => new Date(t).toISOString().slice(0, 10);
const getJ = async (env, k, d) => { const v = await env.DB.get(k); if (!v) return d; try { return JSON.parse(v); } catch { return d; } };
const putJ = (env, k, v, o) => env.DB.put(k, JSON.stringify(v), o);
async function sha256(s) { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)); return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join(''); }
async function listAll(env, prefix) { const out = []; let cursor; do { const r = await env.DB.list({ prefix, cursor }); out.push(...r.keys); cursor = r.list_complete ? null : r.cursor; } while (cursor); return out; }

/* ---------- от мини-приложения (подпись initData уже проверена) ---------- */
export async function userPost(kind, body, tgUser, env) {
  const from = { id: tgUser.id, name: clip(tgUser.first_name, 60) || 'Пользователь', username: clip(tgUser.username, 40) };
  const at = Date.now();
  if (kind === 'seen') { await env.DB.put(`seen:${today()}:${from.id}`, '1', { expirationTtl: 40 * 86400 }); return { status: 200, data: { ok: true } }; }
  if (kind === 'me') {
    const users = await getJ(env, 'users', []);
    const u = users.find((x) => String(x.id) === String(from.id));
    const banned = !!(u && u.status === 'banned' && (u.banUntil === -1 || u.banUntil > at));
    return { status: 200, data: { banned, until: banned ? u.banUntil : 0, reason: banned ? u.banReason : '' } };
  }
  let item;
  if (kind === 'report') {
    const t = body.target || {};
    item = { id: rid('r'), at, from, reason: clip(body.reason, 80), source: body.source === 'chat' ? 'chat' : 'feed', target: { id: /^\d+$/.test(String(t.id)) ? Number(t.id) : clip(t.id, 20), name: clip(t.name, 60), age: clip(t.age, 3), city: clip(t.city, 80), bio: clip(t.bio, 500), photo: /^https:|^data:image\/(jpeg|png)/.test(t.photo || '') ? String(t.photo).slice(0, 60000) : '' },
      chat: (Array.isArray(body.chat) ? body.chat : []).slice(-12).map((m) => ({ from: m.from === 'author' ? 'author' : 'target', text: clip(m.text, 1000), at: +m.at || at })), status: 'new', decision: '', by: '' };
  } else if (kind === 'support') {
    const text = clip(body.text, 1000);
    if (text.length < 3) return { status: 400, data: { error: 'empty' } };
    item = { id: rid('t'), at, from, topic: clip(body.topic, 60) || 'Вопрос', status: 'open', msgs: [{ by: 'user', text, at }] };
  } else if (kind === 'profile') {
    const p = body.profile || {};
    const photos = (Array.isArray(p.photos) ? p.photos : []).filter((s) => /^data:image\/(jpeg|png)/.test(s)).slice(0, 3).map((s) => s.slice(0, 120000));
    item = { id: rid('q'), at, user: from, change: body.change === 'new' ? 'Новая анкета' : 'Изменения в анкете', status: 'new',
      profile: { name: clip(p.name, 40), age: clip(p.age, 3), g: p.g === 'f' || p.g === 'm' ? p.g : '', city: clip(p.city, 80), job: clip(p.job, 80), bio: clip(p.bio, 500), tags: (Array.isArray(p.tags) ? p.tags : []).slice(0, 10).map((x) => clip(x, 40)), photos } };
  } else return { status: 404, data: { error: 'unknown' } };
  await putJ(env, `in:${kind}:${item.id}`, item);
  return { status: 200, data: { ok: true, id: item.id } };
}

/* ---------- сотрудники: вход по ключу ---------- */
export async function staffAuth(req, env) {
  const key = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '').trim();
  if (!key) return null;
  if (env.ADMIN_KEY && timingSafeEqual(key, env.ADMIN_KEY)) return { id: 'owner', name: env.ADMIN_NAME || 'Владелец', role: 'admin' };
  const h = await sha256(key), staff = await getJ(env, 'staff', []);
  const s = staff.find((x) => x.keyHash && timingSafeEqual(x.keyHash, h));
  return s ? { id: s.id, name: s.name, role: s.role } : null;
}
const MOD_KINDS = new Set(['reports', 'tickets', 'queue', 'users']);
const MOD_USER_ACTIONS = new Set(['warn', 'ban', 'unban']);

/* входящие → общие списки (с автопроверкой анкет и авто-скрытием после N жалоб) */
async function mergeIncoming(env, D) {
  const keys = await listAll(env, 'in:');
  if (!keys.length) return false;
  const bl = (D.settings.blacklist || '').split(/\n+/).map((w) => w.trim().toLowerCase()).filter(Boolean);
  const known = (f, at) => { if (f && f.id && !D.users.some((u) => String(u.id) === String(f.id))) D.users.unshift({ id: f.id, username: f.username || '', name: f.name || 'Пользователь', age: '', g: '', city: '', job: '', bio: '', tags: [], photo: '', photos: [], lang: 'ru', status: 'active', warnings: 0, banUntil: 0, banReason: '', premiumUntil: 0, regAt: at, seenAt: at, likes: 0, matches: 0, reports: 0, noProfile: true }); };
  for (const k of keys) {
    const it = await getJ(env, k.name, null);
    if (it && !k.name.startsWith('in:profile:')) known(it.from, it.at);
    if (it) {
      if (k.name.startsWith('in:report:')) {
        D.reports.unshift(it);
        const u = D.users.find((x) => String(x.id) === String(it.target.id));
        if (u) { u.reports = (u.reports || 0) + 1; if (u.reports >= (D.settings.autoHide || 3) && u.status === 'active') u.status = 'hidden'; it.target.photo = it.target.photo || u.photo; }
      }
      if (k.name.startsWith('in:support:')) D.tickets.unshift(it);
      if (k.name.startsWith('in:profile:')) {
        const t = `${it.profile.name} ${it.profile.bio}`.toLowerCase(), f = [];
        if (/https?:|www\.|t\.me|\.ru\b|\.com\b/.test(t)) f.push('Ссылка в описании');
        if (/@[a-z0-9_]{3,}|\+?\d[\d\s()-]{8,}/.test(t)) f.push('Контакты в описании');
        const hit = bl.find((w) => t.includes(w)); if (hit) f.push(`Слово из чёрного списка: «${hit}»`);
        if (!it.profile.photos.length) f.push('Нет фото');
        it.flags = f;
        D.queue.unshift(it);
        const p = it.profile, ex = D.users.find((x) => String(x.id) === String(it.user.id));
        const base = { id: it.user.id, username: it.user.username, name: p.name, age: +p.age || '', g: p.g, city: p.city, job: p.job, bio: p.bio, tags: p.tags, photo: p.photos[0] || '', photos: p.photos, lang: 'ru', seenAt: it.at };
        if (ex) Object.assign(ex, base); else D.users.unshift({ ...base, status: 'active', warnings: 0, banUntil: 0, banReason: '', premiumUntil: 0, regAt: it.at, likes: 0, matches: 0, reports: 0 });
      }
    }
    await env.DB.delete(k.name);
  }
  D.reports = D.reports.slice(0, 3000); D.tickets = D.tickets.slice(0, 3000); D.queue = D.queue.slice(0, 3000);
  return true;
}
async function loadAll(env) {
  const D = {};
  await Promise.all(COL.map(async (c) => { D[c] = await getJ(env, c, []); }));
  D.settings = { ...DEF_SETTINGS, ...(await getJ(env, 'settings', {})) };
  return D;
}
const saveCols = (env, D, cols) => Promise.all(cols.map((c) => putJ(env, c, D[c])));

/* статистика: активность — ключи seen:<день>:<id>, регистрации — из пользователей, деньги — из платежей */
async function stats(env, D) {
  const cached = await getJ(env, 'stats:cache', null);
  if (cached && Date.now() - cached.at < 10 * 6e4) return cached.s;
  const now = Date.now(), days = Array.from({ length: 30 }, (_, i) => today(now - (29 - i) * DAY));
  const seenBy = await Promise.all(days.map(async (d) => new Set((await listAll(env, `seen:${d}:`)).map((k) => k.name.split(':')[2]))));
  const dau = seenBy.map((s) => s.size), mauSet = new Set(seenBy.flatMap((s) => [...s]));
  const regs = days.map((d) => D.users.filter((u) => today(u.regAt) === d).length);
  const paid = D.payments.filter((p) => p.status === 'paid' && p.amount > 0 && now - p.at < 30 * DAY);
  const revenue30 = paid.reduce((s, p) => s + p.amount, 0), payers = new Set(paid.map((p) => String(p.user.id))).size;
  const ret = (k) => { let a = 0, b = 0; D.users.forEach((u) => { const d = days.indexOf(today(u.regAt)); if (d >= 0 && d + k < 30) { a++; if (seenBy[d + k].has(String(u.id))) b++; } }); return a ? Math.round((b / a) * 100) : 0; };
  const s = { dau, regs, mau: mauSet.size, matchesToday: 0, conversion: mauSet.size ? +((payers / mauSet.size) * 100).toFixed(1) : 0, revenue30, arpu: mauSet.size ? +(revenue30 / mauSet.size).toFixed(2) : 0,
    retention: { d1: ret(1), d7: ret(7), d30: 0 }, activation: mauSet.size ? Math.min(100, Math.round((D.users.length / mauSet.size) * 100)) : 0 };
  await putJ(env, 'stats:cache', { at: now, s });
  return s;
}

export async function adminAll(env, me) {
  const D = await loadAll(env);
  if (await mergeIncoming(env, D)) await saveCols(env, D, ['reports', 'tickets', 'queue', 'users']);
  const out = { me, reports: D.reports, tickets: D.tickets, queue: D.queue, users: D.users, staff: D.staff.map(({ keyHash, ...s }) => s), settings: D.settings, audit: D.audit.slice(0, 500), stats: await stats(env, D), payments: [], broadcasts: [] };
  if (me.role === 'admin') { out.payments = D.payments; out.broadcasts = D.broadcasts; }
  else { out.users = D.users.map(({ premiumUntil, ...u }) => u); out.audit = []; out.stats = { dau: [], regs: [], mau: 0, matchesToday: 0, conversion: 0, revenue30: 0, arpu: 0, retention: { d1: 0, d7: 0, d30: 0 }, activation: 0 }; }
  return out;
}

const banText = (d) => (d === '24h' ? 'Бан на 24 часа' : d === '7d' ? 'Бан на 7 дней' : 'Бан навсегда');
const banUntil = (d) => (d === '24h' ? Date.now() + DAY : d === '7d' ? Date.now() + 7 * DAY : -1);

export async function adminAct(env, me, b) {
  const { kind, id, action } = b, x = b.payload || {};
  if (me.role !== 'admin' && (!MOD_KINDS.has(kind) || (kind === 'users' && !MOD_USER_ACTIONS.has(action)))) return { status: 403, data: { error: 'Недостаточно прав' } };
  const D = await loadAll(env), dirty = new Set(['audit']);
  const L = { reports: D.reports, tickets: D.tickets, queue: D.queue, users: D.users, payments: D.payments, broadcasts: D.broadcasts, staff: D.staff };
  const it = id != null && L[kind] ? L[kind].find((e) => String(e.id) === String(id)) : null;
  const log = (action, target) => { D.audit.unshift({ at: Date.now(), who: me.name, role: me.role, action, target: String(target) }); D.audit = D.audit.slice(0, 2000); };
  const userBy = (uid) => D.users.find((u) => String(u.id) === String(uid));
  const ban = async (uid, d, reason) => { const u = userBy(uid); if (!u) return; u.status = 'banned'; u.banUntil = banUntil(d); u.banReason = reason || ''; dirty.add('users'); await botSend(env, uid, `Ваш аккаунт в One More заблокирован${u.banUntil === -1 ? '' : ' до ' + new Date(u.banUntil).toLocaleString('ru-RU')}.${reason ? ' Причина: ' + reason + '.' : ''} Обжаловать можно в разделе «Поддержка».`); };
  let res = { ok: true };
  if (kind !== 'broadcasts' && kind !== 'settings' && kind !== 'staff' && !(kind === 'payments' && action === 'credit') && !it) return { status: 404, data: { error: 'Не найдено' } };
  if (kind === 'reports') {
    const t = it.target.id; dirty.add('reports');
    if (action === 'dismiss') it.decision = 'Жалоба отклонена';
    if (action === 'warn') { const u = userBy(t); if (u) { u.warnings = (u.warnings || 0) + 1; dirty.add('users'); } await botSend(env, t, `Предупреждение от модераторов One More: ${it.reason}. Повторное нарушение — блокировка.`); it.decision = 'Предупреждение'; }
    if (action === 'hide') { const u = userBy(t); if (u) { u.status = 'hidden'; dirty.add('users'); } it.decision = 'Анкета скрыта'; }
    if (action === 'ban') { await ban(t, x.duration, x.reason || it.reason); it.decision = banText(x.duration); }
    it.status = 'resolved'; it.by = me.name; it.doneAt = Date.now();
    log('Жалоба: ' + it.decision, `${it.target.name} · ${t}`);
  }
  if (kind === 'queue') {
    dirty.add('queue');
    if (action === 'approve') { it.status = 'approved'; log('Анкета одобрена', it.user.name); }
    if (action === 'reject') { it.status = 'rejected'; it.reason = clip(x.reason, 200) || 'Нарушение правил'; await botSend(env, it.user.id, `Анкета не прошла проверку: ${it.reason}. Исправьте её в разделе «Профиль».`); log('Анкета отклонена: ' + it.reason, it.user.name); }
    if (action === 'ban') { it.status = 'rejected'; it.reason = 'Бан'; await ban(it.user.id, x.duration || 'perm', x.reason || 'Модерация анкеты'); log(banText(x.duration || 'perm') + ' (модерация)', it.user.name); }
    it.by = me.name; it.doneAt = Date.now();
  }
  if (kind === 'tickets') {
    dirty.add('tickets');
    if (action === 'reply') { const text = clip(x.text, 2000); if (!text) return { status: 400, data: { error: 'Пустой ответ' } }; const r = await botSend(env, it.from.id, `Поддержка One More:\n${text}`); it.msgs.push({ by: me.name, text, at: Date.now(), delivered: r.ok }); it.status = 'answered'; log('Ответ на обращение', it.id); res = { ok: true, delivered: r.ok }; }
    if (action === 'close') { it.status = 'closed'; log('Обращение закрыто', it.id); }
    if (action === 'reopen') it.status = 'open';
  }
  if (kind === 'users') {
    dirty.add('users');
    if (action === 'warn') { it.warnings = (it.warnings || 0) + 1; await botSend(env, it.id, `Предупреждение от модераторов One More${x.reason ? ': ' + clip(x.reason, 200) : ''}. Повторное нарушение — блокировка.`); log('Предупреждение' + (x.reason ? ': ' + clip(x.reason, 200) : ''), `${it.name} · ${it.id}`); }
    if (action === 'ban') { await ban(it.id, x.duration, clip(x.reason, 200)); log(banText(x.duration) + (x.reason ? ': ' + clip(x.reason, 200) : ''), `${it.name} · ${it.id}`); }
    if (action === 'unban') { it.status = 'active'; it.banUntil = 0; it.banReason = ''; await botSend(env, it.id, 'Блокировка аккаунта в One More снята. С возвращением!'); log('Разбан', `${it.name} · ${it.id}`); }
    if (action === 'premium') { const d = Math.max(1, Math.min(3650, +x.days || 30)); it.premiumUntil = Math.max(Date.now(), it.premiumUntil || 0) + d * DAY; D.payments.unshift({ id: rid('p'), at: Date.now(), user: { id: it.id, name: it.name, username: it.username }, product: `Premium · ${d} дней (выдан вручную)`, method: 'Вручную', amount: 0, status: 'paid' }); dirty.add('payments'); log(`Выдан Premium на ${d} дней`, `${it.name} · ${it.id}`); }
    if (action === 'delete') { D.users = D.users.filter((u) => u !== it); log('Аккаунт удалён', `${it.name} · ${it.id}`); }
  }
  if (kind === 'payments') {
    dirty.add('payments');
    if (action === 'refund') {
      if (it.chargeId && it.method === 'Telegram Stars') { const r = await botCall(env, 'refundStarPayment', { user_id: it.user.id, telegram_payment_charge_id: it.chargeId }); if (!r.ok) return { status: 502, data: { error: 'Telegram не принял возврат: ' + (r.description || '') } }; }
      it.status = 'refunded'; log(`Возврат ${it.amount} ₽`, `${it.id} · ${it.user.name}`);
    }
    if (action === 'credit') {
      const u = userBy(x.userId); if (!u) return { status: 404, data: { error: 'Пользователь с таким ID не найден' } };
      const q = Math.max(1, Math.min(3650, +x.qty || 1)), what = x.what === 'super' ? `Суперлайки · ${q} (вручную)` : `Premium · ${q} дней (вручную)`;
      if (x.what !== 'super') { u.premiumUntil = Math.max(Date.now(), u.premiumUntil || 0) + q * DAY; dirty.add('users'); } else { u.superlikes = (u.superlikes || 0) + q; dirty.add('users'); }
      D.payments.unshift({ id: rid('p'), at: Date.now(), user: { id: u.id, name: u.name, username: u.username }, product: what, method: 'Вручную', amount: 0, status: 'paid', note: clip(x.note, 200) });
      log('Ручное начисление: ' + what, `${u.name} · ${u.id}`);
    }
  }
  if (kind === 'broadcasts') {
    dirty.add('broadcasts');
    if (action === 'create') {
      const text = clip(x.text, 1000); if (text.length < 3) return { status: 400, data: { error: 'Пустой текст' } };
      const later = +x.when > Date.now() + 6e4, s = x.segment || {};
      const b2 = { id: rid('b'), at: Date.now(), by: me.name, text, segment: { gender: s.gender || 'all', city: clip(s.city, 80), lang: s.lang || 'all', plan: s.plan || 'all', activity: s.activity || 'all' }, when: later ? +x.when : Date.now(), status: later ? 'scheduled' : 'sending', report: null, cursor: 0 };
      D.broadcasts.unshift(b2); log(later ? 'Рассылка запланирована' : 'Рассылка запущена', b2.id);
    }
    if (action === 'cancel' && it && it.status === 'scheduled') { it.status = 'cancelled'; log('Рассылка отменена', it.id); }
  }
  if (kind === 'settings' && action === 'save') { D.settings = { ...DEF_SETTINGS, ...x }; await putJ(env, 'settings', D.settings); log('Настройки сохранены', 'Настройки'); }
  if (kind === 'staff') {
    dirty.add('staff');
    if (action === 'add') { const key = [...crypto.getRandomValues(new Uint8Array(18))].map((v) => v.toString(16).padStart(2, '0')).join(''); const s = { id: rid('s'), name: clip(x.name, 40), username: clip(x.username, 40).replace(/^@/, ''), role: x.role === 'admin' ? 'admin' : 'moderator', at: Date.now(), keyHash: await sha256(key) }; D.staff.push(s); log(`Добавлен: ${s.role === 'admin' ? 'администратор' : 'модератор'}`, s.name); res = { ok: true, key }; }
    if (action === 'role' && it) { it.role = x.role === 'admin' ? 'admin' : 'moderator'; log(`Роль → ${it.role === 'admin' ? 'администратор' : 'модератор'}`, it.name); }
    if (action === 'remove' && it) { D.staff = D.staff.filter((s) => s !== it); log('Доступ отозван', it.name); }
  }
  await saveCols(env, D, [...dirty].filter((c) => COL.includes(c)));
  return { status: 200, data: res };
}

/* рассылки: по расписанию и порциями (в одном запуске Worker — ограниченное число запросов к Telegram) */
export async function runBroadcasts(env, batch = 40) {
  const B = await getJ(env, 'broadcasts', []), users = await getJ(env, 'users', []);
  const now = Date.now();
  let changed = false;
  for (const b of B) {
    if (b.status === 'scheduled' && b.when <= now) { b.status = 'sending'; changed = true; }
    if (b.status !== 'sending') continue;
    const s = b.segment || {};
    const target = users.filter((u) => u.status !== 'banned' && !u.botBlocked && (s.gender === 'all' || u.g === s.gender) && (!s.city || u.city === s.city) && (s.lang === 'all' || (u.lang || 'ru') === s.lang)
      && (s.plan === 'all' || (s.plan === 'premium') === ((u.premiumUntil || 0) > now)) && (s.activity === 'all' || now - (u.seenAt || 0) < (s.activity === '1d' ? DAY : s.activity === '7d' ? 7 * DAY : 30 * DAY)));
    b.report = b.report || { total: target.length, delivered: 0, failed: 0, blocked: 0 };
    const part = target.slice(b.cursor || 0, (b.cursor || 0) + batch);
    for (const u of part) { const r = await botSend(env, u.id, b.text); if (r.ok) b.report.delivered++; else if (r.blocked) { b.report.blocked++; u.botBlocked = true; } else b.report.failed++; }
    b.cursor = (b.cursor || 0) + part.length;
    if (b.cursor >= target.length) b.status = 'sent';
    changed = true;
    break; // одна рассылка за запуск
  }
  if (changed) { await putJ(env, 'broadcasts', B); await putJ(env, 'users', users); }
}
