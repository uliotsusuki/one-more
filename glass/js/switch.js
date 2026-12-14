/* Liquid Glass switch (iOS 26/27 style)
   Rest: 63×28 track, 37×24 white capsule knob.
   Press: knob swells (~1.65×) into a clear lens that shows the track through it,
   slides with a jelly stretch, then condenses back into the white knob. */
(function () {
  'use strict';
  const { Spring, clamp, lerp, smoothstep, mixRGB, rubber, animate } = LG;

  const OFF_TINT = [196, 196, 202];
  const ON = [52, 199, 89];

  class GlassSwitch {
    constructor(el, opts = {}) {
      this.el = el;
      this.u = opts.unit || 1;
      this.checked = !!opts.checked;
      this.onChange = opts.onChange || null;
      this.onColor = opts.color || ON;
      const u = this.u;
      this.TW = 63 * u;
      this.TH = 28 * u;
      this.KW = 37 * u;
      this.KH = 24 * u;
      this.PAD = 2 * u;
      this.LW = 61 * u; // pressed lens size (measured from the video: ≈1.65× the knob)
      this.LH = 38.5 * u;
      this.BEZEL = 6.4 * u;

      el.classList.add('lg-switch');
      el.setAttribute('role', 'switch');
      el.setAttribute('tabindex', '0');
      el.style.width = this.TW + 'px';
      el.style.height = this.TH + 'px';
      el.style.setProperty('--u', u);
      const onCss = `rgb(${this.onColor.join(',')})`;
      el.style.setProperty('--sw-on', onCss);
      el.innerHTML =
        '<span class="sw-track"><span class="sw-fill"></span></span>' +
        '<span class="sw-knob">' +
        '<span class="sw-lens"><span class="sw-inner"><span class="sw-copy"><span class="sw-fill"></span></span></span><span class="sw-ring"></span><span class="sw-spec"></span></span>' +
        '<span class="sw-solid"></span>' +
        '</span>';
      this.track = el.querySelector('.sw-track');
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

    setChecked(v, fromUser) {
      v = !!v;
      const changed = v !== this.checked;
      this.checked = v;
      this.pos.target = v ? 1 : 0;
      this._aria();
      animate(this);
      if (changed && fromUser && this.onChange) this.onChange(v);
    }

    _bind() {
      const el = this.el;
      el.addEventListener('pointerdown', (e) => {
        if (e.button !== 0 || this.drag) return;
        e.preventDefault();
        el.setPointerCapture(e.pointerId);
        this.drag = {
          id: e.pointerId,
          x0: e.clientX,
          pos0: this.checked ? 1 : 0,
          moved: false,
          s: LG.scaleOf(el),
        };
        this.releaseIn = -1;
        this.press.set(0.26, 0.64);
        this.press.target = 1;
        animate(this);
      });
      el.addEventListener('pointermove', (e) => {
        const d = this.drag;
        if (!d || d.id !== e.pointerId) return;
        const dx = (e.clientX - d.x0) / d.s;
        if (!d.moved && Math.abs(dx) > 3 * this.u) d.moved = true;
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
        // keep the lens inflated while it slides, then let it condense
        this.releaseIn = d.moved ? 0.04 : 0.12;
        if (next !== this.checked) this.setChecked(next, true);
        else {
          this.pos.target = next ? 1 : 0;
          animate(this);
        }
      };
      el.addEventListener('pointerup', (e) => end(e, false));
      el.addEventListener('pointercancel', (e) => end(e, true));
      el.addEventListener('keydown', (e) => {
        if (e.key === ' ' || e.key === 'Enter') {
          e.preventDefault();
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
      return !(this.pos.done && this.press.done && this.releaseIn < 0 && !this.drag);
    }

    render() {
      const { TW, TH, KW, KH, PAD, LW, LH, BEZEL } = this;
      const x = this.pos.x;
      const xc = clamp(x, 0, 1);
      const p = Math.max(0, this.press.x);
      const pc = clamp(p, 0, 1);
      const travel = TW - 2 * PAD - KW;
      const cx0 = PAD + KW / 2 + x * travel;
      // the inflated lens drifts a little toward the middle of the track
      const cx = cx0 + (TW / 2 - cx0) * 0.3 * pc;
      // jelly: stretch along the motion, squeeze across it
      const vel = this.pos.v * travel; // px/s
      const sq = clamp(Math.abs(vel) / (1100 * this.u), 0, 0.2) * (0.35 + 0.65 * pc);
      let W = KW + (LW - KW) * p;
      let H = KH + (LH - KH) * p;
      W *= 1 + sq;
      H *= 1 - sq * 0.5;
      const left = cx - W / 2;
      const top = TH / 2 - H / 2;

      const k = this.knob.style;
      k.width = W.toFixed(2) + 'px';
      k.height = H.toFixed(2) + 'px';
      k.transform = `translate(${left.toFixed(2)}px,${top.toFixed(2)}px)`;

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
        this.ring.style.setProperty('--tint', mixRGB(OFF_TINT, this.onColor, xc));
      }
    }
  }

  LG.GlassSwitch = GlassSwitch;
})();
