/* Pocket Pair: every picture in the game, drawn in code as SVG. */
(function (root) {
'use strict';
const INK = '#17152e';
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

/* ---------- suits ---------- */
const SUIT = [
  'M50 6C62 28 92 42 92 64c0 14-10 23-22 23-7 0-12-3-15-7 1 8 4 13 10 16H35c6-3 9-8 10-16-3 4-8 7-15 7C18 87 8 78 8 64 8 42 38 28 50 6Z',
  'M50 92C22 70 6 54 6 34 6 19 17 9 29 9c9 0 17 5 21 13 4-8 12-13 21-13 12 0 23 10 23 25 0 20-16 36-44 58Z',
  'M50 4c10 18 22 32 36 46-14 14-26 28-36 46-10-18-22-32-36-46C28 36 40 22 50 4Z',
  'M50 6a21 21 0 0 1 17 33 21 21 0 1 1-12 38c1 9 4 15 10 19H35c6-4 9-10 10-19a21 21 0 1 1-12-38A21 21 0 0 1 50 6Z'];
const suit = (s, cls = '') => `<svg class="su ${cls}" viewBox="0 0 100 100" aria-hidden="true"><path d="${SUIT[s]}" fill="currentColor"/></svg>`;

/* ---------- blocky characters ---------- */
/* Everyone is stacked from blocks: a front, a darker side, a lighter top, one soft outline.
   Parts are grouped (tail, head, ears, paws) so the stylesheet can move them. Every expression is
   drawn once; data-mood on the picture says which one shows. */
const hx = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
const mix = (a, b, t) => { const x = hx(a), y = hx(b); return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
const dark = (c, t = .24) => mix(c, '#3b2350', t), pale = (c, t = .3) => mix(c, '#ffffff', t), line = c => mix(c, '#2a1730', .62);
function block(x, y, w, h, r, c, o = {}) {
  const s = o.side ?? Math.min(18, w * .17), t = o.top ?? Math.min(11, h * .13), R = x + w, B = y + h;
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${c}"/>` + (t ? `<path d="M${x} ${y + r + t * .4}V${y + r}a${r} ${r} 0 0 1 ${r} ${-r}H${R - r}a${r} ${r} 0 0 1 ${r} ${r}v${t * .4}q-3 ${t - r}-${r + 3} ${t - r}H${x + r + 3}q${-r} 0 ${-r - 3} ${r - t * 0}Z" fill="${pale(c)}"/>` : '') +
    (s ? `<path d="M${R - s} ${y + (t || 0)}H${R - r * .5}a${r} ${r} 0 0 1 ${r * .5} ${r * .6}V${B - r}a${r} ${r} 0 0 1 ${-r} ${r}H${R - s}Z" fill="${dark(c)}"/>` : '') + (o.line === 0 ? '' : `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="none" stroke="${line(c)}" stroke-width="3.6"/>`);
}
const EYE = '#3a2233';
/* eyes and mouth for every expression. o: gap, y, my (mouth), iris colour, ink */
function looks(o) {
  const c = 96, [L, R] = [c - o.gap, c + o.gap], y = o.y, m = o.my, k = o.ink || EYE, st = `fill="none" stroke="${k}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"`, two = f => f(L, 1) + f(R, -1), pt = (x, w = 13, h = 19) => `<rect x="${x - w / 2}" y="${y - h / 2}" width="${w}" height="${h}" rx="${w / 2.3}" fill="${EYE}"/><rect x="${x - w * .1}" y="${y - h * .36}" width="5.4" height="6" rx="2.4" fill="#fff"/>`;
  const iris = x => (o.iris ? `<rect x="${x - 13}" y="${y - 14}" width="26" height="28" rx="9" fill="${o.iris}" stroke="${line(o.iris)}" stroke-width="2.6"/>` : o.white ? `<rect x="${x - 14}" y="${y - 15}" width="28" height="30" rx="10" fill="#fff"/>` : '');
  return `<g class="e eo">${two(x => iris(x) + `<g class="pu">${pt(x)}</g>`)}</g><g class="e eh" ${st}>${two(x => `<path d="M${x - 11} ${y + 4}Q${x} ${y - 13} ${x + 11} ${y + 4}"/>`)}</g><g class="e ez" ${st}>${two(x => `<path d="M${x - 11} ${y - 1}Q${x} ${y + 9} ${x + 11} ${y - 1}"/>`)}</g><g class="e ex" ${st}>${two((x, d) => `<path d="M${x - 9 * d} ${y - 10}L${x + 9 * d} ${y}L${x - 9 * d} ${y + 10}"/>`)}</g>` +
    `<g class="e ew">${two(x => `<rect x="${x - 15}" y="${y - 17}" width="30" height="34" rx="12" fill="#fff" stroke="${k}" stroke-width="3"/><rect x="${x - 4}" y="${y - 5}" width="8" height="10" rx="3.6" fill="${EYE}"/>`)}</g><g class="e el">${two(x => `<path transform="translate(${x - 15} ${y - 15}) scale(.3)" d="${SUIT[1]}" fill="#ff4f7b" stroke="#fff" stroke-width="9"/>`)}</g><g class="e es">${two(x => iris(x) + pt(x) + `<path d="M${x - 16} ${y - 18}h32v17h-32Z" fill="${o.lid}"/><path d="M${x - 14} ${y - 1}h28" ${st}/>`)}</g>` +
    `<g class="e bd" ${st}><path d="M${L - 11} ${y - 19}L${L + 9} ${y - 27}M${R + 11} ${y - 19}L${R - 9} ${y - 27}"/></g><g class="e ba" ${st}><path d="M${L - 12} ${y - 27}L${L + 9} ${y - 18}M${R + 12} ${y - 27}L${R - 9} ${y - 18}"/></g>` +
    (o.beak ? o.beak : `<g transform="translate(${c} ${m})"><path class="e ms" d="${o.w ? 'M-13-3Q-7 6 0-2 7 6 13-3' : 'M-9-2Q0 7 9-2'}" ${st}/><g class="e mg"><path d="M-15-6Q0-2 15-6 14 15 0 15-14 15-15-6Z" fill="${k === EYE ? '#7a2a3c' : '#a03a50'}" stroke="${k}" stroke-width="3.6" stroke-linejoin="round"/><path d="M-8 9Q0 3 8 9 5 13.4 0 13.4-5 13.4-8 9Z" fill="#ff8f9c"/></g><path class="e mf" d="M-9 5Q0-5 9 5" ${st}/><rect class="e mo" x="-7" y="-6" width="14" height="19" rx="7" fill="${k === EYE ? '#7a2a3c' : '#a03a50'}" stroke="${k}" stroke-width="3.6"/><path class="e mt" d="M-8 2 7-1" ${st}/><path class="e mw" d="M-13 4Q-8-4-4 2T4 2T13 3" ${st}/></g>`);
}
/* little drawings that go with an expression */
const FX = `<g class="e fxt" fill="#7fd0ff" stroke="#3d8fc4" stroke-width="2.4"><path class="t1" d="M52 104c-8 12-10 20 0 21 10-1 8-9 0-21Z"/><path class="t2" d="M142 104c-8 12-10 20 0 21 10-1 8-9 0-21Z"/></g><g class="e fxz" fill="#fff" stroke="#5a4a7a" stroke-width="3" stroke-linejoin="round"><path class="z1" d="M150 42h22v7l-12 13h12v8h-24v-7l12-13h-10Z"/><path class="z2" d="M172 10h16v6l-8 9h8v7h-18v-6l8-9h-6Z"/></g><g class="e fxh" fill="#ff5a86" stroke="#fff" stroke-width="7"><path class="h1" transform="translate(150 24) scale(.3)" d="${SUIT[1]}"/><path class="h2" transform="translate(6 34) scale(.22)" d="${SUIT[1]}"/><path class="h3" transform="translate(166 66) scale(.18)" d="${SUIT[1]}"/></g><g class="e fxa" fill="none" stroke="#e8364f" stroke-width="6" stroke-linecap="round"><path d="M146 22q2 12-10 12M154 22q-2 12 10 12M146 52q2-12-10-12M154 52q-2-12 10-12"/></g><g class="e fxs" fill="#8fd8ff" stroke="#3d8fc4" stroke-width="2.4"><path d="M158 52c-8 12-9 19 0 20 9-1 8-8 0-20Z"/></g><g class="e fxn" fill="#fff" stroke="#5a4a7a" stroke-width="3"><path class="h1" d="M156 20l20-5v26a7 6 0 1 1-6-6V26l-9 2v17a7 6 0 1 1-6-6Z"/><path class="h2" d="M14 40l5-1v18a6 5 0 1 1-5-5Z"/></g><g class="e fxd" fill="#fff" stroke="#5a4a7a" stroke-width="3"><rect class="d1" x="146" y="32" width="11" height="11" rx="4"/><rect class="d2" x="162" y="22" width="14" height="14" rx="5"/><rect class="d3" x="178" y="6" width="18" height="18" rx="6"/></g>`;
const paws = (c, tip) => { const p = (x, k) => `<g class="arm ${k}">${block(x, 150, 34, 52, 14, c, { side: 7, top: 0 })}${tip ? `<path d="M${x + 1.8} 182h30.4v6a14 14 0 0 1-14 12.2h-2.4a14 14 0 0 1-14-12.2Z" fill="${tip}"/>` : ''}<path d="M${x + 12} 190v8M${x + 22} 190v8" stroke="${line(c)}" stroke-width="2.8" stroke-linecap="round"/></g>`; return p(38, 'aL') + p(120, 'aR'); };
const body = (c, belly) => `<g class="torso">${block(50, 124, 92, 70, 20, c)}${belly || ''}</g>`;
const legs = c => `<g class="legs">${block(54, 186, 34, 34, 11, c, { side: 7, top: 0 })}${block(104, 186, 34, 34, 11, c, { side: 7, top: 0 })}</g>`;
const blush = (x1, x2, y, c = '#ff6f7d') => `<g fill="${c}" opacity=".42"><rect x="${x1 - 9}" y="${y - 5}" width="18" height="10" rx="5"/><rect x="${x2 - 9}" y="${y - 5}" width="18" height="10" rx="5"/></g>`;

const SKIN = ['#ffe0c9', '#f6c8a2', '#e3a878', '#c4834f', '#8f5a34', '#5e3a24'];
const HAIR = ['#2b2433', '#4a3126', '#7d4e31', '#b5572d', '#ecc067', '#cfcad6', '#ff86b4', '#5a7bff'];
const TOPS = ['#ff6b5e', '#3f7dff', '#1fae9c', '#ffc23c', '#ffffff', '#3a3557', '#ff8fc0', '#7dbb4a'];
const STYLES = ['short', 'sweep', 'buzz', 'curls', 'bald', 'long', 'waves', 'bob', 'bun', 'pony'];
const EXTRAS = ['glasses', 'shades', 'beard', 'stubble', 'lashes', 'hoops', 'freckles', 'cap', 'bow'];
const COATS = [['#3a3648', '#4f4a62', '#ffd34d'], ['#f5a04a', '#d97a26', '#6fbf5a'], ['#a3abbd', '#7f889e', '#ffc23c'], ['#fff3e2', '#ecd9c2', '#59a9ea'], ['#93704f', '#6a4d36', '#8fcf57'], ['#3a3648', '#ffffff', '#86d66f']];
const KINDS = ['me', 'cat', 'bear', 'bunny', 'frog', 'duck', 'shark'];
const P = (d, c, w = 3.6) => `<path d="${d}" fill="${c}" stroke="${line(c)}" stroke-width="${w}" stroke-linejoin="round"/>`;
const hairBack = {
  long: h => P('M34 62Q34 22 96 22T158 62V158Q158 170 146 170H132V120H60V170H46Q34 170 34 158Z', h), waves: h => P('M34 62Q34 22 96 22T158 62V92Q170 100 160 112 172 124 160 136 170 150 154 162H132V120H60V162H38Q22 150 32 136 20 124 32 112 22 100 34 92Z', h),
  bob: h => P('M34 62Q34 22 96 22T158 62V126Q158 138 146 138H46Q34 138 34 126Z', h), pony: h => `<g class="tail">${P('M140 36H164Q182 38 182 58V122Q182 138 168 138T154 122V70L138 56Z', h)}</g>`, bun: h => block(74, 2, 44, 36, 14, h, { side: 8, top: 5 }),
};
const hairTop = {
  short: h => P('M40 66V44Q40 20 66 20H122Q154 20 154 48V70L142 66 138 50 112 58 108 46 84 58 78 48 54 58Z', h), sweep: h => P('M40 74V46Q40 16 70 16H126Q156 16 156 50V80L144 72 136 46Q112 66 78 62 58 60 52 56 46 62 40 74Z', h), buzz: h => P('M42 62V48Q42 26 66 26H128Q150 26 150 48V62L140 52H54Z', h),
  long: h => P('M38 84V48Q38 20 66 20H126Q154 20 154 48V84L144 78Q142 50 98 40 54 50 48 78Z', h), waves: h => P('M38 88V48Q38 18 68 18H128Q156 18 154 50V88L144 76 134 48Q108 66 74 58 52 62 48 78Z', h), bob: h => P('M38 74V48Q38 20 66 20H126Q154 20 154 48V74L142 62H50Z', h), bun: h => P('M40 66V48Q40 24 66 24H126Q152 24 152 48V66L138 48H54Z', h), pony: h => P('M40 76V48Q40 20 68 20H126Q154 20 154 48V76L142 58 126 44Q92 64 50 56Z', h),
  curls: h => [[34, 40], [48, 18], [74, 8], [102, 8], [128, 20], [140, 42], [60, 34], [88, 28], [114, 34], [30, 62], [144, 64]].map(([x, y]) => block(x, y, 32, 30, 11, h, { side: 6, top: 5 })).join(''),
};
function person(a, full) {
  const s = SKIN[a.s % SKIN.length] || SKIN[1], h = HAIR[a.c % HAIR.length] || HAIR[0], t = TOPS[a.t % TOPS.length] || TOPS[0], st = STYLES.includes(a.h) ? a.h : 'short', x = Array.isArray(a.x) ? a.x : [], on = k => x.includes(k);
  const furry = on('beard');
  return (full ? legs('#4a5a86') : '') + `<g class="torso">${block(50, 128, 92, 66, 18, t)}</g><g class="head">${has(hairBack, st) ? hairBack[st](h) : ''}${block(32, 78, 16, 24, 7, s, { side: 0, top: 0 })}${block(144, 78, 16, 24, 7, dark(s, .1), { side: 0, top: 0 })}${block(42, 30, 108, 106, 26, s)}` +
    (on('hoops') ? '<g fill="none" stroke="#ffc23c" stroke-width="5"><circle cx="38" cy="112" r="7"/><circle cx="154" cy="112" r="7"/></g>' : '') +
    (furry || on('stubble') ? `<path d="M43.8 88V112Q44 134 68 134.2H124Q148 134 148.2 112V88L138 100Q128 96 118 100H74Q64 96 54 100Z" fill="${h}" opacity="${furry ? 1 : .26}"/>` : '') + blush(60, 132, 102) + (on('freckles') ? `<g fill="#a8532e" opacity=".6">${[[58, 96], [66, 100], [60, 105], [134, 96], [126, 100], [132, 105]].map(([u, v]) => `<rect x="${u}" y="${v}" width="4" height="4" rx="1.5"/>`).join('')}</g>` : '') +
    (st === 'bald' ? '' : `<g class="br" fill="${h}"><rect x="62" y="64" width="19" height="6" rx="3"/><rect x="111" y="64" width="19" height="6" rx="3"/></g>`) + looks({ gap: 24, y: 84, my: 114, lid: s, ink: furry && a.c < 4 ? '#ffe3d6' : EYE }) + (on('lashes') ? `<g class="lash" stroke="${EYE}" stroke-width="4" stroke-linecap="round"><path d="M64 76 56 71M65 83 56 82M128 76 136 71M127 83 136 82"/></g>` : '') +
    (on('glasses') && !on('shades') ? `<g fill="#fff" fill-opacity=".2" stroke="${EYE}" stroke-width="4"><rect x="54" y="68" width="36" height="32" rx="11"/><rect x="102" y="68" width="36" height="32" rx="11"/><path d="M90 82h12"/></g>` : '') + (on('shades') ? `<g><rect x="52" y="69" width="40" height="28" rx="9" fill="${EYE}"/><rect x="100" y="69" width="40" height="28" rx="9" fill="${EYE}"/><path d="M90 78h12" stroke="${EYE}" stroke-width="6"/><path d="M60 76h12l-8 14ZM108 76h12l-8 14Z" fill="#fff" opacity=".3"/></g>` : '') +
    (has(hairTop, st) ? hairTop[st](h) : '') + (on('cap') ? block(36, 14, 120, 40, 18, t === '#ffffff' ? '#ff6b5e' : t) + block(28, 46, 100, 15, 7, dark(t === '#ffffff' ? '#ff6b5e' : t, .3), { side: 0, top: 0 }) : '') + (on('bow') ? `<g transform="translate(136 30) rotate(14)">${block(-28, -13, 24, 26, 8, '#ff5a86', { side: 0, top: 4 })}${block(4, -13, 24, 26, 8, '#ff5a86', { side: 0, top: 4 })}${block(-7, -8, 14, 16, 5, '#d93a68', { side: 0, top: 0 })}</g>` : '') + `</g>` + paws(t, s);
}
const animals = {
  cat(a, full) {
    const [m, k, e] = COATS[a.c % COATS.length] || COATS[0], tux = a.c === 5, deep = m === '#3a3648', ear = (x, f) => `<g class="ear ${f > 0 ? 'eL' : 'eR'}"><path d="M${x} 58L${x + 5 * f} 14Q${x + 6 * f} 5 ${x + 15 * f} 10L${x + 44 * f} 36Z" fill="${f > 0 ? m : dark(m)}" stroke="${line(m)}" stroke-width="3.6" stroke-linejoin="round"/><path d="M${x + 10 * f} 40L${x + 12 * f} 22 ${x + 28 * f} 33Z" fill="#ff9db0"/></g>`;
    return `<g class="tail"><path d="M134 190H162Q180 190 180 168V136" fill="none" stroke="${line(m)}" stroke-width="27" stroke-linecap="round" stroke-linejoin="round"/><path d="M134 190H162Q180 190 180 168V136" fill="none" stroke="${m}" stroke-width="20" stroke-linecap="round" stroke-linejoin="round"/>${tux || !deep ? `<path d="M180 146V136" stroke="${k}" stroke-width="20" stroke-linecap="round"/>` : ''}</g>` + (full ? legs(m) : '') +
      body(m, tux ? '<path d="M72 128H112V176Q112 188 92 188T72 176Z" fill="#fff"/>' : `<rect x="70" y="140" width="46" height="52" rx="16" fill="${pale(m, .22)}"/>`) + `<g class="head">${ear(38, 1)}${ear(154, -1)}${block(32, 34, 128, 100, 28, m)}` +
      (tux ? '<path d="M96 60Q104 92 130 98 140 116 128 126 96 138 64 126 52 116 62 98 88 92 96 60Z" fill="#fff"/>' : `<g fill="${k}"><rect x="91" y="37" width="10" height="24" rx="5"/><rect x="71" y="39" width="9" height="16" rx="4.5"/><rect x="112" y="39" width="9" height="16" rx="4.5"/><rect x="35" y="84" width="16" height="8" rx="4"/><rect x="35" y="100" width="13" height="8" rx="4"/><rect x="143" y="84" width="15" height="8" rx="4"/><rect x="146" y="100" width="12" height="8" rx="4"/></g><rect x="68" y="98" width="56" height="32" rx="15" fill="${pale(m, deep ? .14 : .42)}"/>`) +
      blush(50, 142, 106) + looks({ gap: 30, y: 82, my: 115, iris: e, lid: m, w: 1, ink: deep && !tux ? '#fff' : EYE }) + `<path d="M89 100h14q3 0 1 3l-6 6q-2 2-4 0l-6-6q-2-3 1-3Z" fill="#ff7f98"/><g stroke="${deep ? '#e6e1f2' : line(m)}" stroke-width="2.6" stroke-linecap="round" opacity=".75"><path d="M52 108 26 103M52 116 27 119M140 108 166 103M140 116 165 119"/></g></g>` + paws(m, tux ? '#ffffff' : null);
  },
  bear: (a, full) => { const m = '#a9713f'; return (full ? legs(m) : '') + body(m, `<rect x="70" y="140" width="46" height="52" rx="16" fill="#f3cfa8"/>`) + `<g class="head"><g class="ear eL">${block(28, 16, 42, 40, 16, m, { side: 0 })}<rect x="39" y="28" width="20" height="18" rx="8" fill="#f3cfa8"/></g><g class="ear eR">${block(122, 16, 42, 40, 16, dark(m, .1), { side: 0 })}<rect x="133" y="28" width="20" height="18" rx="8" fill="#f3cfa8"/></g>${block(34, 32, 124, 102, 30, m)}<rect x="66" y="88" width="60" height="42" rx="18" fill="#f3cfa8"/>${blush(52, 140, 106)}${looks({ gap: 29, y: 78, my: 114, lid: m })}<rect x="85" y="92" width="22" height="14" rx="6" fill="${EYE}"/></g>` + paws(m); },
  bunny: (a, full) => { const m = '#fff6f2'; return (full ? legs(m) : '') + body(m) + `<g class="head"><g class="ear eL">${block(50, -34, 34, 84, 15, m, { side: 0 })}<rect x="60" y="-20" width="14" height="58" rx="7" fill="#ffb3c4"/></g><g class="ear eR">${block(108, -34, 34, 84, 15, dark(m, .06), { side: 0 })}<rect x="118" y="-20" width="14" height="58" rx="7" fill="#ffb3c4"/></g>${block(36, 34, 120, 100, 30, m)}${blush(54, 138, 106)}${looks({ gap: 27, y: 82, my: 116, lid: m, w: 1 })}<path d="M89 100h14l-7 8Z" fill="#ff7f98" stroke="#ff7f98" stroke-width="3" stroke-linejoin="round"/></g>` + paws(m); },
  frog: (a, full) => { const m = '#6cc56a'; return (full ? legs(m) : '') + body(m, `<rect x="70" y="140" width="46" height="52" rx="16" fill="#dff5bd"/>`) + `<g class="head">${block(36, 12, 50, 50, 18, m, { side: 0 })}${block(106, 12, 50, 50, 18, dark(m, .08), { side: 0 })}${block(28, 42, 136, 92, 30, m)}${blush(48, 144, 96)}${looks({ gap: 35, y: 38, my: 104, lid: m, white: 1 })}</g>` + paws(m); },
  duck: (a, full) => { const m = '#ffd64a'; const bk = `<g><path class="e mg mo mw" d="M66 104H126Q126 128 96 128T66 104Z" fill="#c5402b" stroke="${line('#ff9a2b')}" stroke-width="3.6"/><path d="M60 100Q60 90 72 90H120Q132 90 132 100T120 112H72Q60 112 60 100Z" fill="#ff9a2b" stroke="${line('#ff9a2b')}" stroke-width="3.6"/><path d="M84 96h.1M108 96h.1" stroke="${line('#ff9a2b')}" stroke-width="5" stroke-linecap="round"/></g>`; return (full ? legs('#ff9a2b') : '') + body(m) + `<g class="head">${block(82, 10, 28, 30, 11, m, { side: 5 })}${block(40, 30, 112, 104, 32, m)}${blush(56, 136, 106, '#ff7a3c')}${looks({ gap: 27, y: 74, my: 110, lid: m, beak: bk })}</g>` + paws(m); },
  shark: (a, full) => { const m = '#6fb2d8'; return (full ? legs(m) : '') + body(m, `<rect x="70" y="140" width="46" height="52" rx="16" fill="#eaf6fb"/>`) + `<g class="head"><path d="M72 40Q76 4 108-4 112 12 126 40Z" fill="${dark(m, .14)}" stroke="${line(m)}" stroke-width="3.6" stroke-linejoin="round"/>${block(32, 32, 128, 102, 30, m)}<path d="M34 98Q96 82 158 98V106Q158 132 130 132H62Q34 132 34 106Z" fill="#eaf6fb"/><g stroke="${dark(m, .4)}" stroke-width="4" stroke-linecap="round"><path d="M41 86v12M49 88v11M151 86v12"/></g>${blush(56, 138, 106)}${looks({ gap: 30, y: 74, my: 110, lid: m, white: 0 })}</g>` + paws(m); },
};
function face(av, mood = 'ok', cls = '') {
  const a = av && typeof av === 'object' ? av : {}, k = KINDS.includes(a.k) ? a.k : 'me', full = / ?full/.test(cls), top = k === 'bunny' ? -40 : -6;
  return `<svg class="av ${cls}" data-mood="${mood}" viewBox="0 ${top} 200 ${(full ? 224 : 208) - top}" aria-hidden="true"><g class="all">${k === 'me' ? person({ s: 1, h: 'short', c: 1, t: 0, x: [], ...a }, full) : animals[k]({ c: 0, ...a }, full)}</g>${FX}</svg>`;
}
const EMOTES = { wave: ['wave', 'Hi!'], laugh: ['laugh', 'Haha'], love: ['love', 'Love it'], cry: ['cry', 'Nooo'], angry: ['angry', 'Grrr'], dance: ['dance', 'Let\'s go'], wow: ['wow', 'What?!'], smug: ['smug', 'Too easy'], sleep: ['sleep', 'Hurry up'], gg: ['happy', 'Good one'] };

/* ---------- cards ---------- */
const COURT = {
  J: c => `<path d="M8 60V50Q8 43 16 43H44Q52 43 52 50V60Z" fill="${c}"/><rect x="16" y="15" width="28" height="28" rx="8" fill="#ffdcc0"/><path d="M12 24V12Q12 5 20 5H40Q48 5 48 12V24L40 19H20Z" fill="${c}"/><path d="M42 9 52 0V12L46 16Z" fill="#ffc23c"/>`,
  Q: c => `<path d="M10 24Q10 10 22 10H38Q50 10 50 24V48H10Z" fill="${c}"/><path d="M8 60V52Q8 45 16 45H44Q52 45 52 52V60Z" fill="${c}"/><rect x="16" y="17" width="28" height="27" rx="8" fill="#ffdcc0"/><path d="M16 28V21Q16 16 21 16H39Q44 16 44 21V28L30 20Z" fill="${c}"/><path d="M15 14V2L23 8 30 0 37 8 45 2V14Z" fill="#ffc23c"/>`,
  K: c => `<path d="M7 60V51Q7 43 16 43H44Q53 43 53 51V60Z" fill="${c}"/><rect x="15" y="14" width="30" height="30" rx="8" fill="#ffdcc0"/><path d="M15 29 21 33H39L45 29V42Q45 51 36 51H24Q15 51 15 42Z" fill="${c}"/><path d="M14 16V2L22 9 30 0 38 9 46 2V16Z" fill="#ffc23c"/>`,
};
const dots = (y = 29) => `<g fill="${INK}"><ellipse cx="25" cy="${y}" rx="2" ry="2.8"/><ellipse cx="35" cy="${y}" rx="2" ry="2.8"/></g>`;
function art(c) {
  const r = c >> 2, s = c & 3;
  if (r === 12) return `<svg class="big ace" viewBox="0 0 100 100" aria-hidden="true"><path d="${SUIT[s]}" fill="currentColor"/><g transform="translate(0 ${[6, -8, 0, 4][s]})"><g fill="#fff"><ellipse cx="38" cy="50" rx="5" ry="6.5"/><ellipse cx="62" cy="50" rx="5" ry="6.5"/></g><path d="M42 61q8 8 16 0" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round"/></g></svg>`;
  const k = { 9: 'J', 10: 'Q', 11: 'K' }[r];
  if (k) return `<svg class="big court" viewBox="0 0 60 60" aria-hidden="true">${COURT[k]('currentColor')}${dots(k === 'Q' ? 30 : 28)}<path d="M27 ${k === 'K' ? 40 : 36}q3 2.5 6 0" fill="none" stroke="${k === 'K' ? '#fff' : INK}" stroke-width="1.8" stroke-linecap="round"/></svg>`;
  return suit(s, 'big');
}
const RANK = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'], WORD = ['spades', 'hearts', 'diamonds', 'clubs'];
const front = c => `<span class="fr s${c & 3}" role="img" aria-label="${RANK[c >> 2]} of ${WORD[c & 3]}"><b class="${c >> 2 === 8 ? 'ten' : ''}">${RANK[c >> 2]}</b>${suit(c & 3, 'sm')}${art(c)}<em aria-hidden="true"><b class="${c >> 2 === 8 ? 'ten' : ''}">${RANK[c >> 2]}</b>${suit(c & 3, 'sm')}</em></span>`;
const MOTIF = {
  pocket: '<g fill="#fff" transform="rotate(45 50 50)"><rect x="32" y="2" width="36" height="40" rx="15"/><rect x="32" y="58" width="36" height="40" rx="15"/><rect x="2" y="32" width="40" height="36" rx="15"/><rect x="58" y="32" width="40" height="36" rx="15"/></g><rect x="26" y="28" width="48" height="44" rx="16" fill="var(--act)"/>',
  cafecito: '<path d="M14 30h60v22c0 20-11 34-30 34S14 72 14 52Z" fill="#fff"/><path d="M74 36c18-4 22 26-3 27" fill="none" stroke="#fff" stroke-width="8"/><path d="M8 92h72" stroke="#fff" stroke-width="7" stroke-linecap="round"/><path d="M32 20c-7-7 6-9 0-17M50 20c-7-7 6-9 0-17" fill="none" stroke="var(--act)" stroke-width="6" stroke-linecap="round"/>',
  cruise: '<circle cx="50" cy="50" r="33" fill="none" stroke="#fff" stroke-width="24"/><g stroke="var(--act)" stroke-width="24"><path d="M50 5v24M50 71v24M5 50h24M71 50h24" fill="none"/></g><circle cx="50" cy="50" r="24" fill="var(--pocket)"/>',
  cele: '<g fill="var(--act)"><ellipse cx="50" cy="66" rx="30" ry="25"/><ellipse cx="16" cy="38" rx="10" ry="13"/><ellipse cx="37" cy="20" rx="10.5" ry="14"/><ellipse cx="63" cy="20" rx="10.5" ry="14"/><ellipse cx="84" cy="38" rx="10" ry="13"/></g>',
};
const INKY = { pocket: 'var(--act-ink)', cafecito: '#5a2d1c', cruise: '#fff', cele: 'var(--act-ink)' }, AT = { pocket: 58, cafecito: 60, cruise: 57, cele: 74 }, AX = { cafecito: 44 };
const back = (theme, sign) => `<span class="bk" aria-label="Face-down card" role="img"><svg viewBox="0 0 100 100" aria-hidden="true">${MOTIF[theme] || MOTIF.pocket}<text x="${AX[theme] || 50}" y="${AT[theme] || 53}" text-anchor="middle" fill="${INKY[theme] || INKY.pocket}" font-size="${sign.length > 2 ? 21 : 27}">${esc(sign)}</text></svg></span>`;

/* ---------- chips ---------- */
const DENOM = [[5000, '#8b5cf0'], [1000, '#ffc23c'], [500, '#ff7fb0'], [100, '#23213d'], [25, '#26b48a'], [5, '#ff5e4d'], [1, '#e9edf7']];
const tone = n => (DENOM.find(d => n >= d[0]) || DENOM[6])[1];
function chip(color, cls = '') {
  const l = color === '#e9edf7' || color === '#ffc23c' ? '#3a4a8c' : '#fff';
  return `<svg class="chip ${cls}" viewBox="0 0 40 42" aria-hidden="true"><rect x="2" y="7" width="36" height="34" rx="11" fill="${dark(color, .42)}"/><rect x="2" y="2" width="36" height="34" rx="11" fill="${color}"/><path d="M16 2h8v7h-8ZM16 29h8v7h-8ZM2 15h7v8H2ZM31 15h7v8h-7Z" fill="${l}" opacity=".95"/><rect x="11" y="11" width="18" height="16" rx="6" fill="${pale(color, .24)}"/></svg>`;
}
/* a side-on stack, up to six chips, biggest at the bottom */
function pile(n) {
  const list = []; let left = n; for (const [v, c] of DENOM) while (left >= v && list.length < 6) { list.push(c); left -= v; }
  const H = 4 + list.length * 6.5;
  return `<svg class="pile" viewBox="0 ${46 - H} 34 ${H}" aria-hidden="true">${list.map((c, i) => { const y = 38 - i * 6.5, x = [0, 1.4, -1, .8, -1.4, .4][i], l = c === '#e9edf7' || c === '#ffc23c' ? '#3a4a8c' : '#fff'; return `<g transform="translate(${x} 0)"><rect x="3" y="${y}" width="28" height="7.5" rx="3" fill="${INK}" opacity=".35"/><rect x="3" y="${y - 1.2}" width="28" height="7" rx="3" fill="${c}"/><path d="M8 ${y - 1.2}h4v7H8ZM15 ${y - 1.2}h4v7h-4ZM22 ${y - 1.2}h4v7h-4Z" fill="${l}" opacity=".92"/></g>`; }).join('')}</svg>`;
}

/* ---------- things to throw across the table ---------- */
const THROW = {
  heart: { n: 'Heart', mood: 'love', svg: `<path d="${SUIT[1]}" fill="#ff4f7b"/><path d="M22 24c4-6 11-6 14-3" stroke="#fff" stroke-width="6" stroke-linecap="round" fill="none" opacity=".7"/>` },
  tomato: { n: 'Tomato', mood: 'wow', svg: '<ellipse cx="50" cy="58" rx="40" ry="34" fill="#ef3e36"/><path d="M50 30C40 16 30 22 24 26c10 0 12 6 14 10 4-4 8-5 12-5s8 1 12 5c2-4 4-10 14-10-6-4-16-10-26 4Z" fill="#3b9a4b"/><path d="M47 28c0-8 2-14 8-18" stroke="#3b9a4b" stroke-width="6" stroke-linecap="round" fill="none"/><path d="M22 52c2-8 8-12 14-13" stroke="#fff" stroke-width="5" stroke-linecap="round" fill="none" opacity=".55"/>', splat: '#ef3e36' },
  fish: { n: 'Fish', mood: 'cry', svg: `<path d="M68 50 96 26c-4 16-4 32 0 48Z" fill="#ff9a3d"/><ellipse cx="44" cy="50" rx="38" ry="25" fill="#ffb14e"/><path d="M40 26c8-10 20-10 26-6-6 4-8 8-8 12Z" fill="#ff9a3d"/><path d="M48 32c6 10 6 26 0 36M58 34c5 9 5 23 0 32" stroke="#ff9a3d" stroke-width="4" fill="none"/><circle cx="24" cy="45" r="7" fill="#fff"/><circle cx="23" cy="45" r="4" fill="${INK}"/><path d="M8 57q7 5 12 0" stroke="${INK}" stroke-width="3" stroke-linecap="round" fill="none"/>` },
  chicken: { n: 'Chicken', mood: 'angry', svg: `<path d="M20 58c0-14 10-14 14-28 3-12 22-12 24 2 2 16 32 6 32 26 0 22-18 34-38 34S20 78 20 58Z" fill="#fff"/><path d="M36 20c-4-8 2-14 7-9 1-8 11-7 10 1 6-3 10 4 5 10Z" fill="#ef3e36"/><path d="M34 34 18 40l16 7Z" fill="#ff9a2b"/><path d="M36 47c-6 2-6 10 0 11 4-2 4-8 0-11Z" fill="#ef3e36"/><circle cx="43" cy="33" r="3.6" fill="${INK}"/><path d="M54 62c10 8 22 4 26-6" stroke="#d9d5e6" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M46 91v8M62 91v8" stroke="#ff9a2b" stroke-width="5" stroke-linecap="round"/>` },
};
const toss = (k, cls = '') => `<svg class="th ${cls}" viewBox="0 0 100 100" aria-hidden="true">${(THROW[k] || THROW.heart).svg}</svg>`;
const splat = c => `<svg class="th" viewBox="0 0 100 100" aria-hidden="true"><path d="M50 14c8 0 6 14 14 16s16-10 20-2-10 12-8 20 18 6 16 14-16 2-20 8 4 18-4 20-10-10-18-10-10 14-18 10 0-14-6-20S8 72 8 62s16-4 18-12-12-12-8-20 14 4 20 0 4-16 12-16Z" fill="${c}"/></svg>`;

/* ---------- themes ---------- */
const THEMES = { pocket: { n: 'Meadow' }, cafecito: { n: 'Cafecito' }, cruise: { n: 'Cruise' }, cele: { n: 'Cele' } };

/* ---------- small line icons ---------- */
const ICON = {
  back: 'M15 5 8 12l7 7', users: 'M9 11a3.2 3.2 0 1 0 0-6.4A3.2 3.2 0 0 0 9 11M3 19.5c0-3.4 2.6-5.5 6-5.5s6 2.1 6 5.5M16 5a3 3 0 0 1 0 6M17.5 14.3c2.2.7 3.5 2.5 3.5 5.2', star: 'M12 4l2.4 5 5.6.7-4.1 3.8 1.1 5.5L12 16.3 7 19l1.1-5.5L4 9.7l5.6-.7Z', tune: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 4.5v5M9 14.5v5', plus: 'M12 5v14M5 12h14', minus: 'M5 12h14', x: 'M6 6l12 12M18 6 6 18', bank: 'M4 9.5 12 4l8 5.5M5 20h14M7 10v7M12 10v7M17 10v7',
  swap: 'M7 4 3.5 7.5 7 11M3.5 7.5H20M17 13l3.5 3.5L17 20M20.5 16.5H4', share: 'M12 15V4M8 7.5 12 3.5l4 4M5 12v7h14v-7', eye: 'M2.5 12C6 6.5 18 6.5 21.5 12 18 17.5 6 17.5 2.5 12ZM12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5Z', edit: 'M4 20l1-4L16 5l3 3L8 19ZM14 7l3 3', check: 'M5 12.5l4.5 4.5L19 7.5', list: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01', smile: 'M4 5h16v14H4ZM9 10v1.5M15 10v1.5M8.5 14.5q3.5 3 7 0', menu: 'M4 7h16M4 12h16M4 17h16', leave: 'M10 5H5v14h5M14 8l4 4-4 4M18 12H9', chips: 'M4 4h11v11H4ZM9.5 7v5M7 9.5h5M19 11v9H8', sun: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM12 3v1.5M12 19.5V21M3 12h1.5M19.5 12H21M5.6 5.6l1 1M17.4 17.4l1 1M18.4 5.6l-1 1M6.6 17.4l-1 1', sound: 'M5 9.5v5h3.5L13 18V6L8.5 9.5ZM16 9q2 3 0 6', cards: 'M4 7h9v13H4ZM10 4h9.5v13H16', trash: 'M5 7h14M9 7V4.5h6V7M7 7l1 13h8l1-13',
};
const icon = k => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="${ICON[k]}" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

root.Art = { esc, suit, face, front, back, chip, pile, tone, toss, splat, icon, THROW, EMOTES, THEMES, SKIN, HAIR, TOPS, STYLES, EXTRAS, COATS, KINDS, SUIT, INK };
})(typeof self !== 'undefined' ? self : this);
