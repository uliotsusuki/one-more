/* Liquid Glass slider: white capsule thumb that turns into a lens while dragged */
(function () {
  'use strict';
  const { Spring, clamp, smoothstep, rubber, animate } = LG;

  class GlassSlider {
    constructor(el, opts = {}) {
      this.el = el;
      this.u = opts.unit || 1;
      const u = this.u;
      this.value = clamp(opts.value ?? 0.5, 0, 1);
      this.onInput = opts.onInput || null;
      this.KW = 38 * u;
      this.KH = 24 * u;
      this.LW = 62 * u;
      this.LH = 39 * u;
      this.TRH = 6 * u;
      this.BEZEL = 6.2 * u;
      el.classList.add('lg-slider');
      el.setAttribute('role', 'slider');
      el.setAttribute('tabindex', '0');
      el.setAttribute('aria-valuemin', '0');
      el.setAttribute('aria-valuemax', '100');
      el.style.setProperty('--u', u);
      el.style.height = 40 * u + 'px';
      el.innerHTML =
        '<span class="sl-track"><span class="sl-fill"></span></span>' +
        '<span class="sl-knob">' +
        '<span class="sl-lens"><span class="sl-inner"><span class="sl-copy"><span class="sl-fill"></span></span></span><span class="sl-ring"></span><span class="sl-spec"></span></span>' +
        '<span class="sl-solid"></span>' +
        '</span>';
      this.track = el.querySelector('.sl-track');
      this.fills = el.querySelectorAll('.sl-fill');
      this.knob = el.querySelector('.sl-knob');
      this.lens = el.querySelector('.sl-lens');
      this.inner = el.querySelector('.sl-inner');
      this.copy = el.querySelector('.sl-copy');
      this.ring = el.querySelector('.sl-ring');
      this.solid = el.querySelector('.sl-solid');

      this.pos = new Spring(this.value, 0.3, 0.86, 0.0004);
      this.press = new Spring(0, 0.26, 0.64, 0.0008);
      this.drag = null;
      this._bind();
      requestAnimationFrame(() => this.render());
      if (window.ResizeObserver) new ResizeObserver(() => this.render()).observe(el);
    }

    get width() {
      return this.el.clientWidth;
    }

    _bind() {
      const el = this.el;
      el.addEventListener('pointerdown', (e) => {
        if (e.button !== 0) return;
        e.preventDefault();
        el.setPointerCapture(e.pointerId);
        const s = LG.scaleOf(el);
        const r = el.getBoundingClientRect();
        const lx = (e.clientX - r.left) / s;
        const span = this.width - this.KW;
        const kx = this.KW / 2 + this.value * span;
        let v0 = this.value;
        // touching the track away from the thumb moves the thumb there
        if (Math.abs(lx - kx) > this.KW * 0.7) {
          v0 = clamp((lx - this.KW / 2) / span, 0, 1);
          this.pos.set(0.3, 0.8);
          this._setValue(v0);
        }
        this.drag = { id: e.pointerId, x0: e.clientX, v0, s, span };
        this.press.set(0.26, 0.64);
        this.press.target = 1;
        animate(this);
      });
      el.addEventListener('pointermove', (e) => {
        const d = this.drag;
        if (!d || d.id !== e.pointerId) return;
        const dx = (e.clientX - d.x0) / d.s;
        let v = d.v0 + dx / d.span;
        let shown = v;
        if (v < 0) shown = -rubber(-v, 0.05);
        else if (v > 1) shown = 1 + rubber(v - 1, 0.05);
        this.pos.set(0.13, 0.95);
        this.pos.target = shown;
        this._setValue(clamp(v, 0, 1), true);
        animate(this);
      });
      const end = (e) => {
        const d = this.drag;
        if (!d || d.id !== e.pointerId) return;
        this.drag = null;
        this.pos.set(0.34, 0.75);
        this.pos.target = this.value;
        this.press.set(0.32, 0.78);
        this.press.target = 0;
        animate(this);
      };
      el.addEventListener('pointerup', end);
      el.addEventListener('pointercancel', end);
      el.addEventListener('keydown', (e) => {
        const step = e.shiftKey ? 0.1 : 0.05;
        if (e.key === 'ArrowRight' || e.key === 'ArrowUp') this._setValue(clamp(this.value + step, 0, 1));
        else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') this._setValue(clamp(this.value - step, 0, 1));
        else return;
        e.preventDefault();
        this.pos.set(0.34, 0.8);
        this.pos.target = this.value;
        animate(this);
      });
    }

    _setValue(v, keepTarget) {
      this.value = v;
      if (!keepTarget) this.pos.target = v;
      this.el.setAttribute('aria-valuenow', Math.round(v * 100));
      if (this.onInput) this.onInput(v);
    }

    tick(dt) {
      this.pos.step(dt);
      this.press.step(dt);
      this.render();
      return !(this.pos.done && this.press.done && !this.drag);
    }

    render() {
      const Wt = this.width;
      if (!Wt) return;
      const { KW, KH, LW, LH, TRH, BEZEL } = this;
      const H0 = this.el.clientHeight;
      const span = Wt - KW;
      const v = this.pos.x;
      const cx = KW / 2 + v * span;
      const cy = H0 / 2;
      const p = Math.max(0, this.press.x);
      const pc = clamp(p, 0, 1);
      const vel = this.pos.v * span;
      const sq = clamp(Math.abs(vel) / (1400 * this.u), 0, 0.22) * (0.3 + 0.7 * pc);
      let W = (KW + (LW - KW) * p) * (1 + sq);
      let H = (KH + (LH - KH) * p) * (1 - sq * 0.5);
      const left = cx - W / 2;
      const top = cy - H / 2;
      const k = this.knob.style;
      k.width = W.toFixed(2) + 'px';
      k.height = H.toFixed(2) + 'px';
      k.transform = `translate(${left.toFixed(2)}px,${top.toFixed(2)}px)`;

      const fillW = Math.max(0, cx);
      for (const f of this.fills) f.style.width = fillW.toFixed(2) + 'px';
      this.copy.style.width = Wt + 'px';

      const glass = smoothstep(0.02, 0.4, p);
      this.solid.style.opacity = (1 - smoothstep(0.12, 0.92, p)).toFixed(3);
      this.lens.style.opacity = glass.toFixed(3);
      if (glass > 0.001) {
        // the track runs through the lens almost edge to edge (it is thin), only the very rim bends it
        const bx = 2.4 * this.u * pc;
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
        // the track copy is the same as the real one, aligned in slider space
        this.copy.style.transform = `translate(${(-(left + bx)).toFixed(2)}px,${(-(top + by) + cy - TRH / 2).toFixed(2)}px)`;
        // tinted refraction line along the rim: blue where the fill passes under the lens
        const split = clamp((fillW - left) / W, 0, 1) * 100;
        this.ring.style.setProperty('--split', split.toFixed(1) + '%');
      }
    }
  }

  LG.GlassSlider = GlassSlider;
})();
