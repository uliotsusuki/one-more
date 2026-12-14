/* Page bootstrap: fit the phone to the window, mount the macro demos */
(function () {
  'use strict';
  const DEVICE_W = 434;
  const DEVICE_H = 906;

  function fit() {
    const stage = document.querySelector('.stage');
    const avH = window.innerHeight - 40;
    const avW = Math.min(window.innerWidth - 32, stage.clientWidth || DEVICE_W);
    const s = Math.min(1, avH / DEVICE_H, avW / DEVICE_W);
    document.documentElement.style.setProperty('--s', s.toFixed(4));
  }
  window.addEventListener('resize', fit);
  fit();

  LG.bootApp();

  // macro demos
  new LG.GlassSwitch(document.querySelector('.macro-sw'), { checked: true, unit: 3 });
  new LG.GlassSlider(document.querySelector('.macro-sl'), { value: 0.45, unit: 2 });
  document.querySelectorAll('.macro-row .msw').forEach((el, i) => new LG.GlassSwitch(el, { checked: i !== 1 }));

  // animation speed
  document.querySelectorAll('.seg button').forEach((b) => {
    b.addEventListener('click', () => {
      document.querySelectorAll('.seg button').forEach((x) => x.classList.toggle('on', x === b));
      LG.timeScale = Number(b.dataset.ts);
    });
  });
  fit();
})();
