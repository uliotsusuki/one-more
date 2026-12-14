/* One More — движок Liquid Glass.
   Перенесён из симулятора iOS 27 (этот же проект): пружины как в SwiftUI, жидкое слияние капсул
   (гладкое объединение полей расстояний), стекло, которое растёт и светится под пальцем,
   тумблер и слайдеры, у которых ручка при нажатии становится линзой, сегмент с линзой,
   меню, вырастающее из кнопки, таб-бар с перетекающим индикатором.
   Всё анимируется одним циклом requestAnimationFrame и только пока что-то движется. */
(function () {
  'use strict';
  const LG = (window.LG = window.LG || {});

  /* ---------- утилиты ---------- */
  const clamp = (LG.clamp = (v, a, b) => (v < a ? a : v > b ? b : v));
  const lerp = (LG.lerp = (a, b, t) => a + (b - a) * t);
  const smoothstep = (LG.smoothstep = (a, b, x) => {
    const t = clamp((x - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  });
  LG.mixRGB = (c1, c2, t) => `rgb(${Math.round(lerp(c1[0], c2[0], t))},${Math.round(lerp(c1[1], c2[1], t))},${Math.round(lerp(c1[2], c2[2], t))})`;
  /* резинка, как у UIScrollView: чем дальше тянешь, тем туже */
  const rubber = (LG.rubber = (x, dim, c = 0.55) => {
    const s = Math.sign(x);
    const a = Math.abs(x);
    return s * (1 - 1 / ((a * c) / dim + 1)) * dim;
  });
  LG.el = (tag, cls, html) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html != null) e.innerHTML = html;
    return e;
  };
  LG.timeScale = 1; // отладка: замедление всех пружин
  LG.reduceMotion = () => false; // приложение подменяет: настройка «Уменьшить анимации» + системная
  LG.haptic = () => {};
  LG.hapticSel = () => {};

  /* ---------- пружина (response, dampingFraction), как в SwiftUI ---------- */
  class Spring {
    constructor(x = 0, response = 0.4, damping = 0.8, eps = 0.01) {
      this.x = x;
      this.v = 0;
      this.target = x;
      this.eps = eps;
      this.set(response, damping);
    }
    set(response, damping) {
      if (LG.reduceMotion()) {
        response = Math.min(response, 0.24);
        damping = 1;
      }
      const w = (2 * Math.PI) / response;
      this.k = w * w;
      this.c = 2 * damping * w;
      return this;
    }
    step(dt) {
      if (dt <= 0) return;
      const n = Math.max(1, Math.ceil(dt * 360));
      const h = dt / n;
      for (let i = 0; i < n; i++) {
        const a = -this.k * (this.x - this.target) - this.c * this.v;
        this.v += a * h;
        this.x += this.v * h;
      }
    }
    get done() {
      return Math.abs(this.x - this.target) < this.eps && Math.abs(this.v) < this.eps * 12;
    }
    snap(v = this.target) {
      this.target = v;
      this.x = v;
      this.v = 0;
    }
  }
  LG.Spring = Spring;

  /* ---------- общий цикл кадров ---------- */
  const active = new Set();
  let raf = 0;
  let last = 0;
  function frame(t) {
    let dt = last ? (t - last) / 1000 : 1 / 60;
    last = t;
    dt = Math.min(dt, 1 / 30) * LG.timeScale;
    for (const a of Array.from(active)) {
      let busy = false;
      try {
        busy = a.tick(dt);
      } catch (e) {
        console.error(e);
      }
      if (!busy && LG.timeScale > 0) active.delete(a);
    }
    if (active.size) raf = requestAnimationFrame(frame);
    else {
      raf = 0;
      last = 0;
    }
  }
  const animate = (LG.animate = (obj) => {
    active.add(obj);
    if (!raf) {
      last = 0;
      raf = requestAnimationFrame(frame);
    }
  });
  /* WAAPI с учётом «Уменьшить анимации» */
  LG.anim = (el, frames, opts) => {
    const o = Object.assign({}, opts);
    if (LG.reduceMotion()) {
      o.duration = Math.min(o.duration || 0, 160);
      o.delay = 0;
      frames = frames.map((f) => {
        const c = Object.assign({}, f);
        delete c.transform;
        delete c.filter;
        return c;
      });
    }
    return el.animate(frames, o);
  };
  /* will-change только на время анимации */
  LG.willChange = (el, on) => {
    el.style.willChange = on ? 'transform, opacity' : '';
  };

  /* ---------- жидкая форма: гладкое объединение капсул ---------- */
  function sdPill(x, y, p) {
    const w = p.r - p.l;
    if (w <= 0.05 || p.h <= 0.05) return 1e4;
    const R = Math.min(p.h, w) * 0.5;
    const a = p.l + R;
    const b = p.r - R;
    const cx = x < a ? a : x > b ? b : x;
    const dx = x - cx;
    return Math.sqrt(dx * dx + y * y) - R;
  }
  function smin(a, b, k) {
    if (k <= 0) return Math.min(a, b);
    const h = Math.max(k - Math.abs(a - b), 0) / k;
    return Math.min(a, b) - h * h * k * 0.25;
  }
  function field(x, y, pills, k) {
    let d = 1e4;
    for (let i = 0; i < pills.length; i++) {
      const di = sdPill(x, y, pills[i]);
      d = i === 0 ? di : smin(d, di, k);
    }
    return d;
  }
  function refine(f, xOut, xIn) {
    let a = xOut;
    let b = xIn;
    for (let i = 0; i < 22; i++) {
      const m = (a + b) * 0.5;
      if (f(m) < 0) b = m;
      else a = m;
    }
    return (a + b) * 0.5;
  }
  function catmull(P) {
    const n = P.length;
    const f = (v) => v.toFixed(2);
    let s = `M${f(P[0][0])} ${f(P[0][1])}`;
    for (let i = 0; i < n; i++) {
      const p0 = P[(i - 1 + n) % n];
      const p1 = P[i];
      const p2 = P[(i + 1) % n];
      const p3 = P[(i + 2) % n];
      s += `C${f(p1[0] + (p2[0] - p0[0]) / 6)} ${f(p1[1] + (p2[1] - p0[1]) / 6)} ${f(p2[0] - (p3[0] - p1[0]) / 6)} ${f(p2[1] - (p3[1] - p1[1]) / 6)} ${f(p2[0])} ${f(p2[1])}`;
    }
    return s + 'Z';
  }
  /* контур объединения горизонтальных капсул {l, r, h} с общей осью cy; k — «жидкость» шва */
  function liquidPath(src, cy, k) {
    const pills = src.filter((p) => p.r - p.l > 0.3 && p.h > 0.3);
    if (!pills.length) return '';
    let x0 = Infinity;
    let x1 = -Infinity;
    let ymax = 0;
    for (const p of pills) {
      x0 = Math.min(x0, p.l);
      x1 = Math.max(x1, p.r);
      ymax = Math.max(ymax, Math.min(p.h, p.r - p.l) / 2);
    }
    ymax += k * 0.5 + 2;
    const f0 = (x) => field(x, 0, pills, k);
    const runs = [];
    const step = 1;
    let inside = false;
    let start = 0;
    let prev = x0 - k - 2;
    for (let x = prev; x <= x1 + k + 2 + step; x += step) {
      const ins = f0(x) < 0;
      if (ins && !inside) {
        start = refine(f0, prev, x);
        inside = true;
      } else if (!ins && inside) {
        runs.push([start, refine(f0, x, prev)]);
        inside = false;
      }
      prev = x;
    }
    let d = '';
    for (const [xs, xe] of runs) {
      const span = xe - xs;
      if (span < 0.6) continue;
      const N = Math.max(28, Math.min(220, Math.ceil(span * 0.9)));
      const top = new Array(N + 1);
      for (let i = 0; i <= N; i++) {
        const x = xs + (span * (1 - Math.cos((Math.PI * i) / N))) / 2;
        let y = 0;
        if (i > 0 && i < N && f0(x) < 0) {
          let lo = 0;
          let hi = ymax;
          for (let j = 0; j < 18; j++) {
            const m = (lo + hi) * 0.5;
            if (field(x, m, pills, k) < 0) lo = m;
            else hi = m;
          }
          y = (lo + hi) * 0.5;
        }
        top[i] = [x, y];
      }
      const pts = [];
      for (let i = 0; i <= N; i++) pts.push([top[i][0], cy - top[i][1]]);
      for (let i = N - 1; i >= 1; i--) pts.push([top[i][0], cy + top[i][1]]);
      d += catmull(pts);
    }
    return d;
  }
  LG.liquidPath = liquidPath;

  /* SVG-фильтры кромки (блик от двух источников) — общие для всех жидких поверхностей */
  LG.rimDefs = (id) => `
    <filter id="${id}-rim" x="-5%" y="-40%" width="110%" height="180%" color-interpolation-filters="sRGB">
      <feGaussianBlur in="SourceAlpha" stdDeviation="1.35" result="b"/>
      <feSpecularLighting in="b" surfaceScale="2.2" specularConstant="1.2" specularExponent="26" lighting-color="#fff" result="s1"><feDistantLight azimuth="225" elevation="24"/></feSpecularLighting>
      <feSpecularLighting in="b" surfaceScale="2.2" specularConstant="0.9" specularExponent="26" lighting-color="#fff" result="s2"><feDistantLight azimuth="45" elevation="24"/></feSpecularLighting>
      <feComposite in="s1" in2="s2" operator="arithmetic" k2="1" k3="1" result="s"/>
      <feComposite in="s" in2="SourceAlpha" operator="in"/>
    </filter>
    <filter id="${id}-in" x="-5%" y="-40%" width="110%" height="180%">
      <feGaussianBlur in="SourceAlpha" stdDeviation="4" result="b"/>
      <feComposite in="SourceAlpha" in2="b" operator="out" result="edge"/>
      <feFlood flood-color="#fff" flood-opacity=".5"/>
      <feComposite in2="edge" operator="in"/>
    </filter>`;

  /* ---------- линза: искажение у краёв стекла (только data-perf="high", Chromium) ----------
     Карта смещений строится по профилю капсулы: у самого края фон изгибается сильнее всего,
     в центре стекло ровное. Фильтр кешируется по размеру и силе стекла. */
  const RF = new Map();
  LG.refract = (el, level = 'mid') => {
    const w = Math.round(el.offsetWidth);
    const h = Math.round(el.offsetHeight);
    const defs = document.getElementById('lgdefs');
    if (!w || !h || !defs) return;
    const key = `${w}x${h}:${level}`;
    let id = RF.get(key);
    if (!id) {
      id = 'lgrf' + RF.size;
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const x = c.getContext('2d');
      const img = x.createImageData(w, h);
      const d = img.data;
      const r = Math.min(w, h) / 2;
      const bz = Math.min(18, r * 0.84);
      for (let j = 0; j < h; j++) {
        for (let i = 0; i < w; i++) {
          const px = i + 0.5;
          const py = j + 0.5;
          const dx = px - Math.min(Math.max(px, r), w - r);
          const dy = py - Math.min(Math.max(py, r), h - r);
          const L = Math.hypot(dx, dy);
          const dist = r - L;
          let ux = 0;
          let uy = 0;
          if (dist >= 0 && dist < bz && L > 0) {
            const t = 1 - dist / bz;
            const m = t * t * (3 - 2 * t);
            ux = (dx / L) * m;
            uy = (dy / L) * m;
          }
          const k = (j * w + i) * 4;
          d[k] = 128 + ux * 127;
          d[k + 1] = 128 + uy * 127;
          d[k + 2] = 128;
          d[k + 3] = 255;
        }
      }
      x.putImageData(img, 0, 0);
      const blur = { low: 9, mid: 5, high: 3 }[level] ?? 5;
      const amt = { low: 20, mid: 32, high: 44 }[level] ?? 32;
      const f = document.createElementNS('http://www.w3.org/2000/svg', 'filter');
      f.id = id;
      f.setAttribute('x', '0');
      f.setAttribute('y', '0');
      f.setAttribute('width', w);
      f.setAttribute('height', h);
      f.setAttribute('filterUnits', 'userSpaceOnUse');
      f.setAttribute('color-interpolation-filters', 'sRGB');
      f.innerHTML = `<feGaussianBlur in="SourceGraphic" stdDeviation="${blur}" result="b"/><feImage href="${c.toDataURL()}" x="0" y="0" width="${w}" height="${h}" preserveAspectRatio="none" result="m"/><feDisplacementMap in="b" in2="m" scale="${-amt}" xChannelSelector="R" yChannelSelector="G"/>`;
      defs.appendChild(f);
      RF.set(key, id);
    }
    el.style.setProperty('--rf', `url(#${id})`);
    el.classList.add('rf');
  };

  /* ---------- интерактивное стекло: растёт, светится и тянется за пальцем ----------
     Любой элемент с классом .lgp. data-grow — во сколько раз вырасти (по умолчанию 1.12). */
  const PRESS = new Map();
  class Press {
    constructor(el) {
      this.el = el;
      this.s = new Spring(1, 0.3, 0.6, 0.0006);
      this.dx = new Spring(0, 0.3, 0.72, 0.02);
      this.dy = new Spring(0, 0.3, 0.72, 0.02);
      this.g = new Spring(0, 0.24, 1, 0.003);
      let glow = el.querySelector(':scope > .lg-glow');
      if (!glow) {
        glow = LG.el('span', 'lg-glow');
        el.prepend(glow);
      }
      this.glow = glow;
      this.p = null;
    }
    down(e) {
      const grow = parseFloat(this.el.dataset.grow) || 1.12;
      this.p = { id: e.pointerId, x0: e.clientX, y0: e.clientY, follow: this.el.dataset.follow !== '0' };
      this.s.set(0.3, 0.58);
      this.s.target = grow;
      this.g.target = 1;
      this.el.classList.add('is-pressed');
      LG.willChange(this.el, true);
      animate(this);
    }
    move(e) {
      const p = this.p;
      if (!p || p.id !== e.pointerId) return;
      const dx = e.clientX - p.x0;
      const dy = e.clientY - p.y0;
      if (Math.hypot(dx, dy) > 46) return this.up(true);
      if (!p.follow) return;
      const lim = Math.min(this.el.offsetWidth, this.el.offsetHeight) * 0.2;
      this.dx.target = rubber(dx, lim, 0.5);
      this.dy.target = rubber(dy, lim, 0.5);
      animate(this);
    }
    up() {
      if (!this.p) return;
      this.p = null;
      this.s.set(0.42, 0.6);
      this.s.target = 1;
      this.dx.target = 0;
      this.dy.target = 0;
      this.g.target = 0;
      this.el.classList.remove('is-pressed');
      animate(this);
    }
    tick(dt) {
      this.s.step(dt);
      this.dx.step(dt);
      this.dy.step(dt);
      this.g.step(dt);
      const s = this.s.x;
      const busy = !(this.s.done && this.dx.done && this.dy.done && this.g.done) || !!this.p;
      this.el.style.transform = busy ? `translate(${this.dx.x.toFixed(2)}px,${this.dy.x.toFixed(2)}px) scale(${s.toFixed(4)})` : '';
      this.glow.style.opacity = clamp(this.g.x, 0, 1).toFixed(3);
      if (!busy) LG.willChange(this.el, false);
      return busy;
    }
  }
  let curPress = null;
  document.addEventListener(
    'pointerdown',
    (e) => {
      if (e.button !== 0) return;
      const el = e.target.closest('.lgp');
      if (!el || el.disabled || el.getAttribute('aria-disabled') === 'true') return;
      let pr = PRESS.get(el);
      if (!pr || !pr.el.isConnected) {
        pr = new Press(el);
        PRESS.set(el, pr);
      }
      if (curPress && curPress !== pr) curPress.up();
      curPress = pr;
      pr.down(e);
      LG.hapticSel();
    },
    { passive: true, capture: true }
  );
  document.addEventListener('pointermove', (e) => curPress && curPress.move(e), { passive: true });
  const releasePress = () => {
    if (curPress) curPress.up();
    curPress = null;
  };
  document.addEventListener('pointerup', releasePress, { passive: true });
  document.addEventListener('pointercancel', releasePress, { passive: true });
  document.addEventListener('scroll', releasePress, { passive: true, capture: true });
  // чистка ссылок на удалённые элементы
  setInterval(() => {
    for (const [el] of PRESS) if (!el.isConnected) PRESS.delete(el);
  }, 15000);

  /* ---------- тумблер: ручка при нажатии раздувается в прозрачную линзу ---------- */
  const OFF_TINT = [196, 196, 202];
  class GlassSwitch {
    constructor(el, opts = {}) {
      this.el = el;
      this.checked = !!opts.checked;
      this.onChange = opts.onChange || null;
      this.onColor = opts.color || [52, 199, 89];
      const u = (this.u = opts.unit || 1);
      this.TW = 63 * u;
      this.TH = 28 * u;
      this.KW = 37 * u;
      this.KH = 24 * u;
      this.PAD = 2 * u;
      this.LW = 61 * u;
      this.LH = 38.5 * u;
      this.BEZEL = 6.4 * u;
      el.classList.add('lg-switch');
      el.setAttribute('role', 'switch');
      if (!el.hasAttribute('tabindex')) el.setAttribute('tabindex', '0');
      el.style.setProperty('--sw-on', `rgb(${this.onColor.join(',')})`);
      el.innerHTML =
        '<span class="sw-track"><span class="sw-fill"></span></span>' +
        '<span class="sw-knob"><span class="sw-lens"><span class="sw-inner"><span class="sw-copy"><span class="sw-fill"></span></span></span><span class="sw-ring"></span><span class="sw-spec"></span></span><span class="sw-solid"></span></span>';
      this.fills = el.querySelectorAll('.sw-fill');
      this.knob = el.querySelector('.sw-knob');
      this.lens = el.querySelector('.sw-lens');
      this.inner = el.querySelector('.sw-inner');
      this.copy = el.querySelector('.sw-copy');
      this.ring = el.querySelector('.sw-ring');
      this.solid = el.querySelector('.sw-solid');
      this.copy.style.width = this.TW + 'px';
      this.copy.style.height = this.TH + 'px';
      this.pos = new Spring(this.checked ? 1 : 0, 0.36, 0.72, 0.0008);
      this.press = new Spring(0, 0.26, 0.64, 0.0008);
      this.releaseIn = -1;
      this.drag = null;
      this._bind();
      this._aria();
      this.render();
    }
    _aria() {
      this.el.setAttribute('aria-checked', this.checked ? 'true' : 'false');
    }
    set disabled(v) {
      this.el.setAttribute('aria-disabled', v ? 'true' : 'false');
      this.el.classList.toggle('off', !!v);
    }
    setChecked(v, fromUser) {
      v = !!v;
      const changed = v !== this.checked;
      this.checked = v;
      this.pos.target = v ? 1 : 0;
      this._aria();
      animate(this);
      if (changed && fromUser) {
        LG.hapticSel();
        if (this.onChange) this.onChange(v);
      }
    }
    _bind() {
      const el = this.el;
      el.addEventListener('pointerdown', (e) => {
        if (e.button !== 0 || this.drag || el.getAttribute('aria-disabled') === 'true') return;
        e.preventDefault();
        try {
          el.setPointerCapture(e.pointerId);
        } catch (_) {}
        this.drag = { id: e.pointerId, x0: e.clientX, y0: e.clientY, pos0: this.checked ? 1 : 0, moved: false };
        this.releaseIn = -1;
        this.press.set(0.26, 0.64);
        this.press.target = 1;
        LG.willChange(this.knob, true);
        animate(this);
      });
      el.addEventListener('pointermove', (e) => {
        const d = this.drag;
        if (!d || d.id !== e.pointerId) return;
        const dx = e.clientX - d.x0;
        if (!d.moved && Math.abs(dx) > 3) d.moved = true;
        if (d.moved) {
          const travel = this.TW - 2 * this.PAD - this.KW;
          let t = d.pos0 + dx / travel;
          if (t < 0) t = -rubber(-t, 0.35);
          else if (t > 1) t = 1 + rubber(t - 1, 0.35);
          this.pos.set(0.16, 0.9);
          this.pos.target = t;
          animate(this);
        }
      });
      const end = (e, cancel) => {
        const d = this.drag;
        if (!d || d.id !== e.pointerId) return;
        this.drag = null;
        this.pos.set(0.36, 0.72);
        let next = this.checked;
        if (!cancel) next = d.moved ? this.pos.x > 0.5 : !this.checked;
        this.releaseIn = d.moved ? 0.04 : 0.12;
        if (next !== this.checked) this.setChecked(next, true);
        else {
          this.pos.target = next ? 1 : 0;
          animate(this);
        }
      };
      el.addEventListener('pointerup', (e) => end(e, false));
      el.addEventListener('pointercancel', (e) => end(e, true));
      el.addEventListener('click', (e) => e.preventDefault());
      el.addEventListener('keydown', (e) => {
        if (e.key === ' ' || e.key === 'Enter') {
          e.preventDefault();
          if (el.getAttribute('aria-disabled') === 'true') return;
          this.press.target = 1;
          this.releaseIn = 0.2;
          this.setChecked(!this.checked, true);
        }
      });
    }
    tick(dt) {
      if (this.releaseIn >= 0) {
        this.releaseIn -= dt;
        if (this.releaseIn < 0) {
          this.releaseIn = -1;
          this.press.set(0.3, 0.78);
          this.press.target = 0;
        }
      }
      this.pos.step(dt);
      this.press.step(dt);
      this.render();
      const busy = !(this.pos.done && this.press.done && this.releaseIn < 0 && !this.drag);
      if (!busy) LG.willChange(this.knob, false);
      return busy;
    }
    render() {
      const { TW, TH, KW, KH, PAD, LW, LH, BEZEL } = this;
      const x = this.pos.x;
      const xc = clamp(x, 0, 1);
      const p = Math.max(0, this.press.x);
      const pc = clamp(p, 0, 1);
      const travel = TW - 2 * PAD - KW;
      const cx0 = PAD + KW / 2 + x * travel;
      const cx = cx0 + (TW / 2 - cx0) * 0.3 * pc;
      const vel = this.pos.v * travel;
      const sq = clamp(Math.abs(vel) / (1100 * this.u), 0, 0.2) * (0.35 + 0.65 * pc);
      const W = (KW + (LW - KW) * p) * (1 + sq);
      const H = (KH + (LH - KH) * p) * (1 - sq * 0.5);
      const left = cx - W / 2;
      const top = TH / 2 - H / 2;
      const k = this.knob.style;
      k.transform = `translate(${left.toFixed(2)}px,${top.toFixed(2)}px)`;
      k.width = W.toFixed(2) + 'px';
      k.height = H.toFixed(2) + 'px';
      for (const f of this.fills) f.style.opacity = xc.toFixed(3);
      const glass = smoothstep(0.02, 0.4, p);
      this.solid.style.opacity = (1 - smoothstep(0.12, 0.92, p)).toFixed(3);
      this.lens.style.opacity = glass.toFixed(3);
      this.el.classList.toggle('is-pressed', p > 0.02);
      if (glass > 0.001) {
        const bx = BEZEL * 0.85 * pc * (W / LW);
        const by = BEZEL * pc;
        const iw = Math.max(0, W - 2 * bx);
        const ih = Math.max(0, H - 2 * by);
        const s = this.inner.style;
        s.left = bx.toFixed(2) + 'px';
        s.top = by.toFixed(2) + 'px';
        s.width = iw.toFixed(2) + 'px';
        s.height = ih.toFixed(2) + 'px';
        s.borderRadius = ih / 2 + 'px';
        const blur = (1 - pc) * 3 * this.u;
        s.filter = blur > 0.05 ? `blur(${blur.toFixed(2)}px)` : 'none';
        this.copy.style.transform = `translate(${(-(left + bx)).toFixed(2)}px,${(-(top + by)).toFixed(2)}px)`;
        this.ring.style.setProperty('--tint', LG.mixRGB(OFF_TINT, this.onColor, xc));
      }
    }
  }
  LG.GlassSwitch = GlassSwitch;

  /* ---------- слайдер (одна ручка) и диапазон (две ручки) ----------
     Белая капсула-ручка при перетаскивании становится линзой, через которую видна дорожка. */
  class GlassSlider {
    constructor(el, opts = {}) {
      this.el = el;
      this.min = opts.min ?? 0;
      this.max = opts.max ?? 100;
      this.step = opts.step ?? 1;
      this.gap = opts.gap ?? this.step; // минимальный зазор между ручками диапазона
      this.onInput = opts.onInput || null;
      this.labels = opts.labels || ['Значение'];
      const vals = Array.isArray(opts.value) ? opts.value : [opts.value ?? this.min];
      this.range = vals.length === 2;
      const u = (this.u = opts.unit || 1);
      this.KW = 38 * u;
      this.KH = 24 * u;
      this.LW = 62 * u;
      this.LH = 39 * u;
      this.TRH = 6 * u;
      this.BEZEL = 6.2 * u;
      el.classList.add('lg-slider');
      el.setAttribute('role', 'group');
      const fillHTML = '<span class="sl-fill"></span>';
      el.innerHTML = `<span class="sl-track">${fillHTML}</span>` + vals.map(() =>
        `<span class="sl-knob" role="slider" tabindex="0"><span class="sl-lens"><span class="sl-inner"><span class="sl-copy">${fillHTML}</span></span><span class="sl-ring"></span><span class="sl-spec"></span></span><span class="sl-solid"></span></span>`).join('');
      this.fills = Array.from(el.querySelectorAll('.sl-fill'));
      this.thumbs = Array.from(el.querySelectorAll('.sl-knob')).map((knob, i) => ({
        knob,
        lens: knob.querySelector('.sl-lens'),
        inner: knob.querySelector('.sl-inner'),
        copy: knob.querySelector('.sl-copy'),
        ring: knob.querySelector('.sl-ring'),
        solid: knob.querySelector('.sl-solid'),
        value: this._norm(vals[i]),
        pos: new Spring(this._norm(vals[i]), 0.3, 0.86, 0.0004),
        press: new Spring(0, 0.26, 0.64, 0.0008),
      }));
      this.thumbs.forEach((t, i) => {
        t.knob.setAttribute('aria-label', this.labels[i] || this.labels[0]);
        t.knob.setAttribute('aria-valuemin', this.min);
        t.knob.setAttribute('aria-valuemax', this.max);
        this._aria(t);
      });
      this.drag = null;
      this._bind();
      requestAnimationFrame(() => this.render());
      if (window.ResizeObserver) new ResizeObserver(() => this.render()).observe(el);
    }
    _norm(v) {
      return clamp((v - this.min) / (this.max - this.min), 0, 1);
    }
    _val(n) {
      const v = this.min + n * (this.max - this.min);
      return clamp(Math.round(v / this.step) * this.step, this.min, this.max);
    }
    get values() {
      return this.thumbs.map((t) => this._val(t.value));
    }
    _aria(t) {
      t.knob.setAttribute('aria-valuenow', this._val(t.value));
    }
    _limits(i) {
      if (!this.range) return [0, 1];
      const g = this.gap / (this.max - this.min);
      return i === 0 ? [0, this.thumbs[1].value - g] : [this.thumbs[0].value + g, 1];
    }
    _set(t, i, n, keepTarget) {
      const [a, b] = this._limits(i);
      n = clamp(n, a, b);
      // ступенька значения ощущается лёгким тиком
      const before = this._val(t.value);
      t.value = n;
      if (!keepTarget) t.pos.target = n;
      this._aria(t);
      if (this._val(n) !== before) {
        LG.hapticSel();
        if (this.onInput) this.onInput(this.range ? this.values : this.values[0]);
      }
    }
    _bind() {
      const el = this.el;
      el.addEventListener('pointerdown', (e) => {
        if (e.button !== 0) return;
        e.preventDefault();
        try {
          el.setPointerCapture(e.pointerId);
        } catch (_) {}
        const r = el.getBoundingClientRect();
        const lx = e.clientX - r.left;
        const span = r.width - this.KW;
        let i = 0;
        if (this.range) {
          const c = this.thumbs.map((t) => this.KW / 2 + t.value * span);
          i = Math.abs(lx - c[0]) <= Math.abs(lx - c[1]) ? 0 : 1;
          if (Math.abs(lx - c[0]) === Math.abs(lx - c[1])) i = lx < c[0] ? 0 : 1;
        }
        const t = this.thumbs[i];
        const kx = this.KW / 2 + t.value * span;
        let v0 = t.value;
        if (Math.abs(lx - kx) > this.KW * 0.7) {
          v0 = clamp((lx - this.KW / 2) / span, 0, 1);
          t.pos.set(0.3, 0.8);
          this._set(t, i, v0);
          v0 = t.value;
        }
        this.drag = { id: e.pointerId, x0: e.clientX, v0, span, i };
        t.press.set(0.26, 0.64);
        t.press.target = 1;
        LG.willChange(t.knob, true);
        animate(this);
      });
      el.addEventListener('pointermove', (e) => {
        const d = this.drag;
        if (!d || d.id !== e.pointerId) return;
        const t = this.thumbs[d.i];
        const v = d.v0 + (e.clientX - d.x0) / d.span;
        const [a, b] = this._limits(d.i);
        let shown = v;
        if (v < a) shown = a - rubber(a - v, 0.05);
        else if (v > b) shown = b + rubber(v - b, 0.05);
        t.pos.set(0.13, 0.95);
        t.pos.target = shown;
        this._set(t, d.i, v, true);
        animate(this);
      });
      const end = (e) => {
        const d = this.drag;
        if (!d || d.id !== e.pointerId) return;
        this.drag = null;
        const t = this.thumbs[d.i];
        t.pos.set(0.34, 0.75);
        t.pos.target = t.value;
        t.press.set(0.32, 0.78);
        t.press.target = 0;
        animate(this);
        if (this.onCommit) this.onCommit(this.range ? this.values : this.values[0]);
      };
      el.addEventListener('pointerup', end);
      el.addEventListener('pointercancel', end);
      this.thumbs.forEach((t, i) =>
        t.knob.addEventListener('keydown', (e) => {
          const st = (this.step / (this.max - this.min)) * (e.shiftKey ? 5 : 1);
          if (e.key === 'ArrowRight' || e.key === 'ArrowUp') this._set(t, i, t.value + st);
          else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') this._set(t, i, t.value - st);
          else return;
          e.preventDefault();
          t.pos.set(0.34, 0.8);
          animate(this);
        })
      );
    }
    tick(dt) {
      let busy = !!this.drag;
      for (const t of this.thumbs) {
        t.pos.step(dt);
        t.press.step(dt);
        if (!(t.pos.done && t.press.done)) busy = true;
        else LG.willChange(t.knob, false);
      }
      this.render();
      return busy;
    }
    render() {
      const Wt = this.el.clientWidth;
      if (!Wt) return;
      const { KW, KH, LW, LH, TRH, BEZEL } = this;
      const cy = this.el.clientHeight / 2;
      const span = Wt - KW;
      const cxs = this.thumbs.map((t) => KW / 2 + t.pos.x * span);
      const fx0 = this.range ? cxs[0] : 0;
      const fx1 = this.range ? cxs[1] : cxs[0];
      for (const f of this.fills) {
        f.style.transform = `translateX(${fx0.toFixed(2)}px) scaleX(${Math.max(0, fx1 - fx0).toFixed(2)})`;
      }
      this.thumbs.forEach((t, i) => {
        const p = Math.max(0, t.press.x);
        const pc = clamp(p, 0, 1);
        const sq = clamp(Math.abs(t.pos.v * span) / (1400 * this.u), 0, 0.22) * (0.3 + 0.7 * pc);
        const W = (KW + (LW - KW) * p) * (1 + sq);
        const H = (KH + (LH - KH) * p) * (1 - sq * 0.5);
        const left = cxs[i] - W / 2;
        const top = cy - H / 2;
        const k = t.knob.style;
        k.width = W.toFixed(2) + 'px';
        k.height = H.toFixed(2) + 'px';
        k.transform = `translate(${left.toFixed(2)}px,${top.toFixed(2)}px)`;
        k.zIndex = p > 0.02 ? 3 : 2;
        t.copy.style.width = Wt + 'px';
        const glass = smoothstep(0.02, 0.4, p);
        t.solid.style.opacity = (1 - smoothstep(0.12, 0.92, p)).toFixed(3);
        t.lens.style.opacity = glass.toFixed(3);
        if (glass > 0.001) {
          const bx = 2.4 * this.u * pc;
          const by = BEZEL * pc;
          const iw = Math.max(0, W - 2 * bx);
          const ih = Math.max(0, H - 2 * by);
          const s = t.inner.style;
          s.left = bx.toFixed(2) + 'px';
          s.top = by.toFixed(2) + 'px';
          s.width = iw.toFixed(2) + 'px';
          s.height = ih.toFixed(2) + 'px';
          s.borderRadius = ih / 2 + 'px';
          const blur = (1 - pc) * 3 * this.u;
          s.filter = blur > 0.05 ? `blur(${blur.toFixed(2)}px)` : 'none';
          t.copy.style.transform = `translate(${(-(left + bx)).toFixed(2)}px,${(-(top + by) + cy - TRH / 2).toFixed(2)}px)`;
          const a = clamp((fx0 - left) / W, 0, 1) * 100;
          const b = clamp((fx1 - left) / W, 0, 1) * 100;
          t.ring.style.setProperty('--a', a.toFixed(1) + '%');
          t.ring.style.setProperty('--b', b.toFixed(1) + '%');
        }
      });
    }
  }
  LG.GlassSlider = GlassSlider;

  /* ---------- сегмент: белая капсула выбора едет на пружине и при нажатии становится линзой ---------- */
  class GlassSeg {
    constructor(el, opts) {
      this.el = el;
      this.items = opts.items; // [{k, html, label}]
      this.value = opts.value;
      this.onChange = opts.onChange || null;
      el.classList.add('lg-seg');
      el.setAttribute('role', 'radiogroup');
      if (opts.label) el.setAttribute('aria-label', opts.label);
      el.innerHTML = '<span class="seg-th"><span class="seg-solid"></span><span class="seg-lens"></span></span>' +
        this.items.map((it) => `<button type="button" role="radio" data-k="${it.k}"${it.label ? ` aria-label="${it.label}"` : ''}><span>${it.html}</span></button>`).join('');
      this.th = el.querySelector('.seg-th');
      this.solid = el.querySelector('.seg-solid');
      this.lensEl = el.querySelector('.seg-lens');
      this.btns = Array.from(el.querySelectorAll('button'));
      this.x = new Spring(0, 0.4, 0.74, 0.05);
      this.w = new Spring(0, 0.4, 0.8, 0.05);
      this.press = new Spring(0, 0.25, 0.65, 0.001);
      this.drag = null;
      this._mark();
      this._bind();
      const place = () => {
        const b = this._btn(this.value);
        if (!b || !b.offsetWidth) return;
        this.x.snap(b.offsetLeft + b.offsetWidth / 2);
        this.w.snap(b.offsetWidth);
        this.render();
      };
      requestAnimationFrame(place);
      if (window.ResizeObserver) new ResizeObserver(place).observe(el);
    }
    _btn(k) {
      return this.btns.find((b) => b.dataset.k === String(k));
    }
    _mark() {
      this.btns.forEach((b) => {
        const on = b.dataset.k === String(this.value);
        b.classList.toggle('on', on);
        b.setAttribute('aria-checked', on ? 'true' : 'false');
        b.tabIndex = on ? 0 : -1;
      });
    }
    set(k, fromUser) {
      const b = this._btn(k);
      if (!b) return;
      const changed = String(k) !== String(this.value);
      this.value = b.dataset.k;
      this._mark();
      this.x.set(0.4, 0.74);
      this.x.target = b.offsetLeft + b.offsetWidth / 2;
      this.w.target = b.offsetWidth;
      animate(this);
      if (changed && fromUser) {
        LG.hapticSel();
        if (this.onChange) this.onChange(this.value);
      }
    }
    _nearest(x) {
      let best = this.btns[0];
      let bd = Infinity;
      for (const b of this.btns) {
        const d = Math.abs(b.offsetLeft + b.offsetWidth / 2 - x);
        if (d < bd) {
          bd = d;
          best = b;
        }
      }
      return best;
    }
    _bind() {
      const el = this.el;
      el.addEventListener('pointerdown', (e) => {
        if (e.button !== 0) return;
        const r = el.getBoundingClientRect();
        this.drag = { id: e.pointerId, x0: e.clientX, left: r.left, moved: false, onThumb: Math.abs(e.clientX - r.left - this.x.x) < this.w.x / 2 };
        try {
          el.setPointerCapture(e.pointerId);
        } catch (_) {}
        this.press.set(0.25, 0.62);
        this.press.target = 1;
        LG.willChange(this.th, true);
        animate(this);
      });
      el.addEventListener('pointermove', (e) => {
        const d = this.drag;
        if (!d || d.id !== e.pointerId) return;
        if (!d.moved && Math.abs(e.clientX - d.x0) > 5) d.moved = true;
        if (d.moved && d.onThumb) {
          const lx = e.clientX - d.left;
          const lo = this.btns[0].offsetLeft + this.w.x / 2;
          const last = this.btns[this.btns.length - 1];
          const hi = last.offsetLeft + last.offsetWidth - this.w.x / 2;
          let x = lx;
          if (x < lo) x = lo - rubber(lo - x, 18);
          if (x > hi) x = hi + rubber(x - hi, 18);
          this.x.set(0.16, 0.9);
          this.x.target = x;
          const nb = this._nearest(lx);
          if (nb.dataset.k !== this.hover) {
            this.hover = nb.dataset.k;
            LG.hapticSel();
          }
          animate(this);
        }
      });
      const end = (e, cancel) => {
        const d = this.drag;
        if (!d || d.id !== e.pointerId) return;
        this.drag = null;
        this.hover = null;
        this.press.set(0.32, 0.75);
        this.press.target = 0;
        if (!cancel) {
          const b = d.moved && d.onThumb ? this._nearest(e.clientX - d.left) : this._nearest(e.clientX - d.left);
          this.set(b.dataset.k, true);
        } else this.set(this.value, false);
        animate(this);
      };
      el.addEventListener('pointerup', (e) => end(e, false));
      el.addEventListener('pointercancel', (e) => end(e, true));
      el.addEventListener('click', (e) => e.preventDefault());
      el.addEventListener('keydown', (e) => {
        const i = this.btns.findIndex((b) => b.dataset.k === String(this.value));
        let j = i;
        if (e.key === 'ArrowRight' || e.key === 'ArrowDown') j = Math.min(this.btns.length - 1, i + 1);
        else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') j = Math.max(0, i - 1);
        else if (e.key === ' ' || e.key === 'Enter') {
          const b = e.target.closest('button');
          if (b) this.set(b.dataset.k, true);
          e.preventDefault();
          return;
        } else return;
        e.preventDefault();
        this.set(this.btns[j].dataset.k, true);
        this.btns[j].focus();
      });
    }
    tick(dt) {
      this.x.step(dt);
      this.w.step(dt);
      this.press.step(dt);
      this.render();
      const busy = !(this.x.done && this.w.done && this.press.done) || !!this.drag;
      if (!busy) LG.willChange(this.th, false);
      return busy;
    }
    render() {
      const p = clamp(this.press.x, 0, 1.2);
      const w = this.w.x;
      if (!w) return;
      const sq = clamp(Math.abs(this.x.v) / 1600, 0, 0.18);
      const sx = (1 + 0.1 * p) * (1 + sq);
      const sy = (1 + 0.22 * p) * (1 - sq * 0.4);
      this.th.style.width = w.toFixed(2) + 'px';
      this.th.style.transform = `translateX(${(this.x.x - w / 2).toFixed(2)}px) scale(${sx.toFixed(3)},${sy.toFixed(3)})`;
      const g = smoothstep(0.05, 0.6, p);
      this.solid.style.opacity = (1 - g * 0.92).toFixed(3);
      this.lensEl.style.opacity = g.toFixed(3);
      const lx = this.x.x;
      for (const b of this.btns) {
        const c = b.offsetLeft + b.offsetWidth / 2;
        const near = 1 - smoothstep(0, b.offsetWidth * 0.6, Math.abs(c - lx));
        const s = 1 + 0.1 * g * near;
        b.firstElementChild.style.transform = s > 1.001 ? `scale(${s.toFixed(3)})` : '';
      }
    }
  }
  LG.GlassSeg = GlassSeg;

  /* ---------- стеклянная панель, которая вырастает из кнопки (меню «Действия») ---------- */
  class MorphPanel {
    constructor(host, opts) {
      this.host = host;
      this.opts = opts;
      this.from = opts.from; // {x,y,w,h,r} в координатах host
      this.to = opts.to;
      this.el = LG.el('div', 'morph glass strong ' + (opts.className || ''));
      this.el.setAttribute('role', opts.role || 'menu');
      this.content = LG.el('div', 'morph-c');
      this.content.appendChild(opts.content);
      this.el.appendChild(this.content);
      this.scrim = LG.el('div', 'morph-scrim');
      this.scrim.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        this.close();
      });
      host.appendChild(this.scrim);
      host.appendChild(this.el);
      const mk = (v) => new Spring(v, 0.44, 0.8, 0.05);
      const f = this.from;
      this.x = mk(f.x);
      this.y = mk(f.y);
      this.w = mk(f.w);
      this.h = mk(f.h);
      this.y.set(0.48, 0.78);
      this.h.set(0.48, 0.78);
      this.closing = false;
      this.content.style.width = this.to.w + 'px';
      this.content.style.height = this.to.h + 'px';
      this._go(this.to);
      LG.anim(this.content, [{ opacity: 0, filter: 'blur(8px)', transform: 'scale(.88)' }, { opacity: 1, filter: 'blur(0px)', transform: 'scale(1)' }],
        { duration: 340, delay: 60, easing: 'cubic-bezier(.2,.85,.25,1)', fill: 'backwards' });
      this.render();
      animate(this);
    }
    _go(t) {
      this.x.target = t.x;
      this.y.target = t.y;
      this.w.target = t.w;
      this.h.target = t.h;
    }
    close(cb) {
      if (this.closing) return;
      this.closing = true;
      if (cb) this.after = cb;
      const back = (this.opts.getFrom && this.opts.getFrom()) || this.from;
      for (const s of [this.x, this.y, this.w, this.h]) s.set(0.36, 0.9);
      this._go(back);
      this.scrim.style.pointerEvents = 'none';
      this.el.style.pointerEvents = 'none';
      LG.anim(this.content, [{ opacity: 1, filter: 'blur(0px)' }, { opacity: 0, filter: 'blur(6px)' }], { duration: 150, easing: 'ease-in', fill: 'forwards' });
      animate(this);
      if (this.opts.onClosing) this.opts.onClosing();
    }
    tick(dt) {
      const S = [this.x, this.y, this.w, this.h];
      for (const s of S) s.step(dt);
      this.render();
      const done = S.every((s) => Math.abs(s.x - s.target) < 0.6 && Math.abs(s.v) < 8);
      if (this.closing && done) {
        this.el.remove();
        this.scrim.remove();
        if (this.opts.onClosed) this.opts.onClosed();
        if (this.after) this.after();
        return false;
      }
      return !done;
    }
    render() {
      const s = this.el.style;
      const w = Math.max(0, this.w.x);
      const h = Math.max(0, this.h.x);
      s.transform = `translate(${this.x.x.toFixed(2)}px,${this.y.x.toFixed(2)}px)`;
      s.width = w.toFixed(2) + 'px';
      s.height = h.toFixed(2) + 'px';
      const f = this.from;
      const t = this.to;
      const k = clamp((w * h - f.w * f.h) / Math.max(1, t.w * t.h - f.w * f.h), 0, 1);
      const full = Math.min(w, h) / 2;
      const rad = full + (t.r - full) * Math.pow(k, 0.6);
      s.borderRadius = Math.max(0, Math.min(rad, full)).toFixed(2) + 'px';
      const ax = this.opts.anchorX ?? 1;
      const ay = this.opts.anchorY ?? 0;
      this.content.style.transform = `translate(${((w - t.w) * ax).toFixed(2)}px,${((h - t.h) * ay).toFixed(2)}px)`;
    }
  }
  LG.MorphPanel = MorphPanel;

  /* ---------- баннер уведомления (iOS 27): капля выходит из «островка» вверху экрана и разворачивается ----------
     from() — островок {cx, y, w, h}, to() — карточка {cx, y, w}; высота — по содержимому.
     Тап — onTap; смахнуть вверх — убрать (капля уходит обратно в островок); вниз — резиновое сопротивление.
     Сам скрывается через opts.ms; пока палец на баннере, таймер стоит. */
  class IslandBanner {
    constructor(host, opts) {
      this.opts = opts;
      const el = (this.el = LG.el('div', 'iban glass strong'));
      el.setAttribute('role', 'button');
      el.tabIndex = 0;
      if (opts.label) el.setAttribute('aria-label', opts.label);
      const c = (this.content = LG.el('div', 'iban-c'));
      this.inner = opts.content;
      c.appendChild(opts.content);
      el.appendChild(c);
      host.appendChild(el);
      const t = opts.to();
      c.style.width = t.w + 'px';
      t.h = Math.ceil(c.offsetHeight);
      t.r = Math.min(opts.radius || 28, t.h / 2);
      c.style.height = t.h + 'px';
      this.to = t;
      const f = (this.from = opts.from());
      this.y = new Spring(f.y, 0.56, 0.7, 0.05);
      this.w = new Spring(f.w, 0.5, 0.74, 0.05);
      this.h = new Spring(f.h, 0.56, 0.72, 0.05);
      this.off = 0;
      this.closing = false;
      this._go(t);
      LG.willChange(el, true);
      LG.anim(el, [{ opacity: 0 }, { opacity: 1 }], { duration: 140, easing: 'ease-out' });
      LG.anim(this.inner, [{ opacity: 0, filter: 'blur(6px)', transform: 'scale(.9)' }, { opacity: 1, filter: 'blur(0px)', transform: 'scale(1)' }],
        { duration: 320, delay: 120, easing: 'cubic-bezier(.2,.85,.25,1)', fill: 'backwards' });
      this.render();
      animate(this);
      this._bind();
      this._arm();
    }
    _go(t) {
      this.y.target = t.y + this.off;
      this.w.target = t.w;
      this.h.target = t.h;
    }
    _arm() {
      clearTimeout(this.tm);
      if (this.opts.ms) this.tm = setTimeout(() => this.close(), this.opts.ms);
    }
    _bind() {
      const el = this.el;
      el.addEventListener('pointerdown', (e) => {
        if (this.closing || (e.pointerType === 'mouse' && e.button)) return;
        const now = performance.now();
        this.d = { id: e.pointerId, x0: e.clientX, y0: e.clientY, t0: now, lt: now, ly: e.clientY, v: 0, moved: false };
        clearTimeout(this.tm);
        try { el.setPointerCapture(e.pointerId); } catch (_) {}
        el.classList.add('down');
      });
      el.addEventListener('pointermove', (e) => {
        const d = this.d;
        if (!d || e.pointerId !== d.id) return;
        const dy = e.clientY - d.y0;
        if (!d.moved && Math.hypot(dy, e.clientX - d.x0) > 8) d.moved = true;
        if (!d.moved) return;
        const now = performance.now();
        d.v = (e.clientY - d.ly) / Math.max(1, now - d.lt);
        d.ly = e.clientY;
        d.lt = now;
        this.off = dy < 0 ? dy : rubber(dy, 160, 0.5);
        this.y.snap(this.to.y + this.off);
        animate(this);
      });
      const end = (e, cancel) => {
        const d = this.d;
        if (!d || e.pointerId !== d.id) return;
        this.d = null;
        el.classList.remove('down');
        if (!cancel && !d.moved && performance.now() - d.t0 < 700) return this.tap();
        if (!cancel && d.moved && (this.off < -26 || d.v < -0.35)) {
          this.y.v = Math.min(0, d.v) * 1000;
          return this.close();
        }
        this.off = 0;
        this._go(this.to);
        animate(this);
        this._arm();
      };
      el.addEventListener('pointerup', (e) => end(e, false));
      el.addEventListener('pointercancel', (e) => end(e, true));
      el.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); this.tap(); }
        if (e.key === 'Escape') this.close();
      });
    }
    tap() {
      if (this.closing) return;
      LG.haptic('light');
      const f = this.opts.onTap;
      this.close(true);
      if (f) f();
    }
    close(fast) {
      if (this.closing) return;
      this.closing = true;
      clearTimeout(this.tm);
      this.off = 0;
      for (const s of [this.y, this.w, this.h]) s.set(fast ? 0.3 : 0.42, 0.92);
      this._go(this.from);
      this.el.style.pointerEvents = 'none';
      LG.anim(this.inner, [{ opacity: 1, filter: 'blur(0px)' }, { opacity: 0, filter: 'blur(5px)' }], { duration: 140, easing: 'ease-in', fill: 'forwards' });
      LG.anim(this.el, [{ opacity: 1 }, { opacity: 0 }], { duration: 200, delay: fast ? 40 : 170, easing: 'ease-in', fill: 'forwards' });
      animate(this);
      this.kill = setTimeout(() => this._remove(), 900);
      if (this.opts.onClose) this.opts.onClose();
    }
    _remove() {
      clearTimeout(this.kill);
      this.dead = true;
      if (this.el.isConnected) this.el.remove();
    }
    tick(dt) {
      if (this.dead) return false;
      const S = [this.y, this.w, this.h];
      for (const s of S) s.step(dt);
      this.render();
      const done = S.every((s) => Math.abs(s.x - s.target) < 0.5 && Math.abs(s.v) < 6);
      if (this.closing && done) {
        this._remove();
        return false;
      }
      if (done && !this.d) LG.willChange(this.el, false);
      return !done || !!this.d;
    }
    render() {
      const s = this.el.style;
      const t = this.to;
      const f = this.from;
      const w = Math.max(1, this.w.x);
      const h = Math.max(1, this.h.x);
      s.transform = `translate(${(t.cx - w / 2).toFixed(2)}px,${this.y.x.toFixed(2)}px)`;
      s.width = w.toFixed(2) + 'px';
      s.height = h.toFixed(2) + 'px';
      const k = clamp((w * h - f.w * f.h) / Math.max(1, t.w * t.h - f.w * f.h), 0, 1);
      const full = Math.min(w, h) / 2;
      s.borderRadius = Math.min(full, full + (t.r - full) * Math.pow(k, 0.6)).toFixed(2) + 'px';
      this.content.style.transform = `translate(${((w - t.w) / 2).toFixed(2)}px,${((h - t.h) / 2).toFixed(2)}px)`;
    }
  }
  LG.IslandBanner = IslandBanner;

  /* ---------- жидкая панель: группы-капсулы, которые сливаются и отрываются друг от друга ----------
     Используется в шапке и поле ввода диалога (обычный режим ↔ поиск).
     state: [{key, l, r, el}] — el показывается внутри своей капсулы. */
  let uid = 0;
  class LiquidBar {
    constructor(host, opts = {}) {
      this.host = host;
      this.H = opts.H || 44;
      this.PAD = 14;
      this.id = 'lq' + ++uid;
      const id = this.id;
      host.classList.add('lq');
      host.innerHTML = `
<svg class="lq-sh" aria-hidden="true"><defs><filter id="${id}-sh" x="-20%" y="-80%" width="140%" height="260%"><feGaussianBlur stdDeviation="7"/></filter>
<mask id="${id}-out" maskUnits="userSpaceOnUse" x="-80" y="-80" width="4000" height="400"><rect x="-80" y="-80" width="4000" height="400" fill="#fff"/><path class="p" fill="#000"/></mask></defs>
<g mask="url(#${id}-out)"><path class="p s1" filter="url(#${id}-sh)"/></g></svg>
<div class="lq-glass"><div class="lq-tint"></div><div class="lq-glows"></div></div>
<svg class="lq-rim" aria-hidden="true"><defs>${LG.rimDefs(id)}</defs><path class="p gi" filter="url(#${id}-in)"/><path class="p rm" filter="url(#${id}-rim)"/><path class="p ed"/></svg>
<div class="lq-items"></div>`;
      this.glass = host.querySelector('.lq-glass');
      this.glowsEl = host.querySelector('.lq-glows');
      this.items = host.querySelector('.lq-items');
      this.svgs = Array.from(host.querySelectorAll('svg'));
      this.paths = Array.from(host.querySelectorAll('svg .p'));
      this.pills = new Map();
      this.liquid = new Spring(0, 0.5, 1, 0.001);
      this._d = null;
      this.resize();
    }
    resize() {
      this.W = this.host.clientWidth || 360;
      this.Ht = this.H + this.PAD * 2;
      this.cy = this.PAD + this.H / 2;
      for (const s of this.svgs) {
        s.setAttribute('width', this.W);
        s.setAttribute('height', this.Ht);
        s.setAttribute('viewBox', `0 0 ${this.W} ${this.Ht}`);
      }
      this._d = null;
      if (this.state) this.render();
    }
    _mk(key) {
      const p = { key, l: new Spring(0, 0.3, 0.78, 0.02), r: new Spring(0, 0.3, 0.78, 0.02), h: new Spring(0, 0.3, 0.7, 0.02), glow: new Spring(0, 0.26, 1, 0.003), base: null, el: null, dying: false, t: 0, press: null, glowEl: LG.el('div', 'lq-glow') };
      this.glowsEl.appendChild(p.glowEl);
      this.pills.set(key, p);
      return p;
    }
    /* капсула под пальцем вырастает и светится, как кнопки нижнего бара в iOS */
    _targets(p) {
      let { l, r } = p.base;
      let h = this.H;
      if (p.press && !p.dying) {
        const single = r - l <= this.H + 1;
        const g = single ? 6 : 4;
        l -= g;
        r += g;
        h += single ? 12 : 7;
        const rx = rubber(p.press.dx, 10, 0.5);
        l += rx;
        r += rx;
      }
      p.l.target = l;
      p.r.target = r;
      p.h.target = p.dying ? p.h.target : h;
    }
    _bindPress(el) {
      if (el._lqBound) return;
      el._lqBound = true;
      const pillOf = () => Array.from(this.pills.values()).find((p) => p.el === el && !p.dying);
      el.addEventListener('pointerdown', (e) => {
        if (e.button !== 0 || e.target.closest('input,textarea')) return;
        const p = pillOf();
        if (!p) return;
        p.press = { id: e.pointerId, x0: e.clientX, dx: 0 };
        p.glow.target = 1;
        p.l.set(0.3, 0.62);
        p.r.set(0.3, 0.62);
        p.h.set(0.3, 0.6);
        this._targets(p);
        animate(this);
      });
      el.addEventListener('pointermove', (e) => {
        const p = pillOf();
        if (!p || !p.press || p.press.id !== e.pointerId) return;
        p.press.dx = e.clientX - p.press.x0;
        this._targets(p);
        animate(this);
      });
      const up = (e) => {
        const p = pillOf();
        if (!p || !p.press || p.press.id !== e.pointerId) return;
        p.press = null;
        p.glow.target = 0;
        p.l.set(0.38, 0.66);
        p.r.set(0.38, 0.66);
        p.h.set(0.36, 0.6);
        this._targets(p);
        animate(this);
      };
      el.addEventListener('pointerup', up);
      el.addEventListener('pointercancel', up);
      el.addEventListener('pointerleave', up);
    }
    setState(groups, opts = {}) {
      const anim = opts.animate !== false && !LG.reduceMotion();
      const old = Array.from(this.pills.values()).filter((p) => !p.dying);
      const keys = new Set(groups.map((g) => g.key));
      for (const g of groups) {
        let p = this.pills.get(g.key);
        const fresh = !p || p.dying;
        if (!p) {
          p = this._mk(g.key);
          let src = null;
          let bd = Infinity;
          for (const o of old) {
            const d = Math.abs((o.l.x + o.r.x) / 2 - (g.l + g.r) / 2);
            if (d < bd) {
              bd = d;
              src = o;
            }
          }
          if (anim && src) {
            p.l.snap(src.l.x);
            p.r.snap(src.r.x);
            p.h.snap(src.h.x);
          } else if (anim) {
            const c = (g.l + g.r) / 2;
            p.l.snap(c - 4);
            p.r.snap(c + 4);
            p.h.snap(8);
          } else {
            p.l.snap(g.l);
            p.r.snap(g.r);
            p.h.snap(this.H);
          }
        }
        p.dying = false;
        p.base = { l: g.l, r: g.r };
        if (fresh && anim) {
          p.l.set(0.24, 0.84);
          p.r.set(0.4, 0.84);
          p.h.v = -40;
        } else {
          p.l.set(0.3, 0.8);
          p.r.set(0.3, 0.8);
        }
        this._targets(p);
        if (p.el !== g.el) this._swap(p, g.el, anim);
        if (g.el) this._bindPress(g.el);
        if (!anim) {
          p.l.snap();
          p.r.snap();
          p.h.snap();
        }
      }
      for (const p of old) {
        if (keys.has(p.key)) continue;
        // тает в ближайший край оставшейся формы
        const c = (p.l.x + p.r.x) / 2;
        let best = null;
        let bd = Infinity;
        for (const g of groups) {
          const d = Math.abs((g.l + g.r) / 2 - c);
          if (d < bd) {
            bd = d;
            best = g;
          }
        }
        p.dying = true;
        p.t = 0;
        if (best) {
          const toRight = (best.l + best.r) / 2 > c;
          const w = Math.min(this.H, best.r - best.l);
          p.base = toRight ? { l: best.l, r: best.l + w } : { l: best.r - w, r: best.r };
        } else p.base = { l: c - 2, r: c + 2 };
        p.l.set(0.32, 0.86);
        p.r.set(0.26, 0.86);
        p.l.target = p.base.l;
        p.r.target = p.base.r;
        p.h.target = best ? this.H * 0.8 : 0;
        this._swap(p, null, anim);
        if (!anim) this._drop(p);
      }
      if (anim) {
        this.liquid.snap(1);
        this.liquid.target = 0;
      }
      this.state = groups;
      animate(this);
      this.render();
    }
    _swap(p, el, anim) {
      const prev = p.el;
      p.el = el;
      if (prev && prev.parentNode === this.items) {
        if (anim) {
          prev.style.pointerEvents = 'none';
          const out = LG.anim(prev, [{ opacity: 1 }, { opacity: 0, filter: 'blur(6px)' }], { duration: 130, easing: 'ease-in', fill: 'forwards' });
          out.onfinish = () => {
            if (prev !== p.el && prev.parentNode === this.items) prev.remove();
            // анимация с fill: forwards остаётся на элементе и после удаления: без cancel() кнопка,
            // вернувшаяся позже (поиск → обычная шапка), снова становилась невидимой
            if (prev !== p.el) out.cancel();
          };
        } else prev.remove();
      }
      if (el) {
        if (el.getAnimations) el.getAnimations().forEach((x) => x.cancel()); // ни одной «застывшей» анимации исчезновения
        el.style.pointerEvents = '';
        el.classList.add('lq-item');
        if (el.parentNode !== this.items) this.items.appendChild(el);
        if (anim) LG.anim(el, [{ opacity: 0, filter: 'blur(6px)' }, { opacity: 1, filter: 'blur(0px)' }], { duration: 240, delay: 60, easing: 'cubic-bezier(.25,.8,.3,1)', fill: 'backwards' });
      }
    }
    _drop(p) {
      if (p.el && p.el.parentNode === this.items) p.el.remove();
      p.glowEl.remove();
      this.pills.delete(p.key);
    }
    tick(dt) {
      let busy = false;
      this.liquid.step(dt);
      if (!this.liquid.done) busy = true;
      for (const p of Array.from(this.pills.values())) {
        p.l.step(dt);
        p.r.step(dt);
        p.h.step(dt);
        p.glow.step(dt);
        const settled = p.l.done && p.r.done && p.h.done && p.glow.done && !p.press;
        if (!settled) busy = true;
        if (p.dying) {
          p.t += dt;
          if ((settled && p.t > 0.2) || p.t > 1.2) this._drop(p);
          else busy = true;
        }
      }
      this.render();
      return busy;
    }
    render() {
      const arr = [];
      for (const p of this.pills.values()) arr.push({ l: p.l.x, r: p.r.x, h: Math.max(0, p.h.x) });
      const k = 3 + 20 * clamp(this.liquid.x, 0, 1);
      const d = liquidPath(arr, this.cy, k);
      if (d !== this._d) {
        this._d = d;
        const cp = d ? `path("${d}")` : 'inset(50%)';
        this.glass.style.clipPath = cp;
        this.glass.style.webkitClipPath = cp;
        for (const el of this.paths) el.setAttribute('d', d || 'M0 0');
      }
      for (const p of this.pills.values()) {
        const gl = clamp(p.glow.x, 0, 1);
        const gs = p.glowEl.style;
        gs.opacity = gl.toFixed(3);
        if (gl > 0.002) {
          const hh = Math.max(0, p.h.x);
          gs.transform = `translate(${p.l.x.toFixed(2)}px,${(this.cy - hh / 2).toFixed(2)}px)`;
          gs.width = Math.max(0, p.r.x - p.l.x).toFixed(2) + 'px';
          gs.height = hh.toFixed(2) + 'px';
        }
        if (!p.el || p.dying) continue;
        const w = Math.max(0, p.r.x - p.l.x);
        const wT = Math.max(1, p.base.r - p.base.l);
        const s = clamp(p.h.x / this.H, 0.3, 1.3);
        const sx = clamp(w / wT, 0.3, 1.3);
        const t = `translate(${p.l.x.toFixed(2)}px,${(this.cy - this.H / 2).toFixed(2)}px)` + (Math.abs(sx - 1) > 0.004 || Math.abs(s - 1) > 0.004 ? ` scale(${Math.min(sx, s).toFixed(3)},${s.toFixed(3)})` : '');
        p.el.style.transform = t;
        p.el.style.width = wT + 'px';
        p.el.style.height = this.H + 'px';
      }
    }
  }
  LG.LiquidBar = LiquidBar;

  /* ---------- таб-бар: стеклянная капсула-индикатор перетекает между вкладками ----------
     Нажатие и перетаскивание превращают индикатор в линзу, которая увеличивает иконку под собой. */
  class TabBar {
    constructor(nav, opts) {
      this.nav = nav;
      this.tabs = opts.tabs; // [{k, icon, label, badge}]
      this.i = opts.index || 0;
      this.onSelect = opts.onSelect;
      this.onReselect = opts.onReselect;
      nav.classList.add('lg-tabbar');
      nav.innerHTML =
        '<div class="tbar-bg glass"></div>' +
        '<span class="tbar-ind"><span class="ind-solid"></span><span class="ind-lens"></span></span>' +
        '<div class="tbar-row">' +
        this.tabs.map((t, i) =>
          `<button type="button" class="tbar-b" data-k="${t.k}" aria-label="${t.label}" title="${t.label}"><span class="tbar-ic"><svg class="i"><use href="#i-${t.icon}"/></svg></span>${t.badge ? `<span class="nb" id="${t.badge}" hidden></span>` : ''}</button>`).join('') +
        '</div>';
      this.ind = nav.querySelector('.tbar-ind');
      this.solid = nav.querySelector('.ind-solid');
      this.lens = nav.querySelector('.ind-lens');
      this.row = nav.querySelector('.tbar-row');
      this.btns = Array.from(nav.querySelectorAll('.tbar-b'));
      this.L = new Spring(0, 0.34, 0.8, 0.05);
      this.R = new Spring(0, 0.34, 0.8, 0.05);
      this.press = new Spring(0, 0.25, 0.62, 0.001);
      this.mini = new Spring(0, 0.42, 0.86, 0.001);
      this.drag = null;
      this._mark();
      this._bind();
      const place = () => {
        this._geom();
        const [l, r] = this._slot(this.i);
        this.L.snap(l);
        this.R.snap(r);
        this.render();
      };
      requestAnimationFrame(place);
      if (window.ResizeObserver) new ResizeObserver(place).observe(nav);
    }
    _geom() {
      this.W = this.row.clientWidth;
      this.n = this.btns.length;
      this.sw = this.W / this.n;
      this.Hh = this.row.clientHeight;
    }
    _slot(i) {
      const pad = 3;
      return [i * this.sw + pad, (i + 1) * this.sw - pad];
    }
    _mark() {
      this.btns.forEach((b, i) => {
        b.classList.toggle('on', i === this.i);
        if (i === this.i) b.setAttribute('aria-current', 'page');
        else b.removeAttribute('aria-current');
      });
    }
    select(i, fromUser) {
      if (i < 0 || i >= this.btns.length) return;
      const same = i === this.i;
      const from = this.i;
      this.i = i;
      this._mark();
      if (!this.W) this._geom();
      const [l, r] = this._slot(i);
      // ведущий край убегает первым, хвост догоняет — капля вытягивается и собирается обратно
      const right = i > from;
      const lead = right ? this.R : this.L;
      const tail = right ? this.L : this.R;
      if (!same) {
        lead.set(0.3, 0.74);
        tail.set(0.46, 0.8);
      }
      this.L.target = l;
      this.R.target = r;
      animate(this);
      if (fromUser) {
        if (same) this.onReselect && this.onReselect(this.tabs[i].k);
        else this.onSelect && this.onSelect(this.tabs[i].k);
      }
    }
    setIndex(k) {
      const i = this.tabs.findIndex((t) => t.k === k);
      if (i > -1 && i !== this.i) this.select(i, false);
    }
    setMini(on) {
      this.mini.target = on ? 1 : 0;
      this.nav.classList.toggle('mini', !!on);
      animate(this);
    }
    _idx(x) {
      return clamp(Math.floor(x / this.sw), 0, this.n - 1);
    }
    /* координата пальца в системе бара (бар может быть сжат трансформацией) */
    _lx(clientX) {
      const r = this.row.getBoundingClientRect();
      return ((clientX - r.left) * this.row.clientWidth) / Math.max(1, r.width);
    }
    _bind() {
      const row = this.row;
      row.addEventListener('pointerdown', (e) => {
        if (e.button !== 0) return;
        this._geom();
        const x = this._lx(e.clientX);
        if (this.mini.target > 0) this.setMini(false);
        this.drag = { id: e.pointerId, x0: e.clientX, moved: false, hov: this._idx(x) };
        try {
          row.setPointerCapture(e.pointerId);
        } catch (_) {}
        this.press.set(0.25, 0.6);
        this.press.target = 1;
        // индикатор подтягивается к пальцу и раздувается
        const [l, rr] = this._slot(this.drag.hov);
        this.L.set(0.28, 0.8);
        this.R.set(0.28, 0.8);
        this.L.target = l;
        this.R.target = rr;
        LG.willChange(this.ind, true);
        LG.hapticSel();
        animate(this);
      });
      row.addEventListener('pointermove', (e) => {
        const d = this.drag;
        if (!d || d.id !== e.pointerId) return;
        if (!d.moved && Math.abs(e.clientX - d.x0) > 6) d.moved = true;
        if (!d.moved) return;
        const x = this._lx(e.clientX);
        const half = (this.sw - 6) / 2;
        let c = x;
        const lo = half + 3;
        const hi = this.W - half - 3;
        if (c < lo) c = lo - rubber(lo - c, 14);
        if (c > hi) c = hi + rubber(c - hi, 14);
        this.L.set(0.14, 0.9);
        this.R.set(0.14, 0.9);
        this.L.target = c - half;
        this.R.target = c + half;
        const hv = this._idx(x);
        if (hv !== d.hov) {
          d.hov = hv;
          LG.hapticSel();
        }
        animate(this);
      });
      const end = (e, cancel) => {
        const d = this.drag;
        if (!d || d.id !== e.pointerId) return;
        this.drag = null;
        this.press.set(0.34, 0.72);
        this.press.target = 0;
        if (cancel) this.select(this.i, false);
        else {
          LG.haptic('light');
          this.select(d.moved ? this._idx(this._lx(e.clientX)) : d.hov, true);
        }
        animate(this);
      };
      row.addEventListener('pointerup', (e) => end(e, false));
      row.addEventListener('pointercancel', (e) => end(e, true));
      row.addEventListener('lostpointercapture', (e) => end(e, true));
      // клавиатура: обычные кнопки, Enter/Space
      row.addEventListener('click', (e) => {
        if (e.detail !== 0) return;
        const b = e.target.closest('.tbar-b');
        if (b) this.select(this.btns.indexOf(b), true);
      });
      // страховка от «зависшей» линзы
      addEventListener('blur', () => this.drag && end({ pointerId: this.drag.id }, true));
    }
    tick(dt) {
      this.L.step(dt);
      this.R.step(dt);
      this.press.step(dt);
      this.mini.step(dt);
      this.render();
      const busy = !(this.L.done && this.R.done && this.press.done && this.mini.done) || !!this.drag;
      if (!busy) LG.willChange(this.ind, false);
      return busy;
    }
    render() {
      if (!this.W) return;
      const p = clamp(this.press.x, 0, 1.3);
      const l = this.L.x;
      const r = this.R.x;
      const w0 = this.sw - 6;
      const w = Math.max(8, r - l);
      // объём сохраняется: вытянутая капля становится тоньше
      const stretch = w / w0;
      const sy = clamp(Math.pow(1 / Math.max(stretch, 0.6), 0.35), 0.78, 1.12) * (1 + 0.18 * p);
      const sx = stretch * (1 + 0.1 * p);
      const cx = (l + r) / 2;
      this.ind.style.width = w0 + 'px';
      this.ind.style.transform = `translateX(${(cx - w0 / 2).toFixed(2)}px) scale(${sx.toFixed(3)},${sy.toFixed(3)})`;
      const g = smoothstep(0.05, 0.6, p);
      this.solid.style.opacity = (1 - g).toFixed(3);
      this.lens.style.opacity = g.toFixed(3);
      for (let i = 0; i < this.btns.length; i++) {
        const c = (i + 0.5) * this.sw;
        const near = 1 - smoothstep(0, this.sw * 0.7, Math.abs(c - cx));
        const s = 1 + 0.2 * g * near;
        this.btns[i].firstElementChild.style.transform = s > 1.001 ? `scale(${s.toFixed(3)})` : '';
      }
      const m = clamp(this.mini.x, 0, 1);
      this.nav.style.transform = m > 0.001 ? `translateY(${(m * 7).toFixed(2)}px) scale(${(1 - 0.14 * m).toFixed(4)})` : '';
    }
  }
  LG.TabBar = TabBar;
})();
