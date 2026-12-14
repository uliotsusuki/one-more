/* Liquid Glass — core: springs, ticker, helpers */
(function () {
  'use strict';
  const LG = (window.LG = window.LG || {});

  LG.clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  LG.lerp = (a, b, t) => a + (b - a) * t;
  LG.smoothstep = (a, b, x) => {
    const t = LG.clamp((x - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  };
  LG.mixRGB = (c1, c2, t) =>
    `rgb(${Math.round(LG.lerp(c1[0], c2[0], t))},${Math.round(LG.lerp(c1[1], c2[1], t))},${Math.round(LG.lerp(c1[2], c2[2], t))})`;
  // rubber band like UIScrollView: grows slower the further you pull
  LG.rubber = (x, dim, c = 0.55) => {
    const s = Math.sign(x);
    const a = Math.abs(x);
    return s * (1 - 1 / ((a * c) / dim + 1)) * dim;
  };
  // css scale applied to an element by ancestors (phone is scaled to fit the window)
  LG.scaleOf = (el) => {
    const r = el.getBoundingClientRect();
    return el.offsetWidth ? r.width / el.offsetWidth : 1;
  };

  LG.timeScale = 1; // debugging: 0 freezes every spring-driven animation
  LG.reduceMotion = false;

  /* Damped harmonic spring, parameterised like SwiftUI (response, dampingFraction). */
  class Spring {
    constructor(x = 0, response = 0.4, damping = 0.8, eps = 0.01) {
      this.x = x;
      this.v = 0;
      this.target = x;
      this.eps = eps;
      this.set(response, damping);
    }
    set(response, damping) {
      if (LG.reduceMotion) {
        response = Math.min(response, 0.28);
        damping = 1;
      }
      this.response = response;
      this.damping = damping;
      const w = (2 * Math.PI) / response;
      this.k = w * w;
      this.c = 2 * damping * w;
      return this;
    }
    step(dt) {
      if (dt <= 0) return;
      const n = Math.max(1, Math.ceil(dt * 480));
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

  /* One rAF loop for every animated component. obj.tick(dt) returns true while busy. */
  const active = new Set();
  let raf = 0;
  let last = 0;
  function frame(t) {
    let dt = last ? (t - last) / 1000 : 1 / 60;
    last = t;
    dt = Math.min(dt, 1 / 30) * LG.timeScale;
    for (const a of Array.from(active)) {
      let busy = true;
      try {
        busy = a.tick(dt);
      } catch (e) {
        console.error(e);
        busy = false;
      }
      if (!busy && LG.timeScale > 0) active.delete(a);
    }
    if (active.size) raf = requestAnimationFrame(frame);
    else {
      raf = 0;
      last = 0;
    }
  }
  LG.animate = (obj) => {
    active.add(obj);
    if (!raf) {
      last = 0;
      raf = requestAnimationFrame(frame);
    }
  };

  /* WAAPI helper that respects the debug time scale */
  LG.anim = (el, frames, opts) => {
    const ts = LG.timeScale > 0 ? LG.timeScale : 1;
    const o = Object.assign({}, opts);
    if (LG.reduceMotion && o.duration) o.duration = Math.min(o.duration, 220);
    if (o.duration) o.duration = o.duration / ts;
    if (o.delay) o.delay = o.delay / ts;
    return el.animate(frames, o);
  };

  LG.el = (tag, cls, html) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html != null) e.innerHTML = html;
    return e;
  };
})();
