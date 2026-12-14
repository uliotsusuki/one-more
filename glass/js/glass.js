/* Free-standing glass buttons and glass panels that morph out of a button */
(function () {
  'use strict';
  const { Spring, clamp, animate } = LG;

  /* Glass button that swells, lights up and follows the finger while pressed */
  class GlassButton {
    constructor(el, opts = {}) {
      this.el = el;
      this.onTap = opts.onTap || null;
      this.grow = opts.grow || 1.18;
      this.s = new Spring(1, 0.3, 0.6, 0.0005);
      this.dx = new Spring(0, 0.3, 0.7, 0.01);
      this.dy = new Spring(0, 0.3, 0.7, 0.01);
      this.glow = new Spring(0, 0.25, 1, 0.002);
      el.classList.add('gbtn');
      if (!el.querySelector('.gbtn-glow')) el.insertAdjacentHTML('afterbegin', '<span class="gbtn-glow"></span>');
      this.glowEl = el.querySelector('.gbtn-glow');
      this.p = null;
      el.addEventListener('pointerdown', (e) => {
        if (e.button !== 0) return;
        e.preventDefault();
        e.stopPropagation();
        el.setPointerCapture(e.pointerId);
        this.p = { id: e.pointerId, x0: e.clientX, y0: e.clientY, sc: LG.scaleOf(el), inside: true };
        this.s.set(0.3, 0.58);
        this.s.target = this.grow;
        this.glow.target = 1;
        animate(this);
      });
      el.addEventListener('pointermove', (e) => {
        const p = this.p;
        if (!p || p.id !== e.pointerId) return;
        const dx = (e.clientX - p.x0) / p.sc;
        const dy = (e.clientY - p.y0) / p.sc;
        const lim = Math.min(el.offsetWidth, el.offsetHeight) * 0.22;
        this.dx.target = LG.rubber(dx, lim, 0.5);
        this.dy.target = LG.rubber(dy, lim, 0.5);
        p.inside = Math.hypot(dx, dy) < Math.max(70, el.offsetWidth);
        animate(this);
      });
      const end = (e, cancel) => {
        const p = this.p;
        if (!p || p.id !== e.pointerId) return;
        this.p = null;
        this.s.set(0.4, 0.62);
        this.s.target = 1;
        this.dx.target = 0;
        this.dy.target = 0;
        this.glow.target = 0;
        animate(this);
        if (!cancel && p.inside && this.onTap) setTimeout(() => this.onTap(e), 30);
      };
      el.addEventListener('pointerup', (e) => end(e, false));
      el.addEventListener('pointercancel', (e) => end(e, true));
      el.addEventListener('click', (e) => e.preventDefault());
      el.addEventListener('keydown', (e) => {
        if ((e.key === 'Enter' || e.key === ' ') && this.onTap) {
          e.preventDefault();
          this.onTap(e);
        }
      });
    }
    tick(dt) {
      this.s.step(dt);
      this.dx.step(dt);
      this.dy.step(dt);
      this.glow.step(dt);
      this.el.style.transform = `translate(${this.dx.x.toFixed(2)}px,${this.dy.x.toFixed(2)}px) scale(${this.s.x.toFixed(4)})`;
      this.glowEl.style.opacity = clamp(this.glow.x, 0, 1).toFixed(3);
      this.el.classList.toggle('is-pressed', !!this.p);
      return !(this.s.done && this.dx.done && this.dy.done && this.glow.done);
    }
  }
  LG.GlassButton = GlassButton;

  /* A glass panel that grows out of a rect (a toolbar button) into a menu or sheet */
  class MorphPanel {
    constructor(screen, opts) {
      this.screen = screen;
      this.opts = opts;
      this.from = opts.from; // {x,y,w,h,r}
      this.to = opts.to;
      this.onClosed = opts.onClosed;
      this.el = LG.el('div', 'morph-panel glass-panel ' + (opts.className || ''));
      this.content = LG.el('div', 'morph-content');
      this.content.appendChild(opts.content);
      this.el.appendChild(this.content);
      this.scrim = LG.el('div', 'morph-scrim' + (opts.dim ? ' dim' : ''));
      this.scrim.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        this.close();
      });
      screen.appendChild(this.scrim);
      screen.appendChild(this.el);
      const f = this.from;
      const mk = (v) => new Spring(v, 0.46, 0.8, 0.05);
      this.x = mk(f.x);
      this.y = mk(f.y);
      this.w = mk(f.w);
      this.h = mk(f.h);
      this.r = mk(f.r);
      this.y.set(0.5, 0.78);
      this.h.set(0.5, 0.78);
      this.closing = false;
      this.content.style.width = this.to.w + 'px';
      this.content.style.height = this.to.h + 'px';
      this._go(this.to);
      LG.anim(this.content, [
        { opacity: 0, filter: 'blur(10px)', transform: 'scale(.86)' },
        { opacity: 1, filter: 'blur(0px)', transform: 'scale(1)' },
      ], { duration: 380, delay: 70, easing: 'cubic-bezier(.2,.85,.25,1)', fill: 'backwards' });
      LG.anim(this.scrim, [{ opacity: 0 }, { opacity: 1 }], { duration: 300, fill: 'backwards' });
      this.render();
      animate(this);
    }
    _go(t) {
      this.x.target = t.x;
      this.y.target = t.y;
      this.w.target = t.w;
      this.h.target = t.h;
      this.r.target = t.r;
    }
    close(cb) {
      if (this.closing) return;
      this.closing = true;
      if (cb) this.afterClose = cb;
      const back = (this.opts.getFrom && this.opts.getFrom()) || this.from;
      for (const s of [this.x, this.y, this.w, this.h, this.r]) s.set(0.4, 0.86);
      this._go(back);
      this.scrim.style.pointerEvents = 'none';
      LG.anim(this.content, [
        { opacity: 1, filter: 'blur(0px)', transform: 'scale(1)' },
        { opacity: 0, filter: 'blur(8px)', transform: 'scale(.9)' },
      ], { duration: 170, easing: 'ease-in', fill: 'forwards' });
      LG.anim(this.scrim, [{ opacity: 1 }, { opacity: 0 }], { duration: 260, fill: 'forwards' });
      animate(this);
    }
    tick(dt) {
      for (const s of [this.x, this.y, this.w, this.h, this.r]) s.step(dt);
      this.render();
      const done = [this.x, this.y, this.w, this.h, this.r].every((s) => Math.abs(s.x - s.target) < 0.6 && Math.abs(s.v) < 8);
      if (this.closing && done) {
        this.el.remove();
        this.scrim.remove();
        if (this.onClosed) this.onClosed();
        if (this.afterClose) this.afterClose();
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
      // stays a perfect pill while it is button-sized, eases into the panel's corner radius as it grows
      const f = this.from;
      const t = this.to;
      const k = clamp((w * h - f.w * f.h) / Math.max(1, t.w * t.h - f.w * f.h), 0, 1);
      const full = Math.min(w, h) / 2;
      const rad = full + (t.r - full) * Math.pow(k, 0.6);
      s.borderRadius = Math.max(0, Math.min(rad, full)).toFixed(2) + 'px';
      // content stays laid out at final size, anchored to the panel's bottom-right
      const ax = this.opts.anchorX ?? 1;
      const ay = this.opts.anchorY ?? 1;
      this.content.style.transform = `translate(${((w - this.to.w) * ax).toFixed(2)}px,${((h - this.to.h) * ay).toFixed(2)}px)`;
    }
  }
  LG.MorphPanel = MorphPanel;
})();
