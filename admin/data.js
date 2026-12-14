/* One More — данные админки.
   Сервер: API_BASE из ../js/config.js + ключ доступа сотрудника (папка server/).
   Демо (сервер не подключён): база в localStorage этого сайта. Сюда же сразу попадают жалобы, обращения и анкеты,
   которые мини-приложение отправило на этом же устройстве (ключ om:outbox) — так можно проверить весь путь без сервера. */
'use strict';
const ADB = (() => {
  const API = typeof API_BASE === 'string' && API_BASE ? API_BASE.replace(/\/+$/, '') : '';
  const LS = 'om:admin:db';
  const DAY = 864e5, H = 36e5, M = 6e4;
  const get = (k, d) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } };
  const set = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
  const CNAME = new Map((window.RU_CITIES || []).map((c) => [c[0], c[1]]));
  const cityOf = (id) => CNAME.get(id) || 'Москва';
  const uid = (p) => 'x' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const TR = { а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'c', ч: 'ch', ш: 'sh', щ: 'sch', ы: 'y', э: 'e', ю: 'yu', я: 'ya' };
  const nick = (n) => n.toLowerCase().split('').map((c) => TR[c] ?? (/[a-z0-9]/.test(c) ? c : '_')).join('').replace(/_+/g, '_').replace(/^_|_$/g, '');

  /* ---------- демо-база ---------- */
  function seed() {
    const r = rng(2026);
    const now = Date.now();
    const users = P.map((p, i) => ({
      id: 5100000 + p.id * 7919, username: i % 4 === 3 ? '' : nick(p.name), name: p.name, age: p.age, g: p.g, city: cityOf(p.city), job: p.job, bio: p.bio, tags: p.tags,
      photo: p.ph[0], photos: p.ph.slice(0, 3), lang: 'ru', status: 'active', warnings: i % 9 === 4 ? 1 : 0, banUntil: 0, banReason: '',
      premiumUntil: i % 5 === 1 ? now + (5 + i) * DAY : 0, regAt: now - (3 + ((r() * 120) | 0)) * DAY, seenAt: now - ((r() * 72) | 0) * H, likes: 20 + ((r() * 400) | 0), matches: (r() * 40) | 0, reports: 0,
    }));
    const U = (i) => users[i % users.length];
    const card = (u) => ({ id: u.id, name: u.name, username: u.username });
    const reasons = ['Фейковая анкета', 'Мошенничество', 'Спам или реклама', 'Оскорбления или угрозы', 'Неприемлемые фото', 'Похоже на несовершеннолетнего', 'Другое'];
    const chats = [
      [['target', 'Привет! Есть минутка? Хочу предложить подработку'], ['author', 'Привет, какую?'], ['target', 'Инвестиции в крипту, доход от 30% в неделю. Скинь 5000 на карту — покажу схему']],
      [['author', 'Привет 🙂'], ['target', 'Ты страшная, зачем вообще сюда пишешь']],
      [['target', 'Пиши мне в инсту, тут неудобно: @best_offers_ru'], ['author', 'Давай лучше здесь']],
      [],
    ];
    const reports = [0, 1, 2, 3, 4, 5, 6, 7, 8].map((k) => {
      const t = U(k * 3 + 2), a = U(k * 5 + 7);
      t.reports++;
      return { id: 'r' + (k + 1), at: now - (k * 3 + 1) * H - k * 17 * M, from: card(a), target: { id: t.id, name: t.name, age: t.age, city: t.city, bio: t.bio, photo: t.photo }, reason: reasons[k % reasons.length],
        source: k % 3 === 0 ? 'chat' : 'feed', chat: (chats[k % chats.length] || []).map(([f, text], j) => ({ from: f, text, at: now - (k * 3 + 2) * H + j * 4 * M })), status: k < 6 ? 'new' : 'resolved', decision: k < 6 ? '' : ['Предупреждение', 'Жалоба отклонена', 'Бан на 7 дней'][k - 6], by: k < 6 ? '' : 'Мария' };
    });
    const topics = ['Не работает', 'Обжаловать блокировку', 'Оплата', 'Вопрос', 'Жалоба на пользователя', 'Вопрос'];
    const texts = ['Не загружается фото в анкету, пишет «Не удалось открыть это фото»', 'Меня заблокировали по ошибке, я ничего не нарушал. Прошу проверить', 'Оплатил Premium на 30 дней звёздами, а статус не поменялся', 'Как скрыть анкету на время отпуска?', 'Человек в чате просит деньги на билет, похоже на развод', 'Можно ли поменять город, если я переехал?'];
    const tickets = topics.map((tp, k) => { const u = U(k * 4 + 1); return { id: 't' + (k + 1), at: now - (k * 5 + 2) * H, from: card(u), topic: tp, status: k < 4 ? 'open' : 'answered', msgs: [{ by: 'user', text: texts[k], at: now - (k * 5 + 2) * H }].concat(k < 4 ? [] : [{ by: 'Артём', text: k === 4 ? 'Спасибо! Аккаунт заблокирован, никому не переводите деньги.' : 'Да, в «Настройки → Ваш город».', at: now - (k * 5 + 1) * H }]) }; });
    const flags = [[], ['Ссылка в описании'], ['Возможно, нет лица на фото'], [], ['Слово из чёрного списка: «инвест»'], []];
    const queue = [10, 14, 18, 21, 25, 27].map((i, k) => { const u = U(i); return { id: 'q' + (k + 1), at: now - (k * 2 + 1) * H, user: card(u), change: k % 3 === 0 ? 'Новая анкета' : k % 3 === 1 ? 'Новое фото' : 'Новое описание', profile: { name: u.name, age: u.age, g: u.g, city: u.city, job: u.job, bio: k === 1 ? u.bio + ' Пишите: t.me/' + u.username : u.bio, tags: u.tags, photos: u.photos }, flags: flags[k], status: 'new' }; });
    const products = [['Premium · 30 дней', 399], ['Premium · 7 дней', 149], ['Суперлайки · 15', 499], ['Буст · 60 минут', 99], ['Premium · 90 дней', 899], ['Суперлайки · 5', 199], ['Premium · 365 дней', 2490]];
    const methods = ['Telegram Stars', 'Банковская карта', 'Криптовалюта'];
    const payments = Array.from({ length: 46 }, (_, k) => { const u = U(k * 7 + 3), [pr, sum] = products[k % products.length]; return { id: 'p' + (1001 + k), at: now - k * 13 * H - ((r() * 50) | 0) * M, user: card(u), product: pr, method: methods[k % 3], amount: sum, status: k === 5 || k === 23 ? 'refunded' : 'paid' }; });
    const broadcasts = [
      { id: 'b1', at: now - 6 * DAY, by: 'Владелец', text: 'Новая неделя — новые знакомства! Загляните в ленту: там 12 новых анкет рядом с вами.', segment: { gender: 'all', city: '', lang: 'ru', plan: 'all', activity: '7d' }, when: now - 6 * DAY, status: 'sent', report: { total: 1840, delivered: 1772, failed: 21, blocked: 47 } },
      { id: 'b2', at: now - 2 * DAY, by: 'Владелец', text: 'Premium −30% до воскресенья: безлимитные лайки и «кто вас лайкнул».', segment: { gender: 'all', city: '', lang: 'ru', plan: 'free', activity: '30d' }, when: now - 2 * DAY, status: 'sent', report: { total: 1312, delivered: 1268, failed: 9, blocked: 35 } },
      { id: 'b3', at: now - H, by: 'Владелец', text: 'В Казани запускаем вечер быстрых знакомств — приходите!', segment: { gender: 'all', city: 'Казань', lang: 'ru', plan: 'all', activity: 'all' }, when: now + 2 * DAY, status: 'scheduled', report: null },
    ];
    const series = (n, base, amp, noise, trend) => Array.from({ length: n }, (_, i) => Math.round(base + trend * i + amp * Math.sin(i / 2.2) + (r() - 0.5) * noise));
    const settings = { freeLikes: 35, autoHide: 3, prices: { p7: 149, p30: 399, p90: 899, p365: 2490 }, superPacks: { s5: 199, s15: 499, s30: 899 }, boost: 99,
      texts: { welcome: 'Привет! Это One More — знакомства прямо в Telegram. Создайте анкету за минуту.', rules: 'Только 18+. Настоящие фото. Без оскорблений, рекламы и просьб о деньгах.' },
      referral: { inviter: 3, invitee: 1 }, blacklist: 'казино\nинвест\nзаработок\nставки\nкрипта\nпродаю' };
    const staff = [{ id: 's1', name: 'Владелец', username: 'owner', role: 'admin', at: now - 90 * DAY }, { id: 's2', name: 'Мария', username: 'maria_mod', role: 'moderator', at: now - 40 * DAY }, { id: 's3', name: 'Артём', username: 'artem_mod', role: 'moderator', at: now - 12 * DAY }];
    const audit = [
      { at: now - 3 * H, who: 'Мария', role: 'moderator', action: 'Бан на 7 дней', target: users[20].name + ' · ' + users[20].id },
      { at: now - 5 * H, who: 'Артём', role: 'moderator', action: 'Ответ на обращение', target: 't5' },
      { at: now - 26 * H, who: 'Владелец', role: 'admin', action: 'Рассылка запланирована', target: 'b3' },
      { at: now - 50 * H, who: 'Владелец', role: 'admin', action: 'Цена Premium · 30 дней: 449 → 399 ₽', target: 'Настройки' },
    ];
    const stats = { dau: series(30, 1320, 140, 90, 9), regs: series(30, 64, 18, 22, 0.8), mau: 6840, matchesToday: 182, conversion: 2.6, revenue30: 0, arpu: 0, retention: { d1: 38, d7: 21, d30: 11 }, activation: 63 };
    stats.revenue30 = payments.filter((p) => p.status === 'paid' && now - p.at < 30 * DAY).reduce((s, p) => s + p.amount, 0);
    stats.arpu = +(stats.revenue30 / stats.mau).toFixed(2);
    return { v: 1, users, reports, tickets, queue, payments, broadcasts, settings, staff, audit, stats, imported: [] };
  }
  /* то, что мини-приложение отправило на этом устройстве (жалобы, обращения, анкеты) */
  function mergeOutbox() {
    const box = get('om:outbox', []);
    let added = { report: 0, support: 0, profile: 0 };
    const seen = new Set(db.imported);
    for (const it of box) {
      if (seen.has(it.id)) continue;
      db.imported.push(it.id);
      const from = { id: it.from && it.from.tgId ? it.from.tgId : 'device', name: (it.from && it.from.name) || 'Пользователь', username: (it.from && it.from.username) || '' };
      if (it.kind === 'report') {
        const t = { ...(it.target || {}) };
        if (t.id && t.id < 100000) t.id = 5100000 + t.id * 7919; // демо-анкеты приложения → те же люди в базе админки
        const u = db.users.find((x) => x.id === t.id);
        if (u) { u.reports++; t.photo = u.photo; }
        db.reports.unshift({ id: it.id, at: it.at, from, target: t, reason: it.reason, source: it.source, chat: it.chat || [], status: 'new', decision: '', by: '', live: true }); added.report++;
      }
      if (it.kind === 'support') { db.tickets.unshift({ id: it.id, at: it.at, from, topic: it.topic, status: 'open', msgs: [{ by: 'user', text: it.text, at: it.at }], live: true }); added.support++; }
      if (it.kind === 'profile' && it.profile) {
        db.queue.unshift({ id: it.id, at: it.at, user: from, change: it.change === 'new' ? 'Новая анкета' : 'Изменения в анкете', profile: it.profile, flags: autoFlags(it.profile), status: 'new', live: true });
        const p = it.profile, ex = db.users.find((u) => String(u.id) === String(from.id));
        const rec = { id: from.id, username: from.username, name: p.name, age: +p.age || '', g: p.g, city: p.city, job: p.job, bio: p.bio, tags: p.tags || [], photo: (p.photos || [])[0] || '', photos: p.photos || [], lang: 'ru', status: 'active', warnings: 0, banUntil: 0, banReason: '', premiumUntil: 0, regAt: it.at, seenAt: it.at, likes: 0, matches: 0, reports: 0, live: true };
        if (ex) Object.assign(ex, { ...rec, status: ex.status, warnings: ex.warnings, banUntil: ex.banUntil, premiumUntil: ex.premiumUntil, regAt: ex.regAt }); else db.users.unshift(rec);
        added.profile++;
      }
    }
    if (added.report + added.support + added.profile) save();
    return added;
  }
  /* автопроверка текста до ручной модерации: ссылки, контакты, слова из чёрного списка */
  function autoFlags(p) {
    const f = [], t = `${p.name || ''} ${p.bio || ''}`;
    if (/https?:|www\.|t\.me|\.ru\b|\.com\b/i.test(t)) f.push('Ссылка в описании');
    if (/@[a-z0-9_]{3,}|\+?\d[\d\s()-]{8,}/i.test(t)) f.push('Контакты в описании');
    const bl = (db ? db.settings.blacklist : '').split(/\n+/).map((x) => x.trim().toLowerCase()).filter(Boolean);
    const hit = bl.find((w) => t.toLowerCase().includes(w));
    if (hit) f.push(`Слово из чёрного списка: «${hit}»`);
    if (!(p.photos || []).length) f.push('Нет фото');
    return f;
  }
  let db = null;
  function load() { db = get(LS, null); if (!db || db.v !== 1) { db = seed(); save(); } }
  function save() { set(LS, db); }
  function audit(who, action, target) { db.audit.unshift({ at: Date.now(), who: who.name, role: who.role, action, target: String(target) }); db.audit = db.audit.slice(0, 500); }
  const userBy = (id) => db.users.find((u) => String(u.id) === String(id));
  const banText = (d) => (d === '24h' ? 'Бан на 24 часа' : d === '7d' ? 'Бан на 7 дней' : 'Бан навсегда');
  const banUntil = (d) => (d === '24h' ? Date.now() + DAY : d === '7d' ? Date.now() + 7 * DAY : Infinity);
  function banUser(id, d, reason) { const u = userBy(id); if (!u) return; u.status = 'banned'; u.banUntil = banUntil(d) === Infinity ? -1 : banUntil(d); u.banReason = reason || ''; }

  /* ---------- действия в демо-режиме ---------- */
  function demoAct(who, kind, id, action, x = {}) {
    const L = { reports: db.reports, tickets: db.tickets, queue: db.queue, users: db.users, payments: db.payments, broadcasts: db.broadcasts, staff: db.staff };
    const it = id != null && L[kind] ? L[kind].find((e) => String(e.id) === String(id)) : null;
    if (kind === 'reports' && it) {
      const t = it.target && it.target.id;
      if (action === 'dismiss') { it.decision = 'Жалоба отклонена'; }
      if (action === 'warn') { const u = userBy(t); if (u) u.warnings++; it.decision = 'Предупреждение'; }
      if (action === 'hide') { const u = userBy(t); if (u) u.status = 'hidden'; it.decision = 'Анкета скрыта'; }
      if (action === 'ban') { banUser(t, x.duration, it.reason); it.decision = banText(x.duration); }
      it.status = 'resolved'; it.by = who.name; it.doneAt = Date.now();
      audit(who, `Жалоба: ${it.decision}`, `${it.target.name || ''} · ${t || ''}`);
    }
    if (kind === 'queue' && it) {
      if (action === 'approve') { it.status = 'approved'; audit(who, 'Анкета одобрена', it.user.name); }
      if (action === 'reject') { it.status = 'rejected'; it.reason = x.reason || 'Нарушение правил'; audit(who, `Анкета отклонена: ${it.reason}`, it.user.name); }
      if (action === 'ban') { it.status = 'rejected'; it.reason = 'Бан'; banUser(it.user.id, x.duration || 'perm', 'Модерация анкеты'); audit(who, banText(x.duration || 'perm') + ' (модерация)', it.user.name); }
      it.by = who.name; it.doneAt = Date.now();
    }
    if (kind === 'tickets' && it) {
      if (action === 'reply') { it.msgs.push({ by: who.name, text: x.text, at: Date.now() }); it.status = 'answered'; audit(who, 'Ответ на обращение', it.id); }
      if (action === 'close') { it.status = 'closed'; audit(who, 'Обращение закрыто', it.id); }
      if (action === 'reopen') { it.status = 'open'; }
    }
    if (kind === 'users' && it) {
      if (action === 'warn') { it.warnings++; audit(who, 'Предупреждение' + (x.reason ? ': ' + x.reason : ''), it.name + ' · ' + it.id); }
      if (action === 'ban') { banUser(it.id, x.duration, x.reason); audit(who, banText(x.duration) + (x.reason ? ': ' + x.reason : ''), it.name + ' · ' + it.id); }
      if (action === 'unban') { it.status = 'active'; it.banUntil = 0; it.banReason = ''; audit(who, 'Разбан', it.name + ' · ' + it.id); }
      if (action === 'premium') { const d = +x.days || 30; it.premiumUntil = Math.max(Date.now(), it.premiumUntil || 0) + d * DAY; db.payments.unshift({ id: 'p' + Date.now().toString(36), at: Date.now(), user: { id: it.id, name: it.name, username: it.username }, product: `Premium · ${d} дней (выдан вручную)`, method: 'Вручную', amount: 0, status: 'paid' }); audit(who, `Выдан Premium на ${d} дней`, it.name + ' · ' + it.id); }
      if (action === 'delete') { db.users = db.users.filter((u) => u !== it); audit(who, 'Аккаунт удалён', it.name + ' · ' + it.id); }
    }
    if (kind === 'payments') {
      if (action === 'refund' && it) { it.status = 'refunded'; audit(who, `Возврат ${it.amount} ₽`, it.id + ' · ' + it.user.name); }
      if (action === 'credit') {
        const u = userBy(x.userId); if (!u) throw new Error('Пользователь с таким ID не найден');
        const what = x.what === 'super' ? `Суперлайки · ${x.qty} (вручную)` : `Premium · ${x.qty} дней (вручную)`;
        if (x.what !== 'super') u.premiumUntil = Math.max(Date.now(), u.premiumUntil || 0) + (+x.qty) * DAY;
        db.payments.unshift({ id: 'p' + Date.now().toString(36), at: Date.now(), user: { id: u.id, name: u.name, username: u.username }, product: what, method: 'Вручную', amount: 0, status: 'paid', note: x.note || '' });
        audit(who, 'Ручное начисление: ' + what, u.name + ' · ' + u.id);
      }
    }
    if (kind === 'broadcasts') {
      if (action === 'create') {
        const total = segmentSize(x.segment), now = Date.now(), later = x.when && x.when > now + M;
        const b = { id: 'b' + now.toString(36), at: now, by: who.name, text: x.text, segment: x.segment, when: later ? x.when : now, status: later ? 'scheduled' : 'sent', report: later ? null : fakeReport(total) };
        db.broadcasts.unshift(b); audit(who, later ? 'Рассылка запланирована' : 'Рассылка отправлена', b.id);
      }
      if (action === 'cancel' && it) { it.status = 'cancelled'; audit(who, 'Рассылка отменена', it.id); }
    }
    if (kind === 'settings' && action === 'save') {
      const old = db.settings, ch = [];
      const walk = (a, b, p) => { for (const k of Object.keys(b)) { if (typeof b[k] === 'object' && b[k]) walk(a[k] || {}, b[k], p + k + '.'); else if (a[k] !== b[k]) ch.push(p + k); } };
      walk(old, x, '');
      db.settings = x; audit(who, 'Настройки: ' + (ch.join(', ') || 'без изменений'), 'Настройки');
    }
    if (kind === 'staff') {
      if (action === 'add') { const s = { id: 's' + Date.now().toString(36), name: x.name, username: (x.username || '').replace(/^@/, ''), role: x.role, at: Date.now() }; db.staff.push(s); audit(who, `Добавлен: ${x.role === 'admin' ? 'администратор' : 'модератор'}`, s.name); }
      if (action === 'role' && it) { it.role = x.role; audit(who, `Роль → ${x.role === 'admin' ? 'администратор' : 'модератор'}`, it.name); }
      if (action === 'remove' && it) { db.staff = db.staff.filter((s) => s !== it); audit(who, 'Доступ отозван', it.name); }
    }
    save();
    return { ok: true };
  }
  /* размер сегмента рассылки — по базе пользователей (в демо масштабирован до «реального» числа) */
  function segmentSize(s = {}) {
    const k = db.stats.mau / Math.max(1, db.users.length);
    const now = Date.now();
    const n = db.users.filter((u) => u.status !== 'banned' && (s.gender === 'all' || !s.gender || u.g === s.gender) && (!s.city || u.city === s.city) && (!s.plan || s.plan === 'all' || (s.plan === 'premium') === (u.premiumUntil > now)) && (!s.activity || s.activity === 'all' || now - u.seenAt < (s.activity === '1d' ? DAY : s.activity === '7d' ? 7 * DAY : 30 * DAY))).length;
    return Math.round(n * k);
  }
  function fakeReport(total) { const blocked = Math.round(total * 0.025), failed = Math.round(total * 0.008); return { total, delivered: total - blocked - failed, failed, blocked }; }

  /* ---------- сервер ---------- */
  let key = sessionStorage.getItem('om:admin:key') || '';
  async function api(path, body) {
    const r = await fetch(API + path, { method: body ? 'POST' : 'GET', headers: { Authorization: 'Bearer ' + key, ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || 'Ошибка сервера ' + r.status);
    return j;
  }

  return {
    server: !!API,
    async login(k, demoRole) {
      if (!API) { load(); const s = demoRole === 'moderator' ? db.staff.find((x) => x.role === 'moderator') : db.staff.find((x) => x.role === 'admin'); return { name: s.name, role: s.role, demo: true }; }
      key = k.trim();
      const me = await api('/admin/me');
      sessionStorage.setItem('om:admin:key', key);
      return me;
    },
    logout() { key = ''; sessionStorage.removeItem('om:admin:key'); },
    hasKey: () => !!key,
    /* все данные разом: админка небольшая, так проще и быстрее */
    async all() {
      if (!API) { load(); const added = mergeOutbox(); return { ...db, added }; }
      return api('/admin/all');
    },
    async act(who, kind, id, action, payload) {
      if (!API) { load(); return demoAct(who, kind, id, action, payload); }
      return api('/admin/act', { kind, id, action, payload });
    },
    segmentSize(s) { if (!API) { load(); return segmentSize(s); } return null; },
    resetDemo() { localStorage.removeItem(LS); load(); },
  };
})();
