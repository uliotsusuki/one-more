/* Liquid Glass bottom toolbar.
   Every glass shape is a horizontal capsule ("pill"). All pills are merged with a smooth
   signed-distance union, so when they split or merge a liquid neck forms and snaps, exactly
   like the toolbar transitions in iOS. The outline is rebuilt every frame and used as the
   clip of a backdrop-filtered layer plus SVG rim lighting and shadow. */
(function () {
  'use strict';
  const { Spring, clamp, animate } = LG;

  const H = 48; // button height (pt)
  const ICON_W = 48; // slot per glyph
  const SIDE = 28; // inset from the screen edge
  const GAP = 12; // space between glass groups
  const PAD = 22; // room around the bar for press growth and shadow
  const K_REST = 4;
  const K_MORPH = 24;

  let uid = 0;

  /* ---------- geometry ---------- */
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
    for (let i = 0; i < 26; i++) {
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
  function buildPath(src, cy, k) {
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
    const step = 0.75;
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
      const N = Math.max(32, Math.min(300, Math.ceil(span * 1.15)));
      const top = new Array(N + 1);
      for (let i = 0; i <= N; i++) {
        const x = xs + (span * (1 - Math.cos((Math.PI * i) / N))) / 2;
        let y = 0;
        if (i > 0 && i < N && f0(x) < 0) {
          let lo = 0;
          let hi = ymax;
          for (let j = 0; j < 22; j++) {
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
  LG.buildLiquidPath = buildPath;

  const itemW = (def) => (def.text != null ? Math.max(34, 20 + 12 * String(def.text).length) : ICON_W);

  /* ---------- toolbar ---------- */
  class GlassToolbar {
    constructor(host) {
      this.host = host;
      this.W = host.clientWidth || 402;
      this.Ht = H + PAD * 2;
      this.cy = PAD + H / 2;
      this.id = 'lgtb' + ++uid;
      const W = this.W;
      const Ht = this.Ht;
      const id = this.id;
      host.style.height = Ht + 'px';
      host.innerHTML = `
<div class="tb">
  <svg class="tb-shadow" width="${W}" height="${Ht}" viewBox="0 0 ${W} ${Ht}" aria-hidden="true">
    <defs>
      <filter id="${id}-sh" x="-30%" y="-80%" width="160%" height="260%"><feGaussianBlur stdDeviation="9"/></filter>
      <filter id="${id}-sh2" x="-30%" y="-80%" width="160%" height="260%"><feGaussianBlur stdDeviation="1.6"/></filter>
      <mask id="${id}-out" maskUnits="userSpaceOnUse" x="-60" y="-60" width="${W + 120}" height="${Ht + 120}">
        <rect x="-60" y="-60" width="${W + 120}" height="${Ht + 120}" fill="#fff"/><path class="m" fill="#000"/>
      </mask>
    </defs>
    <g mask="url(#${id}-out)">
      <path class="s1" fill="rgba(0,0,0,.075)" transform="translate(0 5)" filter="url(#${id}-sh)"/>
      <path class="s2" fill="rgba(0,0,0,.035)" transform="translate(0 1)" filter="url(#${id}-sh2)"/>
    </g>
  </svg>
  <div class="tb-glass"><div class="tb-tint"></div><div class="tb-glows"></div></div>
  <svg class="tb-rim" width="${W}" height="${Ht}" viewBox="0 0 ${W} ${Ht}" aria-hidden="true">
    <defs>
      <filter id="${id}-rim" x="-5%" y="-30%" width="110%" height="160%" color-interpolation-filters="sRGB">
        <feGaussianBlur in="SourceAlpha" stdDeviation="1.35" result="b"/>
        <feSpecularLighting in="b" surfaceScale="2.2" specularConstant="1.25" specularExponent="26" lighting-color="#fff" result="s1"><feDistantLight azimuth="225" elevation="24"/></feSpecularLighting>
        <feSpecularLighting in="b" surfaceScale="2.2" specularConstant="0.95" specularExponent="26" lighting-color="#fff" result="s2"><feDistantLight azimuth="45" elevation="24"/></feSpecularLighting>
        <feComposite in="s1" in2="s2" operator="arithmetic" k2="1" k3="1" result="s"/>
        <feComposite in="s" in2="SourceAlpha" operator="in"/>
      </filter>
      <filter id="${id}-in" x="-5%" y="-30%" width="110%" height="160%">
        <feGaussianBlur in="SourceAlpha" stdDeviation="4" result="b"/>
        <feComposite in="SourceAlpha" in2="b" operator="out" result="edge"/>
        <feFlood flood-color="#fff" flood-opacity=".55"/>
        <feComposite in2="edge" operator="in"/>
      </filter>
    </defs>
    <path class="glowin" fill="#fff" filter="url(#${id}-in)"/>
    <path class="rim" fill="#fff" filter="url(#${id}-rim)"/>
    <path class="edge" fill="none" stroke="rgba(255,255,255,.5)" stroke-width=".8"/>
  </svg>
  <div class="tb-items"></div>
</div>`;
      this.root = host.querySelector('.tb');
      this.glass = host.querySelector('.tb-glass');
      this.glows = host.querySelector('.tb-glows');
      this.itemsEl = host.querySelector('.tb-items');
      this.paths = Array.from(host.querySelectorAll('svg path'));
      this.pills = new Map();
      this.fading = new Set();
      this.liquid = new Spring(0, 0.55, 1, 0.001);
      this._d = null;
    }

    /* state: { left: itemDef, right: [ {key, items:[itemDef...]}, ... ] }  (right groups listed left→right)
       itemDef: { id, icon | text, label, onTap } */
    _layout(state) {
      const out = [];
      if (state.left) out.push({ key: 'left', side: 'L', items: [state.left], l: SIDE, r: SIDE + ICON_W });
      let x = this.W - SIDE;
      const groups = state.right || [];
      for (let i = groups.length - 1; i >= 0; i--) {
        const g = groups[i];
        const w = g.items.reduce((s, it) => s + itemW(it), 0);
        out.push({ key: g.key, side: 'R', items: g.items, l: x - w, r: x });
        x -= w + GAP;
      }
      return out;
    }

    _makePill(key, side) {
      const p = {
        key,
        side,
        l: new Spring(0, 0.3, 0.78, 0.01),
        r: new Spring(0, 0.3, 0.78, 0.01),
        h: new Spring(0, 0.3, 0.66, 0.01),
        glow: new Spring(0, 0.28, 1, 0.002),
        flash: 0,
        items: new Map(),
        dying: false,
        dieT: 0,
        base: { l: 0, r: 0, h: H },
        press: null,
        glowEl: LG.el('div', 'tb-glow'),
      };
      this.glows.appendChild(p.glowEl);
      this.pills.set(key, p);
      return p;
    }

    setState(state, opts = {}) {
      const anim = opts.animate !== false;
      const lay = this._layout(state);
      const old = Array.from(this.pills.values()).filter((p) => !p.dying);
      const oldKeys = new Set(old.map((p) => p.key));
      const newKeys = new Set(lay.map((g) => g.key));
      const sideLay = (side) => lay.filter((g) => g.side === side);

      for (const g of lay) {
        let p = this.pills.get(g.key);
        const fresh = !p;
        if (fresh) {
          p = this._makePill(g.key, g.side);
          const src = anim ? this._spawnSource(g, sideLay(g.side), old) : null;
          if (src) {
            p.l.snap(src.l.x);
            p.r.snap(src.r.x);
            p.h.snap(src.h.x);
            p.l.v = src.l.v;
            p.r.v = src.r.v;
          } else if (anim) {
            const c = (g.l + g.r) / 2;
            p.l.snap(c - 4);
            p.r.snap(c + 4);
            p.h.snap(8);
          } else {
            p.l.snap(g.l);
            p.r.snap(g.r);
            p.h.snap(H);
          }
        }
        const wasDying = p.dying;
        p.dying = false;
        p.dieT = 0;
        p.side = g.side;
        p.base = { l: g.l, r: g.r, h: H };
        // growing/shrinking capsules: the leading edge travels a bit later than the trailing one,
        // which is what draws the liquid neck when a new capsule leaves its parent
        if (fresh && anim) {
          // shoot out to full length first, then peel away from the parent
          p.l.set(0.2, 0.86);
          p.r.set(0.42, 0.86);
          p.h.v = -60;
        } else {
          p.l.set(0.28, 0.76);
          p.r.set(0.28, 0.76);
        }
        this._applyTargets(p);
        const changed = this._syncItems(p, g, anim, fresh || wasDying);
        if (!fresh && anim && changed) {
          // the glass "breathes" when its content changes
          p.h.v -= 70;
          if (p.key === 'left') {
            p.flash = 1;
            p.h.v += 150;
            p.l.v -= 55;
            p.r.v += 55;
          }
        }
        if (!anim) {
          p.l.snap();
          p.r.snap();
          p.h.snap();
        }
      }

      for (const p of old) {
        if (newKeys.has(p.key)) continue;
        const tgt = this._mergeTarget(p, lay, oldKeys);
        p.dying = true;
        p.dieT = 0;
        p.press = null;
        p.base = tgt;
        p.l.set(0.34, 0.86);
        p.r.set(0.26, 0.86);
        this._applyTargets(p);
        for (const [id, it] of p.items) this._killItem(p, id, it, anim);
        if (!anim) this._removePill(p);
      }

      if (anim) {
        this.liquid.snap(1);
        this.liquid.target = 0;
      }
      this.state = state;
      animate(this);
      if (!anim) this.render();
    }

    _spawnSource(g, sideLayout, old) {
      const i = sideLayout.indexOf(g);
      const exists = (gg) => gg && old.find((p) => p.key === gg.key);
      // right-side groups are laid out right→left: [i-1] is the neighbour on the right
      const nb = exists(sideLayout[i - 1]) || exists(sideLayout[i + 1]);
      if (nb) return nb;
      let best = null;
      let bd = Infinity;
      const c = (g.l + g.r) / 2;
      for (const p of old) {
        if (p.side !== g.side) continue;
        const d = Math.abs((p.l.x + p.r.x) / 2 - c);
        if (d < bd) {
          bd = d;
          best = p;
        }
      }
      return best;
    }

    _mergeTarget(p, lay, oldKeys) {
      const c = (p.l.x + p.r.x) / 2;
      let best = null;
      let bd = Infinity;
      for (const g of lay) {
        if (g.side !== p.side) continue;
        const d = Math.abs((g.l + g.r) / 2 - c) - (oldKeys.has(g.key) ? 1000 : 0);
        if (d < bd) {
          bd = d;
          best = g;
        }
      }
      if (best) {
        // melt into the nearest edge of the surviving shape
        const toRight = (best.l + best.r) / 2 > c;
        const w = Math.min(H, best.r - best.l);
        return toRight ? { l: best.l, r: best.l + w, h: H * 0.86 } : { l: best.r - w, r: best.r, h: H * 0.86 };
      }
      return { l: c - 2, r: c + 2, h: 0 };
    }

    _removePill(p) {
      p.glowEl.remove();
      for (const it of p.items.values()) it.el.remove();
      this.pills.delete(p.key);
    }

    _syncItems(p, g, anim, fresh) {
      const keep = new Set();
      let off = 0;
      let changed = false;
      for (const def of g.items) {
        const w = itemW(def);
        const center = off + w / 2;
        off += w;
        let it = p.items.get(def.id);
        if (it && it.def.text != null && def.text != null && String(it.def.text) !== String(def.text)) {
          this._swapText(it, def, anim);
        }
        if (it && it.def.icon !== def.icon && def.icon) {
          this._killItem(p, def.id, it, anim);
          it = null;
        }
        if (!it) {
          it = this._makeItem(def, p);
          p.items.set(def.id, it);
          changed = true;
          if (anim) {
            LG.anim(
              it.inner,
              [
                { opacity: 0, filter: 'blur(8px)', transform: 'scale(.62)' },
                { opacity: 1, filter: 'blur(0px)', transform: 'scale(1)' },
              ],
              { duration: 240, delay: fresh ? 45 : 30, easing: 'cubic-bezier(.25,.8,.3,1)', fill: 'backwards' }
            );
          }
        }
        it.def = def;
        it.el.setAttribute('aria-label', def.label || def.id);
        it.off = center;
        it.w = w;
        it.el.style.width = w + 'px';
        it.el.style.marginLeft = -w / 2 + 'px';
        keep.add(def.id);
      }
      for (const [id, it] of Array.from(p.items)) {
        if (!keep.has(id)) {
          this._killItem(p, id, it, anim);
          changed = true;
        }
      }
      return changed;
    }

    _swapText(it, def, anim) {
      const span = it.inner.querySelector('.txt');
      const up = Number(def.text) > Number(it.def.text);
      if (!anim || !span) {
        if (span) span.textContent = def.text;
        return;
      }
      const ghost = span.cloneNode(true);
      ghost.classList.add('ghost');
      it.inner.appendChild(ghost);
      span.textContent = def.text;
      LG.anim(ghost, [
        { opacity: 1, transform: 'translateY(0)', filter: 'blur(0)' },
        { opacity: 0, transform: `translateY(${up ? -12 : 12}px)`, filter: 'blur(4px)' },
      ], { duration: 260, easing: 'cubic-bezier(.3,.7,.3,1)', fill: 'forwards' }).onfinish = () => ghost.remove();
      LG.anim(span, [
        { opacity: 0, transform: `translateY(${up ? 12 : -12}px)`, filter: 'blur(4px)' },
        { opacity: 1, transform: 'translateY(0)', filter: 'blur(0)' },
      ], { duration: 320, easing: 'cubic-bezier(.2,.9,.3,1)' });
    }

    _makeItem(def, p) {
      const el = LG.el('button', 'tb-item');
      el.type = 'button';
      el.setAttribute('aria-label', def.label || def.id);
      const inner = LG.el('span', 'tb-ico', def.text != null ? `<span class="txt">${def.text}</span>` : LG.icon(def.icon));
      el.appendChild(inner);
      this.itemsEl.appendChild(el);
      const it = { def, el, inner, pill: p, off: 0, w: itemW(def), out: false, cx: (p.l.x + p.r.x) / 2, s: 1 };
      this._bindPress(it);
      return it;
    }

    _killItem(p, id, it, anim) {
      if (p.items.get(id) === it) p.items.delete(id);
      it.out = true;
      it.el.style.pointerEvents = 'none';
      if (!anim) {
        it.el.remove();
        return;
      }
      this.fading.add(it);
      LG.anim(
        it.inner,
        [
          { opacity: 1, filter: 'blur(0px)', transform: 'scale(1)' },
          { opacity: 0, filter: 'blur(8px)', transform: 'scale(.7)' },
        ],
        { duration: 120, easing: 'cubic-bezier(.2,.6,.4,1)', fill: 'forwards' }
      ).onfinish = () => {
        it.el.remove();
        this.fading.delete(it);
      };
    }

    _bindPress(it) {
      const el = it.el;
      el.addEventListener('pointerdown', (e) => {
        const p = it.pill;
        if (e.button !== 0 || it.out || p.dying || p.press) return;
        e.preventDefault();
        el.setPointerCapture(e.pointerId);
        p.press = { it, id: e.pointerId, x0: e.clientX, y0: e.clientY, dx: 0, dy: 0, s: LG.scaleOf(this.host), inside: true };
        p.glow.target = 1;
        p.l.set(0.3, 0.6);
        p.r.set(0.3, 0.6);
        p.h.set(0.3, 0.58);
        this._applyTargets(p);
        animate(this);
      });
      el.addEventListener('pointermove', (e) => {
        const p = it.pill;
        const pr = p.press;
        if (!pr || pr.id !== e.pointerId) return;
        pr.dx = (e.clientX - pr.x0) / pr.s;
        pr.dy = (e.clientY - pr.y0) / pr.s;
        pr.inside = Math.abs(pr.dx) < 70 && Math.abs(pr.dy) < 70;
        this._applyTargets(p);
        animate(this);
      });
      const end = (e, cancel) => {
        const p = it.pill;
        const pr = p.press;
        if (!pr || pr.id !== e.pointerId) return;
        p.press = null;
        p.glow.target = 0;
        p.l.set(0.36, 0.66);
        p.r.set(0.36, 0.66);
        p.h.set(0.34, 0.6);
        this._applyTargets(p);
        animate(this);
        if (!cancel && pr.inside && it.def.onTap) setTimeout(() => it.def.onTap(it.def, it), 30);
      };
      el.addEventListener('pointerup', (e) => end(e, false));
      el.addEventListener('pointercancel', (e) => end(e, true));
      el.addEventListener('keydown', (e) => {
        if ((e.key === 'Enter' || e.key === ' ') && it.def.onTap) {
          e.preventDefault();
          it.def.onTap(it.def, it);
        }
      });
    }

    _applyTargets(p) {
      let { l, r, h } = p.base;
      if (p.press) {
        const single = r - l <= H + 1;
        const g = single ? 7 : 5;
        const gh = single ? 14 : 10;
        const rx = LG.rubber(p.press.dx, 14, 0.5);
        l += rx - g;
        r += rx + g;
        h += gh;
      }
      p.l.target = l;
      p.r.target = r;
      p.h.target = h;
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
        if (!(p.l.done && p.r.done && p.h.done && p.glow.done)) busy = true;
        if (p.flash > 0) {
          p.flash = Math.max(0, p.flash - dt * 3.6);
          busy = true;
        }
        if (p.dying) {
          p.dieT += dt;
          if ((p.l.done && p.r.done && p.h.done && p.dieT > 0.25) || p.dieT > 1.4) this._removePill(p);
          else busy = true;
        }
      }
      if (this.fading.size) busy = true;
      this.render();
      return busy;
    }

    render() {
      const arr = [];
      for (const p of this.pills.values()) if (!p.hidden) arr.push({ l: p.l.x, r: p.r.x, h: Math.max(0, p.h.x) });
      const lq = clamp(this.liquid.x, 0, 1);
      const k = K_REST + (K_MORPH - K_REST) * lq;
      const d = buildPath(arr, this.cy, k);
      if (d !== this._d) {
        this._d = d;
        const cp = d ? `path("${d}")` : 'inset(50%)';
        this.glass.style.clipPath = cp;
        this.glass.style.webkitClipPath = cp;
        for (const el of this.paths) el.setAttribute('d', d || 'M0 0');
      }
      const cy = this.cy;
      for (const p of this.pills.values()) {
        const w = Math.max(0, p.r.x - p.l.x);
        const h = Math.max(0, p.h.x);
        const gs = p.glowEl.style;
        const glow = clamp(p.glow.x, 0, 1);
        const op = p.hidden ? 0 : Math.max(glow, p.flash * 0.85);
        gs.opacity = op.toFixed(3);
        if (op > 0.002) {
          gs.left = p.l.x.toFixed(2) + 'px';
          gs.top = (cy - h / 2).toFixed(2) + 'px';
          gs.width = w.toFixed(2) + 'px';
          gs.height = h.toFixed(2) + 'px';
          const pr = p.press || p.lastPress;
          if (p.press) p.lastPress = p.press;
          const single = p.base.r - p.base.l <= H + 1;
          if (single || !pr) {
            gs.background = 'radial-gradient(closest-side, rgba(255,255,255,.95), rgba(255,255,255,.78) 70%, rgba(255,255,255,.55))';
          } else {
            const it = pr.it;
            const gx = it.cx - p.l.x;
            gs.background = `radial-gradient(circle at ${gx.toFixed(1)}px 50%, rgba(255,255,255,.95), rgba(255,255,255,.6) 30px, rgba(255,255,255,.18) 64px, rgba(255,255,255,.08))`;
          }
        }
        const wT = Math.max(1, p.base.r - p.base.l);
        const sx = w / wT;
        const s = clamp(h / H, 0.2, 1.6);
        for (const it of p.items.values()) {
          it.el.style.visibility = p.hidden ? 'hidden' : '';
          const cx = p.l.x + it.off * sx;
          it.cx = cx;
          it.s = s;
          it.el.style.transform = `translate(${cx.toFixed(2)}px,${cy}px) scale(${s.toFixed(3)})`;
          it.el.classList.toggle('is-pressed', !!(p.press && p.press.it === it));
        }
      }
    }
  }

  LG.GlassToolbar = GlassToolbar;
  LG.TOOLBAR = { H, SIDE, GAP, PAD, ICON_W };
})();
