/* One More — админка и модерация.
   Разделы — по ТЗ (2.9): дашборд, модерация анкет, жалобы, пользователи, платежи, рассылки, настройки, роли и журнал действий;
   плюс обращения в поддержку. Права: модератор — анкеты, жалобы, обращения, предупреждения и бан/разбан;
   администратор — всё это и статистика, рассылки, тарифы, настройки, роли. */
'use strict';
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const ic = (n, c = '') => `<svg class="i ${c}" aria-hidden="true"><use href="#i-${n}"/></svg>`;
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = (n) => Number(n || 0).toLocaleString('ru-RU');
  const rub = (n) => num(n) + ' ₽';
  const DAY = 864e5;
  const dt = (t) => new Date(t).toLocaleString('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  const day = (t) => new Date(t).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' });
  function rel(t) { const d = Date.now() - t; if (d < 6e4) return 'только что'; if (d < 36e5) return Math.floor(d / 6e4) + ' мин назад'; if (d < DAY) return Math.floor(d / 36e5) + ' ч назад'; if (d < 2 * DAY) return 'вчера'; return day(t); }
  const NAME = typeof APP_NAME === 'string' ? APP_NAME : 'One More';
  $$('[data-app-name]').forEach((e) => (e.textContent = NAME));
  document.title = NAME + ' — модерация';

  let ME = null, DB = null, view = '', seg = {}, q = '', openItem = null;
  const isAdmin = () => ME && ME.role === 'admin';
  const S = [
    { k: 'dashboard', icon: 'layout-dashboard', label: 'Дашборд', admin: true },
    { k: 'moderation', icon: 'shield-check', label: 'Модерация анкет', cnt: () => DB.queue.filter((x) => x.status === 'new').length },
    { k: 'reports', icon: 'flag', label: 'Жалобы', cnt: () => DB.reports.filter((x) => x.status === 'new').length },
    { k: 'tickets', icon: 'life-buoy', label: 'Обращения', cnt: () => DB.tickets.filter((x) => x.status === 'open').length },
    { k: 'users', icon: 'users', label: 'Пользователи' },
    '-',
    { k: 'payments', icon: 'credit-card', label: 'Платежи', admin: true },
    { k: 'broadcasts', icon: 'megaphone', label: 'Рассылки', admin: true },
    { k: 'settings', icon: 'settings', label: 'Настройки', admin: true },
    { k: 'roles', icon: 'user-cog', label: 'Роли и журнал', admin: true },
  ];
  const allowed = (k) => { const s = S.find((x) => x.k === k); return !!s && (!s.admin || isAdmin()); };

  /* ---------- общие элементы ---------- */
  let tt;
  function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), 2800); }
  const av = (src, name, cls = '') => (src ? `<img class="av ${cls}" src="${esc(src)}" alt="">` : `<span class="av ${cls}" aria-hidden="true">${esc((name || '?').trim()[0] || '?')}</span>`);
  const userCell = (u) => `<span class="who">${av(u.photo, u.name)}<span class="grow"><b class="ell">${esc(u.name || 'Без имени')}</b><small class="ell">${u.username ? '@' + esc(u.username) : 'ID ' + esc(u.id)}</small></span></span>`;
  const userOf = (id) => DB.users.find((u) => String(u.id) === String(id));
  const empty = (icon, text) => `<div class="empty">${ic(icon)}<p>${text}</p></div>`;
  const segHTML = (key, opts) => `<div class="seg" role="tablist" data-seg="${key}">${opts.map(([v, l]) => `<button type="button" role="tab" aria-selected="${seg[key] === v}" class="${seg[key] === v ? 'on' : ''}" data-v="${v}">${l}</button>`).join('')}</div>`;
  const statusPill = {
    report: (s) => (s === 'new' ? '<span class="pill new">Новая</span>' : '<span class="pill ok">' + ic('check') + 'Решена</span>'),
    ticket: (s) => (s === 'open' ? '<span class="pill new">Ждёт ответа</span>' : s === 'answered' ? '<span class="pill info">Есть ответ</span>' : '<span class="pill">Закрыто</span>'),
    queue: (s) => (s === 'new' ? '<span class="pill new">На проверке</span>' : s === 'approved' ? '<span class="pill ok">' + ic('check') + 'Одобрена</span>' : '<span class="pill bad">Отклонена</span>'),
    user: (u) => (u.status === 'banned' ? `<span class="pill bad">${ic('ban')}${u.banUntil === -1 ? 'Бан навсегда' : 'Бан до ' + day(u.banUntil)}</span>` : u.status === 'hidden' ? `<span class="pill warn">${ic('eye-off')}Скрыта</span>` : '<span class="pill ok">Активен</span>'),
  };

  /* окно: возвращает данные формы или null */
  function modal(title, body, okLabel = 'Готово', o = {}) {
    return new Promise((res) => {
      const m = $('#modal'), f = $('#mForm');
      $('#mTitle').textContent = title;
      $('#mBody').innerHTML = body;
      $('#mFoot').innerHTML = `<button class="btn" type="button" data-x>Отмена</button><button class="btn ${o.danger ? 'bad' : 'pri'}" type="submit">${esc(okLabel)}</button>`;
      m.hidden = false;
      const first = $('input,select,textarea', f) || $('[type=submit]', f);
      setTimeout(() => first && first.focus(), 30);
      const done = (v) => { m.hidden = true; f.onsubmit = null; m.onclick = null; document.removeEventListener('keydown', key); res(v); };
      const key = (e) => { if (e.key === 'Escape') done(null); };
      document.addEventListener('keydown', key);
      m.onclick = (e) => { if (e.target === m || e.target.closest('[data-x]')) done(null); };
      f.onsubmit = (e) => { e.preventDefault(); const d = Object.fromEntries(new FormData(f).entries()); if (o.check) { const err = o.check(d); if (err) { toast(err); return; } } done(d); };
    });
  }
  const confirmBox = (title, text, ok, danger = true) => modal(title, `<p class="muted">${text}</p>`, ok, { danger });
  const banBody = (reason = '') => `<label class="fld"><span>Срок</span><select class="sel" name="duration"><option value="24h">24 часа</option><option value="7d">7 дней</option><option value="perm">Навсегда (по Telegram ID)</option></select></label><label class="fld"><span>Причина</span><input class="in" name="reason" maxlength="200" value="${esc(reason)}" placeholder="Например: мошенничество"></label>`;

  /* ---------- боковая панель с деталями ---------- */
  function drawer(title, body, foot, item) {
    openItem = item || null;
    $('#dTitle').textContent = title;
    $('#dBody').innerHTML = body;
    $('#dFoot').innerHTML = foot || '';
    const d = $('#drawer');
    d.classList.remove('out');
    d.hidden = false;
    $('#scrim').hidden = false;
    setTimeout(() => $('#dClose').focus(), 30);
  }
  function closeDrawer() {
    const d = $('#drawer');
    if (d.hidden) return;
    openItem = null;
    d.classList.add('out');
    $('#scrim').hidden = true;
    setTimeout(() => { if (d.classList.contains('out')) d.hidden = true; }, 240);
  }
  $('#dClose').onclick = closeDrawer;
  $('#scrim').onclick = closeDrawer;
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && $('#modal').hidden) { closeDrawer(); $('#side').classList.remove('open'); } });

  /* действие → перечитать данные → перерисовать */
  async function act(kind, id, action, payload, msg) {
    try {
      const r = await ADB.act(ME, kind, id, action, payload);
      await reload(true);
      if (msg) toast(msg);
      return r;
    } catch (e) { toast(e.message || 'Не получилось'); return null; }
  }

  /* ---------- разделы ---------- */
  const R = {};
  R.dashboard = () => {
    const s = DB.stats, d = s.dau, dau = d[d.length - 1], prev = d[d.length - 2], regs7 = s.regs.slice(-7).reduce((a, b) => a + b, 0), delta = ((dau - prev) / prev) * 100;
    const k = (l, v, sub, cls = '') => `<div class="kpi"><span>${l}</span><b>${v}</b>${sub ? `<small class="${cls}">${sub}</small>` : ''}</div>`;
    return `<div class="kpis">
${k('DAU — активны сегодня', num(dau), `${delta >= 0 ? '▲' : '▼'} ${Math.abs(delta).toFixed(1)}% ко вчера`, delta >= 0 ? 'up' : 'down')}${k('MAU — за 30 дней', num(s.mau), `DAU/MAU ${((dau / s.mau) * 100).toFixed(1)}%`)}
${k('Регистрации за 7 дней', num(regs7), `завершают регистрацию ${s.activation}%`)}${k('Матчи сегодня', num(s.matchesToday), `${((s.matchesToday / dau) * 100).toFixed(1)}% от активных`)}
${k('Конверсия в оплату', s.conversion + '%', 'платящие / активные за 30 дней')}${k('Выручка за 30 дней', rub(s.revenue30), `${DB.payments.filter((p) => p.status === 'paid' && Date.now() - p.at < 30 * DAY && p.amount).length} оплат`)}
${k('ARPU', s.arpu.toLocaleString('ru-RU') + ' ₽', 'выручка / MAU')}${k('Жалобы ждут решения', num(DB.reports.filter((x) => x.status === 'new').length), `обращений без ответа: ${DB.tickets.filter((x) => x.status === 'open').length}`)}</div>
<div class="charts"><div class="card"><h3>Активные пользователи по дням <small>DAU, 30 дней</small></h3><div class="chart" id="chDau"></div>${tableAlt(s.dau, 'Активных')}</div>
<div class="card"><h3>Регистрации по дням <small>30 дней</small></h3><div class="chart" id="chReg"></div>${tableAlt(s.regs, 'Регистраций')}</div></div>
<div class="card"><h3>Удержание <small>доля вернувшихся после регистрации</small></h3><div class="ret">${[['D1', s.retention.d1, 'через день'], ['D7', s.retention.d7, 'через неделю'], ['D30', s.retention.d30, 'через месяц']].map(([a, b, c]) => `<div><span>${a}</span><b>${b}%</b><small>${c}</small></div>`).join('')}</div></div>`;
  };
  const days = (n) => Array.from({ length: n }, (_, i) => Date.now() - (n - 1 - i) * DAY);
  const tableAlt = (arr, label) => `<details class="tbl-alt"><summary>Данные таблицей</summary><table class="tbl"><thead><tr><th>День</th><th class="num">${label}</th></tr></thead><tbody>${arr.map((v, i) => `<tr><td>${day(days(arr.length)[i])}</td><td class="num">${num(v)}</td></tr>`).join('')}</tbody></table></details>`;
  /* графики: тонкие линии, скруглённые столбцы от нуля, приглушённая сетка, подсказка по наведению */
  function chart(el, data, kind, label) {
    if (!el) return;
    if (!data || data.length < 2) { el.innerHTML = empty('layout-dashboard', 'Пока нет данных'); return; }
    const W = el.clientWidth || 600, Hh = el.clientHeight || 220, pl = 40, pr = 10, pt = 12, pb = 24;
    const max = Math.max(4, ...data) * 1.1, mag = Math.pow(10, Math.floor(Math.log10(max))), step = Math.max(1, (max / mag > 5 ? mag : mag / 2));
    const top = Math.ceil(max / step) * step, iw = W - pl - pr, ih = Hh - pt - pb, n = data.length;
    const x = (i) => pl + (kind === 'bar' ? (i + 0.5) * (iw / n) : (i / (n - 1)) * iw), y = (v) => pt + ih - (v / top) * ih;
    const D = days(n);
    let g = '';
    for (let v = 0; v <= top + 1e-6; v += step) g += `<line class="gl" x1="${pl}" x2="${W - pr}" y1="${y(v)}" y2="${y(v)}"/><text class="ax" x="${pl - 8}" y="${y(v) + 4}" text-anchor="end">${num(v)}</text>`;
    [0, Math.floor(n / 2), n - 1].forEach((i) => (g += `<text class="ax" x="${x(i)}" y="${Hh - 6}" text-anchor="${i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle'}">${day(D[i])}</text>`));
    let m = '';
    if (kind === 'bar') {
      const bw = Math.max(3, iw / n - 4);
      data.forEach((v, i) => { const h = Math.max(1, ih - (y(v) - pt)), r = Math.min(4, bw / 2); m += `<path class="bx" data-i="${i}" d="M${x(i) - bw / 2},${pt + ih} V${y(v) + r} Q${x(i) - bw / 2},${y(v)} ${x(i) - bw / 2 + r},${y(v)} H${x(i) + bw / 2 - r} Q${x(i) + bw / 2},${y(v)} ${x(i) + bw / 2},${y(v) + r} V${pt + ih} Z"/>`; });
    } else {
      const pts = data.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
      m = `<polygon class="ar" points="${pl},${pt + ih} ${pts} ${W - pr},${pt + ih}"/><polyline class="ln" points="${pts}"/><line class="xh" y1="${pt}" y2="${pt + ih}" x1="-9" x2="-9"/><circle class="dot" r="4.5" cx="-9" cy="-9"/>`;
    }
    el.innerHTML = `<svg viewBox="0 0 ${W} ${Hh}" role="img" aria-label="${esc(label)}">${g}${m}<rect x="${pl}" y="${pt}" width="${iw}" height="${ih}" fill="transparent" class="hit"/></svg><div class="tip" hidden></div>`;
    const svg = $('svg', el), tip = $('.tip', el);
    const show = (cx) => {
      const r = svg.getBoundingClientRect(), px = ((cx - r.left) / r.width) * W;
      const i = Math.max(0, Math.min(n - 1, kind === 'bar' ? Math.floor((px - pl) / (iw / n)) : Math.round(((px - pl) / iw) * (n - 1))));
      tip.hidden = false;
      svg.classList.add('on');
      tip.innerHTML = `<b>${num(data[i])}</b>${day(D[i])}`;
      tip.style.left = (x(i) / W) * 100 + '%';
      tip.style.top = (y(data[i]) / Hh) * 100 + '%';
      if (kind === 'bar') $$('.bx', svg).forEach((b) => b.classList.toggle('dim', +b.dataset.i !== i));
      else { $('.xh', svg).setAttribute('x1', x(i)); $('.xh', svg).setAttribute('x2', x(i)); const c = $('.dot', svg); c.setAttribute('cx', x(i)); c.setAttribute('cy', y(data[i])); }
    };
    const hide = () => { tip.hidden = true; svg.classList.remove('on'); $$('.bx', svg).forEach((b) => b.classList.remove('dim')); const c = $('.dot', svg); if (c) c.setAttribute('cx', -9); const h = $('.xh', svg); if (h) { h.setAttribute('x1', -9); h.setAttribute('x2', -9); } };
    svg.addEventListener('pointermove', (e) => show(e.clientX));
    svg.addEventListener('pointerleave', hide);
  }

  R.moderation = () => {
    seg.mod = seg.mod || 'new';
    const L = DB.queue.filter((x) => (seg.mod === 'new' ? x.status === 'new' : x.status !== 'new'));
    return `<div class="bar">${segHTML('mod', [['new', `Ждут проверки · ${DB.queue.filter((x) => x.status === 'new').length}`], ['done', 'Проверенные']])}<span class="grow"></span><span class="t2">Новые и изменённые анкеты после автопроверки текста</span></div>
${L.length ? `<div class="qgrid">${L.map((x) => `<button class="qc" type="button" data-open="queue:${esc(x.id)}"><div class="ph">${(x.profile.photos || []).slice(0, 3).map((s) => `<img src="${esc(s)}" alt="" loading="lazy">`).join('') || '<span class="muted">Нет фото</span>'}</div>
<div class="bar"><b>${esc(x.profile.name)}, ${esc(x.profile.age)}</b><span class="grow"></span>${seg.mod === 'new' ? `<span class="pill info">${esc(x.change)}</span>` : statusPill.queue(x.status)}</div>
<span class="t2">${esc(x.profile.city || '')} · ${rel(x.at)}${x.live ? ' · с этого устройства' : ''}</span>${x.flags && x.flags.length ? `<div class="flags">${x.flags.map((f) => `<span class="pill warn">${ic('triangle-alert')}${esc(f)}</span>`).join('')}</div>` : ''}<p>${esc(x.profile.bio || 'Без описания')}</p></button>`).join('')}</div>` : `<div class="card">${empty('shield-check', seg.mod === 'new' ? 'Очередь пуста — все анкеты проверены' : 'Пока ничего не проверено')}</div>`}`;
  };
  function openQueue(x) {
    const p = x.profile;
    drawer(`${p.name}, ${p.age}`, `<div class="gal">${(p.photos || []).map((s) => `<img src="${esc(s)}" alt="">`).join('')}</div>
${x.flags && x.flags.length ? `<div class="flags">${x.flags.map((f) => `<span class="pill warn">${ic('triangle-alert')}${esc(f)}</span>`).join('')}</div>` : '<span class="pill ok">' + ic('check') + 'Автопроверка без замечаний</span>'}
<div class="box"><h4>Анкета</h4><div class="kv"><span>Что изменилось</span><b>${esc(x.change)}</b><span>Пользователь</span><span>${esc(x.user.name)}${x.user.username ? ' · @' + esc(x.user.username) : ''} · ID ${esc(x.user.id)}</span><span>Пол</span><span>${p.g === 'f' ? 'женский' : p.g === 'm' ? 'мужской' : '—'}</span><span>Город</span><span>${esc(p.city || '—')}</span><span>Работа</span><span>${esc(p.job || '—')}</span><span>Отправлена</span><span>${dt(x.at)}</span></div></div>
<div class="box"><h4>Описание</h4><p>${esc(p.bio || 'Без описания')}</p></div>${(p.tags || []).length ? `<div class="box"><h4>Интересы</h4><div class="chips">${p.tags.map((t) => `<span class="chip">${esc(t)}</span>`).join('')}</div></div>` : ''}
${x.status !== 'new' ? `<div class="box"><h4>Решение</h4><p>${statusPill.queue(x.status)} ${x.reason ? esc(x.reason) + ' · ' : ''}${esc(x.by || '')}</p></div>` : ''}`,
    x.status === 'new' ? `<button class="btn ok" type="button" data-a="approve">${ic('check')}Одобрить</button><button class="btn warn" type="button" data-a="reject">Отклонить…</button><button class="btn bad" type="button" data-a="ban">${ic('ban')}Забанить…</button>` : '', { kind: 'queue', id: x.id });
    $('#dFoot').onclick = async (e) => {
      const a = e.target.closest('[data-a]');
      if (!a) return;
      if (a.dataset.a === 'approve') { await act('queue', x.id, 'approve', {}, 'Анкета одобрена'); closeDrawer(); }
      if (a.dataset.a === 'reject') {
        const d = await modal('Отклонить анкету', `<label class="fld"><span>Причина — её увидит пользователь</span><select class="sel" name="reason">${['Нет лица на фото', 'Чужие или сгенерированные фото', 'Ссылки или контакты в описании', 'Нецензурная лексика', 'Реклама или спам', 'Похоже на несовершеннолетнего', 'Другое'].map((r) => `<option>${r}</option>`).join('')}</select></label><label class="fld"><span>Комментарий (необязательно)</span><input class="in" name="note" maxlength="200"></label>`, 'Отклонить', { danger: true });
        if (d) { await act('queue', x.id, 'reject', { reason: d.reason + (d.note ? ': ' + d.note : '') }, 'Анкета отклонена'); closeDrawer(); }
      }
      if (a.dataset.a === 'ban') { const d = await modal('Забанить пользователя', banBody('Модерация анкеты'), 'Забанить', { danger: true }); if (d) { await act('queue', x.id, 'ban', d, 'Пользователь забанен'); closeDrawer(); } }
    };
  }

  R.reports = () => {
    seg.rep = seg.rep || 'new';
    const L = DB.reports.filter((x) => seg.rep === 'all' || (seg.rep === 'new' ? x.status === 'new' : x.status !== 'new'));
    return `<div class="bar">${segHTML('rep', [['new', `Новые · ${DB.reports.filter((x) => x.status === 'new').length}`], ['done', 'Решённые'], ['all', 'Все']])}</div>
<div class="card">${L.length ? `<div class="tw"><table class="tbl"><thead><tr><th>На кого</th><th>Причина</th><th>Автор жалобы</th><th>Где</th><th>Когда</th><th>Статус</th></tr></thead><tbody>${L.map((x) => `<tr class="click" data-open="reports:${esc(x.id)}" tabindex="0"><td>${userCell(x.target)}</td><td>${esc(x.reason)}${(userOf(x.target.id) || {}).reports > 1 ? ` <span class="pill warn">${userOf(x.target.id).reports} жалоб</span>` : ''}</td><td>${esc(x.from.name)}${x.live ? ' <span class="pill info">с устройства</span>' : ''}</td><td>${x.source === 'chat' ? 'Чат' : 'Лента'}</td><td class="t2">${rel(x.at)}</td><td>${statusPill.report(x.status)}${x.decision ? `<div class="t2">${esc(x.decision)}</div>` : ''}</td></tr>`).join('')}</tbody></table></div>` : empty('flag', seg.rep === 'new' ? 'Новых жалоб нет' : 'Здесь пусто')}</div>`;
  };
  const SUS = /деньг|переве|перевод|карт|инвест|крипт|казино|заработ|скинь|инст|@[a-z0-9_]{3,}|t\.me|ссылк|страшн|дур/i;
  function openReport(x) {
    const t = x.target || {}, u = userOf(t.id) || {}, others = DB.reports.filter((r) => r !== x && String(r.target.id) === String(t.id));
    const hist = [...others.map((r) => ({ at: r.at, t: `Жалоба: ${r.reason}${r.decision ? ' → ' + r.decision : ''}` })), ...(u.warnings ? [{ at: u.regAt, t: `Предупреждений: ${u.warnings}` }] : []), ...(u.status === 'banned' ? [{ at: Date.now(), t: 'Сейчас в бане' }] : []), ...DB.audit.filter((a) => String(a.target).includes(String(t.id))).map((a) => ({ at: a.at, t: `${a.action} — ${a.who}` }))].sort((a, b) => b.at - a.at);
    drawer(`Жалоба: ${x.reason}`, `<div class="box"><h4>Анкета, на которую пожаловались</h4><div class="prof">${av(t.photo, t.name, 'lg')}<div class="grow"><b>${esc(t.name || '—')}${t.age ? ', ' + esc(t.age) : ''}</b><span class="t2">${esc(t.city || '')}${u.username ? ' · @' + esc(u.username) : ''} · ID ${esc(t.id)}</span><div style="margin-top:6px">${u.id ? statusPill.user(u) : ''}</div></div></div>${t.bio ? `<p style="margin-top:10px">${esc(t.bio)}</p>` : ''}</div>
<div class="box"><h4>Автор жалобы</h4><div class="kv"><span>Кто</span><span>${esc(x.from.name)}${x.from.username ? ' · @' + esc(x.from.username) : ''} · ID ${esc(x.from.id)}</span><span>Где</span><span>${x.source === 'chat' ? 'Из чата' : 'Из ленты'}</span><span>Когда</span><span>${dt(x.at)}</span></div></div>
${(x.chat || []).length ? `<div class="box"><h4>Переписка — последние сообщения</h4><div class="thread">${x.chat.map((m) => `<div class="msg ${m.from === 'author' ? 'mine' : ''} ${m.from !== 'author' && SUS.test(m.text) ? 'hit' : ''}">${esc(m.text)}<small>${m.from === 'author' ? esc(x.from.name) : esc(t.name)} · ${dt(m.at)}</small></div>`).join('')}</div></div>` : ''}
<div class="box"><h4>История пользователя</h4>${hist.length ? `<div class="hist">${hist.map((h) => `<div><time>${day(h.at)}</time><span>${esc(h.t)}</span></div>`).join('')}</div>` : '<p class="muted">Других жалоб и санкций нет</p>'}</div>
${x.status !== 'new' ? `<div class="box"><h4>Решение</h4><p>${esc(x.decision)} · ${esc(x.by || '')}${x.doneAt ? ' · ' + dt(x.doneAt) : ''}</p></div>` : ''}`,
    x.status === 'new' ? `<button class="btn" type="button" data-a="dismiss">Отклонить жалобу</button><button class="btn warn" type="button" data-a="warn">${ic('triangle-alert')}Предупредить</button><button class="btn warn" type="button" data-a="hide">${ic('eye-off')}Скрыть анкету</button><button class="btn bad" type="button" data-a="ban">${ic('ban')}Бан…</button>` : '', { kind: 'reports', id: x.id });
    $('#dFoot').onclick = async (e) => {
      const a = e.target.closest('[data-a]');
      if (!a) return;
      const k = a.dataset.a;
      if (k === 'ban') { const d = await modal('Бан пользователя', banBody(x.reason), 'Забанить', { danger: true }); if (!d) return; await act('reports', x.id, 'ban', d, 'Пользователь забанен'); closeDrawer(); return; }
      await act('reports', x.id, k, {}, { dismiss: 'Жалоба отклонена', warn: 'Предупреждение отправлено', hide: 'Анкета скрыта' }[k]);
      closeDrawer();
    };
  }

  R.tickets = () => {
    seg.tk = seg.tk || 'open';
    const L = DB.tickets.filter((x) => x.status === seg.tk);
    return `<div class="bar">${segHTML('tk', [['open', `Ждут ответа · ${DB.tickets.filter((x) => x.status === 'open').length}`], ['answered', 'С ответом'], ['closed', 'Закрытые']])}<span class="grow"></span><span class="t2">${ADB.server ? 'Ответ уходит пользователю в Telegram от имени бота' : 'Демо: ответ сохраняется здесь'}</span></div>
<div class="card">${L.length ? `<div class="tw"><table class="tbl"><thead><tr><th>Пользователь</th><th>Тема</th><th>Сообщение</th><th>Когда</th><th>Статус</th></tr></thead><tbody>${L.map((x) => `<tr class="click" data-open="tickets:${esc(x.id)}" tabindex="0"><td>${userCell({ ...x.from, photo: (userOf(x.from.id) || {}).photo })}</td><td><span class="pill">${esc(x.topic)}</span>${x.live ? ' <span class="pill info">с устройства</span>' : ''}</td><td style="max-width:360px"><span class="ell" style="display:block">${esc(x.msgs[x.msgs.length - 1].text)}</span></td><td class="t2">${rel(x.msgs[x.msgs.length - 1].at)}</td><td>${statusPill.ticket(x.status)}</td></tr>`).join('')}</tbody></table></div>` : empty('life-buoy', 'Обращений нет')}</div>`;
  };
  function openTicket(x) {
    drawer(`${x.topic} · ${x.from.name}`, `<div class="box"><div class="kv"><span>Пользователь</span><span>${esc(x.from.name)}${x.from.username ? ' · @' + esc(x.from.username) : ''} · ID ${esc(x.from.id)}</span><span>Создано</span><span>${dt(x.at)}</span><span>Статус</span><span>${statusPill.ticket(x.status)}</span></div></div>
<div class="box"><h4>Переписка</h4><div class="thread">${x.msgs.map((m) => `<div class="msg ${m.by === 'user' ? '' : 'mine'}">${esc(m.text)}<small>${m.by === 'user' ? esc(x.from.name) : esc(m.by) + ' · поддержка'} · ${dt(m.at)}</small></div>`).join('')}</div></div>
${x.status !== 'closed' ? `<label class="fld"><span>Ответ</span><textarea class="ta" id="tkReply" maxlength="2000" placeholder="Здравствуйте! …"></textarea></label>` : ''}`,
    x.status !== 'closed' ? `<button class="btn pri" type="button" data-a="reply">${ic('send')}Ответить</button><button class="btn" type="button" data-a="close">Закрыть обращение</button>${userOf(x.from.id) ? '<button class="btn" type="button" data-a="user">Открыть пользователя</button>' : ''}` : '<button class="btn" type="button" data-a="reopen">Открыть снова</button>', { kind: 'tickets', id: x.id });
    $('#dFoot').onclick = async (e) => {
      const a = e.target.closest('[data-a]');
      if (!a) return;
      const k = a.dataset.a;
      if (k === 'user') { openUser(userOf(x.from.id)); return; }
      if (k === 'reply') { const t = $('#tkReply').value.trim(); if (t.length < 2) { toast('Напишите ответ'); $('#tkReply').focus(); return; } const r = await act('tickets', x.id, 'reply', { text: t }, ADB.server ? 'Ответ отправлен в Telegram' : 'Ответ сохранён'); if (r && r.delivered === false) toast('Ответ сохранён, но бот не смог его доставить: пользователь не запускал бота'); refreshDrawer(); return; }
      await act('tickets', x.id, k, {}, k === 'close' ? 'Обращение закрыто' : 'Обращение открыто');
      refreshDrawer();
    };
  }

  R.users = () => {
    seg.us = seg.us || 'all';
    const now = Date.now(), qq = q.trim().toLowerCase().replace(/^@/, '');
    const L = DB.users.filter((u) => (seg.us === 'all' || (seg.us === 'premium' && u.premiumUntil > now) || (seg.us === 'banned' && u.status === 'banned') || (seg.us === 'hidden' && u.status === 'hidden')) && (!qq || String(u.id).includes(qq) || (u.username || '').toLowerCase().includes(qq) || (u.name || '').toLowerCase().includes(qq)));
    return `<div class="bar"><label class="search">${ic('search')}<input class="in" id="uq" type="search" placeholder="Поиск по ID, @username или имени" aria-label="Поиск пользователей" value="${esc(q)}" autocomplete="off"></label>${segHTML('us', [['all', 'Все'], ['premium', 'Premium'], ['banned', 'В бане'], ['hidden', 'Скрытые']])}</div>
<div class="card">${L.length ? `<div class="tw"><table class="tbl"><thead><tr><th>Пользователь</th><th>ID</th><th>Возраст, город</th><th>Статус</th><th>Premium</th><th class="num">Жалоб</th><th>Был в сети</th></tr></thead><tbody>${L.slice(0, 200).map((u) => `<tr class="click" data-open="users:${esc(u.id)}" tabindex="0"><td>${userCell(u)}</td><td class="t2">${esc(u.id)}</td><td>${esc(u.age)}, ${esc(u.city)}</td><td>${statusPill.user(u)}${u.warnings ? ` <span class="pill warn">${u.warnings} пред.</span>` : ''}</td><td>${u.premiumUntil > now ? `<span class="pill acc">${ic('crown')}до ${day(u.premiumUntil)}</span>` : '<span class="t2">Free</span>'}</td><td class="num">${u.reports || 0}</td><td class="t2">${rel(u.seenAt)}</td></tr>`).join('')}</tbody></table></div>` : empty('search', 'Никого не нашли')}</div>`;
  };
  function openUser(u) {
    if (!u) return;
    const now = Date.now(), reps = DB.reports.filter((r) => String(r.target.id) === String(u.id)), pays = DB.payments.filter((p) => String(p.user.id) === String(u.id));
    drawer(u.name, `<div class="prof">${av(u.photo, u.name, 'lg')}<div class="grow"><b>${esc(u.name)}, ${esc(u.age)}</b><span class="t2">${u.username ? '@' + esc(u.username) + ' · ' : ''}ID ${esc(u.id)}</span><div style="margin-top:6px">${statusPill.user(u)} ${u.premiumUntil > now ? `<span class="pill acc">${ic('crown')}Premium до ${day(u.premiumUntil)}</span>` : ''}</div></div></div>
${(u.photos || []).length > 1 ? `<div class="gal">${u.photos.map((s) => `<img src="${esc(s)}" alt="">`).join('')}</div>` : ''}
<div class="box"><h4>Анкета</h4><div class="kv"><span>Пол</span><span>${u.g === 'f' ? 'женский' : u.g === 'm' ? 'мужской' : '—'}</span><span>Город</span><span>${esc(u.city)}</span><span>Работа</span><span>${esc(u.job || '—')}</span><span>Язык</span><span>${u.lang === 'en' ? 'English' : 'Русский'}</span><span>Регистрация</span><span>${dt(u.regAt)}</span><span>Был в сети</span><span>${rel(u.seenAt)}</span><span>Лайков / пар</span><span>${num(u.likes)} / ${num(u.matches)}</span><span>Предупреждений</span><span>${u.warnings || 0}</span>${u.status === 'banned' ? `<span>Причина бана</span><span>${esc(u.banReason || '—')}</span>` : ''}</div>${u.bio ? `<p style="margin-top:10px">${esc(u.bio)}</p>` : ''}${(u.tags || []).length ? `<div class="chips" style="margin-top:10px">${u.tags.map((t) => `<span class="chip">${esc(t)}</span>`).join('')}</div>` : ''}</div>
<div class="box"><h4>Жалобы на пользователя · ${reps.length}</h4>${reps.length ? `<div class="hist">${reps.map((r) => `<div><time>${day(r.at)}</time><span>${esc(r.reason)}${r.decision ? ' → ' + esc(r.decision) : ''}</span></div>`).join('')}</div>` : '<p class="muted">Жалоб нет</p>'}</div>
${isAdmin() ? `<div class="box"><h4>Платежи · ${pays.length}</h4>${pays.length ? `<div class="hist">${pays.map((p) => `<div><time>${day(p.at)}</time><span>${esc(p.product)} · ${p.amount ? rub(p.amount) : 'бесплатно'}${p.status === 'refunded' ? ' · возврат' : ''}</span></div>`).join('')}</div>` : '<p class="muted">Платежей нет</p>'}</div>` : ''}`,
    `<button class="btn warn" type="button" data-a="warn">${ic('triangle-alert')}Предупредить</button>${u.status === 'banned' ? `<button class="btn ok" type="button" data-a="unban">Разбанить</button>` : `<button class="btn bad" type="button" data-a="ban">${ic('ban')}Бан…</button>`}${isAdmin() ? `<button class="btn" type="button" data-a="premium">${ic('crown')}Выдать Premium…</button><button class="btn bad" type="button" data-a="delete">${ic('trash-2')}Удалить</button>` : ''}`, { kind: 'users', id: u.id });
    $('#dFoot').onclick = async (e) => {
      const a = e.target.closest('[data-a]');
      if (!a) return;
      const k = a.dataset.a;
      if (k === 'warn') { const d = await modal('Предупреждение', `<p class="muted">Пользователь получит сообщение от бота с причиной.</p><label class="fld"><span>Причина</span><input class="in" name="reason" maxlength="200" required placeholder="Например: грубость в переписке"></label>`, 'Предупредить'); if (d) await act('users', u.id, 'warn', d, 'Предупреждение отправлено'); }
      if (k === 'ban') { const d = await modal('Бан пользователя', banBody(), 'Забанить', { danger: true }); if (d) await act('users', u.id, 'ban', d, 'Пользователь забанен'); }
      if (k === 'unban') { if (await confirmBox('Разбанить?', `${esc(u.name)} снова сможет пользоваться приложением.`, 'Разбанить', false)) await act('users', u.id, 'unban', {}, 'Пользователь разбанен'); }
      if (k === 'premium') { const d = await modal('Выдать Premium', `<label class="fld"><span>Срок</span><select class="sel" name="days"><option value="7">7 дней</option><option value="30" selected>30 дней</option><option value="90">90 дней</option><option value="365">365 дней</option></select></label>`, 'Выдать'); if (d) await act('users', u.id, 'premium', d, 'Premium выдан'); }
      if (k === 'delete') { if (await confirmBox('Удалить аккаунт?', `Анкета, фото, лайки и переписка ${esc(u.name)} будут удалены без возможности восстановления.`, 'Удалить навсегда')) { await act('users', u.id, 'delete', {}, 'Аккаунт удалён'); closeDrawer(); return; } }
      refreshDrawer();
    };
  }

  R.payments = () => {
    seg.pay = seg.pay || 'all';
    const now = Date.now(), L = DB.payments.filter((p) => seg.pay === 'all' || p.status === seg.pay);
    const rev = DB.payments.filter((p) => p.status === 'paid' && now - p.at < 30 * DAY).reduce((s, p) => s + p.amount, 0), refunds = DB.payments.filter((p) => p.status === 'refunded');
    return `<div class="kpis"><div class="kpi"><span>Выручка за 30 дней</span><b>${rub(rev)}</b></div><div class="kpi"><span>Транзакций</span><b>${num(DB.payments.length)}</b></div><div class="kpi"><span>Возвраты</span><b>${num(refunds.length)}</b><small>${rub(refunds.reduce((s, p) => s + p.amount, 0))}</small></div><div class="kpi"><span>Через Telegram Stars</span><b>${Math.round((DB.payments.filter((p) => p.method === 'Telegram Stars').length / Math.max(1, DB.payments.length)) * 100)}%</b></div></div>
<div class="bar">${segHTML('pay', [['all', 'Все'], ['paid', 'Оплачено'], ['refunded', 'Возвраты']])}<span class="grow"></span><button class="btn pri" type="button" id="credit">${ic('plus')}Ручное начисление</button></div>
<div class="card">${L.length ? `<div class="tw"><table class="tbl"><thead><tr><th>Дата</th><th>Пользователь</th><th>Что</th><th>Способ</th><th class="num">Сумма</th><th>Статус</th><th></th></tr></thead><tbody>${L.map((p) => `<tr><td class="t2">${dt(p.at)}</td><td>${esc(p.user.name)}<div class="t2">ID ${esc(p.user.id)}</div></td><td>${esc(p.product)}${p.note ? `<div class="t2">${esc(p.note)}</div>` : ''}</td><td>${esc(p.method)}</td><td class="num">${p.amount ? rub(p.amount) : '—'}</td><td>${p.status === 'refunded' ? '<span class="pill warn">Возврат</span>' : '<span class="pill ok">Оплачено</span>'}</td><td>${p.status === 'paid' && p.amount ? `<button class="btn sm" type="button" data-refund="${esc(p.id)}">${ic('undo-2')}Возврат</button>` : ''}</td></tr>`).join('')}</tbody></table></div>` : empty('credit-card', 'Платежей нет')}</div>`;
  };

  R.broadcasts = () => {
    const segTxt = (s) => [s.gender === 'f' ? 'женщины' : s.gender === 'm' ? 'мужчины' : 'все', s.city || 'все города', s.lang === 'en' ? 'English' : s.lang === 'ru' ? 'русский' : 'все языки', s.plan === 'premium' ? 'Premium' : s.plan === 'free' ? 'Free' : 'все тарифы', { '1d': 'активны за день', '7d': 'активны за неделю', '30d': 'активны за месяц' }[s.activity] || 'любая активность'].join(' · ');
    return `<form class="card form" id="bcForm" autocomplete="off"><h3>${ic('megaphone')}Новая рассылка</h3>
<label class="fld"><span>Текст сообщения</span><textarea class="ta" name="text" maxlength="1000" required placeholder="Что отправить пользователям"></textarea></label>
<div class="row3"><label class="fld"><span>Пол</span><select class="sel" name="gender"><option value="all">Все</option><option value="f">Женщины</option><option value="m">Мужчины</option></select></label>
<label class="fld"><span>Город</span><input class="in" name="city" list="bcCities" placeholder="Все города"></label>
<label class="fld"><span>Язык</span><select class="sel" name="lang"><option value="all">Все</option><option value="ru">Русский</option><option value="en">English</option></select></label>
<label class="fld"><span>Тариф</span><select class="sel" name="plan"><option value="all">Все</option><option value="free">Free</option><option value="premium">Premium</option></select></label>
<label class="fld"><span>Активность</span><select class="sel" name="activity"><option value="all">Любая</option><option value="1d">За последний день</option><option value="7d">За неделю</option><option value="30d">За месяц</option></select></label>
<label class="fld"><span>Когда</span><input class="in" type="datetime-local" name="when" aria-describedby="bcWhenNote"></label></div>
<datalist id="bcCities">${[...new Set(DB.users.map((u) => u.city))].sort().map((c) => `<option value="${esc(c)}">`).join('')}</datalist>
<div class="bar"><span class="t2" id="bcWhenNote">Пусто в «Когда» — отправить сразу.</span><span class="grow"></span><span class="pill info" id="bcSize"></span><button class="btn pri" type="submit">${ic('send')}<span id="bcGo">Отправить</span></button></div></form>
<div class="card"><h3>Рассылки</h3>${DB.broadcasts.length ? `<div class="tw"><table class="tbl"><thead><tr><th>Текст</th><th>Сегмент</th><th>Когда</th><th>Отчёт</th><th></th></tr></thead><tbody>${DB.broadcasts.map((b) => `<tr><td style="max-width:320px">${esc(b.text)}<div class="t2">${esc(b.by)}</div></td><td class="t2">${esc(segTxt(b.segment || {}))}</td><td class="t2">${dt(b.when)}</td><td>${b.status === 'sent' && b.report ? `<b>${num(b.report.delivered)}</b> из ${num(b.report.total)} <span class="t2">(${((b.report.delivered / Math.max(1, b.report.total)) * 100).toFixed(1)}%)</span><div class="t2">ошибок ${num(b.report.failed)} · заблокировали бота ${num(b.report.blocked)}</div>` : b.status === 'scheduled' ? `<span class="pill info">${ic('clock')}Запланирована</span>` : b.status === 'cancelled' ? '<span class="pill">Отменена</span>' : '<span class="pill">Отправляется…</span>'}</td><td>${b.status === 'scheduled' ? `<button class="btn sm" type="button" data-cancel="${esc(b.id)}">Отменить</button>` : ''}</td></tr>`).join('')}</tbody></table></div>` : empty('megaphone', 'Рассылок ещё не было')}</div>`;
  };
  function bindBroadcast() {
    const f = $('#bcForm');
    if (!f) return;
    const segOf = () => { const d = Object.fromEntries(new FormData(f).entries()); return { gender: d.gender, city: d.city.trim(), lang: d.lang, plan: d.plan, activity: d.activity }; };
    const upd = () => { const n = ADB.segmentSize(segOf()); $('#bcSize').textContent = n == null ? 'Получателей посчитает сервер' : `Получателей: ~${num(n)}`; $('#bcGo').textContent = f.when.value ? 'Запланировать' : 'Отправить'; };
    f.addEventListener('input', upd);
    upd();
    f.onsubmit = async (e) => {
      e.preventDefault();
      const d = Object.fromEntries(new FormData(f).entries()), when = d.when ? new Date(d.when).getTime() : 0;
      if (d.text.trim().length < 3) { toast('Напишите текст рассылки'); return; }
      if (when && when < Date.now()) { toast('Время уже прошло — выберите будущее'); return; }
      const n = ADB.segmentSize(segOf());
      if (!(await confirmBox(when ? 'Запланировать рассылку?' : 'Отправить рассылку?', `${n != null ? `Получателей: ~${num(n)}. ` : ''}${when ? 'Отправится ' + dt(when) + '.' : 'Сообщение уйдёт сразу.'}`, when ? 'Запланировать' : 'Отправить', false))) return;
      await act('broadcasts', null, 'create', { text: d.text.trim(), segment: segOf(), when }, when ? 'Рассылка запланирована' : 'Рассылка отправлена');
    };
  }

  R.settings = () => {
    const s = DB.settings, n = (name, v, label, min, max, suf = '') => `<label class="fld"><span>${label}</span><input class="in" type="number" name="${name}" value="${esc(v)}" min="${min}" max="${max}" required>${suf ? `<small class="t2">${suf}</small>` : ''}</label>`;
    return `<form class="card form" id="setForm" autocomplete="off">
<h4>Лимиты</h4><div class="row2">${n('freeLikes', s.freeLikes, 'Лайков в день у Free', 10, 200, 'Сброс в 00:00 по времени пользователя')}${n('autoHide', s.autoHide, 'Скрывать анкету после N жалоб', 1, 20, 'До решения модератора')}</div>
<h4>Цены Premium, ₽</h4><div class="row2">${n('p7', s.prices.p7, '7 дней', 1, 99999)}${n('p30', s.prices.p30, '30 дней', 1, 99999)}${n('p90', s.prices.p90, '90 дней', 1, 99999)}${n('p365', s.prices.p365, '365 дней', 1, 99999)}</div>
<h4>Суперлайки и буст, ₽</h4><div class="row2">${n('s5', s.superPacks.s5, 'Пакет 5 суперлайков', 1, 99999)}${n('s15', s.superPacks.s15, 'Пакет 15', 1, 99999)}${n('s30', s.superPacks.s30, 'Пакет 30', 1, 99999)}${n('boost', s.boost, 'Буст анкеты', 1, 99999)}</div>
<h4>Тексты</h4><label class="fld"><span>Приветствие</span><textarea class="ta" name="welcome" maxlength="1000">${esc(s.texts.welcome)}</textarea></label><label class="fld"><span>Правила</span><textarea class="ta" name="rules" maxlength="3000">${esc(s.texts.rules)}</textarea></label>
<h4>Реферальные бонусы</h4><div class="row2">${n('inviter', s.referral.inviter, 'Дней Premium пригласившему', 0, 365)}${n('invitee', s.referral.invitee, 'Дней Premium приглашённому', 0, 365)}</div>
<h4>Чёрный список слов</h4><label class="fld"><span>По одному слову или фразе в строке — анкеты с ними уходят на ручную проверку</span><textarea class="ta" name="blacklist" rows="6">${esc(s.blacklist)}</textarea></label>
<div class="savebar"><button class="btn" type="reset">Отменить изменения</button><button class="btn pri" type="submit">Сохранить</button></div></form>`;
  };
  function bindSettings() {
    const f = $('#setForm');
    if (!f) return;
    f.onsubmit = async (e) => {
      e.preventDefault();
      const d = Object.fromEntries(new FormData(f).entries()), N = (k) => Math.round(+d[k]);
      const x = { freeLikes: N('freeLikes'), autoHide: N('autoHide'), prices: { p7: N('p7'), p30: N('p30'), p90: N('p90'), p365: N('p365') }, superPacks: { s5: N('s5'), s15: N('s15'), s30: N('s30') }, boost: N('boost'), texts: { welcome: d.welcome.trim(), rules: d.rules.trim() }, referral: { inviter: N('inviter'), invitee: N('invitee') }, blacklist: d.blacklist.split('\n').map((w) => w.trim()).filter(Boolean).join('\n') };
      await act('settings', null, 'save', x, 'Настройки сохранены');
    };
  }

  R.roles = () => {
    seg.au = seg.au || 'all';
    const who = [...new Set(DB.audit.map((a) => a.who))];
    const A = DB.audit.filter((a) => seg.au === 'all' || a.who === seg.au);
    return `<div class="card"><h3>Сотрудники<span class="grow"></span><button class="btn sm pri" type="button" id="addStaff">${ic('plus')}Добавить</button></h3><div class="tw"><table class="tbl"><thead><tr><th>Имя</th><th>Telegram</th><th>Роль</th><th>С нами с</th><th></th></tr></thead><tbody>${DB.staff.map((s) => `<tr><td><b>${esc(s.name)}</b>${s.name === ME.name ? ' <span class="pill info">вы</span>' : ''}</td><td class="t2">${s.username ? '@' + esc(s.username) : '—'}</td><td><select class="sel" data-role="${esc(s.id)}" aria-label="Роль: ${esc(s.name)}" ${s.name === ME.name ? 'disabled' : ''}><option value="moderator" ${s.role === 'moderator' ? 'selected' : ''}>Модератор</option><option value="admin" ${s.role === 'admin' ? 'selected' : ''}>Администратор</option></select></td><td class="t2">${day(s.at)}</td><td>${s.name === ME.name ? '' : `<button class="btn sm bad" type="button" data-rm="${esc(s.id)}">Отозвать доступ</button>`}</td></tr>`).join('')}</tbody></table></div>
<p class="t2" style="margin-top:14px">Модератор: проверка анкет и жалоб, обращения, предупреждения, бан и разбан. Администратор: всё это, а также статистика, платежи, рассылки, настройки и роли.</p></div>
<div class="card"><h3>Журнал действий<span class="grow"></span>${segHTML('au', [['all', 'Все'], ...who.slice(0, 5).map((w) => [w, w])])}</h3>${A.length ? `<div class="tw"><table class="tbl"><thead><tr><th>Когда</th><th>Кто</th><th>Действие</th><th>Объект</th></tr></thead><tbody>${A.slice(0, 300).map((a) => `<tr><td class="t2">${dt(a.at)}</td><td>${esc(a.who)} <span class="t2">${a.role === 'admin' ? 'админ' : 'модератор'}</span></td><td>${esc(a.action)}</td><td class="t2">${esc(a.target)}</td></tr>`).join('')}</tbody></table></div>` : empty('clock', 'Действий пока нет')}</div>`;
  };

  /* ---------- навигация и отрисовка ---------- */
  function renderNav() {
    $('#nav').innerHTML = S.map((s) => (s === '-' ? (isAdmin() ? '<div class="nv-sep"></div>' : '') : allowed(s.k) ? `<button class="nv${view === s.k ? ' on' : ''}" type="button" data-go="${s.k}" ${view === s.k ? 'aria-current="page"' : ''}>${ic(s.icon)}<span>${s.label}</span>${s.cnt && s.cnt() ? `<span class="cnt">${s.cnt()}</span>` : ''}</button>` : '')).join('');
    $('#me').innerHTML = `<span class="av">${esc(ME.name[0])}</span><span class="grow"><b class="ell">${esc(ME.name)}</b><small>${ME.role === 'admin' ? 'Администратор' : 'Модератор'}</small></span><button class="ib" type="button" id="logout" aria-label="Выйти" title="Выйти">${ic('log-out')}</button>`;
    $('#logout').onclick = () => { ADB.logout(); sessionStorage.removeItem('om:admin:demo'); location.hash = ''; location.reload(); };
  }
  function render() {
    if (!allowed(view)) view = isAdmin() ? 'dashboard' : 'reports';
    renderNav();
    const s = S.find((x) => x.k === view);
    $('#title').textContent = s.label;
    $('#content').innerHTML = R[view]();
    if (view === 'dashboard') { chart($('#chDau'), DB.stats.dau, 'line', 'Активные пользователи по дням'); chart($('#chReg'), DB.stats.regs, 'bar', 'Регистрации по дням'); }
    if (view === 'broadcasts') bindBroadcast();
    if (view === 'settings') bindSettings();
    const uq = $('#uq');
    if (uq) { uq.oninput = () => { q = uq.value; const p = uq.selectionStart; render(); const n = $('#uq'); n.focus(); n.setSelectionRange(p, p); }; }
  }
  function go(k) { if (!allowed(k)) return; view = k; location.hash = '#/' + k; $('#side').classList.remove('open'); closeDrawer(); render(); $('#content').focus({ preventScroll: true }); window.scrollTo(0, 0); }
  function openBy(kind, id) {
    const L = { queue: DB.queue, reports: DB.reports, tickets: DB.tickets, users: DB.users }[kind];
    const x = L && L.find((e) => String(e.id) === String(id));
    if (!x) return;
    ({ queue: openQueue, reports: openReport, tickets: openTicket, users: openUser })[kind](x);
  }
  function refreshDrawer() { if (openItem) openBy(openItem.kind, openItem.id); }
  $('#nav').addEventListener('click', (e) => { const b = e.target.closest('[data-go]'); if (b) go(b.dataset.go); });
  $('#content').addEventListener('click', async (e) => {
    const sg = e.target.closest('[data-seg] [data-v]');
    if (sg) { seg[sg.closest('[data-seg]').dataset.seg] = sg.dataset.v; render(); return; }
    const o = e.target.closest('[data-open]');
    if (o) { const [k, id] = o.dataset.open.split(':'); openBy(k, id); return; }
    const rf = e.target.closest('[data-refund]');
    if (rf) { const p = DB.payments.find((x) => x.id === rf.dataset.refund); if (await confirmBox('Оформить возврат?', `${esc(p.product)} · ${rub(p.amount)} — пользователю ${esc(p.user.name)}.`, 'Вернуть деньги')) act('payments', p.id, 'refund', {}, 'Возврат оформлен'); return; }
    if (e.target.closest('#credit')) {
      const d = await modal('Ручное начисление', `<label class="fld"><span>ID пользователя</span><input class="in" name="userId" required inputmode="numeric" placeholder="Например: ${esc(DB.users[0] ? DB.users[0].id : '')}"></label><div class="row2"><label class="fld"><span>Что начислить</span><select class="sel" name="what"><option value="premium">Premium, дней</option><option value="super">Суперлайки, штук</option></select></label><label class="fld"><span>Сколько</span><input class="in" type="number" name="qty" value="30" min="1" max="365" required></label></div><label class="fld"><span>Комментарий</span><input class="in" name="note" maxlength="200" placeholder="Например: компенсация за сбой оплаты"></label>`, 'Начислить', { check: (x) => (!userOf(x.userId) && !ADB.server ? 'Пользователь с таким ID не найден' : '') });
      if (d) act('payments', null, 'credit', d, 'Начислено');
      return;
    }
    const cn = e.target.closest('[data-cancel]');
    if (cn) { if (await confirmBox('Отменить рассылку?', 'Сообщение не будет отправлено.', 'Отменить рассылку')) act('broadcasts', cn.dataset.cancel, 'cancel', {}, 'Рассылка отменена'); return; }
    if (e.target.closest('#addStaff')) {
      const d = await modal('Новый сотрудник', `<label class="fld"><span>Имя</span><input class="in" name="name" required maxlength="40"></label><label class="fld"><span>Telegram — @username или ID</span><input class="in" name="username" maxlength="40" placeholder="@username"></label><label class="fld"><span>Роль</span><select class="sel" name="role"><option value="moderator">Модератор</option><option value="admin">Администратор</option></select></label>`, 'Добавить');
      if (d) { const r = await act('staff', null, 'add', d, 'Сотрудник добавлен'); if (r && r.key) modal('Ключ доступа', `<p class="muted">Передайте ключ сотруднику лично. Больше он не покажется.</p><input class="in" readonly value="${esc(r.key)}" onclick="this.select()">`, 'Понятно'); }
      return;
    }
    const rm = e.target.closest('[data-rm]');
    if (rm) { const s = DB.staff.find((x) => x.id === rm.dataset.rm); if (await confirmBox('Отозвать доступ?', `${esc(s.name)} больше не сможет войти в админку.`, 'Отозвать')) act('staff', s.id, 'remove', {}, 'Доступ отозван'); }
  });
  $('#content').addEventListener('change', (e) => { const s = e.target.closest('[data-role]'); if (s) act('staff', s.dataset.role, 'role', { role: s.value }, 'Роль изменена'); });
  $('#content').addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('tr[data-open]')) { e.preventDefault(); e.target.click(); } });
  $('#menuBtn').onclick = () => $('#side').classList.toggle('open');
  $('#theme').onclick = () => { const d = document.documentElement.getAttribute('data-theme') !== 'dark'; document.documentElement.setAttribute('data-theme', d ? 'dark' : 'light'); localStorage.setItem('om:admin:theme', d ? 'dark' : 'light'); if (view === 'dashboard') render(); };
  $('#refresh').onclick = async () => { await reload(); toast('Обновлено'); };
  addEventListener('hashchange', () => { const k = location.hash.replace('#/', ''); if (k && k !== view && allowed(k)) go(k); });
  addEventListener('resize', () => { if (view === 'dashboard') { chart($('#chDau'), DB.stats.dau, 'line', 'Активные пользователи по дням'); chart($('#chReg'), DB.stats.regs, 'bar', 'Регистрации по дням'); } });

  async function reload(quiet) {
    const was = DB ? { r: DB.reports.filter((x) => x.status === 'new').length, t: DB.tickets.filter((x) => x.status === 'open').length } : null;
    DB = await ADB.all();
    const a = DB.added;
    if (a && (a.report || a.support || a.profile)) {
      const parts = [a.report && `жалоб: ${a.report}`, a.support && `обращений: ${a.support}`, a.profile && `анкет: ${a.profile}`].filter(Boolean).join(', ');
      const l = $('#live');
      l.hidden = false;
      l.textContent = 'Новое — ' + parts;
      setTimeout(() => (l.hidden = true), 6000);
      if (was) toast('Пришло новое: ' + parts);
    }
    render();
  }

  /* ---------- вход ---------- */
  async function start(me) {
    ME = me;
    $('#login').hidden = true;
    $('#shell').hidden = false;
    $('#modeTag').textContent = ADB.server ? 'сервер' : 'демо';
    $('#modeTag').classList.toggle('srv', ADB.server);
    view = location.hash.replace('#/', '') || '';
    await reload(true);
    if (!ADB.server) addEventListener('storage', (e) => { if (e.key === 'om:outbox') reload(true); }); // мини-приложение в соседней вкладке
    else setInterval(() => { if (document.visibilityState === 'visible' && $('#modal').hidden) reload(true); }, 30000);
  }
  function showLogin() {
    $('#login').hidden = false;
    if (ADB.server) {
      $('#loginNote').textContent = 'Войдите ключом доступа. Его выдаёт администратор.';
      $('#loginBody').innerHTML = `<label class="fld"><span>Ключ доступа</span><input class="in" id="lk" type="password" autocomplete="current-password" required></label><button class="btn pri lg" type="submit">Войти</button>`;
      $('#loginForm').onsubmit = async (e) => { e.preventDefault(); $('#loginErr').textContent = ''; try { start(await ADB.login($('#lk').value)); } catch (err) { $('#loginErr').textContent = err.message === 'unauthorized' ? 'Неверный ключ' : err.message; } };
    } else {
      $('#loginNote').innerHTML = 'Сервер не подключён — это демо. Жалобы, обращения и анкеты, отправленные из мини-приложения <b>на этом устройстве</b>, появятся здесь сразу.';
      $('#loginBody').innerHTML = `<button class="btn pri lg" type="button" data-role="admin">Войти как администратор</button><button class="btn lg" type="button" data-role="moderator">Войти как модератор</button>`;
      $('#loginBody').onclick = async (e) => { const b = e.target.closest('[data-role]'); if (!b) return; sessionStorage.setItem('om:admin:demo', b.dataset.role); start(await ADB.login('', b.dataset.role)); };
      $('#loginForm').onsubmit = (e) => e.preventDefault();
    }
  }
  (async () => {
    try {
      if (ADB.server && ADB.hasKey()) return start(await ADB.login(sessionStorage.getItem('om:admin:key')));
      const dr = sessionStorage.getItem('om:admin:demo');
      if (!ADB.server && dr) return start(await ADB.login('', dr));
    } catch (e) {}
    showLogin();
  })();
  window.__adm = { go, get db() { return DB; }, get me() { return ME; } };
})();
