/* Pocket Pair: the painted world. Every picture is laid down with a flat, square brush on a canvas,
   a few thousand strokes at a time, then left alone. Clouds, grass, gulls and fireflies sit on top and move.
   paint(theme, w, h, o) returns a canvas; life(theme) returns the moving pieces. */
(function (root) {
'use strict';
const hex = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
const mix = (a, b, t) => { const x = hex(a), y = hex(b); return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
const many = (list, t) => { const k = Math.max(0, Math.min(.9999, t)) * (list.length - 1), i = Math.floor(k); return mix(list[i], list[i + 1], k - i); };
function dice(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

class Brush {
  constructor(w, h, seed, scale) { const k = scale || Math.min(2, root.devicePixelRatio || 1); this.c = document.createElement('canvas'); this.c.width = Math.max(1, Math.round(w * k)); this.c.height = Math.max(1, Math.round(h * k)); this.x = this.c.getContext('2d'); this.x.scale(k, k); this.w = w; this.h = h; this.r = dice(seed); }
  n(a, b) { return a + this.r() * (b - a); }
  one(l) { return l[Math.floor(this.r() * l.length)]; }
  /* one touch of the square brush */
  dab(x, y, w, h, rot, col, a = 1, round = .28) { const g = this.x; g.save(); g.translate(x, y); g.rotate(rot); g.globalAlpha = a; g.fillStyle = col; g.beginPath(); g.roundRect(-w / 2, -h / 2, w, h, Math.min(w, h) * round); g.fill(); g.restore(); }
  sky(cols, to) { const g = this.x, l = g.createLinearGradient(0, 0, 0, to); cols.forEach((c, i) => l.addColorStop(i / (cols.length - 1), c)); g.fillStyle = l; g.fillRect(0, 0, this.w, to + 2); const u = Math.max(this.w, 300); for (let i = 0; i < 420; i++) { const y = this.n(-10, to), c = many(cols, y / to + this.n(-.07, .07)); this.dab(this.n(-20, this.w + 20), y, this.n(.08, .3) * u, this.n(5, 17), this.n(-.05, .05), c, this.n(.12, .4)); } }
  /* a heap of soft blocks, lit from the upper left */
  cloud(cx, base, W, H, p) {
    const bits = [], n = Math.round(26 + W / 9);
    for (let i = 0; i < n; i++) { const u = this.n(-1, 1), top = Math.pow(Math.max(0, 1 - u * u), .62) * (.62 + .38 * Math.sin(u * 7 + cx) ** 2), v = this.r() * top, s = H * this.n(.2, .4) * (1 - .32 * Math.abs(u)); bits.push({ x: cx + u * W / 2, y: base - v * H * .86 - s * .3, s, v: v, u, r: this.n(-.28, .28) }); }
    bits.sort((a, b) => b.v - a.v);
    bits.forEach(b => this.dab(b.x + b.s * .1, b.y + b.s * .16, b.s * 1.16, b.s, b.r, p[2], 1, .42));
    bits.forEach(b => this.dab(b.x, b.y, b.s * 1.04, b.s * .88, b.r, mix(p[1], p[2], Math.max(0, .55 - b.v) + this.n(0, .18)), .95, .42));
    bits.forEach(b => { if (b.v > .16 || this.r() < .3) this.dab(b.x - b.s * .13, b.y - b.s * .17, b.s * .74, b.s * .56, b.r, mix(p[0], p[1], this.n(0, .3)), .95, .44); });
    for (let i = 0; i < n; i++) { const b = this.one(bits); this.dab(b.x + this.n(-.6, .6) * b.s, b.y + this.n(-.6, .1) * b.s, b.s * this.n(.14, .32), b.s * this.n(.1, .22), b.r, b.v > .3 ? p[0] : p[1], .85, .44); }
    for (let i = 0; i < 9; i++) this.dab(cx + this.n(-.52, .52) * W, base + this.n(-.02, .06) * H, W * this.n(.12, .3), H * this.n(.05, .1), 0, p[2], .55, .5);
  }
  /* rolling ground: y = f(x) and below, built from short strokes */
  hill(f, to, cols, o = {}) {
    const g = this.x; g.fillStyle = cols[1]; g.beginPath(); g.moveTo(0, to); for (let x = 0; x <= this.w + 6; x += 6) g.lineTo(x, f(x)); g.lineTo(this.w, to); g.closePath(); g.fill();
    g.save(); g.clip(); const n = o.n || Math.round(this.w * 2.2), t0 = o.h || 90;
    for (let i = 0; i < n; i++) { const x = this.n(-10, this.w + 10), d = this.r() ** 1.5, y = f(x) + d * Math.min(t0, to - f(x)) + 2, s = (o.s || 1) * (5 + d * 13); this.dab(x, y, s * this.n(.8, 2.1), s * this.n(.4, .8), this.n(-.35, .1), many(cols, .1 + d * .75 + this.n(-.2, .2)), this.n(.45, .9)); } g.restore();
  }
  tuft(x, y, s, cols) { for (let i = 0; i < 7; i++) { const a = this.n(-.65, .65), l = s * this.n(.6, 1.15); this.dab(x + Math.sin(a) * l * .5 + this.n(-.2, .2) * s, y - Math.cos(a) * l * .5, s * .15, l, a, this.one(cols), .95, .5); } }
  tree(x, y, s, p) {
    const g = this.x; this.dab(x, y - s * .28, s * .15, s * .7, .03, p.bark || '#7a5236', 1, .2); this.dab(x - s * .035, y - s * .28, s * .05, s * .62, .03, mix(p.bark || '#7a5236', '#ffffff', .22), .8, .3);
    const b = []; for (let i = 0; i < 46; i++) { const a = this.n(0, 6.283), d = Math.sqrt(this.r()); b.push({ x: x + Math.cos(a) * d * s * .46, y: y - s * .86 + Math.sin(a) * d * s * .4, s: s * this.n(.16, .32), r: this.n(-.4, .4), k: Math.sin(a) * d * .5 + Math.cos(a) * d * .28 }); }
    b.sort((m, n2) => n2.k - m.k); b.forEach(q => this.dab(q.x + s * .02, q.y + s * .035, q.s * 1.15, q.s, q.r, p.leaf[0], 1, .34)); b.forEach(q => this.dab(q.x, q.y, q.s, q.s * .84, q.r, many(p.leaf, .62 - q.k * .8 + this.n(-.12, .12)), .95, .34));
    for (let i = 0; i < 60; i++) { const q = this.one(b); if (q.k < .16) this.dab(q.x + this.n(-.5, .3) * q.s, q.y - this.n(0, .5) * q.s, q.s * .3, q.s * .2, q.r, p.leaf[p.leaf.length - 1], this.n(.5, .95), .4); } g.globalAlpha = 1;
  }
  house(x, y, w, h, wall, roof, lit) {
    const sh = mix(wall, '#3a2a55', .26); this.dab(x, y - h / 2, w, h, 0, wall, 1, .06); this.dab(x + w * .37, y - h / 2, w * .26, h, 0, sh, 1, .06); for (let i = 0; i < 9; i++) this.dab(x + this.n(-.45, .2) * w, y - this.n(.1, .95) * h, w * this.n(.1, .3), h * .05, 0, mix(wall, '#ffffff', this.n(.05, .3)), .5);
    this.dab(x, y - h - w * .1, w * 1.16, w * .24, 0, roof, 1, .16); this.dab(x - w * .1, y - h - w * .16, w * .84, w * .1, 0, mix(roof, '#ffffff', .3), .9, .3);
    const n = w > 34 ? 2 : 1; for (let i = 0; i < n; i++) this.dab(x + (n > 1 ? (i - .72) * w * .38 : -w * .1), y - h * .56, w * .17, w * .22, 0, lit || mix(wall, '#23314f', .75), 1, .14);
  }
}

/* ---------- the four places ---------- */
const WORLD = {
  pocket: {
    n: 'Meadow', sky: ['#3f9be0', '#74bdf0', '#b4e0f5', '#e8f6ec'], cloud: ['#ffffff', '#f3f7fb', '#b9cfe6'], leaf: ['#2f6b3a', '#4c9446', '#79b84e', '#b5da62'],
    far(b, H) { const w = b.w; b.cloud(w * .84, H * .8, w * .62 + 60, H * .52, this.cloud); b.cloud(w * .06, H * .86, w * .5 + 40, H * .34, this.cloud);
      b.hill(x => H * .8 + Math.sin(x / w * 5 + 1) * H * .045, H + 30, ['#a5cfe0', '#8fbfcb', '#7fb3b4'], { n: 420, h: 60 }); b.hill(x => H * .87 + Math.sin(x / w * 4 + 3.4) * H * .05, H + 60, ['#a9d68c', '#84bf72', '#63a761'], { n: 700, h: 70 }); },
    near(b, H, o) { const w = b.w, f = x => H * .98 + Math.sin(x / w * 3.2 + .4) * H * .035, u = Math.min(1.5, Math.max(.8, H / 260)); b.tree(w * (o.wide ? .93 : .9), f(w * .9) + 8, 150 * u, this); b.tree(w * .04, f(w * .04) + 12, 104 * u, this);
      b.hill(f, b.h, ['#d6ec7c', '#a8d25c', '#7fb94b', '#5a9a43', '#478a40'], { h: o.deep || 170, n: w * 3.4 }); for (let i = 0; i < w / 7; i++) { const x = b.n(0, w); b.tuft(x, f(x) + b.n(2, 26), b.n(9, 18), ['#5a9a43', '#8cc552', '#c2e06b']); }
      for (let i = 0; i < w / 10; i++) { const x = b.n(0, w), y = f(x) + b.r() ** 1.3 * (o.deep || 150) + 8, s = 3 + (y - f(x)) / 40, c = b.one(['#ffffff', '#fff3a8', '#ffb3c6', '#ffffff', '#ffd84d']); for (let k = 0; k < 4; k++) b.dab(x + Math.cos(k * 1.57) * s * .8, y + Math.sin(k * 1.57) * s * .8, s, s, .78, c, .97, .4); b.dab(x, y, s * .8, s * .8, 0, '#f2a93b', 1, .4); } },
  },
  cafecito: {
    n: 'Cafecito', sky: ['#5f79c8', '#a58fd0', '#f0a3a8', '#ffc78c', '#ffe7ad'], cloud: ['#fff0c9', '#ffc3a6', '#c08bbb'], leaf: ['#2f5a4c', '#4c8a58', '#86b25c', '#e3c765'],
    far(b, H) { const w = b.w; b.dab(w * .3, H * .74, H * .2, H * .2, 0, '#fff6d0', .95, .5); b.dab(w * .3, H * .74, H * .34, H * .34, 0, '#fff0b8', .3, .5); b.cloud(w * .78, H * .56, w * .7 + 40, H * .3, this.cloud); b.cloud(w * .1, H * .4, w * .46 + 30, H * .18, this.cloud);
      const g = b.x; g.globalAlpha = 1; g.fillStyle = '#e08f9a'; g.fillRect(0, H * .8, w, H); for (let i = 0; i < 260; i++) { const y = H * .8 + b.r() ** 1.4 * H * .2; b.dab(b.n(0, w), y, b.n(14, 60), b.n(2, 5), 0, b.one(['#f7b89a', '#ffd9a0', '#b987b8', '#8f86c4', '#ffe9b0']), b.n(.4, .8)); } for (let i = 0; i < 40; i++) b.dab(w * .3 + b.n(-1, 1) * 30, H * .81 + b.r() * H * .16, b.n(10, 40), 3, 0, '#fff4c4', .8); },
    near(b, H, o) { const w = b.w, u = Math.min(1.35, Math.max(.75, H / 260)), f = x => H * .98 + Math.sin(x / w * 3 + 2) * H * .02;
      [[-.02, 70, 84, '#ffd7b0', '#c65b4a'], [.1, 54, 58, '#f7a98b', '#8c4a63'], [.2, 46, 40, '#ffe9c4', '#d9774f'], [.98, 74, 96, '#f3b0a0', '#7d4a72'], [.87, 52, 62, '#fff0cf', '#c65b4a']].forEach(([x, W, h, a, r]) => b.house(w * x, f(w * x) + 8, W * u, h * u, a, r, '#ffe27a')); b.tree(w * .74, f(w * .74) + 8, 74 * u, this);
      b.hill(f, b.h, ['#e8c27a', '#cfa06a', '#a87b62', '#8a6560'], { h: o.deep || 150, n: w * 2.4 }); for (let i = 0; i < w / 5; i++) { const y = f(0) + 14 + b.r() * (o.deep || 120); b.dab(b.n(0, w), y, b.n(14, 34), b.n(7, 13), 0, b.one(['#ddb07c', '#c4946c', '#b98a70', '#ecc78e']), .8, .3); } },
  },
  cruise: {
    n: 'Cruise', sky: ['#2f86d8', '#5fb4ee', '#a6dcf4', '#e6f7f5'], cloud: ['#ffffff', '#eef6fb', '#a9c9e4'], leaf: ['#2d6e4a', '#4f9c54', '#86c25d', '#c6e27a'],
    far(b, H) { const w = b.w; b.cloud(w * .24, H * .74, w * .74 + 70, H * .6, this.cloud); b.cloud(w * .92, H * .75, w * .42 + 30, H * .3, this.cloud); const g = b.x; g.globalAlpha = 1; const l = g.createLinearGradient(0, H * .74, 0, H * 1.02); l.addColorStop(0, '#4fb0d4'); l.addColorStop(.4, '#2e93c4'); l.addColorStop(1, '#1f73ac'); g.fillStyle = l; g.fillRect(0, H * .74, w, b.h);
      b.dab(w * .8, H * .745, w * .2 + 34, H * .035, 0, '#eadb9f', 1, .5); [[.76, 34], [.82, 44], [.87, 30]].forEach(([x, s]) => { b.dab(w * x, H * .72, 4, s, .08, '#8a6748', 1); for (let k = 0; k < 7; k++) b.dab(w * x + Math.cos(k * .9 + 2.7) * s * .3, H * .72 - s * .5 + Math.sin(k * .9 + 2.7) * s * .13, s * .42, s * .13, k * .9 + 2.7, b.one(this.leaf), 1, .4); });
      for (let i = 0; i < 520; i++) { const d = b.r(), y = H * .75 + d * (b.h - H * .75) * .9; b.dab(b.n(0, w), y, b.n(10, 26) * (1 + d * 2), b.n(1.6, 3.4) * (1 + d), b.n(-.03, .03), b.one(['#7fd0e6', '#bfeaf0', '#1c6aa6', '#ffffff', '#3aa3cf', '#155d99']), b.n(.35, .8)); } },
    near(b, H, o) { const w = b.w, y = H * .9, g = b.x; if (b.h > y + 96) { g.globalAlpha = 1; g.fillStyle = '#d9a874'; g.fillRect(0, y + 88, w, b.h); for (let i = 0; i < w * 1.6; i++) b.dab(b.n(0, w), y + 92 + b.r() * (b.h - y - 92), b.n(30, 110), b.n(3, 8), 0, b.one(['#c8935f', '#e8bd8b', '#dca973', '#b98252']), b.n(.25, .6), .3); for (let k = 0; k < 12; k++) b.dab(w / 2, y + 96 + k * (14 + k * 4), w + 20, 2.4, 0, '#8f5f3c', .55); b.dab(w / 2, y + 90, w + 20, 6, 0, '#f3d3a6', 1); } for (let x = 16; x < w + 30; x += 62) { b.dab(x + 3, y + 40, 12, 110, 0, '#9fb9d3', 1, .2); b.dab(x, y + 40, 11, 110, 0, '#ffffff', 1, .2); } [[0, 13], [30, 7], [54, 7]].forEach(([d, t]) => { b.dab(w / 2, y - 12 + d + t * .4, w + 40, t, 0, '#9fb9d3', 1, .2); b.dab(w / 2, y - 12 + d, w + 40, t, 0, '#ffffff', 1, .2); }); },
  },
  cele: {
    n: 'Cele', sky: ['#1b2458', '#2f3a84', '#5a59a8', '#9a83bf', '#e3b0b8'], cloud: ['#c9bfe6', '#8f8ac8', '#5a5a9c'], leaf: ['#1e3352', '#2f4c66', '#4a6f7c', '#7fa08a'],
    far(b, H) { const w = b.w; for (let i = 0; i < 150; i++) { const y = b.r() ** 1.4 * H * .7, s = b.n(1.2, 3.2); b.dab(b.n(0, w), y, s, s, .78, b.one(['#ffffff', '#fff3c4', '#cfd8ff']), b.n(.5, 1), .2); } const mx = w * .76, my = H * .27, m = Math.min(H * .13, 58); [3.4, 2.6, 1.9].forEach((k, i) => b.dab(mx, my, m * k, m * k, .1, '#fff0c0', .08 + i * .05, .5)); b.dab(mx, my, m * 1.5, m * 1.5, .12, '#fff3cf', 1, .46); [[-.2, -.1, .3], [.24, .2, .22], [.1, -.3, .16]].forEach(([x, y, s]) => b.dab(mx + x * m, my + y * m, m * s, m * s, .1, '#eed9a6', .9, .46));
      b.cloud(w * .16, H * .72, w * .6 + 30, H * .26, this.cloud); b.cloud(w * .96, H * .8, w * .56, H * .24, this.cloud); b.hill(x => H * .88 + Math.sin(x / w * 5 + 2) * H * .04, H + 60, ['#5b5a98', '#47488a', '#3a3c78'], { n: 420, h: 60 }); },
    near(b, H, o) { const w = b.w, u = Math.min(1.35, Math.max(.75, H / 260)); [[.05, 80, 78, '#6f63a3', '#3a3470'], [.2, 58, 44, '#8a73ac', '#4b3f80'], [.92, 84, 88, '#7567a6', '#3a3470'], [.76, 56, 50, '#94799f', '#54447f'], [.5, 60, 30, '#7a6cab', '#453b7c']].forEach(([x, W, h, a, r]) => b.house(w * x, H + 10, W * u, h * u, a, r, '#ffd873')); b.tree(w * .62, H + 10, 66 * u, this);
      b.hill(x => H * 1.0 + Math.sin(x / w * 3) * 4, b.h, ['#6f77a8', '#4d5590', '#3b4380', '#30366e'], { h: o.deep || 150, n: w * 2.4 }); for (let i = 0; i < w / 9; i++) { const x = b.n(0, w); b.tuft(x, H + b.n(8, 30), b.n(8, 15), ['#4d5590', '#6d7bae', '#39417c']); } },
  },
};
/* table tops: colour of the boards, the gaps, the light, and the words written on them */
const TOP = { pocket: ['#dca567', '#b0733c', '#f0c78f'], cafecito: ['#58ada0', '#357f78', '#8fd0c0'], cruise: ['#3f79b8', '#2a5b97', '#74a8da'], cele: ['#6a5798', '#463a74', '#9884c4'] };

/* scene: the sky and land, with the ground line at o.line (0-1 of the height) */
function paint(theme, w, h, o = {}) {
  const T = WORLD[theme] || WORLD.pocket, b = new Brush(w, h, 11, o.scale), H = h * (o.line || .7);
  if (o.part === 'near') { T.near(b, H, o); return b.c; }
  b.sky(T.sky, H * 1.04); if (H * 1.04 < h) { b.x.globalAlpha = 1; b.x.fillStyle = T.sky[T.sky.length - 1]; b.x.fillRect(0, H * 1.03, w, h); } T.far(b, H); if (o.part !== 'far') T.near(b, H, o); return b.c;
}
/* one cloud on its own, for drifting */
function puff(theme, w, h, seed) { const T = WORLD[theme] || WORLD.pocket, b = new Brush(w, h, seed); b.cloud(w / 2, h * .84, w * .74, h * .74, T.cloud); return b.c; }
/* the table: boards running away from you. o.flat draws it from above. */
function table(theme, w, h, o = {}) {
  const [c, dark, light] = TOP[theme] || TOP.pocket, b = new Brush(w, h, 5, o.scale), g = b.x, inset = o.flat ? 0 : Math.min(46, w * .07), lip = o.flat ? 0 : 13, top = o.flat ? 0 : 3;
  const L = (x, y) => { const t = (y - top) / (h - top); return x * w * (1 + .32 * t) - w * .16 * t + (o.flat ? 0 : (inset - x * 2 * inset) * (1 - t)); };
  g.beginPath(); g.moveTo(L(0, top), top); g.lineTo(L(1, top), top); g.lineTo(L(1, h), h); g.lineTo(L(0, h), h); g.closePath(); g.fillStyle = c; g.fill(); g.save(); g.clip();
  const n = Math.max(5, Math.round(w / 92)), tint = Array.from({ length: n }, () => b.n(-.16, .16));
  for (let i = 0; i < n; i++) { g.globalAlpha = 1; g.fillStyle = tint[i] > 0 ? mix(c, light, tint[i] * 1.6) : mix(c, dark, -tint[i] * 1.6); g.beginPath(); g.moveTo(L(i / n, 0), 0); g.lineTo(L((i + 1) / n, 0), 0); g.lineTo(L((i + 1) / n, h), h); g.lineTo(L(i / n, h), h); g.fill(); }
  for (let i = 0; i < w * 1.5; i++) { const u = b.r(), y = b.n(0, h), x = L(u, y), a = Math.atan2(L(u, y + 40) - x, 40), t = b.r(); b.dab(x, y, b.n(2, 9), b.n(26, 110), -a, t < .5 ? mix(c, light, b.n(.1, .55)) : mix(c, dark, b.n(.08, .4)), b.n(.1, .34), .4); }
  for (let i = 0; i <= n; i++) { g.globalAlpha = .75; g.strokeStyle = dark; g.lineWidth = 2.4; g.beginPath(); g.moveTo(L(i / n, 0), 0); g.lineTo(L(i / n, h), h); g.stroke(); g.globalAlpha = .4; g.strokeStyle = light; g.lineWidth = 1.6; g.beginPath(); g.moveTo(L(i / n, 0) + 2.4, 0); g.lineTo(L(i / n, h) + 2.4, h); g.stroke(); }
  g.restore(); if (lip) { b.dab(w / 2, top + 2, w - inset * 2 + 12, lip * .55, 0, light, 1, .3); b.dab(w / 2, top + 8, w - inset * 2 + 8, 5, 0, dark, .35, .3); } return b.c;
}

/* ---------- moving pieces ---------- */
const gull = '<svg viewBox="0 0 60 26"><path d="M2 12C10 2 22 4 30 14 38 4 50 2 58 12 48 9 38 12 30 21 22 12 12 9 2 12Z" fill="#fff" stroke="#8fb0cf" stroke-width="1.5"/></svg>';
const roofcat = '<svg viewBox="0 0 90 74"><g class="rtail"><path d="M66 62C84 60 88 44 80 34" fill="none" stroke="#1c1a30" stroke-width="9" stroke-linecap="round"/></g><rect x="26" y="34" width="44" height="34" rx="11" fill="#1c1a30"/><rect x="12" y="14" width="38" height="32" rx="9" fill="#1c1a30"/><path d="M13 20V4l12 10ZM49 20V4L37 14Z" fill="#1c1a30"/><rect x="20" y="26" width="6" height="8" rx="3" fill="#ffd84d"/><rect x="35" y="26" width="6" height="8" rx="3" fill="#ffd84d"/></svg>';
const cart = '<svg viewBox="0 0 150 130"><rect x="22" y="62" width="106" height="44" rx="6" fill="#8b4a34"/><rect x="104" y="62" width="24" height="44" rx="6" fill="#6b3528"/><rect x="28" y="30" width="6" height="36" fill="#5a3226"/><rect x="116" y="30" width="6" height="36" fill="#5a3226"/><g><path d="M12 32 24 8H126L138 32Z" fill="#fff4dc"/><path d="M12 32 24 8H41L33 32ZM54 32 58 8H75V32ZM96 32 92 8H109L117 32Z" fill="#e2584a"/><path d="M12 32h21v8a10 8 0 0 1-21 0ZM54 32h21v8a10 8 0 0 1-21 0ZM96 32h21v8a10 8 0 0 1-21 0Z" fill="#e2584a"/><path d="M33 32h21v8a10 8 0 0 1-21 0ZM75 32h21v8a10 8 0 0 1-21 0ZM117 32h21v8a10 8 0 0 1-21 0Z" fill="#fff4dc"/></g><rect x="70" y="44" width="26" height="19" rx="4" fill="#c9d3dc"/><rect x="74" y="49" width="8" height="5" fill="#5b6b7c"/><rect x="42" y="52" width="13" height="11" rx="3" fill="#fff"/><g class="steam"><path d="M46 48c-5-6 4-8 0-14" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round"/></g><rect x="34" y="72" width="50" height="22" rx="4" fill="#ffd891"/><path d="M50 77h13v5a6 6 0 0 1-13 0ZM63 78c5 0 5 6 0 6" fill="none" stroke="#8b4a34" stroke-width="3"/><circle cx="46" cy="110" r="13" fill="#4a2a22"/><circle cx="46" cy="110" r="5" fill="#ffd891"/><circle cx="106" cy="110" r="13" fill="#4a2a22"/><circle cx="106" cy="110" r="5" fill="#ffd891"/></svg>';
const bits = (n, cls, f = () => '') => Array.from({ length: n }, (_, i) => { const r = dice(i * 77 + 5), q = k => r() * k; return `<i class="${cls}" style="left:${(q(100)).toFixed(1)}%;top:${(q(100)).toFixed(1)}%;animation-delay:-${(q(14)).toFixed(1)}s;animation-duration:${(8 + q(9)).toFixed(1)}s;--k:${(.6 + q(.8)).toFixed(2)};${f(i)}"></i>`; }).join('');
const LIFE = {
  pocket: () => bits(9, 'petal'),
  cafecito: () => `<div class="lights">${Array.from({ length: 11 }, (_, i) => `<i style="left:${4 + i * 9.2}%;top:${(Math.sin(i / 10 * Math.PI) * 26).toFixed(1)}px;animation-delay:-${(i * .37 % 2).toFixed(2)}s"></i>`).join('')}<svg viewBox="0 0 100 10" preserveAspectRatio="none"><path d="M0 0Q50 18 100 0" fill="none" stroke="#5b3a4e" stroke-width="1.4" vector-effect="non-scaling-stroke"/></svg></div><div class="cart">${cart}</div>`,
  cruise: () => `<div class="gull g1">${gull}</div><div class="gull g2">${gull}</div><div class="gull g3">${gull}</div>`,
  cele: () => `<div class="roofcat">${roofcat}</div>` + bits(12, 'fly'),
};
const life = t => (LIFE[t] || LIFE.pocket)();
root.Scene = { paint, puff, table, life, WORLD, TOP, mix };
})(typeof self !== 'undefined' ? self : this);
