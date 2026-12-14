/* One More — Telegram Mini App знакомств (демо) на Liquid Glass.
   Экраны, тексты и поведение — как в версии 1.7.0, с правками 3.0; стекло — движок js/lg.js. */
(function () {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const ic = (n, cls = '') => `<svg class="i${cls ? ' ' + cls : ''}" aria-hidden="true"><use href="#i-${n}"/></svg>`;
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const store = {
    get(k, d) { try { const v = localStorage.getItem('om:' + k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('om:' + k, JSON.stringify(v)); return true; } catch (e) { return false; } },
    del(k) { try { localStorage.removeItem('om:' + k); } catch (e) {} },
  };
  /* поиск: регистр не важен, «ё» = «е»; длина строки сохраняется — индексы совпадают с оригиналом */
  const NORM = (s) => { let o = ''; for (let i = 0; i < s.length; i++) { let c = s[i].toLowerCase(); if (c.length !== 1) c = s[i]; o += c === 'ё' ? 'е' : c; } return o; };
  const debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
  const plural = (n, a, b, c) => { n = Math.abs(n) % 100; const n1 = n % 10; return n > 10 && n < 20 ? c : n1 > 1 && n1 < 5 ? b : n1 === 1 ? a : c; };
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const idle = window.requestIdleCallback ? (f) => requestIdleCallback(f, { timeout: 1200 }) : (f) => setTimeout(f, 40);
  const root = document.documentElement;
  const app = $('#app');
  $$('[data-app-name]').forEach((e) => (e.textContent = APP_NAME));
  document.title = APP_NAME + ' — знакомства';

  /* ---------- Telegram ---------- */
  const TG = (() => { const W = window.Telegram && window.Telegram.WebApp; return W && W.platform && W.platform !== 'unknown' ? W : null; })();
  const tgv = (x) => !!(TG && TG.isVersionAtLeast && TG.isVersionAtLeast(x));
  const MOBILE_TG = !!(TG && ['ios', 'android', 'android_x'].includes(TG.platform));
  const ANDROID = root.classList.contains('tg-android');
  const FINE = matchMedia('(pointer:fine)').matches && !matchMedia('(hover:none)').matches;
  const hex = (c) => { const m = String(c).match(/\d+(\.\d+)?/g); return m ? '#' + m.slice(0, 3).map((n) => Math.round(+n).toString(16).padStart(2, '0')).join('') : '#000000'; };

  /* ---------- Настройки ---------- */
  const DEF_S = { theme: 'system', font: 'm', glass: 'mid', rt: false, contrast: false, haptic: true, motion: false, full: true, nMsg: true, nMatch: true, nSound: true, nVibe: true, nPreview: true, city: 1 };
  let S = { ...DEF_S, ...store.get('settings', {}) };
  const RM = () => !!S.motion || matchMedia('(prefers-reduced-motion: reduce)').matches;
  LG.reduceMotion = RM;
  const hasTH = () => !!(TG && TG.HapticFeedback && tgv('6.1'));
  const vib = (p) => { if (!hasTH() && ANDROID && navigator.vibrate) try { navigator.vibrate(p); } catch (e) {} };
  function haptic(k = 'light') { if (!S.haptic) return; if (hasTH()) { try { TG.HapticFeedback.impactOccurred(k); } catch (e) {} } else vib(k === 'heavy' ? 22 : k === 'medium' ? 14 : 8); }
  function hapticSel() { if (!S.haptic) return; if (hasTH()) { try { TG.HapticFeedback.selectionChanged(); } catch (e) {} } else vib(5); }
  function hapticNote(t) { if (!S.haptic) return; if (hasTH()) { try { TG.HapticFeedback.notificationOccurred(t); } catch (e) {} } else vib(t === 'error' ? [10, 50, 10] : 16); }
  LG.haptic = haptic;
  LG.hapticSel = hapticSel;
  let SV = 0;
  function saveSettings() {
    SV++;
    store.set('settings', S);
    if (TG && tgv('6.9') && TG.CloudStorage) { try { TG.CloudStorage.setItem('settings', JSON.stringify(S), () => {}); } catch (e) {} }
  }
  const sysDark = () => matchMedia('(prefers-color-scheme: dark)').matches;
  const effDark = () => (S.theme === 'system' ? (TG && TG.colorScheme ? TG.colorScheme === 'dark' : sysDark()) : S.theme === 'dark');
  let thT;
  function applySettings(animTheme) {
    if (animTheme && !RM()) { root.classList.add('theming'); clearTimeout(thT); thT = setTimeout(() => root.classList.remove('theming'), 380); }
    root.setAttribute('data-theme', effDark() ? 'dark' : 'light');
    root.setAttribute('data-glass', S.glass);
    root.setAttribute('data-fs', S.font);
    root.toggleAttribute('data-rt', !!S.rt);
    root.toggleAttribute('data-contrast', !!S.contrast);
    if (S.motion) root.setAttribute('data-motion', 'reduce'); else root.removeAttribute('data-motion');
    requestAnimationFrame(() => lenses());
    requestAnimationFrame(paintTG);
  }
  function paintTG() {
    if (!TG) return;
    const bg = hex(getComputedStyle(document.body).backgroundColor);
    try {
      if (tgv('6.1')) { TG.setHeaderColor(bg); TG.setBackgroundColor(bg); }
      if (tgv('7.10')) TG.setBottomBarColor(bg);
    } catch (e) {}
  }
  const mqDark = matchMedia('(prefers-color-scheme: dark)');
  if (mqDark.addEventListener) mqDark.addEventListener('change', () => { if (S.theme === 'system' && !TG) applySettings(true); });

  /* ---------- Города (только Россия, из cities.js) ---------- */
  const CITIES = (window.RU_CITIES || []).map(([id, name, nick, reg, clar, pop]) => ({ id, name, nick, reg, clar, pop, k: NORM(name), kn: NORM(nick || ''), kr: NORM(reg || '') }));
  const CMAP = new Map(CITIES.map((c) => [c.id, c]));
  const cityName = (id) => { const c = CMAP.get(+id); return c ? c.clar || c.name : 'Город не выбран'; };
  if (!CMAP.has(+S.city)) S.city = CMAP.has(1) ? 1 : (CITIES[0] && CITIES[0].id) || 1;
  const near = (p) => p.city === +S.city;

  /* ---------- Данные ---------- */
  const now = Date.now(), M = 6e4, H = 36e5, DAY = 864e5;
  function seed() {
    const t0 = now - 2 * DAY;
    return {
      liked: [], passed: [], blocked: [], hidden: [], history: [], premium: false, likedAt: {}, reports: [],
      likedMe: [[1, now - 12 * M], [25, now - 40 * M], [8, now - 2 * H], [17, now - 3 * H], [5, now - 5 * H], [29, now - 9 * H], [11, now - 26 * H], [3, now - 2 * DAY], [2, now - 5 * H]],
      matches: { 3: now - 2 * DAY - 2 * H, 2: now - 4 * H },
      chats: {
        3: { unread: 0, msgs: H3.map(([me, t], i) => ({ id: i + 1, me, t, at: t0 + i * ((26 * H) / H3.length), read: me ? 1 : undefined })) },
        2: { unread: 2, msgs: [{ id: 1, me: 0, t: 'Привет 🙂', at: now - 3 * H }, { id: 2, me: 0, t: 'Как проходит воскресенье?', at: now - 2.8 * H }] },
      },
    };
  }
  const DEF_F = { amin: 18, amax: 40, dist: 200, gender: 'all', city: 'any', online: false, tags: [] };
  const DATA_VER = 3;
  if (store.get('dataVer', 0) !== DATA_VER) { store.del('data'); store.del('filters'); store.set('dataVer', DATA_VER); }
  let D = { ...seed(), ...store.get('data', {}) };
  let F = { ...DEF_F, ...store.get('filters', {}) };
  if (!['any', 'mine'].includes(F.city)) F.city = 'any';
  F.tags = (F.tags || []).filter((t) => ALL_INTERESTS.includes(t));
  const DEF_ME = () => ({ name: '', age: '', job: '', bio: '', tags: [], photos: [art(99, 'm', 220, 0)] });
  let ME = { ...DEF_ME(), ...store.get('me', {}) };
  delete ME.city;
  ME.tags = (ME.tags || []).filter((t) => ALL_INTERESTS.includes(t)).slice(0, MAX_INTERESTS);
  let DV = 0;
  const save = () => { DV++; store.set('data', D); };

  /* ---------- Растровые копии SVG-портретов: в свободное время, пока ничего не прокручивается ---------- */
  function raster(src, w, h) {
    return new Promise((res, rej) => {
      const im = new Image();
      im.onload = () => {
        try {
          const c = document.createElement('canvas');
          c.width = w; c.height = h;
          c.getContext('2d').drawImage(im, 0, 0, w, h);
          c.toBlob((b) => (b ? res(URL.createObjectURL(b)) : rej()), 'image/jpeg', 0.86);
        } catch (e) { rej(e); }
      };
      im.onerror = rej;
      im.src = src;
    });
  }
  const RAS = new Map();
  const rq = [];
  let rBusy = false;
  let scrollBusy = 0;
  function pump() {
    if (rBusy || !rq.length) return;
    rBusy = true;
    idle(async () => {
      if (performance.now() - scrollBusy < 220) { rBusy = false; setTimeout(pump, 220); return; }
      const job = rq.shift();
      if (!RAS.has(job.key)) {
        try { RAS.set(job.key, await raster(job.src, job.w, job.h)); } catch (e) { RAS.set(job.key, job.src); }
      }
      job.cbs.forEach((f) => f(RAS.get(job.key)));
      rBusy = false;
      pump();
    });
  }
  function rasterize(src, w, h, done) {
    const key = src + '@' + w;
    if (RAS.has(key)) { done && done(RAS.get(key)); return RAS.get(key); }
    let job = rq.find((j) => j.key === key);
    if (!job) { job = { key, src, w, h, cbs: [] }; rq.push(job); }
    if (done) job.cbs.push(done);
    pump();
    return null;
  }
  const thumb = (p) => rasterize(p.ph[0], 240, 360) || p.ph[0];
  const PW = 720, PH = 1080;
  const photo = (src) => RAS.get(src + '@' + PW) || src;

  /* ---------- Утилиты ---------- */
  const pad = (n) => String(n).padStart(2, '0');
  const hm = (t) => { const d = new Date(t); return pad(d.getHours()) + ':' + pad(d.getMinutes()); };
  function rel(t) { const d = Date.now() - t; if (d < M) return 'только что'; if (d < H) return Math.floor(d / M) + ' мин назад'; if (d < DAY) return Math.floor(d / H) + ' ч назад'; if (d < 2 * DAY) return 'вчера'; return new Date(t).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' }); }
  function shortT(t) { const d = new Date(t), n = new Date(); if (d.toDateString() === n.toDateString()) return hm(t); if (Date.now() - t < 2 * DAY) return 'вчера'; return d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' }); }
  function dayLbl(t) { const d = new Date(t), n = new Date(); if (d.toDateString() === n.toDateString()) return 'Сегодня'; const y = new Date(Date.now() - DAY); if (d.toDateString() === y.toDateString()) return 'Вчера'; return d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' }); }
  const fem = (p) => p.g === 'f';
  let tt;
  function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), 2600); }
  const chev = () => ic('chevron-right', 'chev');

  /* ---------- Навигация ---------- */
  const TABS = [
    { k: 'likes', icon: 'heart-plus', label: 'Симпатии', badge: 'nbLikes' },
    { k: 'chats', icon: 'message-circle', label: 'Чаты', badge: 'nbChats' },
    { k: 'feed', icon: 'flame', label: 'Лента' },
    { k: 'profile', icon: 'user', label: 'Профиль' },
    { k: 'settings', icon: 'settings', label: 'Настройки' },
  ];
  const nav = $('#nav');
  const tabbar = new LG.TabBar(nav, { tabs: TABS, index: 2, onSelect: (k) => go(k), onReselect: (k) => go(k) });
  let view = 'feed', overlay = null, cityFrom = 'settings', homeSt = 'unsupported';
  const TABKEY = {};
  const vEl = (v) => $('#v-' + v);
  const feed = $('#feed');
  function navPhoto() { nav.classList.toggle('photo', view === 'feed' && !overlay && !!curCard()); }
  /* линза у краёв стекла — только на мощных устройствах (data-perf="high") */
  const lensOn = () => root.dataset.perf === 'high' && !S.rt && !root.hasAttribute('data-nobd');
  function lenses() {
    const els = [nav.querySelector('.tbar-bg'), ...$$('.topbar .cbtn'), ...$$('.card[data-id] .act', feed)].filter(Boolean);
    if (!lensOn()) { els.forEach((e) => e.classList.toggle('rf', false)); return; }
    els.forEach((e) => LG.refract(e, S.glass));
  }
  function go(v) {
    if (v === 'chat' || v === 'city' || v === 'ai') return showOverlay(v);
    if (v === view && !overlay) {
      const sc = v === 'feed' ? feed : $('#v-' + v + ' .scroller');
      if (sc) sc.scrollTo({ top: 0, behavior: RM() ? 'auto' : 'smooth' });
      return;
    }
    if (overlay) hideOverlay(v);
    const prev = view;
    view = v;
    $$('.view:not(.ov)').forEach((x) => { x.classList.toggle('on', x.id === 'v-' + v); x.classList.remove('under'); });
    tabbar.setIndex(v);
    const key = v + ':' + DV + ':' + SV + ':' + homeSt + ':' + ((Date.now() / 6e4) | 0);
    if (TABKEY[v] !== key && RENDER[v]) { TABKEY[v] = key; RENDER[v](); }
    if (prev !== v && !RM()) LG.anim(vEl(v), [{ opacity: 0 }, { opacity: 1 }], { duration: 200, easing: 'ease-out' });
    tabbar.setMini(false);
    aiFab.classList.remove('mini');
    navPhoto();
    document.body.classList.toggle('saving', v === 'profile' && $('#saveBar').classList.contains('on'));
    tgBack();
  }
  /* экраны поверх вкладок (диалог, выбор города) въезжают справа, как push в iOS */
  const PUSH = 'cubic-bezier(.32,.72,0,1)';
  function showOverlay(v) {
    if (overlay === v) return;
    overlay = v;
    const ov = vEl(v), un = vEl(view);
    ov.classList.add('on');
    document.body.classList.add('ov');
    if (!RM()) {
      LG.anim(ov, [{ transform: 'translateX(100%)' }, { transform: 'translateX(0)' }], { duration: 460, easing: PUSH });
      const a = LG.anim(un, [{ transform: 'translateX(0)', opacity: 1 }, { transform: 'translateX(-28%)', opacity: 0.6 }], { duration: 460, easing: PUSH, fill: 'forwards' });
      a.onfinish = () => { if (overlay === v) un.classList.add('under'); a.cancel(); };
    } else un.classList.add('under');
    navPhoto();
    tgBack();
  }
  /* мгновенно убрать экран-оверлей — переход «AI → диалог» и обратно без двух анимаций подряд */
  function dropOverlay() {
    if (!overlay) return;
    const ov = vEl(overlay);
    ov.classList.remove('on');
    ov.style.transform = '';
    overlay = null;
    document.body.classList.remove('ov');
    $$('.view.under').forEach((x) => x.classList.remove('under'));
  }
  function hideOverlay(to) {
    const v = overlay;
    if (!v) return;
    overlay = null;
    const ov = vEl(v), un = vEl(to || view);
    document.body.classList.remove('ov');
    $$('.view.under').forEach((x) => x.classList.remove('under'));
    if (!RM()) {
      LG.anim(ov, [{ transform: ov.style.transform || 'translateX(0)' }, { transform: 'translateX(100%)' }], { duration: 380, easing: PUSH }).onfinish = () => { if (overlay !== v) ov.classList.remove('on'); };
      LG.anim(un, [{ transform: un.style.transform || 'translateX(-28%)', opacity: 0.6 }, { transform: 'translateX(0)', opacity: 1 }], { duration: 380, easing: PUSH });
    } else ov.classList.remove('on');
    ov.style.transform = '';
    un.style.transform = '';
    un.style.opacity = '';
    navPhoto();
    tgBack();
  }

  /* бар сжимается при прокрутке вниз и возвращается при прокрутке вверх (колебания < 10 px не считаются) */
  document.addEventListener('scroll', (e) => {
    const el = e.target;
    if (!el.classList || !(el.classList.contains('scroller') || el === feed)) return;
    scrollBusy = performance.now();
    if (el._tk) return;
    el._tk = 1;
    requestAnimationFrame(() => {
      el._tk = 0;
      const y = el.scrollTop, ly = el._ly || 0, dy = y - ly;
      const v = el.closest('.view');
      if (v && v.classList.contains('pg') && el.id !== 'cityList') v.classList.toggle('scrolled', y > 36);
      if (Math.abs(dy) >= 10) { if (!overlay && !el.closest('.sheet')) tabbar.setMini(dy > 0 && y > 40); if (el.id === 'chatsBox') aiFab.classList.toggle('mini', dy > 0 && y > 40); el._ly = y; }
    });
  }, { capture: true, passive: true });

  /* поля ввода: класс kb, бар прячется, поле прокручивается в видимую часть */
  const isText = (el) => el && el.matches && el.matches('input:not([type=checkbox]):not([type=range]):not([type=file]),textarea');
  document.addEventListener('focusin', (e) => {
    const el = e.target;
    if (!isText(el)) return;
    document.body.classList.add('kb');
    const sc = el.closest('.scroller,.sh-b');
    if (sc) setTimeout(() => {
      if (document.activeElement !== el) return;
      const r = el.getBoundingClientRect(), b = sc.getBoundingClientRect();
      if (r.bottom > b.bottom - 100 || r.top < b.top + 80) sc.scrollBy({ top: r.top - b.top - b.height / 3, behavior: RM() ? 'auto' : 'smooth' });
    }, 320);
  });
  document.addEventListener('focusout', () => setTimeout(() => { if (!isText(document.activeElement)) { document.body.classList.remove('kb'); kbFit(); } }, 60));

  function badges() {
    const nl = D.likedMe.filter(([id]) => !D.matches[id] && !D.liked.includes(id) && !D.blocked.includes(id) && !D.hidden.includes(id)).length;
    const nc = Object.entries(D.chats).filter(([id]) => !D.blocked.includes(+id) && D.matches[id]).reduce((s, [, c]) => s + (c.unread || 0), 0);
    const a = $('#nbLikes'), b = $('#nbChats');
    a.hidden = !nl; a.textContent = nl;
    b.hidden = !nc; b.textContent = nc;
    nav.querySelector('[data-k=likes]').setAttribute('aria-label', 'Симпатии' + (nl ? ', новых: ' + nl : ''));
    nav.querySelector('[data-k=chats]').setAttribute('aria-label', 'Чаты' + (nc ? ', непрочитанных: ' + nc : ''));
  }

  /* ---------- Лента ---------- */
  const fActive = () => JSON.stringify(F) !== JSON.stringify(DEF_F);
  function pass(p, f = F) {
    return !D.liked.includes(p.id) && !D.passed.includes(p.id) && !D.blocked.includes(p.id) && !D.hidden.includes(p.id) && !D.matches[p.id] &&
      p.age >= f.amin && (f.amax >= 60 || p.age <= f.amax) && (f.dist >= 200 || (near(p) && p.km <= f.dist)) && (f.gender === 'all' || p.g === f.gender) &&
      (f.city === 'any' || near(p)) && (!f.online || p.on) && (!f.tags.length || p.tags.some((t) => f.tags.includes(t)));
  }
  function cardHTML(p, i) {
    const mine = new Set(ME.tags);
    return `<section class="card" data-id="${p.id}" aria-label="${esc(p.name)}, ${p.age}">
<div class="ph" data-i="0">${p.ph.map((s, k) => `<img src="${photo(s)}" data-src="${s}" alt="${k ? '' : esc(p.name) + ', фото'}" class="${k ? '' : 'on'}" ${i > 1 ? 'loading="lazy"' : ''} decoding="async" draggable="false">`).join('')}<div class="shade"></div></div>
<div class="bars" aria-hidden="true">${p.ph.map((_, k) => `<i class="${k ? '' : 'on'}"></i>`).join('')}</div>
<div class="stamp yes" aria-hidden="true">${ic('heart')}</div><div class="stamp no" aria-hidden="true">${ic('x')}</div>
<div class="info"><h2><span class="nm ell">${esc(p.name)}</span><span class="ag">, ${p.age}</span>${p.on ? '<span class="dot" role="img" aria-label="В сети" title="В сети"></span>' : ''}</h2>
<p class="meta">${ic('map-pin')}<span class="ell">${esc(cityName(p.city))}${near(p) ? ` · ${p.km} км` : ''} · ${esc(p.job)}</span></p>
<p class="bio">${esc(p.bio)}</p>
<div class="tags">${p.tags.slice(0, 3).map((t) => `<span class="chip photo${mine.has(t) ? ' common' : ''}">${mine.has(t) ? ic('sparkles') : ''}${esc(t)}</span>`).join('')}</div></div>
<div class="acts">
<button class="act like cbtn glass photo lgp" type="button" data-a="like" data-grow="1.16" aria-label="Нравится" title="Нравится">${ic('heart')}</button>
<button class="act cbtn glass photo lgp" type="button" data-a="pass" data-grow="1.16" aria-label="Не нравится" title="Не нравится">${ic('x')}</button>
<button class="act sm cbtn glass photo lgp" type="button" data-a="report" aria-label="Пожаловаться" title="Пожаловаться">${ic('flag')}</button>
</div></section>`;
  }
  function renderFeed(keep) {
    const list = P.filter((p) => pass(p));
    const st = feed.scrollTop;
    feed.innerHTML = list.map(cardHTML).join('') + `<section class="card empty"><div>
<div class="ico-big glass">${ic('flame')}</div>
<h2>${list.length ? 'На сегодня всё' : 'Никого не нашлось'}</h2><p>${fActive() ? 'Попробуйте расширить фильтры — рядом есть ещё люди.' : 'Вы посмотрели все анкеты. Загляните позже.'}</p>
${fActive() ? `<button class="btn pri lgp" type="button" data-a="reset">Сбросить фильтры</button>` : D.passed.length ? `<button class="btn sec lgp" type="button" data-a="again">Показать пропущенных</button>` : ''}</div></section>`;
    feed.scrollTop = keep ? st : 0;
    $('#fdot').hidden = !fActive();
    $('#rewind').classList.toggle('dim', !D.history.length);
    navPhoto();
    requestAnimationFrame(() => { rasterNear(); lenses(); });
  }
  function curCard() {
    const cs = $$('.card[data-id]', feed);
    if (!cs.length) return null;
    const i = Math.round(feed.scrollTop / Math.max(1, feed.clientHeight));
    return cs[i] || null;
  }
  /* растровые копии фото для текущей и соседних анкет — пока лента стоит */
  function rasterNear() {
    const cs = $$('.card[data-id]', feed);
    const c = curCard();
    const i = c ? cs.indexOf(c) : 0;
    cs.slice(Math.max(0, i - 1), i + 3).forEach((card) => $$('.ph img', card).forEach((im) => {
      const s = im.dataset.src;
      rasterize(s, PW, PH, (u) => { if (im.isConnected && im.dataset.src === s && im.getAttribute('src') !== u) im.src = u; });
    }));
  }
  feed.addEventListener('scroll', debounce(() => { rasterNear(); navPhoto(); }, 160), { passive: true });
  function showPhoto(card, i) {
    const ph = $('.ph', card), imgs = $$('img', ph), n = imgs.length;
    i = Math.max(0, Math.min(n - 1, i));
    if (+ph.dataset.i === i) {
      if (!RM()) LG.anim(ph, [{ transform: 'translateX(0)' }, { transform: `translateX(${i ? -8 : 8}px)` }, { transform: 'translateX(0)' }], { duration: 240, easing: 'ease-out' });
      return;
    }
    ph.dataset.i = i;
    imgs.forEach((im, k) => im.classList.toggle('on', k === i));
    $$('.bars i', card).forEach((b, k) => b.classList.toggle('on', k === i));
    hapticSel();
  }
  /* жесты: тап по краям листает фото, двойной тап — лайк, свайп вправо/влево — лайк/пропуск */
  let g = null, lastTap = 0, tapT = null;
  feed.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || g) return;
    const card = e.target.closest('.card[data-id]');
    if (!card || e.target.closest('button,.acts')) return;
    g = { card, id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), lock: 0, dx: 0, vx: 0, lt: performance.now() };
  }, { passive: true });
  feed.addEventListener('pointermove', (e) => {
    if (!g || e.pointerId !== g.id) return;
    const dx = e.clientX - g.x, dy = e.clientY - g.y;
    if (!g.lock) {
      if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.2) {
        g.lock = 'x';
        try { g.card.setPointerCapture(e.pointerId); } catch (_) {}
        feed.classList.add('hold');
        LG.willChange(g.card, true);
        clearTimeout(tapT);
      } else if (Math.abs(dy) > 10) g.lock = 'y';
      else return;
    }
    if (g.lock !== 'x') return;
    const t = performance.now();
    g.vx = (dx - g.dx) / Math.max(1, t - g.lt);
    g.lt = t;
    g.dx = dx;
    const w = g.card.offsetWidth;
    g.card.style.transform = `translateX(${dx.toFixed(1)}px) rotate(${(dx / 26).toFixed(2)}deg)`;
    $('.stamp.yes', g.card).style.opacity = Math.max(0, Math.min(1, dx / (w * 0.25))).toFixed(2);
    $('.stamp.no', g.card).style.opacity = Math.max(0, Math.min(1, -dx / (w * 0.25))).toFixed(2);
  }, { passive: true });
  function swipeEnd(e, cancel) {
    if (!g || e.pointerId !== g.id) return;
    const s = g;
    g = null;
    feed.classList.remove('hold');
    const card = s.card;
    if (s.lock === 'x') {
      const w = card.offsetWidth;
      const p = byId(card.dataset.id);
      const ok = !cancel && (Math.abs(s.dx) > w * 0.28 || (Math.abs(s.vx) > 0.6 && Math.abs(s.dx) > 30));
      if (ok && p) {
        if (s.dx > 0) like(p, card, { fromX: s.dx }); else dislike(p, card, s.dx);
      } else {
        LG.anim(card, [{ transform: card.style.transform || 'none' }, { transform: 'none' }], { duration: 440, easing: 'cubic-bezier(.3,1.35,.5,1)' }).onfinish = () => LG.willChange(card, false);
        card.style.transform = '';
        $$('.stamp', card).forEach((x) => { x.style.opacity = 0; });
      }
      return;
    }
    if (cancel || s.lock || performance.now() - s.t > 450) return;
    const t = performance.now(), r = card.getBoundingClientRect(), cx = e.clientX - r.left, cy = e.clientY - r.top;
    if (t - lastTap < 280) { clearTimeout(tapT); lastTap = 0; burst(card, cx, cy); like(byId(card.dataset.id), card, { dbl: true }); return; }
    lastTap = t;
    clearTimeout(tapT);
    tapT = setTimeout(() => showPhoto(card, +$('.ph', card).dataset.i + (cx < r.width / 2 ? -1 : 1)), 230);
  }
  feed.addEventListener('pointerup', (e) => swipeEnd(e, false));
  feed.addEventListener('pointercancel', (e) => swipeEnd(e, true));
  feed.addEventListener('click', (e) => {
    const b = e.target.closest('[data-a]');
    if (!b) return;
    const a = b.dataset.a;
    if (a === 'reset') { F = { ...DEF_F }; store.set('filters', F); renderFeed(); haptic(); return; }
    if (a === 'again') { D.passed = []; D.history = []; save(); renderFeed(); haptic(); return; }
    const c = b.closest('.card[data-id]'), p = byId(c.dataset.id);
    if (a === 'like') { const r = c.getBoundingClientRect(); burst(c, r.width / 2, r.height * 0.42); like(p, c, {}); }
    if (a === 'pass') dislike(p, c, 0);
    if (a === 'report') reportSheet(p, c);
  });
  /* сердце при лайке. При «Уменьшить анимации» (на Android её часто включают энергосбережение или «Убрать анимации») —
     мягкая вспышка без движения, а не пропажа анимации */
  function burst(host, x, y) {
    const d = LG.el('div', 'burst' + (RM() ? ' rm' : ''), ic('heart'));
    d.style.left = x + 'px';
    d.style.top = y + 'px';
    host.appendChild(d);
    setTimeout(() => d.remove(), 900);
  }
  function flyOut(c, dir, fromX) {
    const w = c.offsetWidth || 360;
    const done = () => {
      c.remove();
      $('#rewind').classList.toggle('dim', !D.history.length);
      if (!$('.card[data-id]', feed)) renderFeed(true);
      navPhoto();
      rasterNear();
    };
    if (!c.isConnected) { done(); return; }
    LG.willChange(c, true);
    LG.anim(c, [{ transform: `translateX(${fromX}px) rotate(${fromX / 26}deg)`, opacity: 1 }, { transform: `translateX(${dir * w * 1.3}px) rotate(${dir * 18}deg)`, opacity: 0 }],
      { duration: 340, easing: 'cubic-bezier(.4,.1,.6,1)', fill: 'forwards' }).onfinish = done;
  }
  function like(p, c, o) {
    if (!p || D.liked.includes(p.id) || c._busy) return;
    c._busy = 1;
    haptic('medium');
    D.liked.push(p.id);
    D.likedAt[p.id] = Date.now();
    const btn = $('.act.like', c);
    if (btn) btn.classList.add('done');
    const mutual = D.likedMe.some(([id]) => id === p.id);
    if (mutual) { D.matches[p.id] = Date.now(); D.chats[p.id] = D.chats[p.id] || { unread: 0, msgs: [] }; }
    save();
    badges();
    const fx = o.fromX || 0;
    if (fx) { $('.stamp.yes', c).style.opacity = 1; flyOut(c, 1, fx); if (mutual) setTimeout(() => showMatch(p), 360); return; }
    setTimeout(() => { flyOut(c, 1, 0); if (mutual) setTimeout(() => showMatch(p), 300); }, o.dbl ? 560 : 300);
  }
  function dislike(p, c, fromX) {
    if (!p || c._busy) return;
    c._busy = 1;
    haptic();
    D.passed.push(p.id);
    D.history.push(p.id);
    if (D.history.length > 20) D.history.shift();
    save();
    flyOut(c, -1, fromX || 0);
  }
  $('#rewind').onclick = () => {
    if (!D.premium) { premiumSheet('rewind'); return; }
    const id = D.history.pop();
    if (!id) { toast('Нечего возвращать'); return; }
    D.passed = D.passed.filter((x) => x !== id);
    save();
    renderFeed();
    haptic();
    const c = $(`.card[data-id="${id}"]`, feed);
    if (c) {
      feed.insertBefore(c, feed.firstChild);
      feed.scrollTop = 0;
      if (!RM()) LG.anim(c, [{ transform: 'translateX(-110%) rotate(-12deg)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 480, easing: 'cubic-bezier(.3,1.2,.5,1)' });
    }
  };
  $('#openFilters').onclick = () => filtersSheet();

  /* ---------- Баннер уведомления, как в iOS 27: выходит из «островка» вверху, тап — открыть чат ---------- */
  const probe = $('#probe'); // top = безопасная зона сверху, height = отступ снизу (--bot), в пикселях
  let BN = null;
  function banner(o) {
    if (BN) BN.close(true);
    const W = app.clientWidth, top = probe.offsetTop;
    const inner = LG.el('div', 'nbn', `<span class="nb-av${o.imgs.length > 1 ? ' pair2' : ''}">${o.imgs.map((s, i) => `<img class="a${i + 1}" src="${s}" alt="">`).join('')}<span class="nb-bd">${ic(o.badge, o.badge === 'heart' ? 'fill' : '')}</span></span><span class="nb-tx"><span class="nb-h"><b class="ell">${esc(o.title)}</b><time>сейчас</time></span><span class="nb-b">${esc(o.text)}</span></span>`);
    const b = new LG.IslandBanner(app, {
      content: inner, label: o.label, ms: o.ms,
      from: () => ({ cx: W / 2, y: top > 40 ? 11 : -40, w: 126, h: 37 }),
      to: () => ({ cx: W / 2, y: top + 6, w: Math.min(W - 16, 460) }),
      onTap: o.onTap,
      onClose: () => { if (BN === b) BN = null; },
    });
    BN = b;
    $('#sr').textContent = o.label;
  }
  /* «Это пара!» — баннер сверху вместо экрана на весь телефон: лента не прерывается, тап открывает чат */
  function showMatch(p) {
    const mine = ME.photos[0] || art(99, 'm', 220, 0);
    haptic('heavy');
    if (S.nMatch) { unlockAudio(); if (S.nSound) chime(); if (S.nVibe) hapticNote('success'); }
    banner({ imgs: [mine, thumb(p)], badge: 'heart', title: 'Это пара!', text: `Вы и ${p.name} понравились друг другу. Нажмите, чтобы написать ${fem(p) ? 'ей' : 'ему'}`,
      label: `Это пара: вы и ${p.name} понравились друг другу. Открыть чат`, ms: 6000, onTap: () => { closePop(true); closeSheet(); openChat(p.id); } });
  }

  /* ---------- Шторка снизу: пружина, свайп вниз закрывает ---------- */
  const sheet = $('#sheet'), scrim = $('#scrim');
  const SH = {
    y: new LG.Spring(0, 0.42, 0.9, 0.4), h: 0, open: false, drag: null, onClose: null, lastFocus: null,
    tick(dt) {
      this.y.step(dt);
      const y = this.y.x;
      sheet.style.transform = `translate3d(0,${Math.max(-30, y).toFixed(1)}px,0)`;
      scrim.style.opacity = Math.max(0, Math.min(1, 1 - y / Math.max(1, this.h))).toFixed(3);
      const busy = !this.y.done || !!this.drag;
      if (!busy) {
        LG.willChange(sheet, false);
        if (!this.open) { sheet.classList.remove('on'); scrim.classList.remove('on'); sheet.innerHTML = ''; sheet.style.transform = ''; scrim.style.opacity = ''; }
      }
      return busy;
    },
  };
  function openSheet(title, body, foot = '', o = {}) {
    closePop(true);
    const again = SH.open;
    sheet.className = 'sheet glass strong' + (o.cls ? ' ' + o.cls : '');
    sheet.innerHTML = `<div class="grab" aria-hidden="true"></div><div class="sh-h"><button class="cbtn glass lgp" type="button" data-close aria-label="Закрыть" title="Закрыть">${ic('x')}</button><b id="sheetTitle" class="ell">${title}</b><span class="cbtn-sp"></span></div><div class="sh-b">${body}</div>${foot ? `<div class="foot">${foot}</div>` : ''}`;
    SH.onClose = o.onClose || null;
    SH.open = true;
    sheet.classList.add('on');
    scrim.classList.add('on');
    document.body.classList.add('sheet-on');
    SH.h = sheet.offsetHeight || 600;
    if (!again) { SH.y.snap(SH.h + 30); }
    SH.y.set(0.44, 0.9);
    SH.y.target = 0;
    if (RM()) SH.y.snap(0);
    LG.willChange(sheet, true);
    LG.animate(SH);
    $('[data-close]', sheet).onclick = () => closeSheet();
    tgBack();
    if (!again) SH.lastFocus = document.activeElement;
    setTimeout(() => { const x = $('[data-close]', sheet); x && x.focus({ preventScroll: true }); }, 60);
  }
  function closeSheet() {
    if (!SH.open) return false;
    SH.open = false;
    SH.h = sheet.offsetHeight || SH.h;
    SH.y.set(0.34, 1);
    SH.y.target = SH.h + 40;
    if (RM()) SH.y.snap(SH.h + 40);
    LG.willChange(sheet, true);
    LG.animate(SH);
    document.body.classList.remove('sheet-on');
    const f = SH.onClose;
    SH.onClose = null;
    f && f();
    tgBack();
    try { SH.lastFocus && SH.lastFocus.isConnected && SH.lastFocus.focus({ preventScroll: true }); } catch (e) {}
    return true;
  }
  sheet.addEventListener('pointerdown', (e) => {
    if (!e.target.closest('.sh-h,.grab') || e.target.closest('button') || !SH.open) return;
    SH.drag = { id: e.pointerId, y0: e.clientY, t: performance.now(), v: 0, dy: 0 };
    try { sheet.setPointerCapture(e.pointerId); } catch (_) {}
    LG.animate(SH);
  });
  sheet.addEventListener('pointermove', (e) => {
    const d = SH.drag;
    if (!d || d.id !== e.pointerId) return;
    let dy = e.clientY - d.y0;
    const t = performance.now();
    d.v = (dy - d.dy) / Math.max(1, t - d.t);
    d.t = t;
    d.dy = dy;
    if (dy < 0) dy = -LG.rubber(-dy, 40);
    SH.y.snap(dy);
  });
  const sheetUp = (e) => {
    const d = SH.drag;
    if (!d || d.id !== e.pointerId) return;
    SH.drag = null;
    if (d.dy > 110 || (d.v > 0.55 && d.dy > 20)) { haptic(); closeSheet(); }
    else { SH.y.set(0.4, 0.82); SH.y.target = 0; LG.animate(SH); }
  };
  sheet.addEventListener('pointerup', sheetUp);
  sheet.addEventListener('pointercancel', sheetUp);
  sheet.addEventListener('click', (e) => { if (e.target.closest('[data-c]')) closeSheet(); });
  scrim.addEventListener('click', () => closeSheet());
  function confirmSheet(title, text, okLabel, onOk) {
    openSheet(title, `<p class="muted lead">${text}</p>`, `<button class="btn sec lgp" type="button" data-c>Отмена</button><button class="btn red lgp" type="button" id="cfOk">${okLabel}</button>`);
    $('#cfOk').onclick = () => { closeSheet(); onOk(); };
  }

  /* ---------- Меню-карточка: вырастает из кнопки (MorphPanel) ---------- */
  let popP = null;
  function openPop(anchor, items) {
    closePop(true);
    return new Promise((res) => {
      const menu = LG.el('div', 'menu', items.map((it) => (it === '-' ? '<hr>' : `<button class="opt${it.red ? ' red' : ''}" type="button" role="menuitem" data-o="${it.k}">${ic(it.icon)}<span>${it.label}</span></button>`)).join(''));
      const ar = app.getBoundingClientRect();
      const rect = () => { const r = anchor.getBoundingClientRect(); return { x: r.left - ar.left, y: r.top - ar.top, w: r.width, h: r.height, r: r.height / 2 }; };
      const from = rect();
      const W = 252;
      const Hm = items.reduce((s, it) => s + (it === '-' ? 9 : 46), 0) + 12;
      const to = { x: Math.max(8, Math.min(ar.width - W - 8, from.x + from.w - W)), y: from.y + from.h + 8, w: W, h: Hm, r: 24 };
      anchor.classList.add('pop-src');
      const Pn = new LG.MorphPanel(app, { from, to, content: menu, getFrom: rect, anchorX: 1, anchorY: 0, role: 'menu', onClosed: () => { anchor.classList.remove('pop-src'); } });
      Pn.res = res;
      popP = Pn;
      menu.addEventListener('click', (e) => {
        const b = e.target.closest('[data-o]');
        if (!b || Pn.closing) return;
        haptic();
        const r = Pn.res;
        Pn.res = null;
        if (popP === Pn) popP = null;
        Pn.close();
        tgBack();
        r && r(b.dataset.o);
      });
      Pn.scrim.addEventListener('pointerdown', () => { const r = Pn.res; Pn.res = null; if (popP === Pn) popP = null; tgBack(); r && r(null); });
      menu.addEventListener('keydown', (e) => {
        const bs = $$('button', menu), i = bs.indexOf(document.activeElement);
        if (e.key === 'ArrowDown') { e.preventDefault(); bs[(i + 1) % bs.length].focus(); }
        if (e.key === 'ArrowUp') { e.preventDefault(); bs[(i - 1 + bs.length) % bs.length].focus(); }
      });
      hapticSel();
      tgBack();
      setTimeout(() => { const f = menu.querySelector('button'); f && f.focus({ preventScroll: true }); }, 140);
    });
  }
  function closePop(silent) {
    if (!popP) return false;
    const Pn = popP;
    popP = null;
    const r = Pn.res;
    Pn.res = null;
    Pn.close();
    r && r(null);
    if (!silent) tgBack();
    return true;
  }

  /* ---------- Интересы «по полочкам»: группы, поиск, счётчик, лимит ---------- */
  function interestsPicker(host, o) {
    let sel = o.selected.slice();
    const openG = new Set(INTERESTS.filter((gr, i) => i === 0 || gr.items.some((t) => sel.includes(t))).map((gr) => gr.id));
    host.classList.add('ipk');
    host.innerHTML = (o.search ? `<label class="sfield glass flat"><svg class="i"><use href="#i-search"/></svg><input type="search" placeholder="Поиск по интересам" aria-label="Поиск по интересам" autocomplete="off" enterkeyhint="search" inputmode="search"></label>` : '') +
      (o.limit ? `<p class="ipk-n" role="status" aria-live="polite"></p>` : '') +
      INTERESTS.map((gr) => `<section class="igrp${openG.has(gr.id) ? ' open' : ''}" data-g="${gr.id}">
<button class="igrp-h" type="button" aria-expanded="${openG.has(gr.id)}" aria-controls="ig-${o.pfx}-${gr.id}"><span class="igrp-ic">${ic(gr.icon)}</span><span class="grow ell">${gr.title}</span><span class="igrp-n"></span>${ic('chevron-down', 'igrp-ch')}</button>
<div class="igrp-b" id="ig-${o.pfx}-${gr.id}"><div class="chips">${gr.items.map((t) => `<button class="chip lgp" type="button" data-k="${esc(t)}" aria-pressed="false">${esc(t)}</button>`).join('')}</div></div></section>`).join('') +
      `<p class="ipk-none muted" hidden>Ничего не найдено</p>`;
    const sync = () => {
      $$('.chip', host).forEach((c) => { const on = sel.includes(c.dataset.k); c.classList.toggle('on', on); c.setAttribute('aria-pressed', on); });
      $$('.igrp', host).forEach((s) => {
        const gr = INTERESTS.find((x) => x.id === s.dataset.g);
        const n = gr.items.filter((t) => sel.includes(t)).length;
        const el = $('.igrp-n', s);
        el.textContent = n || '';
        el.hidden = !n;
      });
      const nEl = $('.ipk-n', host);
      if (nEl) nEl.innerHTML = `Выбрано <b>${sel.length}</b> из ${o.limit}`;
    };
    /* FLIP: группы ниже раскрытой плавно съезжают — анимируется только transform */
    const flip = (fn) => {
      const els = $$('.igrp, .ipk-none', host).concat(o.after ? $$(o.after) : []);
      const before = new Map(els.map((e) => [e, e.getBoundingClientRect().top]));
      fn();
      if (RM()) return;
      els.forEach((e) => { const d = before.get(e) - e.getBoundingClientRect().top; if (Math.abs(d) > 0.5) LG.anim(e, [{ transform: `translateY(${d}px)` }, { transform: 'none' }], { duration: 380, easing: PUSH }); });
    };
    host.addEventListener('click', (e) => {
      const h = e.target.closest('.igrp-h');
      if (h) {
        const s = h.parentElement;
        const on = !s.classList.contains('open');
        flip(() => { s.classList.toggle('open', on); h.setAttribute('aria-expanded', on); });
        if (on) openG.add(s.dataset.g); else openG.delete(s.dataset.g);
        if (on && !RM()) LG.anim($('.chips', s), [{ opacity: 0, transform: 'translateY(-6px)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: 'ease-out' });
        hapticSel();
        return;
      }
      const c = e.target.closest('.chip');
      if (!c) return;
      const t = c.dataset.k;
      if (sel.includes(t)) sel = sel.filter((x) => x !== t);
      else {
        if (o.limit && sel.length >= o.limit) {
          hapticNote('error');
          toast(`Можно выбрать до ${o.limit} интересов — снимите один, чтобы добавить другой`);
          if (!RM()) LG.anim(c, [{ transform: 'translateX(0)' }, { transform: 'translateX(-5px)' }, { transform: 'translateX(5px)' }, { transform: 'translateX(-3px)' }, { transform: 'translateX(0)' }], { duration: 300 });
          const n = $('.ipk-n', host);
          if (n && !RM()) LG.anim(n, [{ color: 'var(--red)' }, { color: 'var(--red)' }, { color: '' }], { duration: 1400 });
          return;
        }
        sel.push(t);
      }
      hapticSel();
      sync();
      o.onChange(sel.slice());
    });
    const inp = $('input', host);
    if (inp) inp.addEventListener('input', debounce(() => {
      const qq = NORM(inp.value.trim());
      flip(() => {
        let any = false;
        $$('.igrp', host).forEach((s) => {
          let n = 0;
          $$('.chip', s).forEach((c) => { const ok = !qq || NORM(c.dataset.k).includes(qq); c.hidden = !ok; if (ok) n++; });
          s.hidden = !n;
          if (n) any = true;
          const on = qq ? true : openG.has(s.dataset.g);
          s.classList.toggle('open', on);
          $('.igrp-h', s).setAttribute('aria-expanded', on);
        });
        $('.ipk-none', host).hidden = any;
      });
    }, 120));
    sync();
    return { get value() { return sel.slice(); } };
  }

  /* ---------- Фильтры ---------- */
  function filtersSheet() {
    const f = clone(F);
    const cnt = () => P.filter((p) => pass(p, f)).length;
    openSheet('Фильтры', `
<div class="fsec"><div class="lbl">Возраст<b id="fa"></b></div><div id="fAge"></div></div>
<div class="fsec"><div class="lbl">Расстояние<b id="fd"></b></div><div id="fDist"></div></div>
<div class="fsec"><div class="lbl">Кого показывать</div><div id="fG"></div></div>
<div class="fsec"><div class="lbl">Город</div><div id="fC"></div><p class="note">Свой город меняется в «Настройки → Данные → Город».</p></div>
<div class="fsec"><div class="group"><div class="row"><span class="grow" id="foL">Только в сети</span><span id="fO" aria-labelledby="foL"></span></div></div></div>
<div class="fsec"><div class="lbl">Интересы<b id="ft"></b></div><div id="fT"></div></div>`,
    `<button class="btn sec lgp" type="button" id="fr">Сбросить</button><button class="btn pri lgp" type="button" id="fs"></button>`, { cls: 'tall' });
    const upd = () => {
      $('#fa').textContent = f.amin + '–' + (f.amax >= 60 ? '60+' : f.amax);
      $('#fd').textContent = f.dist >= 200 ? 'любое' : 'до ' + f.dist + ' км';
      $('#ft').textContent = f.tags.length ? 'выбрано ' + f.tags.length : 'любые';
      const n = cnt();
      $('#fs').textContent = n ? `Показать ${n} ${plural(n, 'анкету', 'анкеты', 'анкет')}` : 'Нет анкет';
    };
    new LG.GlassSlider($('#fAge'), { min: 18, max: 60, step: 1, gap: 1, value: [f.amin, Math.min(60, f.amax)], labels: ['Возраст от', 'Возраст до'], onInput: ([a, b]) => { f.amin = a; f.amax = b; upd(); } });
    new LG.GlassSlider($('#fDist'), { min: 1, max: 200, step: 1, value: f.dist, labels: ['Расстояние, км'], onInput: (v) => { f.dist = v; upd(); } });
    new LG.GlassSeg($('#fG'), { label: 'Кого показывать', items: [{ k: 'f', html: 'Женщин' }, { k: 'm', html: 'Мужчин' }, { k: 'all', html: 'Всех' }], value: f.gender, onChange: (k) => { f.gender = k; upd(); } });
    new LG.GlassSeg($('#fC'), { label: 'Город', items: [{ k: 'any', html: 'Любой' }, { k: 'mine', html: `<span class="ell">${esc(cityName(S.city))}</span>` }], value: f.city, onChange: (k) => { f.city = k; upd(); } });
    new LG.GlassSwitch($('#fO'), { checked: f.online, onChange: (v) => { f.online = v; upd(); } });
    interestsPicker($('#fT'), { selected: f.tags, limit: 0, pfx: 'f', onChange: (t) => { f.tags = t; upd(); } });
    upd();
    $('#fr').onclick = () => { haptic(); F = { ...DEF_F }; store.set('filters', F); closeSheet(); renderFeed(); toast('Фильтры сброшены'); };
    $('#fs').onclick = () => { F = f; store.set('filters', F); closeSheet(); renderFeed(); haptic(); };
  }

  /* ---------- Жалоба и блокировка ---------- */
  function reportSheet(p, c, fromChat) {
    const R = ['Фейковая анкета', 'Неприемлемые фото', 'Оскорбления или угрозы', 'Спам или реклама', 'Мошенничество', 'Похоже на несовершеннолетнего', 'Другое'];
    openSheet(`Пожаловаться на ${esc(p.name)}`, `<p class="muted lead">${fem(p) ? 'Она' : 'Он'} не узнает о жалобе. Анкета сразу скроется из вашей ленты.</p>
<div class="group">${R.map((r, i) => `<button class="row opt" type="button" data-r="${i}"><span class="grow">${r}</span>${chev()}</button>`).join('')}</div>
<div class="group gap"><button class="row opt red" type="button" data-r="block">${ic('ban')}<span class="grow">Заблокировать</span></button></div>`);
    $('.sh-b', sheet).onclick = (e) => {
      const b = e.target.closest('[data-r]');
      if (!b) return;
      if (b.dataset.r === 'block') { block(p.id); closeSheet(); toast(`${p.name} ${fem(p) ? 'заблокирована' : 'заблокирован'}`); }
      else {
        D.reports.push({ id: p.id, reason: R[b.dataset.r], at: Date.now() }); D.hidden.push(p.id); save(); closeSheet(); toast('Спасибо. Жалоба отправлена модераторам, анкета скрыта');
        const ch = fromChat && D.chats[p.id] ? D.chats[p.id].msgs.slice(-12).map((m) => ({ from: m.me ? 'author' : 'target', text: m.t, at: m.at })) : [];
        toModeration('report', { reason: R[b.dataset.r], source: fromChat ? 'chat' : 'feed', target: { id: p.id, name: p.name, age: p.age, city: cityName(p.city), bio: p.bio, photo: p.ph[0] }, chat: ch });
      }
      haptic('medium');
      if (c) flyOut(c, -1, 0);
      if (fromChat) go('chats');
    };
  }
  function block(id) { if (!D.blocked.includes(id)) D.blocked.push(id); delete D.matches[id]; save(); badges(); }

  /* ---------- Premium (демо, без оплаты) ---------- */
  let plan = 1;
  function premiumSheet(why) {
    const PL = [['1 неделя', '149', '≈ 21 ⭐ в день'], ['1 месяц', '399', 'Популярный · экономия 38%'], ['3 месяца', '899', 'Выгоднее всего · экономия 54%']];
    const perks = [['eye', 'Кто вас лайкнул', 'Все симпатии без размытия'], ['undo-2', 'Вернуть анкету', 'Если пропустили случайно'], ['zap', 'Больше лайков', 'Без дневного лимита'], ['star', 'Приоритет в ленте', 'Вас видят раньше других'], ['sliders-horizontal', 'Расширенные фильтры', 'Интересы, онлайн и не только']];
    const head = { rewind: 'Вернуть анкету можно с Premium', likes: 'Посмотрите, кто вас лайкнул' }[why] || `${APP_NAME} Premium`;
    openSheet('', `<div class="pmhead"><div class="ico-big acc">${ic('crown')}</div><h2>${head}</h2><p class="muted">${D.premium ? 'Подписка активна (тестовый режим)' : 'Знакомьтесь быстрее и не упускайте симпатии'}</p></div>
<div class="perks">${perks.map(([i, a, b]) => `<div class="perk"><span class="pic">${ic(i)}</span><span><b>${a}</b><small class="muted">${b}</small></span></div>`).join('')}</div>
<div class="plans" id="plans" role="radiogroup" aria-label="Тариф">${PL.map(([a, pr, s], i) => `<button class="plan lgp${i === plan ? ' on' : ''}" type="button" role="radio" aria-checked="${i === plan}" data-p="${i}" data-grow="1.03"><span class="grow"><b>${a}</b><small>${s}</small></span><span class="pr">${pr}&nbsp;<span aria-label="звёзд Telegram">⭐</span></span></button>`).join('')}</div>
<p class="note" id="payNote">Оплата — через Telegram Stars внутри Telegram. Подписка продлевается вручную, без автосписаний.</p>`,
    `<button class="btn pri w lgp" type="button" id="buy">${D.premium ? 'Premium уже активен' : 'Оплатить в Telegram'}</button>`, { cls: 'tall' });
    $('#plans').onclick = (e) => { const b = e.target.closest('[data-p]'); if (!b) return; plan = +b.dataset.p; hapticSel(); $$('#plans .plan').forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-checked', x === b); }); };
    $('#buy').onclick = () => {
      if (D.premium) { closeSheet(); return; }
      hapticNote('warning');
      $('#payNote').innerHTML = '<b class="acc-t">Оплата пока недоступна.</b> Она откроется внутри Telegram, когда будет подключён бот и сервер счетов. Ничего не списано.';
    };
  }

  /* ---------- Симпатии ---------- */
  let likesTab = 'in';
  function renderLikes() {
    const box = $('#likesBox');
    const mt = Object.entries(D.matches).filter(([id]) => !D.blocked.includes(+id)).sort((a, b) => b[1] - a[1]);
    const inn = D.likedMe.filter(([id]) => !D.blocked.includes(id) && !D.hidden.includes(id)).sort((a, b) => b[1] - a[1]);
    const out = D.liked.filter((id) => !D.blocked.includes(id)).map((id) => [id, D.likedAt[id] || Date.now()]).sort((a, b) => b[1] - a[1]);
    const st = (id) => (D.matches[id] ? '<span class="st acc">Взаимно</span>' : '');
    let grid;
    if (likesTab === 'in') {
      grid = inn.length ? inn.map(([id, at], i) => {
        const p = byId(id), lock = !D.premium && !D.matches[id] && i > 0;
        return `<button class="lc lgp${lock ? ' locked' : ''}" type="button" data-id="${id}" data-lock="${lock ? 1 : ''}" data-grow="1.04" data-follow="0" aria-label="${lock ? 'Скрытая симпатия. Откройте с Premium' : esc(p.name) + ', ' + p.age}"><img src="${thumb(p)}" alt="" loading="lazy" decoding="async">${lock ? '' : st(id)}
<span class="cap"><b class="ell">${lock ? 'Кто-то рядом' : esc(p.name) + ', ' + p.age}</b><small>${lock ? 'Откройте с Premium' : 'лайк ' + rel(at)}</small></span>
${lock ? `<span class="lb glass photo">${ic('lock')}</span>` : D.matches[id] ? `<span class="lb glass photo">${ic('message-circle')}</span>` : `<span class="lb acc">${ic('heart', 'fill')}</span>`}</button>`;
      }).join('') : `<p class="muted gempty">Пока никто не лайкнул. Заполните профиль — так вас увидят чаще.</p>`;
    } else {
      grid = out.length ? out.map(([id, at]) => { const p = byId(id); return `<button class="lc lgp" type="button" data-id="${id}" data-grow="1.04" data-follow="0" aria-label="${esc(p.name)}, ${p.age}"><img src="${thumb(p)}" alt="" loading="lazy" decoding="async">${D.matches[id] ? st(id) : '<span class="st glass photo">Ждём ответа</span>'}<span class="cap"><b class="ell">${esc(p.name)}, ${p.age}</b><small>вы лайкнули ${rel(at)}</small></span></button>`; }).join('')
        : `<p class="muted gempty">Здесь появятся те, кого вы лайкнули в ленте.</p>`;
    }
    const locked = !D.premium && inn.filter(([id]) => !D.matches[id]).length > 1;
    box.innerHTML = `<h1>Симпатии</h1>
${mt.length ? `<h3>Пары · ${mt.length}</h3><div class="matches">${mt.map(([id]) => { const p = byId(id); return `<button class="mt lgp" type="button" data-chat="${id}" aria-label="Чат с ${esc(p.name)}"><span class="ring"><img src="${thumb(p)}" alt=""></span><span class="ell">${esc(shortName(p))}</span></button>`; }).join('')}</div>` : ''}
${locked && likesTab === 'in' ? `<button class="pbanner glass lgp" type="button" data-prem data-grow="1.03"><span class="tile acc">${ic('eye')}</span><span class="grow"><b>Узнайте, кто вас лайкнул</b><small>Все симпатии — в ${APP_NAME} Premium</small></span>${chev()}</button>` : ''}
<div id="likesSeg" class="segw"></div>
<div class="grid">${grid}</div>`;
    new LG.GlassSeg($('#likesSeg'), { label: 'Симпатии', items: [{ k: 'in', html: `Вас лайкнули · ${inn.length}` }, { k: 'out', html: `Вы лайкнули · ${out.length}` }], value: likesTab, onChange: (k) => { likesTab = k; setTimeout(() => { if (likesTab === k) renderLikes(); }, 170); } });
    box.onclick = (e) => {
      if (e.target.closest('[data-prem]')) { premiumSheet('likes'); return; }
      const ch = e.target.closest('[data-chat]');
      if (ch) { openChat(+ch.dataset.chat); return; }
      const c = e.target.closest('.lc');
      if (!c) return;
      const id = +c.dataset.id, p = byId(id);
      if (c.dataset.lock) { premiumSheet('likes'); return; }
      if (D.matches[id]) { openChat(id); return; }
      profileSheet(p, likesTab === 'in');
    };
  }
  function profileSheet(p, canLike) {
    const mine = new Set(ME.tags);
    openSheet(`${esc(p.name)}, ${p.age}`, `<div class="hero"><img src="${photo(p.ph[0])}" alt=""></div>
<p class="muted pmeta">${ic('map-pin')}<span>${esc(cityName(p.city))}${near(p) ? ' · ' + p.km + ' км' : ''} · ${esc(p.job)}</span></p><p class="pbio">${esc(p.bio)}</p>
<div class="chips">${p.tags.map((t) => `<span class="chip${mine.has(t) ? ' common' : ''}">${esc(t)}</span>`).join('')}</div>`,
    canLike && !D.liked.includes(p.id) ? `<button class="btn sec lgp" type="button" id="psN">${ic('x')}Пропустить</button><button class="btn pri lgp" type="button" id="psY">${ic('heart', 'fill')}Лайк в ответ</button>` : `<button class="btn sec w lgp" type="button" data-c>Закрыть</button>`, { cls: 'tall' });
    const y = $('#psY'), n = $('#psN');
    if (y) y.onclick = () => { D.liked.push(p.id); D.likedAt[p.id] = Date.now(); D.matches[p.id] = Date.now(); D.chats[p.id] = D.chats[p.id] || { unread: 0, msgs: [] }; save(); closeSheet(); badges(); renderLikes(); renderFeed(true); setTimeout(() => showMatch(p), 260); };
    if (n) n.onclick = () => { D.hidden.push(p.id); save(); closeSheet(); badges(); renderLikes(); };
  }

  /* ---------- Чаты ---------- */
  let q = '';
  function renderChats() {
    const box = $('#chatsBox');
    if (!$('#cq', box)) {
      box.innerHTML = `<h1>Чаты</h1><label class="sfield glass"><svg class="i"><use href="#i-search"/></svg><input id="cq" type="search" placeholder="Поиск по имени и сообщениям" aria-label="Поиск по имени и сообщениям" autocomplete="off" enterkeyhint="search" inputmode="search"></label><div id="clist" class="clist"></div>`;
      $('#cq').addEventListener('input', debounce((e) => { q = NORM(e.target.value.trim()); renderChats(); }, 150));
      $('#clist').onclick = (e) => { const b = e.target.closest('[data-id]'); b && openChat(+b.dataset.id); };
    }
    const items = Object.entries(D.chats).filter(([id]) => D.matches[id] && !D.blocked.includes(+id)).map(([id, c]) => { const last = c.msgs[c.msgs.length - 1]; return { p: byId(id), c, last, at: last ? last.at : D.matches[id] }; })
      .filter((x) => !q || NORM(x.p.name).includes(q) || x.c.msgs.some((m) => NORM(m.t).includes(q))).sort((a, b) => b.at - a.at);
    $('#clist').innerHTML = items.length ? items.map(({ p, c, last, at }) => `<button class="ci lgp" type="button" data-id="${p.id}" data-grow="1.02" data-follow="0"><img class="av" src="${thumb(p)}" alt="" decoding="async">
<span class="grow"><span class="t1"><span class="ell">${esc(p.name)}</span><time>${shortT(at)}</time></span>
<span class="t2">${last ? `<span class="ell">${last.me ? 'Вы: ' : ''}${esc(last.t)}</span>` : `<span class="cnew ell">Новая пара · напишите первым</span>`}${c.unread ? `<span class="ub" aria-label="непрочитанных: ${c.unread}">${c.unread}</span>` : last && last.me ? `<span class="rd${last.read ? ' on' : ''}">${ic(last.read ? 'check-check' : 'check')}</span>` : ''}</span></span></button>`).join('')
      : `<div class="cempty"><div class="ico-big glass">${ic(q ? 'search-x' : 'message-circle')}</div><h2>${q ? 'Ничего не найдено' : 'Пока нет чатов'}</h2><p class="muted">${q ? 'Попробуйте другое имя или слово' : 'Взаимные лайки появятся здесь — и можно будет написать'}</p></div>`;
  }

  /* ---------- Диалог ---------- */
  let cur = null, replyTo = null, typing = null;
  const chead = new LG.LiquidBar($('#chatHead'), { H: 44 });
  const hbtn = (icon, label, fn) => { const b = LG.el('button', 'hb', ic(icon)); b.type = 'button'; b.setAttribute('aria-label', label); b.title = label; b.onclick = fn; return b; };
  const HB = {
    back: hbtn('chevron-left', 'Назад', () => backAction()),
    who: (() => { const b = LG.el('button', 'who'); b.type = 'button'; b.onclick = () => profileSheet(byId(cur), false); return b; })(),
    search: hbtn('search', 'Поиск по сообщениям', () => openSearch()),
    more: hbtn('ellipsis', 'Действия', (e) => chatActions(e.currentTarget)),
    field: LG.el('label', 'hfield', `${ic('search')}<input id="csIn" type="search" placeholder="Поиск в чате" aria-label="Поиск по сообщениям" enterkeyhint="search" inputmode="search" autocomplete="off">`),
    close: hbtn('x', 'Закрыть поиск', () => closeSearch()),
  };
  const inTGBack = () => !!(TG && tgv('6.1') && TG.BackButton);
  function layoutHead(searching, anim) {
    chead.resize();
    const W = chead.W;
    const hasBack = !inTGBack();
    const L = hasBack ? 60 : 8;
    const grp = searching
      ? [{ key: 'main', l: 8, r: W - 60, el: HB.field }, { key: 'act', l: W - 52, r: W - 8, el: HB.close }]
      : [...(hasBack ? [{ key: 'back', l: 8, r: 52, el: HB.back }] : []), { key: 'main', l: L, r: W - 112, el: HB.who }, { key: 'srch', l: W - 104, r: W - 60, el: HB.search }, { key: 'act', l: W - 52, r: W - 8, el: HB.more }];
    chead.setState(grp, { animate: anim });
  }
  const msgs = $('#msgs');
  const msgIn = $('#msgIn'), sendBtn = $('#sendBtn');
  function openChat(id) {
    cur = id;
    const p = byId(id), c = (D.chats[id] = D.chats[id] || { unread: 0, msgs: [] });
    c.unread = 0;
    save();
    badges();
    HB.who.innerHTML = `<img src="${thumb(p)}" alt=""><span class="wt"><b class="ell">${esc(p.name)}</b><small>${p.on ? 'в сети' : fem(p) ? 'была недавно' : 'был недавно'}</small></span>`;
    HB.who.setAttribute('aria-label', `Профиль: ${p.name}`);
    resetSearch();
    clearReply();
    msgIn.value = '';
    syncSend();
    closeSheet();
    if (overlay && overlay !== 'chat') dropOverlay();
    go('chat');
    layoutHead(false, false);
    renderMsgs(true);
    requestAnimationFrame(() => { msgs.scrollTop = msgs.scrollHeight; });
    guardClose();
  }
  /* поиск по сообщениям */
  const SR = { q: '', n: 0, i: -1 };
  let hitK = 0;
  function hl(t) {
    if (!SR.q) return esc(t);
    const n = NORM(t), L = SR.q.length;
    let out = '', p = 0, ix;
    while ((ix = n.indexOf(SR.q, p)) !== -1) { out += esc(t.slice(p, ix)) + `<mark class="hl${hitK === SR.i ? ' cur' : ''}" data-k="${hitK}">${esc(t.slice(ix, ix + L))}</mark>`; hitK++; p = ix + L; }
    return out + esc(t.slice(p));
  }
  function renderMsgs(jump) {
    const p = byId(cur), c = D.chats[cur];
    if (!p || !c) return;
    let html = '', lastDay = '';
    hitK = 0;
    if (!c.msgs.length) html = `<div class="cfirst"><img src="${thumb(p)}" alt=""><h2>У вас пара: ${esc(p.name)}</h2><p class="muted">${new Date(D.matches[cur] || Date.now()).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' })}. Начните с чего-нибудь из ${fem(p) ? 'её' : 'его'} профиля:</p>
<div class="chips">${[`Привет, ${p.name}! 👋`, `${p.tags[0]} — это давно?`, 'Как проходит день?'].map((s) => `<button class="chip lgp" type="button" data-ice="${esc(s)}">${esc(s)}</button>`).join('')}</div></div>`;
    c.msgs.forEach((m) => {
      const d = dayLbl(m.at);
      if (d !== lastDay) { html += `<div class="day">${d}</div>`; lastDay = d; }
      html += `<div class="m ${m.me ? 'out' : 'in'}${Date.now() - m.id < 1500 ? ' new' : ''}" data-mid="${m.id}"><span class="ri">${ic('reply')}</span>${m.reply ? `<div class="q"><b>${m.reply.me ? 'Вы' : esc(p.name)}</b>${esc(m.reply.t)}</div>` : ''}${hl(m.t)}<span class="tm">${hm(m.at)}${m.me ? ic(m.read ? 'check-check' : 'check') : ''}</span></div>`;
    });
    if (typing === cur) html += '<div class="typing" role="status" aria-label="печатает"><i></i><i></i><i></i></div>';
    const nearBottom = msgs.scrollHeight - msgs.scrollTop - msgs.clientHeight < 120;
    msgs.innerHTML = html;
    if (SR.q) { SR.n = hitK; if (SR.i >= SR.n) SR.i = SR.n - 1; updCount(); }
    else if (jump || nearBottom) msgs.scrollTop = msgs.scrollHeight;
  }
  function updCount() {
    $('#sCount').textContent = !SR.q ? 'Введите слово для поиска' : SR.n ? `${SR.i + 1} из ${SR.n}` : 'Ничего не найдено';
    $('#sUp').disabled = !SR.n || SR.i <= 0;
    $('#sDn').disabled = !SR.n || SR.i >= SR.n - 1;
  }
  function goHit(i) {
    if (!SR.n) return;
    SR.i = Math.max(0, Math.min(SR.n - 1, i));
    $$('#msgs mark.cur').forEach((m) => m.classList.remove('cur'));
    const el = $(`#msgs mark[data-k="${SR.i}"]`);
    updCount();
    if (!el) return;
    el.classList.add('cur');
    const r = el.getBoundingClientRect(), br = msgs.getBoundingClientRect();
    msgs.scrollBy({ top: r.top - br.top - br.height / 2 + r.height / 2, behavior: RM() ? 'auto' : 'smooth' });
  }
  const csIn = $('#csIn', HB.field);
  const runSearch = debounce(() => {
    SR.q = NORM(csIn.value.trim());
    SR.i = -1;
    hitK = 0;
    if (!SR.q) { SR.n = 0; renderMsgs(false); updCount(); return; }
    // первое совпадение — самое новое, как в Telegram; стрелка ↑ ведёт к более старым
    let n = 0;
    D.chats[cur].msgs.forEach((m) => { const s = NORM(m.t); let p = 0, ix; while ((ix = s.indexOf(SR.q, p)) !== -1) { n++; p = ix + SR.q.length; } });
    SR.n = n;
    SR.i = n - 1;
    renderMsgs(false);
    goHit(SR.i);
  }, 100);
  function openSearch() {
    const v = vEl('chat');
    if (v.classList.contains('searching')) return;
    v.classList.add('searching');
    csIn.value = '';
    SR.q = ''; SR.n = 0; SR.i = -1;
    updCount();
    layoutHead(true, true);
    setTimeout(() => csIn.focus(), 80);
    tgBack();
  }
  function resetSearch() {
    vEl('chat').classList.remove('searching');
    csIn.value = '';
    const had = !!SR.q;
    SR.q = ''; SR.n = 0; SR.i = -1;
    return had;
  }
  function closeSearch() {
    const had = resetSearch();
    csIn.blur();
    layoutHead(false, true);
    if (had) renderMsgs(true);
    tgBack();
  }
  csIn.addEventListener('input', runSearch);
  csIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); goHit(SR.i - 1 < 0 ? SR.n - 1 : SR.i - 1); } });
  $('#sUp').onclick = () => { goHit(SR.i - 1); hapticSel(); };
  $('#sDn').onclick = () => { goHit(SR.i + 1); hapticSel(); };
  msgs.addEventListener('click', (e) => { const b = e.target.closest('[data-ice]'); if (b) { msgIn.value = b.dataset.ice; syncSend(); msgIn.focus(); } });
  /* свайп сообщения вправо — ответ */
  let sw = null;
  msgs.addEventListener('pointerdown', (e) => { const m = e.target.closest('.m'); if (m && e.clientX - app.getBoundingClientRect().left > 26) sw = { m, x: e.clientX, y: e.clientY, dx: 0, lock: 0 }; }, { passive: true });
  msgs.addEventListener('pointermove', (e) => {
    if (!sw) return;
    const dx = e.clientX - sw.x, dy = e.clientY - sw.y;
    if (!sw.lock) { if (Math.abs(dy) > 10) { sw = null; return; } if (dx > 10) sw.lock = 1; else return; }
    sw.dx = Math.max(0, Math.min(90, dx));
    sw.m.style.transition = 'none';
    sw.m.style.transform = `translateX(${LG.rubber(sw.dx, 70, 0.9).toFixed(1)}px)`;
    $('.ri', sw.m).style.opacity = Math.min(1, sw.dx / 55);
  }, { passive: true });
  const endSw = () => {
    if (!sw) return;
    const { m, dx } = sw;
    sw = null;
    m.style.transition = '';
    m.style.transform = '';
    $('.ri', m).style.opacity = 0;
    if (dx > 55) { setReply(+m.dataset.mid); haptic(); }
  };
  msgs.addEventListener('pointerup', endSw);
  msgs.addEventListener('pointercancel', endSw);
  function setReply(mid) {
    const m = D.chats[cur].msgs.find((x) => x.id === mid);
    if (!m) return;
    replyTo = { t: m.t, me: m.me };
    $('#replyWho').textContent = m.me ? 'Ответ себе' : 'Ответ ' + byId(cur).name;
    $('#replyTxt').textContent = m.t;
    $('#replyBar').classList.add('on');
    msgIn.focus();
  }
  function clearReply() { replyTo = null; $('#replyBar').classList.remove('on'); }
  $('#replyX').onclick = clearReply;
  function syncSend() {
    const has = msgIn.value.trim().length > 0;
    if (sendBtn.classList.contains('go') !== has) {
      sendBtn.classList.toggle('go', has);
      sendBtn.setAttribute('aria-label', has ? 'Отправить' : 'Записать голосовое');
      sendBtn.title = has ? 'Отправить' : 'Голосовое сообщение';
    }
    msgIn.setAttribute('enterkeyhint', FINE ? 'send' : 'enter');
    msgIn.style.height = 'auto';
    const sh = msgIn.scrollHeight;
    if (sh && msgIn.value) msgIn.style.height = Math.min(120, sh) + 'px';
  }
  msgIn.addEventListener('input', () => { syncSend(); guardClose(); });
  msgIn.addEventListener('keydown', (e) => { if (FINE && e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); send(); } });
  $('#composer').onsubmit = (e) => { e.preventDefault(); send(); };
  sendBtn.addEventListener('pointerdown', (e) => { if (msgIn.value.trim()) e.preventDefault(); }); // не терять фокус и клавиатуру
  let sending = false;
  function send() {
    unlockAudio();
    const t = msgIn.value.trim();
    if (!t) { haptic(); toast('Голосовые сообщения заработают после подключения сервера'); return; }
    if (sending) return;
    sending = true;
    setTimeout(() => (sending = false), 300);
    const c = D.chats[cur], id = cur;
    c.msgs.push({ id: Date.now(), me: 1, t: t.slice(0, 2000), at: Date.now(), reply: replyTo || undefined });
    save();
    msgIn.value = '';
    clearReply();
    syncSend();
    renderMsgs(true);
    haptic();
    guardClose();
    clearTimeout(c._t);
    c._t = setTimeout(() => demoReply(id), 1400 + Math.random() * 1200);
  }
  const REPL = ['Ха, согласна 😄', 'Звучит классно! Расскажи подробнее', 'А ты чем любишь заниматься по выходным?', 'Давай! Когда тебе удобно?', 'Интересно 🙂', 'Слушай, а какой у тебя любимый фильм?', 'Я как раз об этом думала!'];
  const chatOpen = (id) => overlay === 'chat' && cur === id;
  function demoReply(id) {
    const c = D.chats[id];
    if (!c || D.blocked.includes(id) || !D.matches[id]) return;
    c.msgs.forEach((m) => { if (m.me) m.read = 1; });
    typing = id;
    if (chatOpen(id)) renderMsgs();
    setTimeout(() => {
      typing = null;
      if (!D.chats[id]) return;
      const t = REPL[(Math.random() * REPL.length) | 0];
      c.msgs.push({ id: Date.now(), me: 0, t, at: Date.now() });
      if (!chatOpen(id)) { c.unread = (c.unread || 0) + 1; badges(); if (view === 'chats' && !overlay) renderChats(); if (S.nMsg) notify(byId(id), t); }
      else renderMsgs();
      save();
    }, 1500);
  }
  async function chatActions(anchor) {
    const p = byId(cur);
    const o = await openPop(anchor, [{ k: 'ai', icon: 'sparkles', label: 'Спросить AI' }, { k: 's', icon: 'search', label: 'Поиск по сообщениям' }, { k: 'p', icon: 'user', label: 'Смотреть профиль' }, { k: 'u', icon: 'user-x', label: 'Удалить пару' }, '-',
      { k: 'r', icon: 'flag', label: 'Пожаловаться', red: 1 }, { k: 'b', icon: 'ban', label: 'Заблокировать', red: 1 }]);
    if (o === 'ai') { AI.picked = true; openAI(p.id); }
    if (o === 's') setTimeout(openSearch, 160);
    if (o === 'p') profileSheet(p, false);
    if (o === 'u') confirmSheet('Удалить пару?', `Переписка с ${esc(p.name)} исчезнет у вас обоих.`, 'Удалить', () => { delete D.matches[p.id]; delete D.chats[p.id]; D.hidden.push(p.id); save(); badges(); go('chats'); toast('Пара удалена'); });
    if (o === 'r') reportSheet(p, null, true);
    if (o === 'b') { block(p.id); go('chats'); toast(`${p.name} ${fem(p) ? 'заблокирована' : 'заблокирован'}`); }
  }

  /* ---------- AI-помощник по переписке ----------
     Кнопка слева внизу в «Чатах» → экран-диалог с AI. Сверху — выбор, о ком говорим: AI видит только эту переписку
     и анкету собеседника. Ответы — js/ai.js (свой сервер из config.js или демо-подсказки на устройстве). */
  let AI = { ctx: null, picked: false, th: {}, ...store.get('ai', {}) };
  let aiBusy = false;
  const aiFab = $('#aiFab'), aiMsgs = $('#aiMsgs'), aiIn = $('#aiIn'), aiSend = $('#aiSend');
  const aiSave = () => store.set('ai', AI);
  const aiKey = () => (AI.ctx == null ? 'all' : String(AI.ctx));
  const aiOk = (id) => id != null && !!D.matches[id] && !!D.chats[id] && !D.blocked.includes(+id) && !!byId(+id);
  const aiP = () => (aiOk(AI.ctx) ? byId(+AI.ctx) : null);
  const chatItems = () => Object.entries(D.chats).filter(([id]) => aiOk(+id))
    .map(([id, c]) => { const last = c.msgs[c.msgs.length - 1]; return { p: byId(+id), c, last, at: last ? last.at : D.matches[id] }; }).sort((a, b) => b.at - a.at);
  function aiCtx() {
    const p = aiP();
    return {
      person: p && { name: p.name, age: p.age, g: p.g, cityName: cityName(p.city), job: p.job, bio: p.bio, tags: p.tags },
      me: { name: ME.name, tags: ME.tags, photos: ME.photos.length, bio: (ME.bio || '').length },
      chat: p ? D.chats[p.id].msgs.map((m) => ({ me: !!m.me, t: m.t, at: m.at })) : [],
    };
  }
  const aihead = new LG.LiquidBar($('#aiHead'), { H: 44 });
  const AB = {
    back: hbtn('chevron-left', 'Назад', () => backAction()),
    who: (() => { const b = LG.el('button', 'who aiwho'); b.type = 'button'; b.onclick = () => aiPicker(); return b; })(),
    more: hbtn('ellipsis', 'Действия', (e) => aiActions(e.currentTarget)),
  };
  function layoutAIHead(anim) {
    aihead.resize();
    const W = aihead.W, hasBack = !inTGBack(), L = hasBack ? 60 : 8;
    aihead.setState([...(hasBack ? [{ key: 'back', l: 8, r: 52, el: AB.back }] : []), { key: 'main', l: L, r: W - 60, el: AB.who }, { key: 'act', l: W - 52, r: W - 8, el: AB.more }], { animate: anim });
  }
  function aiWho() {
    const p = aiP();
    AB.who.innerHTML = (p ? `<img src="${thumb(p)}" alt="">` : `<span class="aitile">${ic('sparkles')}</span>`) +
      `<span class="wt"><b class="ell">${p ? esc(p.name) : 'Общие советы'}</b><small class="ell">${p ? 'AI видит этот чат' : 'без доступа к чатам'}</small></span>${ic('chevron-down', 'wch')}`;
    AB.who.setAttribute('aria-label', `О ком говорим: ${p ? p.name : 'общие советы'}. Выбрать другой чат`);
  }
  function aiQuick() {
    const p = aiP(), has = p && D.chats[p.id].msgs.length;
    const Q = p ? (has ? ['Что ответить?', 'Разбери переписку', 'Позвать на свидание', 'О чём поговорить?'] : ['Как начать разговор?', 'О чём поговорить?', 'Позвать на свидание'])
      : ['Как начать разговор?', 'Как улучшить анкету?', 'Безопасность на встрече', 'Человек не отвечает'];
    $('#aiQuick').innerHTML = Q.map((s) => `<button class="chip glass lgp" type="button" data-q="${esc(s)}">${esc(s)}</button>`).join('');
  }
  const fmtAI = (t) => esc(t).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
  function aiBubble(m, p) {
    const nw = m.at && Date.now() - m.at < 1500 ? ' new' : '';
    if (m.me) return `<div class="m out${nw}">${esc(m.t)}</div>`;
    const sug = (m.sug || []).map((s) => `<div class="sug"><p>${esc(s)}</p><span class="sug-b"><button class="lgp" type="button" data-copy="${esc(s)}">${ic('copy')}Копировать</button>${p ? `<button class="lgp acc-t" type="button" data-use="${esc(s)}">${ic('send')}В чат</button>` : ''}</span></div>`).join('');
    return `<div class="m in ai${nw}"><span class="aib">${ic('sparkles')}</span>${fmtAI(m.t)}${sug ? `<div class="sugs">${sug}</div>` : ''}</div>`;
  }
  function renderAI(jump) {
    const p = aiP(), th = AI.th[aiKey()] || [];
    const n = p ? D.chats[p.id].msgs.length : 0;
    const intro = p
      ? `Я вижу вашу переписку с ${p.name}${n ? ` (${n} ${plural(n, 'сообщение', 'сообщения', 'сообщений')})` : ''} и ${fem(p) ? 'её' : 'его'} анкету. Спросите, что ответить, как позвать на встречу или о чём поговорить — подскажу.`
      : 'Я помогу с перепиской: первое сообщение, темы, встреча, безопасность. Чтобы я видел конкретный чат — выберите человека сверху.';
    let html = `<div class="day">${AICoach.remote() ? 'AI видит только выбранный чат' : 'Демо: подсказки без нейросети'}</div>` + aiBubble({ me: 0, t: intro }, p) + th.map((m) => aiBubble(m, p)).join('');
    if (aiBusy) html += '<div class="typing" role="status" aria-label="AI думает"><i></i><i></i><i></i></div>';
    aiMsgs.innerHTML = html;
    aiQuick();
    if (jump) requestAnimationFrame(() => { aiMsgs.scrollTop = aiMsgs.scrollHeight; });
  }
  function openAI(id) {
    if (id !== undefined) AI.ctx = id;
    if (AI.ctx != null && !aiOk(AI.ctx)) AI.ctx = null;
    if (!AI.picked && id === undefined) { const it = chatItems().find((x) => x.c.msgs.length); AI.ctx = it ? it.p.id : null; }
    aiSave();
    closePop(true);
    closeSheet();
    if (overlay && overlay !== 'ai') dropOverlay();
    aiWho();
    aiIn.value = '';
    aiSync();
    go('ai');
    layoutAIHead(false);
    renderAI(true);
  }
  function aiPicker() {
    const items = chatItems(), cur = AI.ctx;
    const row = (k, img, name, sub, on) => `<button class="row" type="button" data-ctx="${k}" aria-pressed="${on}">${img}<span class="grow"><span class="ell">${name}</span><small class="ell">${sub}</small></span>${on ? ic('check', 'ok') : ''}</button>`;
    openSheet('О ком поговорим?', `<p class="lead muted">AI увидит переписку только с тем, кого вы выберете, и анкету этого человека.</p><div class="group">${items.map(({ p, c, last }) => row(p.id, `<img class="av sm" src="${thumb(p)}" alt="">`, esc(p.name),
      c.msgs.length ? `${c.msgs.length} ${plural(c.msgs.length, 'сообщение', 'сообщения', 'сообщений')} · ${last.me ? 'Вы: ' : ''}${esc(last.t)}` : 'Новая пара · ещё не переписывались', cur != null && +cur === p.id)).join('')}${row('all', `<span class="aitile sm">${ic('sparkles')}</span>`, 'Без чата — общие советы', 'Первое сообщение, анкета, безопасность', cur == null)}</div>${items.length ? '' : '<p class="note">Когда появятся пары, здесь можно будет выбрать переписку.</p>'}`, '', { cls: items.length > 4 ? 'tall' : '' });
    $('.sh-b', sheet).onclick = (e) => {
      const b = e.target.closest('[data-ctx]');
      if (!b) return;
      AI.ctx = b.dataset.ctx === 'all' ? null : +b.dataset.ctx;
      AI.picked = true;
      aiSave();
      hapticSel();
      closeSheet();
      if (overlay === 'ai') { aiWho(); layoutAIHead(true); renderAI(true); } else openAI();
    };
  }
  async function aiActions(anchor) {
    const o = await openPop(anchor, [{ k: 'pick', icon: 'users', label: 'Выбрать чат' }, { k: 'info', icon: 'info', label: 'Что видит AI' }, '-', { k: 'clear', icon: 'trash-2', label: 'Очистить разговор', red: 1 }]);
    if (o === 'pick') setTimeout(aiPicker, 160);
    if (o === 'info') aiInfo();
    if (o === 'clear') confirmSheet('Очистить разговор?', 'Советы AI по этому чату удалятся. Сама переписка останется.', 'Очистить', () => { delete AI.th[aiKey()]; aiSave(); renderAI(true); });
  }
  function aiInfo() {
    openSheet('Что видит AI', `<div class="group"><div class="row">${ic('eye')}<span class="grow">Переписку с выбранным человеком<small>Только этот чат — другие AI не видит</small></span></div><div class="row">${ic('user')}<span class="grow">Анкету собеседника<small>Имя, возраст, город, работа, описание, интересы</small></span></div><div class="row">${ic('ban')}<span class="grow">Не видит<small>Другие чаты, контакты, номер телефона, фото</small></span></div></div>
<p class="note">${AICoach.remote() ? 'Переписка отправляется на AI-сервер только в момент вопроса.' : 'Сейчас демо-режим: подсказки строятся по шаблонам прямо на устройстве, ничего никуда не отправляется.'}</p>`, '<button class="btn sec w lgp" type="button" data-c>Понятно</button>');
  }
  async function aiAsk(q) {
    q = String(q || '').trim();
    if (!q || aiBusy) return;
    const key = aiKey(), th = (AI.th[key] = AI.th[key] || []);
    th.push({ me: 1, t: q.slice(0, 1000), at: Date.now() });
    aiIn.value = '';
    aiSync();
    aiBusy = true;
    haptic();
    renderAI(true);
    let r;
    try { r = await AICoach.advise(aiCtx(), q, th.slice(-13, -1)); } catch (e) { r = { text: 'Не получилось ответить. Попробуйте ещё раз.', sug: [] }; }
    aiBusy = false;
    th.push({ me: 0, t: r.text, sug: r.sug, at: Date.now() });
    if (th.length > 60) th.splice(0, th.length - 60);
    aiSave();
    if (overlay === 'ai') renderAI(true);
  }
  function aiSync() {
    aiSend.classList.toggle('go', !!aiIn.value.trim());
    aiIn.setAttribute('enterkeyhint', FINE ? 'send' : 'enter');
    aiIn.style.height = 'auto';
    const sh = aiIn.scrollHeight;
    if (sh && aiIn.value) aiIn.style.height = Math.min(120, sh) + 'px';
  }
  async function copyText(t) {
    let ok = false;
    try { await navigator.clipboard.writeText(t); ok = true; } catch (e) {
      const ta = document.createElement('textarea');
      ta.value = t;
      ta.setAttribute('readonly', '');
      ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0';
      document.body.appendChild(ta);
      ta.select();
      try { ok = document.execCommand('copy'); } catch (_) {}
      ta.remove();
    }
    toast(ok ? 'Скопировано' : 'Не получилось скопировать');
  }
  /* «В чат»: вариант AI попадает в поле ввода диалога — не отправляется сам */
  function useInChat(t) {
    const p = aiP();
    if (!p) return;
    openChat(p.id);
    msgIn.value = t;
    syncSend();
    guardClose();
    toast('Вариант — в поле ввода');
  }
  aiIn.addEventListener('input', aiSync);
  aiIn.addEventListener('keydown', (e) => { if (FINE && e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); aiAsk(aiIn.value); } });
  $('#aiForm').onsubmit = (e) => { e.preventDefault(); aiAsk(aiIn.value); };
  aiSend.addEventListener('pointerdown', (e) => { if (aiIn.value.trim()) e.preventDefault(); });
  aiMsgs.addEventListener('click', (e) => {
    const c = e.target.closest('[data-copy]'), u = e.target.closest('[data-use]');
    if (c) { haptic(); copyText(c.dataset.copy); }
    if (u) { haptic(); useInChat(u.dataset.use); }
  });
  $('#aiQuick').addEventListener('click', (e) => { const b = e.target.closest('[data-q]'); if (b) aiAsk(b.dataset.q); });
  aiFab.onclick = () => { openAI(); if (!AI.picked) setTimeout(() => { if (overlay === 'ai' && !SH.open) aiPicker(); }, RM() ? 60 : 420); };

  /* ---------- свайп от левого края — назад, как в iOS ---------- */
  let es = null;
  document.addEventListener('pointerdown', (e) => {
    if (!overlay || SH.open || popP) return;
    const ar = app.getBoundingClientRect();
    if (e.clientX - ar.left > 24) return;
    es = { x0: e.clientX, y0: e.clientY, t: performance.now(), v: 0, dx: 0, w: ar.width, ov: vEl(overlay), un: vEl(view), lock: false };
  }, { capture: true, passive: true });
  document.addEventListener('pointermove', (e) => {
    if (!es) return;
    const dx = e.clientX - es.x0, dy = e.clientY - es.y0;
    if (!es.lock) {
      if (Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx)) { es = null; return; }
      if (dx < 10) return;
      es.lock = true;
      es.un.classList.remove('under');
      if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    }
    const t = performance.now(), d = Math.max(0, dx);
    es.v = (d - es.dx) / Math.max(1, t - es.t);
    es.t = t;
    es.dx = d;
    es.ov.style.transform = `translateX(${d}px)`;
    es.un.style.transform = `translateX(${(-28 + (d / es.w) * 28).toFixed(2)}%)`;
    es.un.style.opacity = (0.6 + 0.4 * (d / es.w)).toFixed(3);
  }, { passive: true });
  const esUp = () => {
    if (!es) return;
    const s = es;
    es = null;
    if (!s.lock) return;
    if (performance.now() - s.t > 90) s.v = 0;
    if (s.dx > s.w * 0.33 || s.v > 0.45) { haptic(); backAction(); }
    else {
      LG.anim(s.ov, [{ transform: s.ov.style.transform }, { transform: 'translateX(0)' }], { duration: 300, easing: PUSH });
      s.ov.style.transform = '';
      s.un.style.transform = '';
      s.un.style.opacity = '';
      s.un.classList.add('under');
    }
  };
  document.addEventListener('pointerup', esUp);
  document.addEventListener('pointercancel', esUp);

  /* ---------- уведомления внутри приложения (демо) ---------- */
  let ac = null;
  /* Звук. AudioContext не создаём в момент лайка или мэтча: на Android это подвешивает экран (в профиле — 190 мс при замедлении ×6).
     Он создаётся при первом звуке, уже после анимации баннера. */
  function unlockAudio() {}
  function chime() {
    if (!S.nSound) return;
    setTimeout(() => {
      try {
        if (!ac) { const C = window.AudioContext || window.webkitAudioContext; ac = C ? new C() : null; }
        if (!ac) return;
        if (ac.state === 'suspended') ac.resume().then(play, () => {}); else play();
      } catch (e) {}
    }, ac ? 300 : 700); // первый раз — после анимации баннера: создание AudioContext на Android занимает десятки мс
  }
  function play() {
    try {
      const t = ac.currentTime;
      [880, 1320].forEach((f, i) => { const o = ac.createOscillator(), gg = ac.createGain(); o.type = 'sine'; o.frequency.value = f; gg.gain.setValueAtTime(0, t + i * 0.09); gg.gain.linearRampToValueAtTime(0.12, t + i * 0.09 + 0.01); gg.gain.exponentialRampToValueAtTime(0.001, t + i * 0.09 + 0.25); o.connect(gg); gg.connect(ac.destination); o.start(t + i * 0.09); o.stop(t + i * 0.09 + 0.3); });
    } catch (e) {}
  }
  function notify(p, text) {
    banner({ imgs: [thumb(p)], badge: 'message-circle', title: p.name, text: S.nPreview ? text : 'Новое сообщение',
      label: `Сообщение от ${p.name}${S.nPreview ? ': ' + text : ''}. Открыть чат`, ms: 4200, onTap: () => { closePop(true); closeSheet(); openChat(p.id); } });
    if (S.nSound) chime();
    if (S.nVibe) hapticNote('success');
  }

  /* ---------- Профиль ---------- */
  let draft = null, dirty = false, errs = {};
  const FL = { name: 'Имя', age: 'Возраст', job: 'Работа или учёба' };
  function completion(m) { const c = [m.photos.length >= 1, m.photos.length >= 3, !!m.name, !!m.age, !!S.city, !!m.job, m.bio.length >= 20, m.tags.length >= 3]; return Math.round((c.filter(Boolean).length / c.length) * 100); }
  function renderProfile() {
    if (!draft) { draft = clone(ME); dirty = false; errs = {}; }
    const m = draft, box = $('#profileBox'), st = box.scrollTop;
    box.innerHTML = `<h1>Профиль</h1>
<div class="phero" id="pHero"></div>
<div class="group pcomp" id="pComp"></div>
<h3 id="phH"></h3>
<div class="photos" id="phs"></div>
<p class="note">Нажмите на фото, чтобы сделать его главным или переставить.</p>
<h3>О себе</h3>
<div class="group form" id="form">
<label class="field" data-f="name"><span>Имя</span><input name="name" maxlength="30" placeholder="Как вас зовут" autocomplete="given-name" autocapitalize="words" enterkeyhint="next"></label>
<label class="field" data-f="age"><span>Возраст</span><input name="age" inputmode="numeric" pattern="[0-9]*" maxlength="2" placeholder="От 18 лет" enterkeyhint="next"></label>
<button class="field fbtn" id="pcity" type="button"><span>Город</span><span class="fv"><span class="ell" id="pcityV"></span>${chev()}</span></button>
<label class="field" data-f="job"><span>Работа или учёба</span><input name="job" maxlength="50" placeholder="Например, дизайнер" autocapitalize="sentences" enterkeyhint="next"></label>
<label class="field" data-f="bio"><span>Пару слов о себе · 0/300</span><textarea name="bio" rows="3" maxlength="300" placeholder="Что вы любите, что ищете" autocapitalize="sentences" enterkeyhint="done"></textarea></label>
</div>
<h3 id="pIntH"></h3>
<div id="pInt"></div>
<p class="note">Анкеты и переписка в этой версии демонстрационные: данные хранятся только на этом устройстве. Сервер, вход через Telegram и оплата подключаются отдельно.</p>`;
    $$('#form [name]').forEach((el) => { el.value = m[el.name] || ''; });
    $('#pcityV').textContent = cityName(S.city);
    applyErrs();
    renderHero();
    renderComp();
    renderPhotos();
    updIntH();
    interestsPicker($('#pInt'), { selected: m.tags, limit: MAX_INTERESTS, search: true, pfx: 'p', after: '#profileBox > .note:last-child', onChange: (t) => { m.tags = t; updIntH(); renderComp(); markDirty(); } });
    $$('#form [name]').forEach((el) => {
      el.addEventListener('input', () => {
        let v = el.value;
        if (el.name === 'age') { v = v.replace(/\D/g, ''); if (v !== el.value) el.value = v; }
        m[el.name] = v;
        if (errs[el.name]) { delete errs[el.name]; applyErrs(); }
        if (el.name === 'bio') updBio();
        renderHero();
        renderComp();
        markDirty();
      });
      el.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter' || el.tagName === 'TEXTAREA') return;
        e.preventDefault();
        const order = ['name', 'age', 'job', 'bio'];
        const nx = $(`#form [name="${order[order.indexOf(el.name) + 1]}"]`);
        nx ? nx.focus() : el.blur();
      });
    });
    updBio();
    $('#pcity').onclick = () => openCity('profile');
    box.scrollTop = st;
    syncSave();
  }
  function updBio() { const l = $('#form [data-f=bio] > span'); if (l && !errs.bio) l.textContent = 'Пару слов о себе · ' + draft.bio.length + '/300'; }
  function updIntH() { $('#pIntH').textContent = `Интересы · ${draft.tags.length} из ${MAX_INTERESTS}`; }
  function applyErrs() {
    $$('#form .field[data-f]').forEach((f) => {
      const k = f.dataset.f;
      f.classList.toggle('err', !!errs[k]);
      const l = $(':scope > span', f);
      if (errs[k]) l.textContent = errs[k];
      else if (k === 'bio') l.textContent = 'Пару слов о себе · ' + (draft ? draft.bio.length : 0) + '/300';
      else l.textContent = FL[k];
      const inp = $('[name]', f);
      if (inp) inp.setAttribute('aria-invalid', errs[k] ? 'true' : 'false');
    });
  }
  function renderHero() {
    const m = draft;
    const h = $('#pHero');
    if (!h) return;
    const img = m.photos[0];
    if (!h.firstChild || h.dataset.src !== (img || '')) {
      h.dataset.src = img || '';
      h.innerHTML = (img ? `<img src="${img}" alt="Главное фото">` : `<div class="ph0">${ic('user')}</div>`) + `<div class="cap"><h2 class="ell" id="pHn"></h2><p class="ell" id="pHm"></p></div>`;
    }
    $('#pHn').textContent = (m.name || 'Ваше имя') + (m.age ? ', ' + m.age : '');
    $('#pHm').textContent = cityName(S.city) + (m.job ? ' · ' + m.job : '');
  }
  function renderComp() {
    const pc = completion(draft);
    const el = $('#pComp');
    if (!el) return;
    if (!el.firstChild) el.innerHTML = `<div class="comp-st"><b></b><div class="meter" role="progressbar" aria-label="Заполненность профиля" aria-valuemin="0" aria-valuemax="100"><i></i></div><span class="muted"></span></div>`;
    $('b', el).textContent = pc + '%';
    $('.meter', el).setAttribute('aria-valuenow', pc);
    $('.meter i', el).style.transform = `scaleX(${pc / 100})`;
    $('span.muted', el).textContent = pc < 100 ? 'заполните профиль' : 'готово';
  }
  function renderPhotos() {
    const m = draft;
    $('#phH').textContent = `Фото · ${m.photos.length} из 6`;
    $('#phs').innerHTML = m.photos.map((s, i) => `<div class="pt${ME.photos.includes(s) ? '' : ' new'}" data-i="${i}"><button class="pt-b" type="button" data-open="${i}" aria-label="Фото ${i + 1}${i === 0 ? ', главное' : ''}. Действия"><img src="${s}" alt=""></button>${i === 0 ? '<span class="mn glass photo">Главное</span>' : ''}<button class="del cbtn glass photo lgp" type="button" data-del="${i}" aria-label="Удалить фото ${i + 1}" title="Удалить фото">${ic('x')}</button></div>`).join('') +
      (m.photos.length < 6 ? `<label class="pt add lgp" data-grow="1.04" data-follow="0">${ic('image-plus')}<span>Добавить фото</span><input type="file" accept="image/jpeg,image/png,image/webp,image/heic" multiple hidden id="up" aria-label="Добавить фото"></label>` : '');
    $('#phs').onclick = (e) => {
      const d = e.target.closest('[data-del]');
      if (d) { e.preventDefault(); m.photos.splice(+d.dataset.del, 1); haptic(); photosChanged(); return; }
      const t = e.target.closest('[data-open]');
      if (t) photoSheet(+t.dataset.open);
    };
    const up = $('#up');
    if (up) up.onchange = async () => {
      const fs = Array.from(up.files).slice(0, 6 - m.photos.length);
      for (const f of fs) {
        if (!/^image\//.test(f.type)) { toast('Можно загружать только изображения'); continue; }
        if (f.size > 15e6) { toast('Фото больше 15 МБ'); continue; }
        try { m.photos.push(await shrink(f)); } catch (err) { toast('Не удалось открыть фото'); }
      }
      photosChanged();
    };
  }
  function photosChanged() { renderPhotos(); renderHero(); renderComp(); markDirty(); }
  function syncSave() { $('#saveBar').classList.toggle('on', dirty); vEl('profile').classList.toggle('dirty', dirty); document.body.classList.toggle('saving', dirty && view === 'profile'); }
  $('#pSave').onclick = () => saveProfile();
  $('#pCancel').onclick = () => { draft = null; dirty = false; renderProfile(); guardClose(); haptic(); };
  function markDirty() { TABKEY.profile = null; if (!dirty) { dirty = true; syncSave(); } guardClose(); }
  function saveProfile() {
    const m = draft;
    errs = {};
    if (m.name.trim().length < 2) errs.name = 'Имя: минимум 2 буквы';
    const a = +m.age;
    if (!a || a < 18 || a > 99) errs.age = 'Возраст: от 18 до 99';
    if (m.bio.length > 300) errs.bio = 'Не больше 300 символов';
    if (Object.keys(errs).length) { applyErrs(); toast('Проверьте выделенные поля'); hapticNote('error'); return; }
    if (!m.photos.length) { toast('Добавьте хотя бы одно фото'); hapticNote('error'); return; }
    m.name = m.name.trim();
    ME = clone(m);
    if (store.set('me', ME)) toast('Профиль сохранён'); else toast('Сохранено до перезагрузки: на устройстве мало места');
    $$('#form [name]').forEach((el) => el.blur());
    draft = null;
    dirty = false;
    renderProfile();
    haptic('medium');
    guardClose();
    renderFeed(true);
    profileToModeration('edit');
  }
  function shrink(file) {
    return new Promise((res, rej) => {
      const u = URL.createObjectURL(file), im = new Image();
      im.onload = () => { const k = Math.min(1, 900 / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = (im.width * k) | 0; c.height = (im.height * k) | 0; c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(u); res(c.toDataURL('image/jpeg', 0.82)); };
      im.onerror = rej;
      im.src = u;
    });
  }
  function photoSheet(i) {
    const m = draft, n = m.photos.length;
    openSheet('Фото ' + (i + 1), `<div class="hero"><img src="${m.photos[i]}" alt=""></div><div class="group gap">
${i ? `<button class="row opt" type="button" data-o="main">${ic('star')}<span class="grow">Сделать главным</span></button>` : ''}${i ? `<button class="row opt" type="button" data-o="l">${ic('chevron-left')}<span class="grow">Переместить левее</span></button>` : ''}${i < n - 1 ? `<button class="row opt" type="button" data-o="r">${ic('chevron-right')}<span class="grow">Переместить правее</span></button>` : ''}
<button class="row opt red" type="button" data-o="d">${ic('trash-2')}<span class="grow">Удалить</span></button></div>`);
    $('.sh-b', sheet).onclick = (e) => {
      const b = e.target.closest('[data-o]');
      if (!b) return;
      const o = b.dataset.o, A = m.photos;
      if (o === 'main') A.unshift(A.splice(i, 1)[0]);
      if (o === 'l') [A[i - 1], A[i]] = [A[i], A[i - 1]];
      if (o === 'r') [A[i + 1], A[i]] = [A[i], A[i + 1]];
      if (o === 'd') A.splice(i, 1);
      haptic();
      closeSheet();
      photosChanged();
    };
  }

  /* ---------- Выбор города: список частями, поиск по названию, прозвищу и региону ---------- */
  let cityQ = '', cityTok = 0;
  const cityList = $('#cityList'), cityIn = $('#cityIn');
  function renderCities() {
    const tok = ++cityTok;
    const qq = cityQ;
    const list = qq ? CITIES.filter((c) => c.k.includes(qq) || c.kn.includes(qq) || c.kr.includes(qq)) : CITIES;
    if (!list.length) {
      cityList.innerHTML = `<div class="cempty"><div class="ico-big glass">${ic('map-pin')}</div><h2>Ничего не найдено</h2><p class="muted">В списке только города России. Проверьте название или попробуйте сокращение — например, «Питер» или «ЕКБ».</p></div>`;
      return;
    }
    const big = list.filter((c) => c.pop >= 1e6).sort((a, b) => b.pop - a.pop);
    const rest = list.filter((c) => c.pop < 1e6).sort((a, b) => a.name.localeCompare(b.name, 'ru'));
    const row = (c) => `<button class="crow" type="button" data-id="${c.id}" role="option" aria-selected="${c.id === +S.city}"><span class="grow"><b class="ell">${esc(c.name)}</b><small class="ell">${esc(c.reg)}</small></span>${c.id === +S.city ? ic('check', 'ok') : ''}</button>`;
    const parts = [];
    if (big.length) { parts.push(`<div class="csec">Крупные города</div>`); big.forEach((c) => parts.push(row(c))); }
    if (rest.length) {
      if (qq) { parts.push(`<div class="csec">Все города · ${rest.length}</div>`); rest.forEach((c) => parts.push(row(c))); }
      else { let L = ''; rest.forEach((c) => { const l = c.name[0].toUpperCase(); if (l !== L) { L = l; parts.push(`<div class="csec">${l}</div>`); } parts.push(row(c)); }); }
    }
    // первые строки сразу, остальное — порциями в свободное время
    cityList.innerHTML = parts.slice(0, 70).join('');
    let i = 70;
    const more = () => {
      if (tok !== cityTok || i >= parts.length) return;
      cityList.insertAdjacentHTML('beforeend', parts.slice(i, i + 160).join(''));
      i += 160;
      idle(more);
    };
    idle(more);
  }
  function openCity(from) { cityFrom = from; cityQ = ''; cityIn.value = ''; renderCities(); cityList.scrollTop = 0; go('city'); }
  cityIn.addEventListener('input', debounce(() => { cityQ = NORM(cityIn.value.trim()); renderCities(); cityList.scrollTop = 0; }, 140));
  cityList.onclick = (e) => {
    const b = e.target.closest('[data-id]');
    if (!b) return;
    S.city = +b.dataset.id;
    saveSettings();
    haptic();
    cityIn.blur();
    go(cityFrom);
    renderFeed(true);
    if (cityFrom === 'profile') { $('#pcityV') && ($('#pcityV').textContent = cityName(S.city)); if (draft) { renderHero(); renderComp(); } }
    if (cityFrom === 'settings') renderSettings();
    toast('Город: ' + cityName(S.city));
  };
  $('#cityBack').onclick = () => backAction();

  /* ---------- Настройки ---------- */
  const canFull = () => MOBILE_TG && tgv('8.0') && typeof TG.requestFullscreen === 'function';
  function renderSettings() {
    const box = $('#setBox'), st = box.scrollTop;
    const sw = (key, label, sub, o = {}) => `<div class="row${o.hidden ? ' hide' : ''}"${o.id ? ` id="${o.id}"` : ''}><span class="grow" id="l-${key}">${label}${sub ? `<small>${sub}</small>` : ''}</span><span class="swh" data-s="${key}" aria-labelledby="l-${key}"></span></div>`;
    const navr = (id, label, val, o = {}) => `<button class="row${o.red ? ' red' : ''}" type="button" id="${id}">${o.icon ? ic(o.icon, o.ic || '') : ''}<span class="grow">${label}</span>${val != null ? `<span class="val ell">${val}</span>` : ''}${o.red ? '' : chev()}</button>`;
    box.innerHTML = `<h1>Настройки</h1>
<h3>Оформление</h3>
<div class="group">
  ${sw('thSys', 'Как в системе', 'Тема ' + (TG ? 'Telegram' : 'устройства'))}
  ${sw('thDark', 'Тёмная тема', '', { hidden: S.theme === 'system', id: 'thDarkRow' })}
  <div class="segrow"><span>Размер шрифта в чате</span><div id="sgFont"></div></div>
  <div class="segrow"><span>Эффект стекла</span><div id="sgGlass"></div></div>
  ${sw('rt', 'Уменьшить прозрачность', 'Сплошной фон вместо стекла — быстрее на слабых устройствах')}
  ${sw('contrast', 'Повысить контраст', 'Чёткие края у стекла и более тёмный текст')}
</div>
<h3>Поведение</h3>
<div class="group">
  ${sw('haptic', 'Виброотклик', 'Лёгкая вибрация при нажатиях')}
  ${sw('motion', 'Уменьшить анимации', 'Также учитывается системная настройка')}
  ${sw('full', 'Полноэкранный режим', canFull() ? 'Без шапки Telegram на телефоне' : 'Доступно в Telegram на телефоне')}
</div>
<h3>Уведомления</h3>
<div class="group">
  ${sw('nMsg', 'Новые сообщения')}
  ${sw('nMatch', 'Новые пары')}
  ${sw('nSound', 'Звук')}
  ${sw('nVibe', 'Вибрация')}
  ${sw('nPreview', 'Предпросмотр текста', 'Показывать текст сообщения в уведомлении')}
</div>
<h3>Аккаунт</h3>
<div class="group">
  ${navr('pm', `${APP_NAME} Premium`, D.premium ? 'активен' : 'не подключён', { icon: 'crown', ic: 'acc-t' })}
  ${sw('tp', 'Тестовый Premium', 'Для проверки функций, без оплаты')}
  ${['missed', 'unknown'].includes(homeSt) ? navr('hs', 'Добавить на главный экран', null, { icon: 'smartphone', ic: 'acc-t' }) : homeSt === 'added' ? `<div class="row">${ic('check', 'ok')}<span class="grow">Ярлык на главном экране</span></div>` : ''}
  ${navr('bl', 'Заблокированные', D.blocked.length, { icon: 'ban' })}
</div>
<h3>Данные</h3>
<div class="group">
  ${navr('cityRow', 'Город', esc(cityName(S.city)))}
  ${navr('clr', 'Очистить кэш и локальные данные', null, { red: 1 })}
  ${navr('rst', 'Сбросить все настройки', null, { red: 1 })}
</div>
<h3>О приложении</h3>
<div class="group">
  <button class="row" type="button" id="ver"><span class="grow">Версия</span><span class="val">${APP_VERSION} · демо</span></button>
  ${navr('sup', 'Поддержка', 'написать')}
</div>
<p class="note">Настройки сохраняются ${TG && tgv('6.9') ? 'в облаке Telegram и на устройстве' : 'на этом устройстве'}. Список городов — открытая база hflabs/city (население — оценка конца 2010-х).</p>`;
    box.scrollTop = st;
    const val = { thSys: S.theme === 'system', thDark: effDark(), tp: D.premium };
    const SW = {};
    $$('.swh', box).forEach((h) => {
      const k = h.dataset.s;
      SW[k] = new LG.GlassSwitch(h, { checked: k in val ? val[k] : !!S[k], onChange: (v) => onSw(k, v) });
    });
    if (!canFull()) SW.full.disabled = true;
    function onSw(k, v) {
      if (k === 'thSys') {
        S.theme = v ? 'system' : effDark() ? 'dark' : 'light';
        saveSettings();
        applySettings(true);
        $('#thDarkRow').classList.toggle('hide', v);
        SW.thDark.setChecked(effDark());
        return;
      }
      if (k === 'thDark') { S.theme = v ? 'dark' : 'light'; saveSettings(); applySettings(true); return; }
      if (k === 'tp') { D.premium = v; save(); toast(v ? 'Тестовый Premium включён' : 'Тестовый Premium выключен'); const pv = $('#pm .val'); if (pv) pv.textContent = v ? 'активен' : 'не подключён'; TABKEY.likes = null; return; }
      S[k] = v;
      saveSettings();
      if (['rt', 'motion', 'contrast'].includes(k)) applySettings(false);
      if (k === 'nSound' && v) unlockAudio();
      if (k === 'full' && canFull()) { try { v ? TG.requestFullscreen() : TG.exitFullscreen(); } catch (e) {} }
    }
    new LG.GlassSeg($('#sgFont'), { label: 'Размер шрифта в чате', items: [{ k: 's', html: '<span class="fa fa-s">A</span>', label: 'Маленький' }, { k: 'm', html: '<span class="fa fa-m">A</span>', label: 'Средний' }, { k: 'l', html: '<span class="fa fa-l">A</span>', label: 'Крупный' }], value: S.font, onChange: (k) => { S.font = k; saveSettings(); applySettings(false); } });
    new LG.GlassSeg($('#sgGlass'), { label: 'Эффект стекла', items: [{ k: 'low', html: 'Слабый' }, { k: 'mid', html: 'Средний' }, { k: 'high', html: 'Сильный' }], value: S.glass, onChange: (k) => { S.glass = k; saveSettings(); applySettings(false); } });
    $('#pm').onclick = () => premiumSheet();
    const hs = $('#hs');
    if (hs) hs.onclick = () => { try { TG.addToHomeScreen(); } catch (e) { toast('Ваша версия Telegram не поддерживает ярлыки'); } };
    $('#bl').onclick = blockedSheet;
    $('#cityRow').onclick = () => openCity('settings');
    $('#clr').onclick = () => confirmSheet('Очистить данные?', 'Лайки, пары, переписка, фильтры, профиль и кэш изображений будут удалены с этого устройства. Настройки останутся.', 'Очистить', clearData);
    $('#rst').onclick = () => confirmSheet('Сбросить настройки?', 'Тема, стекло, шрифт, уведомления и город вернутся к значениям по умолчанию.', 'Сбросить', resetSettings);
    let vt = 0, vT = 0;
    $('#ver').onclick = () => { const n = performance.now(); vt = n - vT < 600 ? vt + 1 : 1; vT = n; if (vt >= 5) { vt = 0; diagSheet(); } };
    $('#sup').onclick = () => supportSheet();
  }
  /* Диагностика экрана: 5 нажатий на «Версия». Помогает понять, что сообщает телефон, если вёрстка снова съедет. */
  function diagSheet() {
    const W = TG || {}, s = W.safeAreaInset || {}, c = W.contentSafeAreaInset || {}, f = (o) => `${o.top || 0}/${o.bottom || 0}/${o.left || 0}/${o.right || 0}`;
    const L = [
      ['Окно', `${innerWidth}×${innerHeight}, dpr ${devicePixelRatio}`],
      ['visualViewport', vv ? `${Math.round(vv.width)}×${Math.round(vv.height)}` : '—'],
      ['Приложение', `${app.clientWidth}×${app.clientHeight}`],
      ['Отступы сверху/снизу', `${probe.offsetTop} / ${probe.offsetHeight} px`],
      ['Telegram', TG ? `${W.platform} ${W.version}, ${W.isFullscreen ? 'полный экран' : W.isExpanded ? 'развёрнут' : 'не развёрнут'}` : 'нет'],
      ['viewport TG', TG ? `${W.viewportHeight} / stable ${W.viewportStableHeight}` : '—'],
      ['safeArea TG', TG ? f(s) : '—'], ['contentSafeArea TG', TG ? f(c) : '—'],
      ['Режим стекла', `${root.dataset.perf}${root.hasAttribute('data-nobd') ? ', без blur' : ''}`],
    ];
    const txt = L.map(([k, v]) => k + ': ' + v).join('\n') + '\n' + navigator.userAgent;
    openSheet('Диагностика', `<div class="group">${L.map(([k, v]) => `<div class="row"><span class="grow">${k}</span><span class="val">${esc(v)}</span></div>`).join('')}</div><p class="note">${esc(navigator.userAgent)}</p>`,
      '<button class="btn sec lgp" type="button" data-c>Закрыть</button><button class="btn pri lgp" type="button" id="dgCopy">Скопировать</button>');
    $('#dgCopy').onclick = () => copyText(txt);
  }
  function clearData() {
    ['data', 'filters', 'me', 'ai', 'reg'].forEach((k) => store.del(k));
    AI = { ctx: null, picked: false, th: {} };
    RAS.forEach((u) => { if (String(u).startsWith('blob:')) URL.revokeObjectURL(u); });
    RAS.clear();
    P.forEach((p) => (p._ph = null));
    D = seed(); F = { ...DEF_F }; ME = DEF_ME(); draft = null; dirty = false;
    DV++;
    syncSave(); resetSearch(); cur = null; msgIn.value = '';
    renderFeed(); badges(); renderSettings(); guardClose();
    toast('Локальные данные очищены');
    setTimeout(openReg, 300);
  }
  function resetSettings() {
    const wasFull = S.full;
    S = { ...DEF_S };
    saveSettings();
    applySettings(true);
    renderSettings();
    renderFeed(true);
    syncSend();
    if (!wasFull && canFull()) { try { TG.requestFullscreen(); } catch (e) {} }
    toast('Настройки сброшены');
  }
  function blockedSheet() {
    const L = D.blocked.map(byId).filter(Boolean);
    openSheet('Заблокированные', L.length ? `<div class="group">${L.map((p) => `<div class="row"><img class="av sm" src="${thumb(p)}" alt=""><span class="grow ell">${esc(p.name)}</span><button class="btn sec sm lgp" type="button" data-u="${p.id}">Разблокировать</button></div>`).join('')}</div>` : '<p class="muted lead">Здесь никого нет.</p>');
    $('.sh-b', sheet).onclick = (e) => { const b = e.target.closest('[data-u]'); if (!b) return; D.blocked = D.blocked.filter((x) => x !== +b.dataset.u); save(); closeSheet(); renderSettings(); renderFeed(true); badges(); haptic(); };
  }
  const RENDER = { likes: renderLikes, chats: renderChats, profile: renderProfile, settings: renderSettings };

  /* ---------- Telegram: кнопка «Назад», безопасные зоны, подтверждение закрытия ---------- */
  const isOpen = () => !!popP || SH.open || !!overlay || (REG.open && REG.i > 0);
  function tgBack() { if (!TG || !tgv('6.1') || !TG.BackButton) return; try { isOpen() ? TG.BackButton.show() : TG.BackButton.hide(); } catch (e) {} }
  function backAction() {
    if (REG.open) { if (popP || SH.open) { if (!closePop()) closeSheet(); return true; } if (REG.i > 0) { regGo(REG.i - 1); return true; } return false; }
    if (closePop()) return true;
    if (SH.open) { closeSheet(); return true; }
    if (overlay === 'chat' && vEl('chat').classList.contains('searching')) { closeSearch(); return true; }
    if (overlay === 'chat') { msgIn.blur(); go(view); if (view === 'chats') renderChats(); return true; }
    if (overlay === 'ai') { aiIn.blur(); go(view); return true; }
    if (overlay === 'city') { cityIn.blur(); go(cityFrom); return true; }
    return false;
  }
  function guardClose() {
    if (!TG || !tgv('6.2')) return;
    const need = !!(msgIn.value.trim() || dirty);
    try { need ? TG.enableClosingConfirmation() : TG.disableClosingConfirmation(); } catch (e) {}
  }
  function safeArea() {
    if (!TG) return;
    const s = TG.safeAreaInset || {}, c = TG.contentSafeAreaInset || {}, r = root.style;
    r.setProperty('--tg-sa-top', (s.top || 0) + (c.top || 0) + 'px');
    r.setProperty('--tg-sa-bottom', (s.bottom || 0) + (c.bottom || 0) + 'px');
    r.setProperty('--tg-sa-left', (s.left || 0) + (c.left || 0) + 'px');
    r.setProperty('--tg-sa-right', (s.right || 0) + (c.right || 0) + 'px');
  }
  (function initTG() {
    if (!TG) return;
    try {
      paintTG();
      safeArea();
      TG.BackButton && TG.BackButton.onClick(backAction);
      TG.onEvent('themeChanged', () => { if (S.theme === 'system') applySettings(true); });
      ['safeAreaChanged', 'contentSafeAreaChanged', 'fullscreenChanged'].forEach((ev) => TG.onEvent(ev, () => { safeArea(); fitApp(); requestAnimationFrame(() => { layoutHead(vEl('chat').classList.contains('searching'), false); if (overlay === 'ai') layoutAIHead(false); }); }));
      TG.onEvent('fullscreenFailed', () => { try { TG.expand(); } catch (e) {} });
      TG.onEvent('viewportChanged', (e) => { if (!e || e.isStateStable !== false) fitApp(); });
      TG.onEvent('activated', () => badges());
      if (tgv('7.0') && TG.SettingsButton) { TG.SettingsButton.show(); TG.SettingsButton.onClick(() => { closeSheet(); if (overlay) hideOverlay('settings'); go('settings'); }); }
      const u = TG.initDataUnsafe && TG.initDataUnsafe.user;
      if (u && !ME.name && !store.get('me', null)) ME.name = u.first_name || '';
      // настройки из облака Telegram: если отличаются от локальных — применяем
      if (tgv('6.9') && TG.CloudStorage) TG.CloudStorage.getItem('settings', (err, v) => {
        if (err || !v) return;
        try {
          const c = { ...DEF_S, ...JSON.parse(v) };
          if (JSON.stringify(c) !== JSON.stringify(S)) { S = c; if (!CMAP.has(+S.city)) S.city = DEF_S.city; store.set('settings', S); SV++; applySettings(false); renderFeed(true); if (view === 'settings') renderSettings(); }
        } catch (e) {}
      });
      if (tgv('8.0') && TG.checkHomeScreenStatus) {
        TG.checkHomeScreenStatus((st) => { homeSt = st; if (view === 'settings') renderSettings(); });
        TG.onEvent('homeScreenAdded', () => { homeSt = 'added'; toast(`Ярлык ${APP_NAME} добавлен на главный экран`); if (view === 'settings') renderSettings(); });
      }
    } catch (e) { console.warn('TG init', e); }
  })();

  /* ---------- Высота приложения = видимая область ----------
     По умолчанию #app занимает весь WebView (top/bottom 0 в CSS) — на Android это и есть экран над клавиатурой.
     iOS: клавиатура не меняет layout viewport — берём visualViewport. Telegram не развёрнут — его viewportStableHeight.
     Переменной --tg-viewport-stable-height не пользуемся: на Android в полноэкранном режиме она больше экрана. */
  const vv = window.visualViewport;
  function fitApp() {
    const ih = innerHeight;
    let h = ih;
    const kb = document.body.classList.contains('kb');
    if (vv && kb && vv.height < h - 60) h = vv.height;
    const st = TG && TG.isExpanded === false ? +TG.viewportStableHeight : 0;
    if (st > 200 && st < h - 1) h = st;
    h = Math.round(h);
    app.style.height = h < ih - 1 ? h + 'px' : '';
    if (kb) {
      if (scrollY) window.scrollTo(0, 0);
      if (overlay === 'chat' && !SR.q) msgs.scrollTop = msgs.scrollHeight;
      if (overlay === 'ai') aiMsgs.scrollTop = aiMsgs.scrollHeight;
    }
  }
  const kbFit = fitApp;
  if (vv) vv.addEventListener('resize', fitApp);
  fitApp();

  addEventListener('resize', () => fitApp());
  addEventListener('resize', debounce(() => { if (overlay === 'chat') layoutHead(vEl('chat').classList.contains('searching'), false); if (overlay === 'ai') layoutAIHead(false); lenses(); }, 120));
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { if (backAction()) e.preventDefault(); return; }
    if (view === 'feed' && !overlay && !document.body.classList.contains('kb') && !SH.open && !isText(e.target)) {
      const c = curCard();
      if (e.key === 'ArrowDown' || e.key === 'PageDown') { e.preventDefault(); feed.scrollBy({ top: feed.clientHeight, behavior: RM() ? 'auto' : 'smooth' }); }
      if (e.key === 'ArrowUp' || e.key === 'PageUp') { e.preventDefault(); feed.scrollBy({ top: -feed.clientHeight, behavior: RM() ? 'auto' : 'smooth' }); }
      if (c && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) showPhoto(c, +$('.ph', c).dataset.i + (e.key === 'ArrowRight' ? 1 : -1));
    }
  });
  app.addEventListener('scroll', () => { if (app.scrollLeft || app.scrollTop) { app.scrollLeft = 0; app.scrollTop = 0; } }, { passive: true });

  /* вкладки заранее отрисовываются в свободное время — первый переход без задержки */
  function prerender() {
    const left = Object.keys(RENDER).filter((v) => v !== view && TABKEY[v] !== v + ':' + DV + ':' + SV + ':' + homeSt + ':' + ((Date.now() / 6e4) | 0));
    if (!left.length) return;
    idle(() => {
      const v = left[0];
      if (v === view) return prerender();
      TABKEY[v] = v + ':' + DV + ':' + SV + ':' + homeSt + ':' + ((Date.now() / 6e4) | 0);
      try { RENDER[v](); } catch (e) { console.error(e); }
      prerender();
    });
  }

  /* ---------- Связь с модерацией: жалобы, обращения, анкеты на проверку ----------
     С API_BASE (config.js) — на свой сервер (папка server/), откуда их видит админка.
     Без сервера — в «исходящие» на устройстве: админка на этом же сайте (…/admin/) показывает их в демо-режиме. */
  const API = typeof API_BASE === 'string' && API_BASE ? API_BASE.replace(/\/+$/, '') : '';
  const tgUser = () => (TG && TG.initDataUnsafe && TG.initDataUnsafe.user) || null;
  const meCard = () => { const u = tgUser(); return { name: ME.name || (u && u.first_name) || 'Гость', tgId: u ? u.id : null, username: u && u.username ? u.username : '' }; };
  function outbox(kind, data) {
    const box = store.get('outbox', []);
    box.push({ id: kind[0] + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), kind, at: Date.now(), from: meCard(), ...data });
    store.set('outbox', box.slice(-150));
  }
  async function toModeration(kind, data) {
    outbox(kind, data);
    if (!API) return false;
    try {
      const r = await fetch(API + '/' + kind, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ initData: TG ? TG.initData : '', ...data }) });
      return r.ok;
    } catch (e) { return false; }
  }
  /* маленькие копии фото — для очереди модерации (не тянем полноразмерные снимки) */
  function smallPhoto(src, max = 320) {
    return new Promise((res) => {
      const im = new Image();
      im.onload = () => { try { const k = Math.min(1, max / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.max(1, (im.width * k) | 0); c.height = Math.max(1, (im.height * k) | 0); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); res(c.toDataURL('image/jpeg', 0.74)); } catch (e) { res(''); } };
      im.onerror = () => res('');
      im.src = src;
    });
  }
  async function profileToModeration(change) {
    const photos = (await Promise.all(ME.photos.slice(0, 3).map((s) => smallPhoto(s)))).filter(Boolean);
    toModeration('profile', { change, profile: { name: ME.name, age: ME.age, g: ME.g || '', city: cityName(S.city), job: ME.job || '', bio: ME.bio || '', tags: ME.tags, photos } });
  }
  function supportSheet(topic) {
    const T = ['Вопрос', 'Не работает', 'Жалоба на пользователя', 'Оплата', 'Обжаловать блокировку', 'Другое'];
    let tp = T.includes(topic) ? topic : T[0];
    openSheet('Поддержка', `<p class="muted lead">Опишите, что случилось. Обращение получат модераторы, ответ придёт в чат с ботом.</p>
<div class="chips" id="supT" role="radiogroup" aria-label="Тема">${T.map((t) => `<button class="chip lgp${t === tp ? ' on' : ''}" type="button" role="radio" aria-checked="${t === tp}" data-t="${esc(t)}">${esc(t)}</button>`).join('')}</div>
<div class="group gap"><label class="field"><span>Сообщение</span><textarea id="supTx" rows="5" maxlength="1000" placeholder="Например: не загружается фото в анкете"></textarea></label></div>
${SUPPORT_URL ? `<div class="group gap"><button class="row" type="button" id="supLink">${ic('message-circle')}<span class="grow">Написать в Telegram</span>${chev()}</button></div>` : ''}`,
    '<button class="btn pri w lgp" type="button" id="supGo">Отправить</button>', { cls: 'tall' });
    $('#supT').onclick = (e) => { const b = e.target.closest('[data-t]'); if (!b) return; tp = b.dataset.t; $$('#supT .chip').forEach((c) => { const on = c === b; c.classList.toggle('on', on); c.setAttribute('aria-checked', on); }); hapticSel(); };
    const l = $('#supLink');
    if (l) l.onclick = () => { try { if (TG && /^https:\/\/t\.me\//.test(SUPPORT_URL)) TG.openTelegramLink(SUPPORT_URL); else if (TG) TG.openLink(SUPPORT_URL); else window.open(SUPPORT_URL, '_blank', 'noopener'); } catch (e) { toast('Не удалось открыть ссылку'); } };
    $('#supGo').onclick = () => {
      const t = $('#supTx').value.trim();
      if (t.length < 10) { hapticNote('error'); toast('Опишите подробнее — хотя бы пару слов'); $('#supTx').focus(); return; }
      toModeration('support', { topic: tp, text: t.slice(0, 1000) });
      closeSheet();
      haptic('medium');
      toast('Обращение отправлено модераторам');
    };
  }

  /* сервер: «был в сети» — для статистики админки; бан от модератора — экран блокировки с обжалованием */
  async function serverHello() {
    if (!API || !TG || !TG.initData) return;
    const post = (path) => fetch(API + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ initData: TG.initData }) });
    post('/seen').catch(() => {});
    try {
      const j = await (await post('/me')).json();
      if (!j || !j.banned) return;
      const el = LG.el('div', 'reg', `<div class="reg-stage"><section class="reg-step"><div class="reg-hello"><span class="logo">${ic('ban')}</span><h1>Аккаунт заблокирован</h1><p class="sub">${j.until === -1 ? 'Блокировка бессрочная.' : 'До ' + new Date(j.until).toLocaleString('ru-RU') + '.'}${j.reason ? ' Причина: ' + esc(j.reason) + '.' : ''} Если это ошибка — напишите модераторам.</p><button class="btn pri w lgp" type="button" id="banAppeal">Обжаловать</button></div></section></div>`);
      el.setAttribute('role', 'alertdialog');
      app.appendChild(el);
      $('#banAppeal').onclick = () => supportSheet('Обжаловать блокировку');
    } catch (e) {}
  }

  /* ---------- Регистрация: при первом входе, по шагам; «Пропустить» — для разработчика (ALLOW_SKIP_REG в config.js) ---------- */
  const REG = { open: false, i: 0, el: null, R: null };
  const regSteps = ['hello', 'name', 'age', 'gender', 'seek', 'city', 'photos', 'tags', 'bio'];
  const ALLOW_SKIP = typeof ALLOW_SKIP_REG === 'undefined' ? true : !!ALLOW_SKIP_REG;
  function openReg() {
    const u = tgUser();
    REG.R = { adult: false, rules: false, name: (ME.name || (u && u.first_name) || '').slice(0, 30), age: ME.age || '', g: ME.g || '', seek: '', city: 0, cq: '', photos: ME.photos.filter((s) => !String(s).startsWith('data:image/svg')), tags: ME.tags.slice(), bio: ME.bio || '' };
    const el = (REG.el = LG.el('div', 'reg', `<div class="reg-top"><button class="cbtn glass lgp" type="button" id="regBack" aria-label="Назад" title="Назад">${ic('chevron-left')}</button><div class="reg-prog" role="progressbar" aria-label="Шаг регистрации" aria-valuemin="1" aria-valuemax="${regSteps.length}"><i></i></div>${ALLOW_SKIP ? '<button class="reg-skip lgp" type="button" id="regSkip">Пропустить</button>' : ''}</div><div class="reg-stage"></div><div class="reg-foot"><p class="reg-err" role="alert"></p><button class="btn pri w lgp" type="button" id="regNext">Далее</button></div>`));
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-label', 'Регистрация');
    app.appendChild(el);
    REG.open = true;
    REG.i = 0;
    $('#regNext').onclick = regNext;
    $('#regBack').onclick = () => regGo(REG.i - 1);
    const sk = $('#regSkip');
    if (sk) sk.onclick = () => { store.set('reg', { done: 1, skipped: 1, at: Date.now() }); haptic(); closeReg(); };
    regGo(0, true);
    tgBack();
  }
  const regP = () => REG.R;
  function regHTML(k) {
    const R = regP();
    const opt = (key, v, label) => `<button class="reg-opt lgp${R[key] === v ? ' on' : ''}" type="button" data-${key}="${v}" aria-pressed="${R[key] === v}" data-grow="1.04"><span class="grow">${label}</span>${ic('check', 'reg-ck')}</button>`;
    if (k === 'hello') return `<div class="reg-hello"><span class="logo">${ic('heart', 'fill')}</span><h1>${esc(APP_NAME)}</h1><p class="sub">Знакомства прямо в Telegram. Анкета займёт минуту — дальше лента, пары и чаты.</p>
<div class="group reg-checks"><div class="row"><span class="grow" id="l-adult">Мне исполнилось 18 лет</span><span class="swh" data-r="adult" aria-labelledby="l-adult"></span></div>
<div class="row"><span class="grow" id="l-rules">Принимаю <button class="lnk" type="button" id="regRules">правила сообщества</button></span><span class="swh" data-r="rules" aria-labelledby="l-rules"></span></div></div></div>`;
    if (k === 'name') return `<h1>Как вас зовут?</h1><p class="sub">Так вас увидят в ленте. Фамилию можно не писать.</p><input class="reg-in" id="regName" type="text" maxlength="30" autocomplete="given-name" enterkeyhint="next" placeholder="Имя" aria-label="Имя" value="${esc(R.name)}">`;
    if (k === 'age') return `<h1>Сколько вам лет?</h1><p class="sub">Возраст будет в анкете. Только для тех, кому есть 18.</p><input class="reg-in" id="regAge" type="text" inputmode="numeric" maxlength="2" enterkeyhint="next" placeholder="Возраст" aria-label="Возраст" value="${esc(R.age)}">`;
    if (k === 'gender') return `<h1>Вы</h1><p class="sub">Это видно в анкете.</p><div class="reg-opts">${opt('g', 'f', 'Девушка')}${opt('g', 'm', 'Парень')}</div>`;
    if (k === 'seek') return `<h1>Кого показывать?</h1><p class="sub">Можно поменять потом в фильтрах ленты.</p><div class="reg-opts">${opt('seek', 'f', 'Девушек')}${opt('seek', 'm', 'Парней')}${opt('seek', 'all', 'Всех')}</div>`;
    if (k === 'city') return `<h1>Ваш город</h1><p class="sub">Покажем людей рядом. Расстояние округляется — точного места никто не увидит.</p><label class="sfield glass flat reg-cq">${ic('search')}<input id="regCq" type="search" placeholder="Город России" aria-label="Поиск города" autocomplete="off" enterkeyhint="search" value="${esc(R.cq)}"></label><div class="reg-cities" id="regCities" role="listbox" aria-label="Города"></div>`;
    if (k === 'photos') return `<h1>Добавьте фото</h1><p class="sub">От 1 до 3. Лучше всего — где хорошо видно лицо. Первое станет главным.</p><div class="reg-ph" id="regPh"></div><input type="file" id="regFile" accept="image/*" hidden>`;
    if (k === 'tags') return `<h1>Что вам интересно?</h1><p class="sub">Хотя бы один интерес — по ним вас найдут единомышленники.</p><div id="regTags"></div>`;
    if (k === 'bio') return `<h1>Пара слов о себе</h1><p class="sub">Необязательно, но с описанием пишут чаще. Без ссылок и контактов.</p><textarea class="reg-in reg-ta" id="regBio" maxlength="300" rows="5" aria-label="О себе" placeholder="Например: люблю горы, кофе и долгие прогулки по городу">${esc(R.bio)}</textarea><p class="reg-n" id="regBioN"></p>`;
    return '';
  }
  function regBind(k, sec) {
    const R = regP();
    if (k === 'hello') {
      $$('.swh', sec).forEach((h) => new LG.GlassSwitch(h, { checked: !!R[h.dataset.r], onChange: (v) => { R[h.dataset.r] = v; regErr(''); } }));
      $('#regRules', sec).onclick = () => openSheet('Правила сообщества', `<div class="group">${[['Только 18+', 'Анкеты младше 18 лет удаляются сразу'], ['Настоящие фото', 'Свои снимки, где видно лицо'], ['Уважение', 'Без оскорблений, угроз и давления'], ['Без рекламы и спама', 'Ссылки, контакты и продажи в анкете запрещены'], ['Без мошенничества', 'Никогда не переводите деньги незнакомым людям'], ['Жалобы', 'Модераторы проверяют каждую и могут заблокировать аккаунт']].map(([a, b]) => `<div class="row"><span class="grow">${a}<small>${b}</small></span></div>`).join('')}</div>`, '<button class="btn pri w lgp" type="button" data-c>Понятно</button>');
    }
    const enter = (inp) => inp && inp.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); regNext(); } });
    if (k === 'name') { const i = $('#regName', sec); i.oninput = () => { R.name = i.value; regErr(''); }; enter(i); }
    if (k === 'age') { const i = $('#regAge', sec); i.oninput = () => { R.age = i.value.replace(/\D/g, '').slice(0, 2); if (i.value !== R.age) i.value = R.age; regErr(''); }; enter(i); }
    if (k === 'gender' || k === 'seek') {
      const key = k === 'gender' ? 'g' : 'seek';
      sec.onclick = (e) => {
        const b = e.target.closest(`[data-${key}]`);
        if (!b) return;
        R[key] = b.dataset[key];
        $$('.reg-opt', sec).forEach((x) => { const on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-pressed', on); });
        hapticSel();
        regErr('');
        setTimeout(() => { if (REG.open && regSteps[REG.i] === k) regNext(); }, 280);
      };
    }
    if (k === 'city') {
      const inp = $('#regCq', sec), box = $('#regCities', sec);
      const draw = () => {
        const q = NORM(R.cq.trim());
        const L = (q ? CITIES.filter((c) => c.k.includes(q) || c.kn.includes(q) || c.kr.includes(q)) : CITIES.slice().sort((a, b) => (b.pop || 0) - (a.pop || 0))).slice(0, 40);
        if (!q && R.city && !L.some((c) => c.id === R.city) && CMAP.has(R.city)) L.unshift(CMAP.get(R.city));
        box.innerHTML = L.length ? L.map((c) => `<button class="crow" type="button" role="option" data-id="${c.id}" aria-selected="${c.id === R.city}"><span class="grow"><b class="ell">${esc(c.name)}</b><small class="ell">${esc(c.reg)}</small></span>${c.id === R.city ? ic('check', 'ok') : ''}</button>`).join('') : '<p class="muted reg-none">Такого города нет в списке</p>';
      };
      inp.addEventListener('input', debounce(() => { R.cq = inp.value; draw(); }, 120));
      box.onclick = (e) => { const b = e.target.closest('[data-id]'); if (!b) return; R.city = +b.dataset.id; hapticSel(); regErr(''); draw(); };
      draw();
    }
    if (k === 'photos') {
      const box = $('#regPh', sec), file = $('#regFile', sec);
      const draw = () => { box.innerHTML = [0, 1, 2].map((i) => (R.photos[i] ? `<div class="pt"><img src="${R.photos[i]}" alt="Фото ${i + 1}">${i ? '' : '<span class="mn glass photo">Главное</span>'}<button class="del cbtn glass photo lgp" type="button" data-del="${i}" aria-label="Удалить фото ${i + 1}">${ic('x')}</button></div>` : `<button class="pt add lgp" type="button" data-add aria-label="Добавить фото">${ic('image-plus')}<span>${i ? 'Ещё фото' : 'Добавить'}</span></button>`)).join(''); };
      box.onclick = (e) => { const d = e.target.closest('[data-del]'); if (d) { R.photos.splice(+d.dataset.del, 1); haptic(); draw(); return; } if (e.target.closest('[data-add]')) file.click(); };
      file.onchange = async () => { const f = file.files && file.files[0]; file.value = ''; if (!f) return; try { R.photos.push(await shrink(f)); R.photos = R.photos.slice(0, 3); regErr(''); haptic(); draw(); } catch (e) { toast('Не удалось открыть это фото'); } };
      draw();
    }
    if (k === 'tags') interestsPicker($('#regTags', sec), { selected: R.tags, limit: MAX_INTERESTS, search: true, pfx: 'r', onChange: (t) => { R.tags = t; regErr(''); } });
    if (k === 'bio') { const t = $('#regBio', sec), n = $('#regBioN', sec); const upd = () => { n.textContent = `${t.value.length} / 300`; }; t.oninput = () => { R.bio = t.value; upd(); regErr(''); }; upd(); }
  }
  function regErr(m) {
    const e = REG.el && $('.reg-err', REG.el);
    if (!e) return;
    e.textContent = m;
    if (m) { hapticNote('error'); LG.anim($('#regNext'), [{ transform: 'translateX(0)' }, { transform: 'translateX(-8px)' }, { transform: 'translateX(7px)' }, { transform: 'translateX(-4px)' }, { transform: 'translateX(0)' }], { duration: 360, easing: 'ease-out' }); }
  }
  /* проверка шага: текст ошибки или пусто */
  function regCheck(k) {
    const R = regP();
    if (k === 'hello') return !R.adult ? 'Подтвердите, что вам есть 18 лет' : !R.rules ? 'Примите правила сообщества' : '';
    if (k === 'name') { const n = R.name.trim(); return n.length < 2 ? 'Имя — хотя бы 2 буквы' : /https?:|www\.|@|\d{3,}/i.test(n) ? 'В имени не должно быть ссылок, @ и номеров' : ''; }
    if (k === 'age') { const a = +R.age; return !a ? 'Укажите возраст' : a < 18 ? 'Регистрация — только с 18 лет' : a > 99 ? 'Проверьте возраст' : ''; }
    if (k === 'gender') return R.g ? '' : 'Выберите вариант';
    if (k === 'seek') return R.seek ? '' : 'Выберите, кого показывать';
    if (k === 'city') return CMAP.has(R.city) ? '' : 'Выберите город из списка';
    if (k === 'photos') return R.photos.length ? '' : 'Добавьте хотя бы одно фото';
    if (k === 'tags') return R.tags.length ? '' : 'Выберите хотя бы один интерес';
    if (k === 'bio') return /https?:|www\.|t\.me|@[a-z0-9_]{3,}|\+?\d[\d\s()-]{8,}/i.test(R.bio) ? 'Уберите ссылки и контакты из описания' : '';
    return '';
  }
  function regNext() {
    if (!REG.open) return;
    const k = regSteps[REG.i], m = regCheck(k);
    if (m) { regErr(m); return; }
    haptic();
    if (REG.i === regSteps.length - 1) return regFinish();
    regGo(REG.i + 1);
  }
  function regGo(i, first) {
    if (!REG.open || i < 0 || i >= regSteps.length) return;
    const dir = i >= REG.i ? 1 : -1;
    REG.i = i;
    const k = regSteps[i], stage = $('.reg-stage', REG.el);
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    const old = $('.reg-step:not(.out)', stage);
    const sec = LG.el('section', 'reg-step reg-' + k, regHTML(k));
    stage.appendChild(sec);
    regBind(k, sec);
    regErr('');
    $('.reg-prog i', REG.el).style.transform = `scaleX(${((i + 1) / regSteps.length).toFixed(3)})`;
    $('.reg-prog', REG.el).setAttribute('aria-valuenow', i + 1);
    $('#regBack').style.visibility = i ? 'visible' : 'hidden';
    $('#regNext').textContent = i === 0 ? 'Создать анкету' : i === regSteps.length - 1 ? 'Готово' : 'Далее';
    if (old) {
      old.classList.add('out');
      if (first || RM()) old.remove();
      else LG.anim(old, [{ transform: 'translateX(0)', opacity: 1 }, { transform: `translateX(${-26 * dir}%)`, opacity: 0 }], { duration: 300, easing: PUSH, fill: 'forwards' }).onfinish = () => old.remove();
    }
    if (!first) LG.anim(sec, [{ transform: `translateX(${34 * dir}%)`, opacity: 0 }, { transform: 'translateX(0)', opacity: 1 }], { duration: 420, easing: PUSH });
    tgBack();
  }
  function regFinish() {
    const R = regP();
    ME = { ...ME, name: R.name.trim(), age: String(+R.age), g: R.g, photos: R.photos.slice(0, 3), tags: R.tags.slice(0, MAX_INTERESTS), bio: R.bio.trim() };
    store.set('me', ME);
    S.city = R.city;
    saveSettings();
    F = { ...F, gender: R.seek };
    store.set('filters', F);
    store.set('reg', { done: 1, at: Date.now() });
    draft = null;
    TABKEY.profile = null;
    renderFeed();
    badges();
    hapticNote('success');
    closeReg();
    setTimeout(() => toast(`Анкета готова, ${ME.name}! Добро пожаловать`), 380);
    profileToModeration('new');
  }
  function closeReg() {
    const el = REG.el;
    REG.open = false;
    REG.el = null;
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    tgBack();
    if (!el) return;
    el.style.pointerEvents = 'none';
    if (RM()) { el.remove(); return; }
    LG.anim(el, [{ opacity: 1, transform: 'scale(1)' }, { opacity: 0, transform: 'scale(1.04)' }], { duration: 360, easing: 'cubic-bezier(.3,.7,.2,1)', fill: 'forwards' }).onfinish = () => el.remove();
  }

  /* ---------- запуск ---------- */
  renderFeed();
  badges();
  syncSend();
  setTimeout(prerender, 1400);
  setTimeout(() => { [...D.likedMe.map((x) => x[0]), ...Object.keys(D.matches).map(Number)].forEach((id) => { const p = byId(id); p && thumb(p); }); }, 900);
  if (!store.get('reg', null)) openReg(); // первый вход — регистрация
  serverHello();
  setTimeout(() => { $('#splash').classList.add('off'); }, MOBILE_TG ? 420 : 220);
  window.__omReady = true; // страховка запуска в index.html больше не нужна
  window.__om = { tabbar, go, openChat, openCity, premiumSheet, filtersSheet, showMatch, notify, openAI, byId, get state() { return { view, overlay, D, F, S, ME, AI }; } };
})();
