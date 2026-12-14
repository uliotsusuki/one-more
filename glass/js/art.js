/* Studio-style product illustrations drawn as SVG (no external images) */
(function () {
  'use strict';
  let n = 0;

  function studio(u, floor = 0.73) {
    return `
    <linearGradient id="${u}w" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#f1f1f2"/><stop offset="${floor - 0.03}" stop-color="#e3e3e5"/>
      <stop offset="${floor + 0.015}" stop-color="#d7d7da"/><stop offset="1" stop-color="#c8c8cc"/>
    </linearGradient>
    <radialGradient id="${u}l" cx=".32" cy=".18" r=".9"><stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
    <radialGradient id="${u}sh" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#3a3a40" stop-opacity=".42"/><stop offset=".55" stop-color="#3a3a40" stop-opacity=".14"/><stop offset="1" stop-color="#3a3a40" stop-opacity="0"/></radialGradient>
    <filter id="${u}soft" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="2.2"/></filter>`;
  }
  const bg = (u) => `<rect width="300" height="360" fill="url(#${u}w)"/><rect width="300" height="360" fill="url(#${u}l)"/>`;
  const shadow = (u, cx, cy, rx, ry) => `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="url(#${u}sh)"/>`;
  const ceramic = (u, id, dark = false) =>
    dark
      ? `<linearGradient id="${u}${id}" x1="0" x2="1"><stop offset="0" stop-color="#2c2c30"/><stop offset=".22" stop-color="#55555b"/><stop offset=".42" stop-color="#6c6c72"/><stop offset=".7" stop-color="#45454a"/><stop offset="1" stop-color="#232326"/></linearGradient>`
      : `<linearGradient id="${u}${id}" x1="0" x2="1"><stop offset="0" stop-color="#b1b1b6"/><stop offset=".14" stop-color="#d9d9dc"/><stop offset=".38" stop-color="#f9f9fa"/><stop offset=".62" stop-color="#ebebed"/><stop offset=".86" stop-color="#c6c6ca"/><stop offset="1" stop-color="#a3a3a8"/></linearGradient>`;

  function stems(color = '#7b6c5c') {
    return `<g fill="none" stroke="${color}" stroke-width="1.5" stroke-linecap="round">
      <path d="M147 152 C142 120 132 92 112 58"/><path d="M152 152 C156 118 170 88 196 64"/><path d="M150 152 C150 120 149 96 151 70"/>
      <path d="M131 101 l-12 -8 M138 88 l-11 -2 M163 104 l13 -6 M174 88 l12 0 M150 110 l-10 -6 M151 92 l9 -7"/>
    </g>
    <g fill="#a69684">${[
      [112, 58], [118, 70], [196, 64], [186, 72], [151, 70], [146, 80], [124, 82], [178, 80],
    ]
      .map(([x, y], i) => `<ellipse cx="${x}" cy="${y}" rx="3.2" ry="1.6" transform="rotate(${i * 37} ${x} ${y})"/>`)
      .join('')}</g>`;
  }

  function leaves(cx, cy, count, len, spread, green = ['#56755a', '#8fb08a']) {
    let s = '';
    for (let i = 0; i < count; i++) {
      const t = count === 1 ? 0.5 : i / (count - 1);
      const a = -90 + (t - 0.5) * spread;
      const L = len * (0.75 + 0.25 * Math.sin(t * Math.PI));
      s += `<g transform="rotate(${a.toFixed(1)} ${cx} ${cy})"><path d="M${cx} ${cy} q${(L * 0.18).toFixed(1)} -${(L * 0.06).toFixed(1)} ${L} 0 q-${(L * 0.5).toFixed(1)} ${(L * 0.14).toFixed(1)} -${L} 0z" fill="url(#LEAF)"/><path d="M${cx} ${cy} h${(L * 0.92).toFixed(1)}" stroke="#3f5a42" stroke-opacity=".35" stroke-width=".8"/></g>`;
    }
    return { s, green };
  }

  const ART = {
    cylinder(u) {
      return {
        defs: studio(u) + ceramic(u, 'c'),
        body: `${bg(u)}${shadow(u, 150, 286, 70, 10)}${stems()}
          <path d="M104 150 V279 Q104 287 112 287 H188 Q196 287 196 279 V150 Z" fill="url(#${u}c)"/>
          <ellipse cx="150" cy="150" rx="46" ry="8.5" fill="#ececee"/>
          <ellipse cx="150" cy="150.6" rx="40" ry="6.2" fill="#8a8a90"/>
          <ellipse cx="150" cy="152" rx="36" ry="4.2" fill="#6c6c72"/>`,
      };
    },
    ripple(u) {
      // fluted vase profile
      const prof = (y) => {
        const t = (y - 130) / 157;
        return 24 + 26 * Math.sin(Math.PI * Math.min(1, t * 1.08)) + 6 * t;
      };
      let left = '';
      let right = '';
      for (let y = 130; y <= 287; y += 3) {
        left += `${(150 - prof(y)).toFixed(1)},${y} `;
        right = `${(150 + prof(y)).toFixed(1)},${y} ` + right;
      }
      let ribs = '';
      for (let i = -6; i <= 6; i++) {
        const f = i / 7;
        let d = '';
        for (let y = 132; y <= 285; y += 4) d += (d ? 'L' : 'M') + (150 + f * prof(y) * 0.98).toFixed(1) + ' ' + y;
        ribs += `<path d="${d}" fill="none" stroke="${i % 2 ? 'rgba(0,0,0,.09)' : 'rgba(255,255,255,.55)'}" stroke-width="${(2.6 * (1 - Math.abs(f) * 0.6)).toFixed(2)}"/>`;
      }
      return {
        defs: studio(u) + ceramic(u, 'c'),
        body: `${bg(u)}${shadow(u, 150, 288, 74, 10)}
          <polygon points="${left}${right}" fill="url(#${u}c)"/>${ribs}
          <ellipse cx="150" cy="131" rx="25" ry="5" fill="#e6e6e8"/><ellipse cx="150" cy="131.5" rx="20" ry="3.4" fill="#77777d"/>`,
      };
    },
    torus(u) {
      return {
        defs:
          studio(u) +
          `<radialGradient id="${u}t" cx=".38" cy=".3" r=".8"><stop offset="0" stop-color="#ffffff"/><stop offset=".45" stop-color="#e6e6e9"/><stop offset=".8" stop-color="#bcbcc1"/><stop offset="1" stop-color="#9c9ca2"/></radialGradient>
           <radialGradient id="${u}th" cx=".55" cy=".6" r=".6"><stop offset="0" stop-color="#9a9aa0"/><stop offset="1" stop-color="#d3d3d7"/></radialGradient>`,
        body: `${bg(u)}${shadow(u, 150, 287, 82, 11)}
          <path fill-rule="evenodd" fill="url(#${u}t)" d="M150 134 a78 76 0 1 0 0.01 0z M150 186 a24 27 0 1 1 -0.01 0z" transform="translate(0 1)"/>
          <ellipse cx="150" cy="213" rx="24" ry="27" fill="url(#${u}th)" opacity=".55"/>
          <ellipse cx="150" cy="137" rx="12" ry="3.6" fill="#7d7d83"/>
          <path d="M150 137 C148 110 140 96 128 86" stroke="#6f7f62" stroke-width="1.6" fill="none"/>
          <ellipse cx="128" cy="86" rx="7" ry="3" fill="#8aa07c" transform="rotate(-35 128 86)"/>`,
      };
    },
    fern(u) {
      const L = leaves(150, 196, 9, 92, 150);
      return {
        defs:
          studio(u) +
          ceramic(u, 'c') +
          `<linearGradient id="LEAF" x1="0" x2="1"><stop offset="0" stop-color="${L.green[0]}"/><stop offset="1" stop-color="${L.green[1]}"/></linearGradient>`,
        body: `${bg(u)}${shadow(u, 150, 287, 62, 9)}${L.s.replaceAll('url(#LEAF)', `url(#${u}lf)`)}
          <path d="M112 200 L118 279 Q119 287 127 287 H173 Q181 287 182 279 L188 200 Z" fill="url(#${u}c)"/>
          <ellipse cx="150" cy="200" rx="38" ry="6" fill="#e9e9eb"/><ellipse cx="150" cy="200.5" rx="33" ry="4.2" fill="#6f6259"/>`,
        extraDefs: `<linearGradient id="${u}lf" x1="0" x2="1"><stop offset="0" stop-color="${L.green[0]}"/><stop offset="1" stop-color="${L.green[1]}"/></linearGradient>`,
      };
    },
    lavender(u) {
      let st = '';
      const tips = [
        [120, 62], [134, 48], [150, 40], [166, 50], [182, 66], [142, 70], [160, 74],
      ];
      for (const [x, y] of tips) {
        st += `<path d="M150 178 Q${(150 + (x - 150) * 0.4).toFixed(1)} ${(120).toFixed(1)} ${x} ${y}" stroke="#7d8a69" stroke-width="1.4" fill="none"/>`;
        for (let i = 0; i < 9; i++) {
          const t = i / 9;
          const px = x + (150 - x) * t * 0.18;
          const py = y + t * 34;
          st += `<ellipse cx="${(px + (i % 2 ? 2.2 : -2.2)).toFixed(1)}" cy="${py.toFixed(1)}" rx="2.6" ry="3.6" fill="${i % 3 ? '#9384c4' : '#7b6cb0'}"/>`;
        }
      }
      return {
        defs:
          studio(u) +
          `<linearGradient id="${u}g" x1="0" x2="1"><stop offset="0" stop-color="#c9ccd1" stop-opacity=".9"/><stop offset=".3" stop-color="#f6f7f8" stop-opacity=".75"/><stop offset=".55" stop-color="#e4e7ea" stop-opacity=".5"/><stop offset="1" stop-color="#aeb2b8" stop-opacity=".9"/></linearGradient>`,
        body: `${bg(u)}${shadow(u, 150, 287, 54, 8)}${st}
          <path d="M140 176 V198 C140 206 116 214 116 236 V276 Q116 287 127 287 H173 Q184 287 184 276 V236 C184 214 160 206 160 198 V176 Z" fill="url(#${u}g)" stroke="rgba(255,255,255,.7)" stroke-width="1"/>
          <path d="M122 250 Q150 258 178 250 V276 Q178 282 172 282 H128 Q122 282 122 276Z" fill="#b8c2b0" opacity=".35"/>
          <ellipse cx="150" cy="176" rx="10" ry="2.6" fill="#9ea3a9"/>`,
      };
    },
    concrete(u) {
      return {
        defs:
          studio(u, 0.7) +
          `<linearGradient id="${u}c" x1="0" x2="1"><stop offset="0" stop-color="#a9a9a7"/><stop offset=".2" stop-color="#d0d0ce"/><stop offset=".42" stop-color="#e9e9e7"/><stop offset=".7" stop-color="#d3d3d1"/><stop offset="1" stop-color="#9d9d9b"/></linearGradient>
           <filter id="${u}n" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" seed="4"/><feColorMatrix values="0 0 0 0 .35  0 0 0 0 .35  0 0 0 0 .34  0 0 0 .55 -.18"/><feComposite in2="SourceGraphic" operator="in"/></filter>`,
        body: `${bg(u)}${shadow(u, 150, 284, 92, 12)}
          <g transform="translate(150 0)"><path d="M-48 150 C-44 152 -34 150 -24 147 C-20 120 -30 100 -40 84 M2 146 C6 116 2 94 -6 74 M26 148 C34 124 48 108 62 98" stroke="#6b7d5f" stroke-width="2.2" fill="none" stroke-linecap="round"/>
          <ellipse cx="-40" cy="84" rx="16" ry="7" fill="#7f9a72" transform="rotate(-55 -40 84)"/><ellipse cx="-6" cy="74" rx="17" ry="7.5" fill="#6d8a62" transform="rotate(-80 -6 74)"/><ellipse cx="62" cy="98" rx="17" ry="7" fill="#88a37b" transform="rotate(-25 62 98)"/></g>
          <path d="M84 150 L90 276 Q91 284 99 284 H201 Q209 284 210 276 L216 150 Z" fill="url(#${u}c)"/>
          <path d="M84 150 L90 276 Q91 284 99 284 H201 Q209 284 210 276 L216 150 Z" fill="#000" filter="url(#${u}n)" opacity=".5"/>
          <ellipse cx="150" cy="150" rx="66" ry="10" fill="#dededc"/><ellipse cx="150" cy="151" rx="58" ry="7" fill="#6c5f55"/>`,
      };
    },
    orb(u) {
      return {
        defs:
          studio(u) +
          `<radialGradient id="${u}o" cx=".36" cy=".3" r=".78"><stop offset="0" stop-color="#fff"/><stop offset=".5" stop-color="#e3e3e6"/><stop offset=".85" stop-color="#b5b5ba"/><stop offset="1" stop-color="#9d9da3"/></radialGradient>`,
        body: `${bg(u)}${shadow(u, 150, 288, 70, 10)}
          <path d="M150 112 C148 90 160 70 176 58" stroke="#748465" stroke-width="1.6" fill="none"/>
          <g transform="translate(178 56)">${[0, 60, 120, 180, 240, 300].map((a) => `<ellipse rx="9" ry="5" fill="#f7f6f1" transform="rotate(${a}) translate(8 0)"/>`).join('')}<circle r="4" fill="#e3c86b"/></g>
          <circle cx="150" cy="214" r="74" fill="url(#${u}o)"/>
          <ellipse cx="150" cy="141" rx="13" ry="4" fill="#e9e9eb"/><ellipse cx="150" cy="141.4" rx="9" ry="2.6" fill="#7b7b81"/>`,
      };
    },
    column(u) {
      let fl = '';
      for (let i = -5; i <= 5; i++) {
        const x = 150 + i * 5.2;
        fl += `<path d="M${x} 96 V284" stroke="${i % 2 ? 'rgba(0,0,0,.35)' : 'rgba(255,255,255,.12)'}" stroke-width="1.6"/>`;
      }
      return {
        defs: studio(u) + ceramic(u, 'c', true),
        body: `${bg(u)}${shadow(u, 150, 287, 52, 8)}
          <path d="M140 96 C136 70 132 52 120 36 M158 96 C164 74 174 58 190 46" stroke="#7a6c5c" stroke-width="1.4" fill="none"/>
          <path d="M120 36 q-4 -10 4 -16 q2 10 -4 16z M190 46 q10 -4 14 4 q-10 2 -14 -4z" fill="#b79b6f"/>
          <rect x="122" y="96" width="56" height="190" rx="6" fill="url(#${u}c)"/>${fl}
          <ellipse cx="150" cy="96" rx="28" ry="5" fill="#5d5d63"/><ellipse cx="150" cy="96.4" rx="22" ry="3.2" fill="#1d1d20"/>`,
      };
    },
    bloom(u) {
      let fl = '';
      const pts = [[118, 168], [150, 152], [182, 166], [134, 180], [166, 182], [150, 174]];
      pts.forEach(([x, y], j) => {
        for (let a = 0; a < 360; a += 45) fl += `<ellipse rx="10" ry="5.2" fill="${j % 2 ? '#ffffff' : '#f3efe9'}" transform="translate(${x} ${y}) rotate(${a + j * 10}) translate(8 0)"/>`;
        fl += `<circle cx="${x}" cy="${y}" r="4.2" fill="#e8c96a"/>`;
      });
      return {
        defs: studio(u) + ceramic(u, 'c'),
        body: `${bg(u)}${shadow(u, 150, 287, 86, 11)}${fl}
          <path d="M82 196 C86 252 112 286 150 286 C188 286 214 252 218 196 Z" fill="url(#${u}c)"/>
          <ellipse cx="150" cy="196" rx="68" ry="10" fill="#ededef"/><ellipse cx="150" cy="197" rx="61" ry="7" fill="#7d8f6e"/>`,
      };
    },
  };

  LG.art = function (id, opts = {}) {
    const u = 'p' + ++n;
    const a = ART[id](u);
    return `<svg class="art" viewBox="0 0 300 360" preserveAspectRatio="${opts.slice ? 'xMidYMid slice' : 'xMidYMid meet'}" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><defs>${a.defs}${a.extraDefs || ''}</defs>${a.body}</svg>`;
  };
})();
