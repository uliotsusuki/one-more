/* SF Symbols–like glyphs drawn on a 24×24 grid */
(function () {
  'use strict';
  const S = (body, sw = 1.85) =>
    `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;

  const ICONS = {
    list: S(
      '<path d="M9.4 6.2h11M9.4 12h11M9.4 17.8h11"/>' +
        '<circle cx="4.6" cy="6.2" r="1.35" fill="currentColor" stroke="none"/><circle cx="4.6" cy="12" r="1.35" fill="currentColor" stroke="none"/><circle cx="4.6" cy="17.8" r="1.35" fill="currentColor" stroke="none"/>',
      2
    ),
    heart: S(
      '<path d="M12 20.2c-.3 0-.6-.1-.9-.3C7.6 17.6 2.9 13.9 2.9 9.1c0-2.9 2.1-5 4.8-5 1.8 0 3.3 1 4.3 2.6 1-1.6 2.5-2.6 4.3-2.6 2.7 0 4.8 2.1 4.8 5 0 4.8-4.7 8.5-8.2 10.8-.3.2-.6.3-.9.3z"/>'
    ),
    heartFill:
      '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 20.2c-.3 0-.6-.1-.9-.3C7.6 17.6 2.9 13.9 2.9 9.1c0-2.9 2.1-5 4.8-5 1.8 0 3.3 1 4.3 2.6 1-1.6 2.5-2.6 4.3-2.6 2.7 0 4.8 2.1 4.8 5 0 4.8-4.7 8.5-8.2 10.8-.3.2-.6.3-.9.3z"/></svg>',
    share: S(
      '<path d="M12 14.6V2.9M8.1 6.6 12 2.7l3.9 3.9"/>' +
        '<path d="M8.6 9.4H7.4A2.4 2.4 0 0 0 5 11.8v7.3a2.4 2.4 0 0 0 2.4 2.4h9.2a2.4 2.4 0 0 0 2.4-2.4v-7.3a2.4 2.4 0 0 0-2.4-2.4h-1.2"/>'
    ),
    plus: S('<path d="M12 4.3v15.4M4.3 12h15.4"/>', 2),
    search: S('<circle cx="10.4" cy="10.4" r="6.4"/><path d="m15.2 15.2 5.1 5.1"/>', 2.05),
    person: S(
      '<circle cx="12" cy="7.9" r="3.9"/><path d="M4.6 20.4c.4-3.6 3.5-6.1 7.4-6.1s7 2.5 7.4 6.1c0 .3-.2.5-.5.5H5.1c-.3 0-.5-.2-.5-.5z"/>'
    ),
    bulb: S(
      '<path d="M9.2 17.4h5.6M9.8 20.6h4.4"/>' +
        '<path d="M12 2.7a6.3 6.3 0 0 0-3.8 11.4c.6.5 1 1.2 1 2v1.3h5.6v-1.3c0-.8.4-1.5 1-2A6.3 6.3 0 0 0 12 2.7z"/>'
    ),
    bag: S('<path d="M5.2 8.6h13.6v10.2a2.6 2.6 0 0 1-2.6 2.6H7.8a2.6 2.6 0 0 1-2.6-2.6z"/><path d="M8.9 8.6V6.4a3.1 3.1 0 0 1 6.2 0v2.2"/>'),
    chevronLeft: S('<path d="M15.2 4.4 7.6 12l7.6 7.6"/>', 2.35),
    chevronRight: S('<path d="m9 5 7 7-7 7"/>', 2.2),
    xmark: S('<path d="M6 6l12 12M18 6 6 18"/>', 2.2),
    ellipsis: S('<circle cx="5.5" cy="12" r="1.6" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none"/><circle cx="18.5" cy="12" r="1.6" fill="currentColor" stroke="none"/>'),
    circle: S('<circle cx="12" cy="12" r="7.6"/>', 1.7),
    triangle: S('<path d="M12 4.6 20.2 18.8H3.8z"/>', 1.7),
    square: S('<rect x="4.8" y="4.8" width="14.4" height="14.4" rx="1.6"/>', 1.7),
    hexagon: S('<path d="M12 3.6 19.3 7.8v8.4L12 20.4 4.7 16.2V7.8z"/>', 1.7),
    sunMin: S('<circle cx="12" cy="12" r="3.4"/><path d="M12 4.6v1.3M12 18.1v1.3M4.6 12h1.3M18.1 12h1.3M6.8 6.8l.9.9M16.3 16.3l.9.9M6.8 17.2l.9-.9M16.3 7.7l.9-.9"/>', 1.6),
    sunMax: S('<circle cx="12" cy="12" r="4.2"/><path d="M12 1.8v2.4M12 19.8v2.4M1.8 12h2.4M19.8 12h2.4M4.8 4.8l1.7 1.7M17.5 17.5l1.7 1.7M4.8 19.2l1.7-1.7M17.5 6.5l1.7-1.7"/>', 1.9),
    trash: S('<path d="M4.5 6.6h15M9.6 6.6V4.8c0-.7.5-1.2 1.2-1.2h2.4c.7 0 1.2.5 1.2 1.2v1.8M6.3 6.6l.9 12.6c.1 1 .9 1.8 1.9 1.8h5.8c1 0 1.8-.8 1.9-1.8l.9-12.6"/>', 1.8),
    minus: S('<path d="M4.3 12h15.4"/>', 2),
  };

  // white glyphs for Settings icon tiles
  const T = (body) => `<svg viewBox="0 0 24 24" aria-hidden="true">${body}</svg>`;
  const TILE = {
    airplane: T('<path fill="#fff" d="M21 15.6v-1.8l-7.6-4.8V4.1c0-.8-.6-1.5-1.4-1.5s-1.4.7-1.4 1.5V9L3 13.8v1.8l7.6-2.4v4.9l-2.1 1.6V21l3.5-1 3.5 1v-1.3l-2.1-1.6v-4.9z"/>'),
    wifi: T('<g fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round"><path d="M3.2 9.3a12.6 12.6 0 0 1 17.6 0"/><path d="M6.4 12.7a8 8 0 0 1 11.2 0"/><path d="M9.5 16a3.5 3.5 0 0 1 5 0"/></g><circle cx="12" cy="19.1" r="1.6" fill="#fff"/>'),
    bluetooth: T('<path fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="m7 7.4 9.8 9-4.8 4.3V3.3l4.8 4.3L7 16.6"/>'),
    antenna: T('<g fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round"><path d="M12 11v10"/><path d="M8.2 7.6a5.3 5.3 0 0 0 0 6.8M15.8 7.6a5.3 5.3 0 0 1 0 6.8M5.4 4.9a9.4 9.4 0 0 0 0 12.2M18.6 4.9a9.4 9.4 0 0 1 0 12.2"/></g><circle cx="12" cy="11" r="1.9" fill="#fff"/>'),
    sun: T('<circle cx="12" cy="12" r="4.3" fill="#fff"/><g stroke="#fff" stroke-width="2" stroke-linecap="round"><path d="M12 2.6v2.1M12 19.3v2.1M2.6 12h2.1M19.3 12h2.1M5.4 5.4l1.5 1.5M17.1 17.1l1.5 1.5M5.4 18.6l1.5-1.5M17.1 6.9l1.5-1.5"/></g>'),
    moon: T('<path fill="#fff" d="M14.2 3.2a8.8 8.8 0 1 0 6.6 12.6 7.1 7.1 0 0 1-6.6-12.6z"/>'),
    glass: T('<rect x="4" y="6" width="16" height="12" rx="6" fill="none" stroke="#fff" stroke-width="2"/><rect x="11" y="8.4" width="6.6" height="7.2" rx="3.6" fill="#fff"/>'),
    motion: T('<g fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round"><circle cx="15" cy="12" r="5"/><path d="M3 9h4M2 12h4.2M3 15h4"/></g>'),
    contrast: T('<circle cx="12" cy="12" r="8" fill="none" stroke="#fff" stroke-width="2"/><path fill="#fff" d="M12 4a8 8 0 0 1 0 16z"/>'),
    bell: T('<path fill="#fff" d="M12 21.6a2.4 2.4 0 0 0 2.3-1.8H9.7a2.4 2.4 0 0 0 2.3 1.8zm7.3-5.1-1.5-1.9V10a5.8 5.8 0 0 0-4.6-5.7V3.6a1.2 1.2 0 0 0-2.4 0v.7A5.8 5.8 0 0 0 6.2 10v4.6l-1.5 1.9c-.4.5 0 1.3.6 1.3h13.4c.6 0 1-.8.6-1.3z"/>'),
    speaker: T('<path fill="#fff" d="M4 9.2h3.3L12 5v14l-4.7-4.2H4z"/><g fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round"><path d="M15.3 9a4.2 4.2 0 0 1 0 6M17.9 6.4a7.9 7.9 0 0 1 0 11.2"/></g>'),
    lock: T('<rect x="5" y="10.4" width="14" height="10.6" rx="2.4" fill="#fff"/><path d="M8.2 10.4V8a3.8 3.8 0 0 1 7.6 0v2.4" fill="none" stroke="#fff" stroke-width="2.2"/>'),
    hand: T('<path fill="#fff" d="M12 2.4a2.3 2.3 0 1 1 0 4.6 2.3 2.3 0 0 1 0-4.6zm7.7 6.3-5.2 1.4v3.6l1.9 7.1a1.2 1.2 0 0 1-2.3.6L12 15.1l-2.1 6.3a1.2 1.2 0 0 1-2.3-.6l1.9-7.1v-3.6L4.3 8.7a1.1 1.1 0 0 1 .6-2.2c2.3.7 4.6 1.2 7.1 1.2s4.8-.5 7.1-1.2a1.1 1.1 0 0 1 .6 2.2z"/>'),
  };

  window.LG = window.LG || {};
  LG.ICONS = ICONS;
  LG.TILE = TILE;
  LG.icon = (name) => ICONS[name] || '';
})();
