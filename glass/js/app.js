/* The demo app running inside the phone */
(function () {
  'use strict';
  const { Spring, clamp, animate } = LG;

  const PRODUCTS = [
    { id: 'cylinder', name: 'Cylinder', desc: 'A quiet porcelain cylinder with a soft satin glaze. Tall enough for dried branches, simple enough to sit anywhere in the room.' },
    { id: 'ripple', name: 'Ripple', desc: 'Hand-thrown stoneware with fine vertical flutes that catch the light as you walk past. Watertight and made for fresh stems.' },
    { id: 'torus', name: 'Torus', desc: 'A sculptural ring vase that frames whatever stands behind it. Fill the small opening with a single sprig or leave it bare.' },
    { id: 'fern', name: 'Fern', desc: 'A tapered matte planter with a drainage tray hidden inside. Sized for ferns, pothos and other easy-going greens.' },
    { id: 'lavender', name: 'Lavender', desc: 'Mouth-blown glass in a soft smoke tint. The narrow neck holds slender stems upright without any extra support.' },
    { id: 'concrete', name: 'Concrete', desc: 'This sturdy concrete planter pairs a clean, modern form with lasting quality. Ready for indoor or outdoor use, it keeps your plants thriving in style.' },
    { id: 'orb', name: 'Orb', desc: 'A perfect sphere with a tiny mouth for one flower. The glaze is layered three times for a deep, even shine.' },
    { id: 'column', name: 'Column', desc: 'A slim fluted column in charcoal clay. It looks just as good on its own as it does in a row of three.' },
    { id: 'bloom', name: 'Bloom', desc: 'A wide shallow bowl with a hidden pin holder, made for low, loose arrangements on the dining table.' },
  ];
  const SIZES = { S: '10cm', M: '15cm', L: '22cm' };

  const App = {
    stack: [],
    cart: 0,
    favs: new Set(),
    size: 'M',
    menu: null,
  };
  LG.App = App;

  function $(sel, root = document) {
    return root.querySelector(sel);
  }

  /* ---------------- views ---------------- */
  function gridView() {
    const v = LG.el('section', 'view v-grid');
    v.dataset.name = 'grid';
    v.innerHTML = `
      <div class="scroller">
        <header class="lt"><h1>Collection</h1><p>Objects for calm spaces</p></header>
        <div class="grid">${PRODUCTS.map(
          (p) => `<button class="tile" data-id="${p.id}" type="button"><span class="tile-img">${LG.art(p.id, { slice: true })}</span><span class="tile-name">${p.name}</span></button>`
        ).join('')}</div>
      </div>`;
    v.querySelectorAll('.tile').forEach((t) => {
      bindTap(t, () => openDetail(t.dataset.id, t));
    });
    return v;
  }

  function detailView(id) {
    const p = PRODUCTS.find((x) => x.id === id);
    const v = LG.el('section', 'view v-detail');
    v.dataset.name = 'detail';
    v.dataset.id = id;
    v.innerHTML = `
      <div class="scroller">
        <div class="hero">${LG.art(id, { slice: true })}</div>
        <div class="d-head">
          <div><h2>${p.name}</h2><p class="year">2025</p></div>
          <span class="gpill add-btn"><span class="glass-layer"></span><span class="lbl">Add</span></span>
        </div>
        <p class="d-desc">${p.desc}</p>
        <div class="d-specs">
          <div><span>Material</span><b>${id === 'lavender' ? 'Glass' : id === 'concrete' ? 'Concrete' : 'Stoneware'}</b></div>
          <div><span>Finish</span><b>${id === 'column' ? 'Charcoal' : 'Satin white'}</b></div>
          <div><span>Made in</span><b>Portugal</b></div>
        </div>
      </div>
      ${navBack()}`;
    new LG.GlassButton($('.add-btn', v), { grow: 1.14, onTap: () => openSize() });
    bindBack(v);
    return v;
  }

  function sizeView(id) {
    const v = LG.el('section', 'view v-size');
    v.dataset.name = 'size';
    v.innerHTML = `
      <div class="scroller">
        <div class="size-img">${LG.art(id, { slice: true })}</div>
        <h3 class="size-title">Size</h3>
        <div class="sizes" role="radiogroup">
          <span class="size-sel"></span>
          ${Object.keys(SIZES).map((s) => `<button class="size-opt" type="button" role="radio" data-s="${s}">${s}</button>`).join('')}
        </div>
        <p class="size-cm">${SIZES[App.size]}</p>
      </div>
      ${navBack()}`;
    bindBack(v);
    new SizePicker(v);
    return v;
  }

  function settingsView() {
    const v = LG.el('section', 'view v-settings');
    v.dataset.name = 'settings';
    const row = (o) => `
      <div class="row${o.slider ? ' row-slider' : ''}">
        ${o.icon ? `<span class="tile-ic" style="background:${o.color}">${LG.TILE[o.icon]}</span>` : ''}
        ${o.slider ? `<span class="sl-ic">${LG.icon('sunMin')}</span><span class="sl-host" data-key="${o.key}"></span><span class="sl-ic big">${LG.icon('sunMax')}</span>` : `<span class="row-t">${o.title}</span>`}
        ${o.sw != null ? `<span class="sw-host" data-key="${o.key}" data-on="${o.sw ? 1 : 0}"></span>` : ''}
        ${o.value != null ? `<span class="row-v">${o.value}</span><span class="chev">${LG.icon('chevronRight')}</span>` : ''}
      </div>`;
    const group = (title, rows, foot) =>
      `${title ? `<h4 class="g-title">${title}</h4>` : ''}<div class="group">${rows.map(row).join('')}</div>${foot ? `<p class="g-foot">${foot}</p>` : ''}`;
    v.innerHTML = `
      <div class="scroller">
        <header class="lt"><h1>Settings</h1></header>
        ${group('', [
          { icon: 'airplane', color: '#FF8D28', title: 'Airplane Mode', sw: false, key: 'airplane' },
          { icon: 'wifi', color: '#0088FF', title: 'Wi‑Fi', sw: true, key: 'wifi' },
          { icon: 'bluetooth', color: '#0088FF', title: 'Bluetooth', sw: true, key: 'bt' },
          { icon: 'antenna', color: '#34C759', title: 'Cellular', value: 'On' },
        ])}
        ${group('Display & Brightness', [
          { slider: true, key: 'brightness' },
          { icon: 'sun', color: '#0088FF', title: 'True Tone', sw: true, key: 'truetone' },
          { icon: 'moon', color: '#6155F5', title: 'Night Shift', sw: false, key: 'night' },
        ])}
        ${group('Liquid Glass', [
          { icon: 'glass', color: '#00C0E8', title: 'Reduce Transparency', sw: false, key: 'rt' },
          { icon: 'contrast', color: '#8E8E93', title: 'Increase Contrast', sw: false, key: 'contrast' },
          { icon: 'motion', color: '#34C759', title: 'Reduce Motion', sw: false, key: 'motion' },
        ], 'Glass controls morph, refract and follow your finger. These switches change how the material behaves across the whole phone.')}
        ${group('', [
          { icon: 'bell', color: '#FF383C', title: 'Notifications', value: '' },
          { icon: 'speaker', color: '#FF2D55', title: 'Sounds & Haptics', value: '' },
          { icon: 'hand', color: '#0088FF', title: 'Accessibility', value: '' },
          { icon: 'lock', color: '#8E8E93', title: 'Privacy & Security', value: '' },
        ])}
      </div>
      ${navBack()}`;
    bindBack(v);
    v.querySelectorAll('.sw-host').forEach((h) => {
      const key = h.dataset.key;
      const sw = new LG.GlassSwitch(h, {
        checked: h.dataset.on === '1',
        onChange: (on) => onSetting(key, on),
      });
      h._sw = sw;
    });
    v.querySelectorAll('.sl-host').forEach((h) => {
      new LG.GlassSlider(h, {
        value: 0.62,
        onInput: (x) => {
          document.querySelector('.screen').style.setProperty('--dim', ((1 - x) * (1 - x) * 0.42).toFixed(3));
        },
      });
    });
    return v;
  }

  function onSetting(key, on) {
    const body = document.body;
    if (key === 'rt') body.classList.toggle('reduce-transparency', on);
    if (key === 'contrast') body.classList.toggle('increase-contrast', on);
    if (key === 'motion') LG.reduceMotion = on;
    if (key === 'night') body.classList.toggle('night-shift', on);
    if (key === 'airplane') {
      document.querySelector('.statusbar').classList.toggle('airplane', on);
      const wifi = document.querySelector('.v-settings .sw-host[data-key="wifi"]');
      const bt = document.querySelector('.v-settings .sw-host[data-key="bt"]');
      if (on) {
        setTimeout(() => wifi && wifi._sw.setChecked(false, true), 160);
        setTimeout(() => bt && bt._sw.setChecked(false, true), 280);
      }
    }
    if (key === 'wifi') document.querySelector('.statusbar').classList.toggle('no-wifi', !on);
  }

  function navBack() {
    return `<div class="navbar"><span class="gcircle back-btn" aria-label="Back"><span class="glass-layer"></span><span class="ic">${LG.icon('chevronLeft')}</span></span></div>`;
  }
  function bindBack(v) {
    const b = $('.back-btn', v);
    if (b) new LG.GlassButton(b, { grow: 1.2, onTap: () => pop() });
  }

  /* a tap that does not fire when the user scrolls */
  function bindTap(el, fn) {
    let st = null;
    el.addEventListener('pointerdown', (e) => {
      st = { x: e.clientX, y: e.clientY, t: performance.now() };
      el.classList.add('down');
    });
    const clear = () => el.classList.remove('down');
    el.addEventListener('pointerleave', clear);
    el.addEventListener('pointercancel', clear);
    el.addEventListener('pointerup', (e) => {
      clear();
      if (!st) return;
      if (Math.hypot(e.clientX - st.x, e.clientY - st.y) < 8) fn(e);
      st = null;
    });
  }

  /* ---------------- size picker with a sliding glass lens ---------------- */
  class SizePicker {
    constructor(v) {
      this.v = v;
      this.sel = $('.size-sel', v);
      this.opts = Array.from(v.querySelectorAll('.size-opt'));
      this.cm = $('.size-cm', v);
      this.x = new Spring(0, 0.42, 0.7, 0.05);
      this.press = new Spring(0, 0.25, 0.65, 0.001);
      this.opts.forEach((o) => {
        o.addEventListener('pointerdown', () => {
          this.press.target = 1;
          animate(this);
        });
        o.addEventListener('pointerup', () => {
          this.pick(o.dataset.s);
          setTimeout(() => {
            this.press.target = 0;
            animate(this);
          }, 120);
        });
        o.addEventListener('pointercancel', () => {
          this.press.target = 0;
          animate(this);
        });
      });
      requestAnimationFrame(() => {
        this.x.snap(this.center(App.size));
        this.mark();
        this.render();
      });
    }
    center(s) {
      const o = this.opts.find((e) => e.dataset.s === s);
      return o.offsetLeft + o.offsetWidth / 2;
    }
    mark() {
      this.opts.forEach((o) => {
        o.classList.toggle('on', o.dataset.s === App.size);
        o.setAttribute('aria-checked', o.dataset.s === App.size);
      });
    }
    pick(s) {
      if (s !== App.size) {
        App.size = s;
        const old = this.cm.textContent;
        if (old !== SIZES[s]) {
          LG.anim(this.cm, [{ opacity: 0, filter: 'blur(4px)' }, { opacity: 1, filter: 'blur(0)' }], { duration: 260 });
          this.cm.textContent = SIZES[s];
        }
      }
      this.x.target = this.center(s);
      this.mark();
      animate(this);
    }
    tick(dt) {
      this.x.step(dt);
      this.press.step(dt);
      this.render();
      return !(this.x.done && this.press.done);
    }
    render() {
      const D = 64;
      const sq = clamp(Math.abs(this.x.v) / 1400, 0, 0.3);
      const p = clamp(this.press.x, 0, 1.3);
      const w = D * (1 + sq + 0.12 * p);
      const h = D * (1 - sq * 0.45 + 0.12 * p);
      const s = this.sel.style;
      s.width = w + 'px';
      s.height = h + 'px';
      s.transform = `translate(${(this.x.x - w / 2).toFixed(2)}px, ${(-h / 2).toFixed(2)}px)`;
      this.sel.classList.toggle('lens', p > 0.05 || sq > 0.02);
    }
  }

  /* ---------------- navigation ---------------- */
  const views = () => $('#views');
  const screenEl = () => $('.screen');
  const EASE = 'cubic-bezier(.32,.72,0,1)';

  function top() {
    return App.stack[App.stack.length - 1];
  }

  function push(v, kind, from) {
    const prev = top();
    views().appendChild(v);
    App.stack.push({ v, kind, from });
    syncToolbar();
    animateIn(v, prev && prev.v, kind, from);
  }

  function pop() {
    if (App.stack.length < 2) return;
    const cur = App.stack.pop();
    const prev = top();
    prev.v.style.visibility = '';
    syncToolbar();
    animateOut(cur.v, prev.v, cur.kind, cur.from);
  }

  function rectIn(el) {
    const s = LG.scaleOf(screenEl());
    const a = el.getBoundingClientRect();
    const b = screenEl().getBoundingClientRect();
    return { x: (a.left - b.left) / s, y: (a.top - b.top) / s, w: a.width / s, h: a.height / s };
  }

  function zoomFrames(from) {
    const W = 402;
    const k = from.w / W;
    const visH = from.h / k; // the view height that maps onto the tile
    const cut = Math.max(0, 874 - visH);
    return [
      { transform: `translate(${from.x}px, ${from.y}px) scale(${k})`, clipPath: `inset(0px 0px ${cut}px 0px round ${18 / k}px)` },
      { transform: 'translate(0px, 0px) scale(1)', clipPath: 'inset(0px 0px 0px 0px round 62px)' },
    ];
  }

  function animateIn(v, under, kind, from) {
    const d = 560;
    if (kind === 'zoom' && from) {
      v.style.transformOrigin = '0 0';
      LG.anim(v, zoomFrames(from), { duration: d, easing: EASE });
      LG.anim($('.scroller', v), [{ opacity: 0.35 }, { opacity: 1 }], { duration: 260, easing: 'ease-out' });
      if (under) {
        LG.anim(under, [{ transform: 'scale(1)', filter: 'brightness(1)' }, { transform: 'scale(.94)', filter: 'brightness(.86)' }], { duration: d, easing: EASE, fill: 'forwards' }).onfinish = () => {
          under.style.visibility = 'hidden';
        };
      }
    } else if (kind === 'fade') {
      LG.anim(v, [{ opacity: 0, filter: 'blur(14px)', transform: 'scale(1.04)' }, { opacity: 1, filter: 'blur(0px)', transform: 'scale(1)' }], { duration: 460, easing: 'cubic-bezier(.2,.7,.2,1)' });
      if (under)
        LG.anim(under, [{ opacity: 1, filter: 'blur(0px)' }, { opacity: 0, filter: 'blur(14px)' }], { duration: 380, easing: 'ease-in', fill: 'forwards' }).onfinish = () => {
          under.style.visibility = 'hidden';
        };
    } else {
      LG.anim(v, [{ transform: 'translateX(100%)', boxShadow: '0 0 0 rgba(0,0,0,0)' }, { transform: 'translateX(0)', boxShadow: '-20px 0 40px rgba(0,0,0,.12)' }], { duration: 520, easing: EASE });
      if (under)
        LG.anim(under, [{ transform: 'translateX(0)', filter: 'brightness(1)' }, { transform: 'translateX(-28%)', filter: 'brightness(.9)' }], { duration: 520, easing: EASE, fill: 'forwards' }).onfinish = () => {
          under.style.visibility = 'hidden';
        };
    }
  }

  function animateOut(v, under, kind, from) {
    under.getAnimations().forEach((a) => a.cancel());
    let a;
    if (kind === 'zoom' && from) {
      const tile = $(`.tile[data-id="${v.dataset.id}"] .tile-img`, under);
      const r = tile ? rectIn(tile) : from;
      a = LG.anim(v, zoomFrames(r).reverse(), { duration: 480, easing: EASE, fill: 'forwards' });
      LG.anim(under, [{ transform: 'scale(.94)', filter: 'brightness(.86)' }, { transform: 'scale(1)', filter: 'brightness(1)' }], { duration: 480, easing: EASE });
    } else if (kind === 'fade') {
      a = LG.anim(v, [{ opacity: 1, filter: 'blur(0px)' }, { opacity: 0, filter: 'blur(14px)' }], { duration: 360, easing: 'ease-in', fill: 'forwards' });
      LG.anim(under, [{ opacity: 0, filter: 'blur(14px)', transform: 'scale(.97)' }, { opacity: 1, filter: 'blur(0px)', transform: 'scale(1)' }], { duration: 440, easing: 'cubic-bezier(.2,.7,.2,1)' });
    } else {
      a = LG.anim(v, [{ transform: 'translateX(0)' }, { transform: 'translateX(100%)' }], { duration: 460, easing: EASE, fill: 'forwards' });
      LG.anim(under, [{ transform: 'translateX(-28%)', filter: 'brightness(.9)' }, { transform: 'translateX(0)', filter: 'brightness(1)' }], { duration: 460, easing: EASE });
    }
    a.onfinish = () => v.remove();
  }

  function openDetail(id, tile) {
    if (top().v.dataset.name !== 'grid') return;
    const from = rectIn($('.tile-img', tile));
    push(detailView(id), 'zoom', from);
  }
  function openSize() {
    const t = top();
    if (t.v.dataset.name !== 'detail') return;
    push(sizeView(t.v.dataset.id), 'fade');
  }
  function openSettings() {
    if (top().v.dataset.name !== 'grid') return;
    push(settingsView(), 'push');
  }
  function goHome() {
    while (App.stack.length > 2) {
      const c = App.stack.pop();
      c.v.remove();
    }
    pop();
  }

  /* ---------------- toolbar states ---------------- */
  let toolbar;
  function syncToolbar() {
    const name = top().v.dataset.name;
    const id = top().v.dataset.id;
    let st;
    if (name === 'grid') {
      st = {
        left: { id: 'person', icon: 'person', label: 'Account', onTap: openSettings },
        right: [{ key: 'main', items: [{ id: 'bulb', icon: 'bulb', label: 'Ideas', onTap: (d, it) => openMenu(it) }] }],
      };
    } else if (name === 'detail') {
      const fav = App.favs.has(id);
      st = {
        left: { id: 'list', icon: 'list', label: 'Collection', onTap: () => pop() },
        right: [
          {
            key: 'main',
            items: [
              { id: 'heart', icon: fav ? 'heartFill' : 'heart', label: 'Favorite', onTap: () => toggleFav(id) },
              { id: 'share', icon: 'share', label: 'Share', onTap: () => {} },
              { id: 'plus', icon: 'plus', label: 'Add', onTap: () => openSize() },
            ],
          },
        ],
      };
    } else if (name === 'size') {
      st = { left: { id: 'search', icon: 'search', label: 'Search', onTap: () => goHome() } };
      if (App.cart > 0) {
        st.right = [
          { key: 'count', items: [{ id: 'count', text: String(App.cart), label: 'Items' }, { id: 'plus', icon: 'plus', label: 'Add one more', onTap: () => addToCart() }] },
          { key: 'main', items: [{ id: 'bag', icon: 'bag', label: 'Bag', onTap: (d, it) => openBag(it) }] },
        ];
      } else {
        st.right = [{ key: 'main', items: [{ id: 'plus', icon: 'plus', label: 'Add to bag', onTap: () => addToCart() }] }];
      }
    } else if (name === 'settings') {
      st = { left: { id: 'list', icon: 'list', label: 'Collection', onTap: () => pop() }, right: [] };
    }
    toolbar.setState(st);
  }

  function toggleFav(id) {
    if (App.favs.has(id)) App.favs.delete(id);
    else App.favs.add(id);
    $('.screen').classList.toggle('fav-on', App.favs.has(id));
    syncToolbar();
  }
  function addToCart() {
    App.cart += 1;
    syncToolbar();
  }

  /* ---------------- menu & bag panels ---------------- */
  function pillRect(it) {
    const p = it.pill;
    const host = $('#toolbar');
    const s = LG.scaleOf(screenEl());
    const hb = host.getBoundingClientRect();
    const sb = screenEl().getBoundingClientRect();
    const ox = (hb.left - sb.left) / s;
    const oy = (hb.top - sb.top) / s;
    const h = LG.TOOLBAR.H;
    return { x: ox + p.base.l, y: oy + toolbar.cy - h / 2, w: p.base.r - p.base.l, h, r: h / 2 };
  }

  function openMenu(it) {
    if (App.menu) return;
    const from = pillRect(it);
    const items = [
      ['circle', 'One'],
      ['triangle', 'Two'],
      ['square', 'Three'],
      ['hexagon', 'Four'],
    ];
    const c = LG.el('div', 'menu', items.map(([ic, t]) => `<button class="menu-row" type="button"><span class="mi">${LG.icon(ic)}</span><span>${t}</span></button>`).join(''));
    const W = 162;
    const Hm = 18 + items.length * 45;
    const to = { x: from.x + from.w - W, y: from.y + from.h - Hm, w: W, h: Hm, r: 30 };
    it.pill.hidden = true;
    const close = () => App.menu && App.menu.close();
    c.querySelectorAll('.menu-row').forEach((r) => bindTap(r, () => setTimeout(close, 90)));
    App.menu = new LG.MorphPanel(screenEl(), {
      from,
      to,
      content: c,
      className: 'is-menu',
      getFrom: () => pillRect(it),
      onClosed: () => {
        App.menu = null;
      },
    });
    hidePillWhile(it.pill, App.menu);
  }

  function openBag(it) {
    if (App.menu) return;
    const from = pillRect(it);
    const t = top();
    const pid = (App.stack.find((s) => s.v.dataset.id) || {}).v?.dataset.id || 'concrete';
    const prod = PRODUCTS.find((p) => p.id === pid);
    const c = LG.el(
      'div',
      'bag',
      `<div class="bag-h"><h3>Bag</h3><span class="bag-n">${App.cart} item${App.cart > 1 ? 's' : ''}</span></div>
       <div class="bag-item"><span class="bag-img">${LG.art(pid, { slice: true })}</span><span class="bag-t"><b>${prod.name}</b><small>Size ${App.size} · ${SIZES[App.size]}</small></span><span class="bag-q">× ${App.cart}</span></div>
       <div class="bag-total"><span>Total</span><b>€${(App.cart * 68).toFixed(2)}</b></div>
       <div class="bag-actions"><button class="bag-clear" type="button">${LG.icon('trash')}<span>Empty Bag</span></button><button class="bag-go" type="button">Check Out</button></div>`
    );
    const W = 402 - 20;
    const Hm = 330;
    const to = { x: 10, y: 874 - 10 - Hm, w: W, h: Hm, r: 52 };
    const panel = new LG.MorphPanel(screenEl(), {
      from,
      to,
      content: c,
      className: 'is-sheet',
      dim: true,
      getFrom: () => {
        const live = toolbar.pills.get('main');
        return live ? pillRect({ pill: live }) : from;
      },
      onClosed: () => {
        App.menu = null;
      },
    });
    App.menu = panel;
    hidePillWhile(it.pill, panel);
    bindTap($('.bag-clear', c), () => {
      panel.close();
      setTimeout(() => {
        App.cart = 0;
        syncToolbar();
      }, 260);
    });
    bindTap($('.bag-go', c), () => panel.close());
  }

  function hidePillWhile(pill, panel) {
    pill.hidden = true;
    toolbar.render();
    const prev = panel.onClosed;
    panel.onClosed = () => {
      pill.hidden = false;
      toolbar.render();
      if (prev) prev();
    };
  }

  /* ---------------- status bar clock ---------------- */
  function clock() {
    const el = $('.sb-time');
    if (!el) return;
    el.textContent = '9:41';
  }

  /* ---------------- boot ---------------- */
  function boot() {
    toolbar = new LG.GlassToolbar($('#toolbar'));
    LG.toolbar = toolbar;
    const g = gridView();
    views().appendChild(g);
    App.stack.push({ v: g, kind: 'root' });
    syncToolbar();
    toolbar.setState(toolbar.state, { animate: false });
    clock();
    LG.go = { openDetail: (id) => openDetail(id, $(`.tile[data-id="${id}"]`)), openSize, openSettings, pop, addToCart, goHome, syncToolbar };
  }

  LG.bootApp = boot;
})();
