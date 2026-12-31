/* Pocket Pair: screens, animation and sound. Rules live in engine.js, accounts and syncing in club.js, pictures in art.js. */
(function () {
'use strict';
const E = window.Engine, A = window.Art, Club = window.Club, Scene = window.Scene, esc = A.esc;
const $ = id => document.getElementById(id), sleep = ms => new Promise(r => setTimeout(r, ms));
const n0 = n => Number(n || 0).toLocaleString('en-US');
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const MAIN = 'main', DUOS = [MAIN, 'main-2', 'main-3', 'main-4', 'main-5', 'main-6'], isDuo = t => DUOS.includes(t);
/* who is where: the tables you hold a seat at, the ones with someone waiting for a partner, and the first empty one */
function tables() {
  const at = t => club.table(t).seats, me = p => p && p.pid === club.me, other = t => at(t).find(p => p && !me(p));
  return { mine: DUOS.filter(t => at(t).some(me)).map(t => ({ t, o: other(t) })), waits: DUOS.filter(t => !at(t).some(me) && at(t).filter(Boolean).length === 1).map(t => ({ t, o: other(t) })), free: DUOS.find(t => !at(t).some(Boolean)) || '' };
}

/* ---------- small things this phone remembers ---------- */
const keep = {
  get(k, d) { try { const v = localStorage.getItem('pp-' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('pp-' + k, JSON.stringify(v)); } catch (e) { /* private browsing */ } },
};
const ui = { screen: 'door', sheet: null, raise: null, sound: keep.get('sound', true), four: keep.get('four', true), hide: keep.get('hide', false), bring: keep.get('bring', 1000), bank: 500, from: '', to: '', plo: 3, tab: 'give', draft: null, edit: null, across: '', tray: -1, coach: keep.get('coach', false), clevel: keep.get('clevel', 2), cscore: keep.get('cscore', true), pick: null, offer: '', tricks: false };
let invite = '', club = null, room = null, shared = false, owner = null;
const past = [];

/* put new HTML in place only when it is different, so nothing flickers or loses its animation */
function put(el, html) { if (el && el._h !== html) { el._h = html; el.innerHTML = html; return true; } return false; }
let toastT; function toast(m) { const t = $('toast'); t.textContent = m; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 2600); }
const WHY = { unavailable: 'Weak connection. Try that again.', busy: 'The table is busy. Try again in a second.', invalid_argument: 'This phone can watch but not play yet. Set it to Editor in Share.', quota_exceeded: 'Saved data is full.', revoked: 'Lost the connection. Close and reopen the page.', not_granted: 'Lost the connection. Close and reopen the page.' };
const oops = e => toast((e && (WHY[e.code] || (['name', 'chips', 'full', 'seated'].includes(e.code) && e.message))) || 'That did not save. Try again.');

/* ---------- sound, made on the spot ---------- */
let ac = null;
function wake() { try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume().catch(() => {}); } catch (e) { ac = null; } }
function tone(f, at, len, vol, type = 'sine', to) { const t = ac.currentTime + at, o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + len); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0008, t + len); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + len + .02); }
function hiss(at, len, vol, f) { const n = Math.floor(ac.sampleRate * len), b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n); const s = ac.createBufferSource(), q = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = b; q.type = 'bandpass'; q.frequency.value = f; g.gain.value = vol; s.connect(q).connect(g).connect(ac.destination); s.start(ac.currentTime + at); }
const SND = {
  card: () => hiss(0, .07, .5, 2600), chip: () => { tone(2300, 0, .05, .09, 'triangle'); tone(3100, .045, .06, .07, 'triangle'); tone(2600, .09, .05, .05, 'triangle'); },
  whoosh: () => { hiss(0, .5, .35, 700); hiss(.12, .5, .25, 1500); }, boing: () => tone(240, 0, .2, .14, 'triangle', 520), pop: () => tone(520, 0, .08, .1, 'triangle', 880), slide: () => hiss(0, .5, .22, 1900), thump: () => { tone(120, 0, .16, .32, 'sine', 55); hiss(0, .06, .3, 400); },
  knock: () => { tone(190, 0, .07, .3); tone(170, .1, .07, .24); }, turn: () => { tone(660, 0, .1, .1); tone(990, .09, .16, .1); }, win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, i * .09, .24, .12, 'triangle')),
  lose: () => { tone(330, 0, .2, .09, 'triangle'); tone(262, .16, .3, .09, 'triangle'); }, allin: () => { tone(110, 0, .5, .3, 'sawtooth', 330); hiss(.1, .4, .2, 900); }, splat: () => { hiss(0, .16, .7, 500); tone(150, 0, .14, .25, 'sine', 60); }, tick: () => tone(880, 0, .05, .06),
};
function snd(k) { if (!ui.sound || !ac || ac.state !== 'running' || document.hidden) return; try { SND[k](); } catch (e) { /* sound is extra */ } }

/* ---------- who is who ---------- */
const player = pid => (club && club.players[pid]) || { name: 'Player', av: { k: 'bear' } };
const tid = () => club && club.at;
const facing = () => !!club && club.at === club.face;
const mySeat = s => s.seats.findIndex(p => p && p.pid === club.me);
/* seats[0] is drawn near, seats[1] far */
function places(s) { if (facing()) { const i = mySeat(s); const me = i < 0 ? 0 : i; return [me, 1 - me]; } const i = mySeat(s); return i < 0 ? [0, 1] : [i, 1 - i]; }
const first = n => (Array.from(n)[0] || '').toUpperCase();
function duo() { const s = club && club.at ? club.table(club.at) : null; let a = s ? s.seats.filter(Boolean).map(p => p.pid) : []; if (a.length < 2 && club) a = club.list().slice(0, 2).map(p => p.id); return a.sort((x, y) => (player(x).born || 0) - (player(y).born || 0)); }
const mono = () => { const d = duo(); return d.length > 1 ? first(player(d[0]).name) + first(player(d[1]).name) : 'PP'; };
const signText = () => { if (club && club.config.sign) return club.config.sign; const d = duo(); return d.length > 1 ? player(d[0]).name + ' + ' + player(d[1]).name : 'Pocket Pair'; };
const skin = () => (club && A.THEMES[club.config.theme] ? club.config.theme : 'pocket');
const isBoss = () => !!club && (club.boss || !!club.config.open);
const back = () => A.back(skin(), mono());

/* ---------- cards on screen ---------- */
/* list: [{ c: card or null, up, hot, low, slot }]. Only changed cards are touched. */
function cards(box, list, anim) {
  while (box.children.length > list.length) box.lastChild.remove();
  let nth = 0;
  list.forEach((w, i) => {
    let el = box.children[i]; if (!el) { el = document.createElement('div'); el.className = 'card'; box.append(el); }
    const id = w.slot ? 'slot' : (w.c === null ? 'x' : w.c) + (w.c === null || w.both ? back() : '');
    if (el._id !== id) {
      const flip = anim === 'flip' && el._id !== undefined && el._id !== 'slot' && !el._up && w.up; el._id = id; el.classList.remove('squeeze', 'drop', 'thud');
      const fill = () => { el.innerHTML = w.slot ? '' : (w.c === null ? '' : A.front(w.c)) + (w.c === null || w.both ? back() : '') + (anim === 'squeeze' && !w.slot ? back().replace('class="bk"', 'class="bk cover"') : ''); };
      if (flip && !calm.matches && el.animate) { el.animate([{ transform: 'scaleX(1)' }, { transform: 'scaleX(0) translateY(-8%)' }], { duration: 130 }); setTimeout(() => { fill(); el.classList.toggle('up', !!w.up); el.animate([{ transform: 'scaleX(0) translateY(-8%)' }, { transform: 'scaleX(1)' }], { duration: 170, easing: 'cubic-bezier(.3,1.6,.5,1)' }); }, 120); }
      else fill();
      if (!w.slot && (anim === 'drop' || anim === 'squeeze' || anim === 'thud')) { void el.offsetWidth; el.classList.add(anim === 'thud' ? 'thud' : 'drop'); if (anim === 'squeeze') el.classList.add('squeeze'); el.style.animationDelay = nth++ * (anim === 'thud' ? 50 : 130) + 'ms'; }
      if (flip) { el._up = !!w.up; el.classList.remove('slot', 'hot', 'low'); return; }
    }
    el._up = !!w.up; el.classList.toggle('up', !!w.up); el.classList.toggle('slot', !!w.slot); el.classList.toggle('hot', !!w.hot); el.classList.toggle('low', !!w.low); el.classList.toggle('seen', !!w.seen);
  });
}
/* numbers that roll to their new value */
function num(el, v) {
  if (el._v === v) return; const from = el._v; el._v = v; const end = () => { if (el._v === v) el.textContent = n0(v); };
  if (from === undefined || from === null || v === null || calm.matches || document.hidden || Math.abs(v - from) < 2) { el.textContent = v === null ? '' : n0(v); return; }
  el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); const t0 = performance.now(), ms = 420;
  (function tick(t) { if (el._v !== v) return; const k = Math.min(1, Math.max(0, (t - t0) / ms)); el.textContent = n0(Math.round(from + (v - from) * (1 - (1 - k) ** 3))); if (k < 1) requestAnimationFrame(tick); })(t0); setTimeout(end, ms + 60);
}

/* ---------- things flying across the screen ---------- */
const mid = el => { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height }; };
const quiet = () => calm.matches || document.hidden;
function fly(html, from, to, o = {}) {
  if (quiet() || !from || !to) return;
  const d = document.createElement('div'), s = o.size || 30; d.innerHTML = html; d.style.width = s + 'px'; $('fly').append(d); const kid = d.firstElementChild; if (kid) { kid.style.width = '100%'; kid.style.height = 'auto'; if (kid.classList.contains('card')) kid.style.setProperty('--w', s + 'px'); }
  const at = (p, k = 1, r = 0) => `translate(${p.x - s / 2}px,${p.y - s / 2 * (o.tall || 1)}px) rotate(${r}deg) scale(${k})`, lift = o.lift ?? 40, m = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 - lift }, k0 = o.k0 || 1, k1 = o.k1 || 1, r0 = o.r0 || 0, r1 = o.r1 || 0;
  const keys = [{ transform: at(from, k0, r0), easing: 'cubic-bezier(.3,.5,.6,1)' }, { transform: at(m, (k0 + k1) / 2 + .12, (r0 + r1) / 2), offset: .5, easing: 'cubic-bezier(.4,0,.7,.6)' }, { transform: at(to, k1, r1), opacity: o.fade ? 0 : 1, offset: o.bounce ? .82 : 1 }];
  if (o.bounce) keys.push({ transform: at({ x: to.x, y: to.y - 7 }, k1, r1), offset: .91 }, { transform: at(to, k1, r1), offset: 1 });
  const an = d.animate(keys, { duration: o.ms || 340, delay: o.wait || 0, fill: 'both' }); setTimeout(() => { an.cancel(); d.remove(); }, (o.ms || 340) + (o.wait || 0) + 20);
}
/* chips hop over one by one */
function chips(from, to, n, o = {}) { const c = A.tone(n), k = Math.min(8, 2 + Math.floor(Math.log10(Math.max(1, n)) * 1.9)); for (let i = 0; i < k; i++) { fly(A.chip(i % 2 ? A.tone(Math.max(1, Math.floor(n / 5))) : c), { x: from.x + (Math.random() - .5) * 26, y: from.y + (Math.random() - .5) * 14 }, { x: to.x + (Math.random() - .5) * 14, y: to.y + (Math.random() - .5) * 8 }, { size: o.size || 28, wait: i * 48, ms: 440, lift: 46 + Math.random() * 26, r1: (Math.random() - .5) * 220, bounce: 1 }); } snd('chip'); if (k > 4) setTimeout(() => snd('chip'), 190); }
const PETAL = { pocket: ['#fff', '#ffc2d3', '#e8f39a', '#ffd84d'], cafecito: ['#ffe2a0', '#ff9f80', '#fff', '#e2584a'], cruise: ['#fff', '#8fe0f2', '#ffd54a', '#ff8a7a'], cele: ['#fff2a8', '#c9bfe6', '#ffcb62', '#fff'] };
function bit(cls, color, keys, ms, wait = 0) { const b = document.createElement('div'); b.className = cls; b.style.background = color; $('fly').append(b); b.animate(keys, { duration: ms, delay: wait, easing: 'linear', fill: 'both' }); setTimeout(() => b.remove(), ms + wait + 20); }
function confetti(p, n = 46) {
  if (quiet()) return; const col = PETAL[skin()];
  for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, v = 80 + Math.random() * 200, x = p.x + Math.cos(a) * v, y = p.y + Math.sin(a) * v * .75 - 70; bit('bit', col[i % 4], [{ transform: `translate(${p.x}px,${p.y}px) scale(.4)`, easing: 'cubic-bezier(.1,.7,.3,1)' }, { transform: `translate(${x}px,${y}px) rotate(${Math.random() * 360}deg)`, offset: .3, easing: 'ease-in' }, { transform: `translate(${x + (Math.random() - .5) * 120}px,${y + 350}px) rotate(${Math.random() * 900}deg)`, opacity: 0 }], 1300 + Math.random() * 900); }
}
/* a gust of wind crosses the table when someone moves all in */
function gust() {
  if (quiet()) return; const W = innerWidth, H = innerHeight, col = PETAL[skin()]; snd('whoosh');
  for (let i = 0; i < 30; i++) { const y = Math.random() * H, d = Math.random() * 90 - 45; bit('leaf', col[i % 4], [{ transform: `translate(-40px,${y}px) rotate(0)` }, { transform: `translate(${W * .5}px,${y + d}px) rotate(${300 + Math.random() * 300}deg)`, offset: .5 }, { transform: `translate(${W + 60}px,${y - d}px) rotate(${800 + Math.random() * 400}deg)` }], 620 + Math.random() * 520, Math.random() * 330); }
  for (let i = 0; i < 7; i++) { const y = H * (.1 + Math.random() * .8), w = 120 + Math.random() * 160; bit('wind', 'rgba(255,255,255,.7)', [{ transform: `translate(${-w}px,${y}px)`, width: w + 'px' }, { transform: `translate(${W + 20}px,${y - 16}px)`, width: w + 'px' }], 430 + Math.random() * 200, i * 60); }
}
function quake() { const t = $('tbl'); t.classList.remove('quake'); void t.offsetWidth; t.classList.add('quake'); setTimeout(() => t.classList.remove('quake'), 520); }
function boom(text, ms = 1200) {
  if (quiet()) return; const d = document.createElement('div'); d.className = 'boom'; d.textContent = text; $('fly').append(d);
  d.animate([{ transform: 'translate(-50%,-50%) scale(3) rotate(-10deg)', opacity: 0 }, { transform: 'translate(-50%,-50%) scale(.92) rotate(-4deg)', opacity: 1, offset: .16 }, { transform: 'translate(-50%,-50%) scale(1.06) rotate(-4deg)', offset: .26 }, { transform: 'translate(-50%,-50%) scale(1) rotate(-4deg)', opacity: 1, offset: .8 }, { transform: 'translate(-50%,-80%) scale(.9) rotate(-4deg)', opacity: 0 }], { duration: ms, easing: 'ease-out', fill: 'both' }); setTimeout(() => d.remove(), ms + 20);
}

/* ---------- the painted world behind each screen ---------- */
const canv = (c, w, h, x, y) => { c.style.cssText = `width:${w}px;height:${h}px;left:${x}px;top:${y}px`; return c; };
function world(name) {
  const box = document.querySelector('#' + name + ' .world'), w = box.clientWidth, h = box.clientHeight; if (!w || !h) return;
  const k = skin(), flat = name === 'game' && facing(), pad = parseFloat(getComputedStyle(box.parentNode).paddingTop) || 0, inner = h - pad, wide = w / Math.max(1, inner) > 1.2, T = name === 'game' ? Math.round(wide ? Math.max(112, Math.min(330, inner * .37)) : Math.max(118, Math.min(310, inner * .3))) : 0;
  if (name === 'game') { const g = $('game'); g.style.setProperty('--T', T + 'px'); g.style.setProperty('--cw', Math.round(Math.min(T * (wide ? .84 : .9), w * (wide ? .24 : .44), 250)) + 'px'); }
  const key = [k, w, h, flat, T].join(); if (box._k === key) return; box._k = key; box.innerHTML = '';
  if (flat) { box.append(canv(Scene.table(k, w, h, { flat: 1 }), w, h, 0, 0)); return; }
  const H = name === 'game' ? pad + T : Math.round(h * .6), sh = name === 'game' ? Math.round(H + (h - H) * .4) : h, u = Math.min(1.35, Math.max(.75, H / 260));
  const o = { line: (H - 4) / sh, wide, deep: Math.max(60, sh - H) }; box.append(canv(Scene.paint(k, w, sh, { ...o, part: 'far' }), w, sh, 0, 0));
  if (!calm.matches) [[.5, .05, 95, -30], [.32, .2, 130, -100]].forEach(([s, y, t, d], i) => { const pw = Math.round(Math.min(w * s, 330)), ph = Math.round(pw * .42), c = canv(Scene.puff(k, pw, ph, 21 + i * 9), pw, ph, 0, Math.round(H * y) + pad * .6); c.className = 'puff'; c.style.animationDuration = t + 's'; c.style.animationDelay = d + 's'; box.append(c); });
  box.append(canv(Scene.paint(k, w, sh, { ...o, part: 'near' }), w, sh, 0, 0));
  const l = document.createElement('div'); l.className = 'life'; l.style.height = (name === 'game' || k !== 'pocket' ? H : h) + 'px'; l.style.setProperty('--u', u); l.innerHTML = Scene.life(k); box.append(l);
  if (name === 'game') box.append(canv(Scene.table(k, w, h - H + 3), w, h - H + 3, 0, H - 3));
}

/* ---------- the table ---------- */
let shown = null, queued = null, line = [], playing = false, reveal = null, moods = {}, turnWas = '', lastWord = '';
const seatBox = i => document.querySelector(`#game [data-seat="${i}"]`);
const part = (i, q) => { const b = seatBox(i); return b && b.querySelector(q); };
const tagHtml = '<div class="tag"><div class="nm"></div><span class="stk num"></span><em></em></div>';
const selfHtml = `<div class="side"><button class="who mug" data-do="tray" aria-label="Emotes"></button>${tagHtml}</div><div class="hand" data-hand="1"></div><div class="info"><div class="spot"></div><div class="tip"></div><div class="eye"></div></div><button class="coach" data-do="sheet:coach" hidden></button><div class="dock"></div>`;
const otherHtml = `<div class="who"></div>${tagHtml}<div class="hand"></div><div class="spot"></div>`;
function frame(s) {
  const [a, b] = places(s), f = facing(), key = a + (f ? 'f' : 'n');
  $('tbl').classList.toggle('facing', f); world('game');
  if ($('tbl')._k === key) return; $('tbl')._k = key;
  $('near').innerHTML = `<div class="self" data-seat="${a}">${selfHtml}</div>`;
  $('far').innerHTML = f ? `<div class="self" data-seat="${b}">${selfHtml}</div>` : `<div class="other" data-seat="${b}">${otherHtml}</div>`;
}
const SAY = { fold: () => 'I fold', check: () => 'Check', call: n => 'Call ' + n0(n), bet: n => 'Bet ' + n0(n), raise: n => 'Raise to ' + n0(n), allin: () => 'All in!' };
/* may this phone show the front of seat i's cards? */
function open(s, i) { return s.ph === 'rit' || (s.ph === 'done' && s.res && s.res.how === 'show') || (s.ph === 'done' && club.shown(tid(), i)); }
const bigPot = s => s.ph === 'done' && s.res && s.res.how === 'show' && s.res.pot >= s.bb * 16;
function mood(s, i) {
  if (moods[i] && moods[i].till > Date.now()) return moods[i].m;
  if (s.ph === 'rit' || (s.ph === 'done' && reveal && reveal.run !== 'all')) return 'wow';
  if (s.ph === 'done' && s.res) { const [x, y] = [s.res.win[i], s.res.win[1 - i]], b = bigPot(s); return x > y ? (b ? 'dance' : 'happy') : x < y ? (b ? 'cry' : 'sad') : 'ok'; }
  return s.ph === 'bet' && s.turn === i ? 'think' : 'ok';
}
/* a short move for one character: act-tap, act-push, act-flick, act-slam, act-in */
function actor(i, cls, ms = 700) { const v = part(i, '.av'); if (!v || quiet()) return; v.classList.remove(cls); void v.getBoundingClientRect(); v.classList.add(cls); setTimeout(() => v.classList.remove(cls), ms); }
let oddsMemo = { k: '', v: null };
function odds(s) {
  if (s.ph !== 'rit' && !(s.ph === 'done' && reveal && reveal.run !== 'all')) return null;
  const h = [E.hole(s, 0), E.hole(s, 1)]; if (!h[0].length || !h[1].length) return null;
  let b = s.board, dead = [];
  if (reveal && s.runs) { b = s.runs[reveal.run].b.slice(0, reveal.o ?? reveal.n); dead = s.runs.slice(0, reveal.run).flatMap(r => r.b.slice(s.from)); }
  const k = s.dk + b.join() + dead.join(); if (oddsMemo.k !== k) oddsMemo = { k, v: E.equity(h, b, s.game, dead, s.dk) }; return oddsMemo.v;
}
function paint(s, o = {}) {
  if (ui.screen !== 'game') return;
  frame(s); const f = facing(), [near, far] = places(s), od = odds(s);
  const left = club.ploLeft(tid()), soon = club.config.gid !== s.gid && (club.config.plo !== 0) !== (s.game === 'plo');
  put($('gamepill'), (s.game === 'plo' ? 'PLO' : 'Hold\'em') + ' ' + n0(s.sb) + '/' + n0(s.bb) + (soon ? `<i>${club.config.plo ? 'PLO' : 'Hold\'em'} next</i>` : left > 0 ? `<i>${left} more</i>` : '') + (['bet', 'rit', 'done'].includes(s.ph) && s.seats[0] && s.seats[1] && club.bombNext(tid()) ? '<i>Bomb next</i>' : ''));
  put($('b-tune'), A.icon('menu') + (isBoss() && club.asks().length ? `<span class="dot">${club.asks().length}</span>` : ''));
  const hot = s.ph === 'done' && s.runs && s.runs.length === 1 && (!reveal || reveal.run === 'all') ? new Set((s.runs[0].w === 2 ? [0, 1] : [s.runs[0].w]).flatMap(i => E.bestFive(E.hole(s, i), s.runs[0].b, s.game))) : null;
  for (const i of [near, far]) {
    const p = s.seats[i], el = seatBox(i), self = el.classList.contains('self'), own = club.mine(tid(), i);
    el.style.visibility = p || self ? '' : 'hidden';
    const w = el.querySelector('.who'), md = p ? mood(s, i) : 'ok', av = p ? p.sid + JSON.stringify(player(p.pid).av || 0) : '';
    if (w._a !== av) { w._a = av; w.innerHTML = p ? A.face(player(p.pid).av, md) : ''; }
    const sv = w.querySelector('.av'); if (sv && sv.dataset.mood !== md) sv.dataset.mood = md;
    /* what they are saying: an emote first, then their last move. Your own moves need no bubble. */
    const em = moods[i] && moods[i].say && moods[i].till > Date.now() ? moods[i] : null, say = p && p.say && !self && ((s.ph !== 'done' && !o.quiet) || p.say.k === 'fold') ? p.say : null;
    let bub = w.querySelector('.bub'); const st = em ? em.say : say ? SAY[say.k](say.n) : '', bk = em ? 'e' + em.till : s.hand + '.' + s.st;
    if (!st) bub && bub.remove(); else if (!bub || bub.textContent !== st || bub._v !== bk) { bub && bub.remove(); bub = document.createElement('div'); bub.className = 'bub' + (!em && say.k === 'allin' ? ' hot' : ''); bub.textContent = st; bub._v = bk; w.append(bub); }
    const pay = o.hold && s.res ? s.res.win[i] : 0, more = p && club.pending(tid(), i), away = p && !f && !own && club.here && !club.here(p.pid, tid());
    const t = el.querySelector('.tag'), d = p && s.btn === i && s.hand && s.ph !== 'idle' ? '<i class="dl" title="Dealer">D</i>' : ''; put(t.querySelector('.nm'), p ? (self && !f ? d : `<span>${esc(player(p.pid).name)}</span>${d}`) : ''); num(t.querySelector('.stk'), p ? p.stack - pay : null); put(t.querySelector('em'), more ? `+${n0(more.amt)} next` : away ? 'Away' : p && !self && !f && club.blind(tid(), i) ? 'Playing blind' : '');
    /* cards */
    const hand = el.querySelector('.hand'), got = p ? E.hole(s, i) : [], told = p ? club.faces(tid(), i) & ((1 << got.length) - 1) : 0, picking = self && own && ui.pick && ui.pick.i === i && ui.pick.k === s.dk, live = p && p.in && got.length && !(p.fold && !told && !picking) && !o.nocards, up = live && open(s, i), dim = !f && live && club.blind(tid(), i), hide = self && !up && (f || ui.hide || (own && dim));
    hand.classList.toggle('four4', s.game === 'plo'); if (!hide || !live) hand.classList.remove('peek'); hand.dataset.hide = hide ? 1 : ''; hand.dataset.blind = hide && dim ? 1 : ''; if (!self) hand.classList.toggle('open', !!(live && (up || told))); hand.classList.toggle('pick', !!(picking && live)); hand.classList.toggle('told', !!(self && live && told && !up));
    cards(hand, live ? got.map((c, n) => ({ c: self || up || told >> n & 1 ? c : null, both: self, up: up || !!(told >> n & 1) || (self && !hide), seen: self && !up && !!(told >> n & 1), hot: hot && hot.has(c), low: hot && !hot.has(c) })) : [], o.deal ? 'thud' : 'flip');
    put(el.querySelector('.spot'), p && p.bet ? `<div class="stake">${A.pile(p.bet)}<span>${n0(p.bet)}</span></div>` : od ? `<span class="odds">${Math.round(od[i] * 100)}%</span>` : '');
    if (self) { const calmly = o.quiet || playing && s.ph !== 'rit' && !o.ready; put(el.querySelector('.tip'), tip(s, i, hide, live, o)); eye(el.querySelector('.eye'), s, i, own && !!p && p.in, f, calmly); coachLine(el.querySelector('.coach'), s, i, own && live && !p.fold && (!hide || hand.classList.contains('peek')), calmly); dock(el.querySelector('.dock'), s, i, own, calmly); }
  }
  /* the pot counts every chip in the middle, bets included, so there is only ever one number to read */
  const pot = o.pot ?? (s.ph === 'done' ? (o.hold && s.res ? s.res.pot : 0) : s.ph === 'idle' ? 0 : E.total(s));
  put($('pot').firstElementChild, pot ? A.pile(pot) : ''); num($('potn'), pot || null); boards(s, o, hot); put($('line'), esc(story(s, o))); fit();
}
function boards(s, o, hot) {
  const box = $('boards'), runs = s.runs && s.ph === 'done' ? s.runs : null, n = runs ? runs.length : 1;
  while (box.children.length > n) box.lastChild.remove();
  while (box.children.length < n) { const r = document.createElement('div'); r.className = 'run'; r.innerHTML = '<div class="cs"></div><div class="rl"></div>'; box.append(r); }
  box.dataset.n = n; box.classList.toggle('many', n > 1); box.classList.toggle('has', !!(o.board || s.board).length); $('tbl').classList.toggle('multi', n > 1);
  for (let r = 0; r < n; r++) {
    const el = box.children[r]; let seen = runs ? runs[r].b : o.board || s.board, done = !!runs;
    if (runs && reveal && reveal.run !== 'all') { seen = runs[r].b.slice(0, r < reveal.run ? 5 : r === reveal.run ? reveal.n : s.from); done = r < reveal.run || (r === reveal.run && (reveal.o ?? reveal.n) === 5); }
    cards(el.firstChild, [0, 1, 2, 3, 4].map(i => i < seen.length ? { c: seen[i], up: true, hot: hot && hot.has(seen[i]), low: hot && !hot.has(seen[i]) } : { slot: 1 }), o.slow ? 'squeeze' : o.drop ? 'drop' : '');
    const lab = el.lastChild; lab.hidden = n === 1;
    if (n > 1) { const x = runs[r]; put(lab, done ? esc(x.w === 2 ? 'Split it' : player(s.seats[x.w].pid).name + ': ' + x.n[x.w].split(',')[0].toLowerCase()) : 'Board ' + (r + 1)); }
  }
}
/* biggest cards that fit the space between the two players */
function fit() {
  const m = $('mid'), box = $('boards'); if (!m || ui.screen !== 'game') return; const n = +box.dataset.n || 1, cs = getComputedStyle(m), gap = parseFloat(cs.rowGap) || 6, W = m.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight), H = m.clientHeight - $('pot').offsetHeight - Math.max(23, $('line').offsetHeight) - gap * 2 - 10, lab = n > 1 ? 21 : 0;
  const size = c => { const rows = Math.ceil(n / c); return Math.min((W - (c - 1) * 16) / c / 5.4, ((H - (rows - 1) * 5) / rows - lab) / 1.47); };
  const one = size(1), two = n > 1 ? size(2) : 0, use = two > one ? 2 : 1; box.classList.toggle('two', use === 2); box.style.setProperty('--bc', Math.max(18, Math.min(104, Math.floor(Math.max(one, two)))) + 'px');
}
const nameOf = (s, i) => player(s.seats[i].pid).name;
function story(s, o) {
  if (o.line !== undefined) return o.line; if (facing() && s.ph === 'bet' && lastWord) return lastWord;
  const f = facing(), me = f ? -1 : mySeat(s);
  if (s.ph === 'done' && s.res && !o.hold) {
    const w = s.res.win, t = s.res;
    const extra = t.b72 ? `, plus ${n0(t.b72.n)} for the 7-2` : '';
    if (t.how === 'fold') { const i = 1 - t.by; return (i === me ? 'You take ' : nameOf(s, i) + ' takes ') + n0(t.pot) + extra; }
    if (extra) return (t.b72.s === me ? 'You win ' : nameOf(s, t.b72.s) + ' wins ') + n0(w[t.b72.s]) + extra;
    if (w[0] === w[1]) return 'Split pot, ' + n0(w[0]) + ' each';
    const i = w[0] > w[1] ? 0 : 1, one = s.runs.length === 1;
    return (i === me ? 'You win ' : nameOf(s, i) + ' wins ') + n0(w[i]) + (one ? ' with ' + (/^(Pair|Straight|Flush|Full|Royal)/.test(s.runs[0].n[i]) ? 'a ' : '') + s.runs[0].n[i][0].toLowerCase() + s.runs[0].n[i].slice(1) : w[1 - i] ? ', ' + n0(w[1 - i]) + ' goes back' : (i === me ? ' and sweep every board' : ' and sweeps every board'));
  }
  if (s.ph === 'rit' && !f && me >= 0 && !club.votes(tid())[me]) return 'Run it how many times? The lower pick counts.';
  if (s.ph === 'idle') {
    if (s.seats[0] && s.seats[1]) return 'Shuffling up';
    const won = s.mv && s.mv.k === 'left' && s.mv.won; return won ? player(s.mv.pid).name + ' left. The pot is yours, ' + n0(s.mv.won.n) : '';
  }
  return '';
}
function tip(s, i, hide, live, o) {
  if (s.ph === 'rit' && facing() && live && club.mine(tid(), i) && !club.votes(tid())[i]) return 'Run it how many times? The lower pick counts.';
  if (broke(s, i)) return club.wallet(s.seats[i].pid) > 0 ? 'Out of chips. Buy back in?' : 'Flat broke.';
  if (!live || o.quiet && !s.board.length && s.ph === 'bet' && playing && !o.ready) return '';
  if (hide) { const b = part(i, '.hand'); if (!b || !b.classList.contains('peek')) return s.ph === 'bet' ? (b && b.dataset.blind ? 'Tap cards to look' : 'Hold cards to look') : ''; }
  if (s.ph === 'done') return s.runs && s.runs.length === 1 && (!reveal || reveal.run === 'all') ? esc(s.runs[0].n[i]) : '';
  if (s.seats[i].fold) return ''; return esc(E.holding(E.hole(s, i), o.board || s.board, s.game));
}

/* ---------- showing a card, asking to see one ---------- */
const faceUp = (s, i) => club.faces(tid(), i) & ((1 << E.size(s)) - 1);
/* the small button beside your cards while a hand is on */
function eye(el, s, i, own, f, calmly) {
  const all = (1 << E.size(s)) - 1, on = own && !f && !s.seats[i].fold && !club.blind(tid(), i) && s.ph === 'bet' && !(ui.pick && ui.pick.k === s.dk) && faceUp(s, i) !== all;
  put(el, (on ? `<button data-do="pick" aria-label="Show a card">${A.icon('eye')}Show</button>` : '') + (own && !f && s.ph === 'bet' && !(ui.pick && ui.pick.k === s.dk) ? `<button data-do="tricks" aria-label="Tricks"${club.armed(tid(), i, 'straddle') || club.armed(tid(), i, 'blind') || club.darkAt(tid(), i) ? ' class="lit"' : ''}>${A.icon('star')}Tricks</button>` : ''));
}
function cardDock(s, i, f) {
  const T = tid(), op = s.seats[1 - i], him = op ? esc(nameOf(s, 1 - i)) : '', small = (d, t, c = '') => `<button class="btn ${c}" data-do="${d}">${t}</button>`, over = s.ph === 'done' && s.res && s.res.how === 'fold' && !(playing && reveal);
  if (ui.pick && ui.pick.i === i && ui.pick.k === s.dk && !f) return `<div class="ask"><p>Tap a card to show ${him || 'it'}</p><div>${small('showall', s.game === 'plo' ? 'All four' : 'Both')}${small('unpick', A.icon('x'), 'x')}</div></div>`;
  if (!over) return ''; if (f) return club.shown(T, i) ? '' : '<div class="acts"><button class="btn" data-do="show">Show my cards</button></div>'; if (!op) return '';
  const his = club.asked(T, 1 - i), mine = club.asked(T, i);
  if (his && !his.ok) return `<div class="ask"><p>${him} ${his.n ? `will pay <b>${n0(his.n)}</b> to see a card` : 'wants to see a card'}</p><div>${small('pick', his.n ? 'Deal' : 'Show one', 'go')}${small('nope', 'No')}</div></div>`;
  if (ui.offer === s.dk && !mine) { const most = s.seats[i].stack - 1; return `<div class="ask price"><p>See a card for</p><div>${small('want:0', 'Free')}${[1, 2, 5, 10].map(k => k * s.bb).filter(n => n <= most).map(n => small('want:' + n, n0(n), 'go')).join('')}${small('unoffer', A.icon('x'), 'x')}</div></div>`; }
  const note = mine ? (!mine.ok ? `You asked ${him}${mine.n ? ', offering ' + n0(mine.n) : ''}` : mine.ok < 0 ? him + ' said no' : mine.n ? `You paid ${n0(mine.n)} for that look` : '') : his && his.ok > 0 && his.n ? `${n0(his.n)} from ${him}, next hand` : '';
  const canShow = faceUp(s, i) !== (1 << E.size(s)) - 1, canAsk = !mine && faceUp(s, 1 - i) !== (1 << E.size(s)) - 1;
  return (note ? `<div class="ask one"><p>${note}</p>` : '<div class="ask two">') + `<div>${canShow ? small('pick', A.icon('eye') + 'Show a card') : ''}${canAsk ? small('offer', A.icon('chips') + 'Ask to see one') : ''}</div></div>`;
}
/* a card the other player turned over, or an answer: say so once */
const heardShow = {};
function hearCards() {
  if (!shown || facing() || !club.at) return; const T = tid(), s = club.table(T), k = s.dk;
  s.seats.forEach((p, i) => { if (!p || club.mine(T, i)) return; const m = faceUp(s, i), a = club.asked(T, i), was = heardShow[p.pid] || {}; const now = { k, m, a: a ? a.id : '' }; heardShow[p.pid] = now; if (!was.k) return;
    const bl = club.blind(T, i), dk = club.darkAt(T, i), kd = dk ? dk.st + ':' + dk.f : ''; Object.assign(now, { bl, kd, str: club.armed(T, i, 'straddle') ? s.hand : 0, bomb: club.armed(T, i, 'bomb') ? s.hand : 0 });
    if (now.bomb && was.bomb !== now.bomb) { snd('allin'); toast(club.name(p.pid) + ' called a bomb pot. Next hand!'); }
    if (kd && was.kd !== kd) { snd('pop'); toast(`${club.name(p.pid)} ${DARK[dk.f]} in the dark`); } if (was.bl && !bl && was.k === k && s.ph === 'bet' && !p.fold) toast(club.name(p.pid) + ' peeked');
    if (m && (was.k !== k || (m & ~was.m))) { snd('card'); if (s.ph === 'bet') toast(club.name(p.pid) + ' showed you a card'); actor(i, 'act-push', 460); } if (a && !a.ok && was.a !== a.id) { snd('turn'); actor(i, 'act-tap', 440); } });
}

/* ---------- tricks ---------- */
/* a bet in the dark plays itself the moment the card lands */
let darkFor = '', darkOut = '';
function darkPlay() {
  const s = shown; if (!s || facing() || playing || ui.screen !== 'game' || s.ph !== 'bet') return; const i = mySeat(s), k = s.dk + s.st; if (i < 0 || s.turn !== i || darkFor === k) return;
  const d = club.darkAt(tid(), i); if (!d || d.st !== s.st || s.seats[i].acted) return; darkFor = k;
  setTimeout(() => { if (shown && shown.v === s.v) { darkOut = k; if (!playing) rest(); } }, 4500); /* it did not go through: hand the buttons back */
  setTimeout(() => { const n = shown, l = n && n.v === s.v ? E.legal(n, i) : null; if (!l || playing) { darkFor = ''; return; } snd('chip'); if (!d.f || !l.canRaise || !l.canCheck) act(i, l.canCheck ? 'check' : 'call'); else act(i, 'raise', roundTo(d.f * l.pot, n, l)); }, calm.matches ? 200 : 850);
}
const DARK = { 0: 'checks', .5: 'bets half the pot', 1: 'bets the pot' };
function trickSheet() {
  const s = shown, i = s ? mySeat(s) : -1; if (i < 0) return head('Tricks'); const T = tid(), deal = s.btn !== i, d = club.darkAt(T, i), can = s.ph === 'bet' && s.st < 3 && s.btn !== i && s.turn !== i && !s.seats[i].fold && s.seats[i].stack > 0 && s.seats[1 - i].stack > 0 && !d;
  const why = d ? `Locked in: you ${{ 0: 'check', .5: 'bet half the pot', 1: 'bet the pot' }[d.f]} in the dark.` : s.st > 2 ? 'No more cards to come this hand.' : s.btn === i ? 'You act last this hand, so this one is for the other player.' : 'Ready once you\'ve acted and it\'s their turn.';
  const row = (k, on, off, t, x) => `<button class="sw" role="switch" aria-checked="${on}" data-do="arm:${k}" ${off ? 'disabled' : ''}><span>${t}<small>${x}</small></span><i></i></button>`;
  return head('Tricks') + `<div class="grp"><h3>Next hand</h3>${row('straddle', club.armed(T, i, 'straddle'), !deal, 'Straddle for ' + n0(club.config.bb * 2), deal ? 'Put it in before you see a card, and act last' : 'Only when you deal. Yours the hand after next')}${row('blind', club.armed(T, i, 'blind'), false, 'Play blind', 'Your cards stay face down until you tap them')}${row('bomb', club.armed(T, i, 'bomb'), !club.armed(T, i, 'bomb') && club.bombNext(T), 'Bomb pot, ' + n0(club.config.bombX * club.config.bb) + ' each', !club.armed(T, i, 'bomb') && club.bombNext(T) ? 'Already coming next hand' : 'You both put it in and go straight to the flop')}</div>
    <div class="grp"><h3>Bet the next card in the dark</h3>${can ? `<div class="seg" role="group">${[[0, 'Check'], [.5, '½ pot'], [1, 'Pot']].map(([f, t]) => `<button data-do="dark:${f}">${t}</button>`).join('')}</div><p>No take-backs. It plays itself when the card lands.</p>` : `<p>${why}</p>`}</div>`;
}

/* ---------- the coach ---------- */
/* It thinks on its own thread so the table never stutters. It gets your cards, the board and the betting, nothing else. */
const coachOf = { w: null, n: 0, wait: new Map(), memo: new Map() };
function think(v, done) {
  if (coachOf.w === null) { try { const at = (document.querySelector('script[src*="coach.js"]') || {}).src; coachOf.w = new Worker(at); coachOf.w.onmessage = m => { const f = coachOf.wait.get(m.data.id); coachOf.wait.delete(m.data.id); if (f) f(m.data.r); }; coachOf.w.onerror = () => { coachOf.w = false; const all = [...coachOf.wait.values()]; coachOf.wait.clear(); all.forEach(f => f(undefined)); }; } catch (e) { coachOf.w = false; } }
  const here = () => setTimeout(() => { let r = null; try { r = window.Coach.read(v); } catch (e) { r = null; } done(r); }, 30);
  if (!coachOf.w) return here(); const id = ++coachOf.n; coachOf.wait.set(id, r => (r === undefined ? here() : done(r))); coachOf.w.postMessage({ id, v });
}
function advice(s, i) {
  const k = s.dk.slice(0, 12) + i + '.' + s.v; if (coachOf.memo.has(k)) return coachOf.memo.get(k); coachOf.memo.set(k, null); if (coachOf.memo.size > 40) coachOf.memo.delete(coachOf.memo.keys().next().value);
  think(window.Coach.view(s, i, E), r => { coachOf.memo.set(k, r); if (!playing) rest(); if (ui.sheet === 'coach') drawSheet(true); }); return null;
}
const PLAY = (r, big) => ({ fold: 'Fold', check: 'Check', call: 'Call', bet: 'Bet' + (big ? ' ' + n0(r.to) : ''), raise: (big ? 'Raise to ' + n0(r.to) : 'Raise') })[r.act];
const outsText = d => d.name + ', ' + d.outs + ' outs';
function coachLine(el, s, i, ok, calmly) {
  const on = ui.coach && s.seats[i]; el.hidden = !on; el.classList.toggle('tall', ui.clevel > 1); if (!on) { put(el, ''); return; }
  if (!ok || s.ph !== 'bet' || !window.Coach) { put(el, ''); el.classList.remove('on'); return; }
  if (calmly) return; const r = advice(s, i); if (!r) { el.classList.add('wait'); return; } el.classList.remove('wait'); el.classList.add('on');
  const L = ui.clevel, sc = ui.cscore ? `<i class="sc lv${r.score > 7 ? 3 : r.score > 4 ? 2 : 1}" aria-label="Hand strength ${r.score} out of 10"><b>${r.score}</b>/10</i>` : '', d = r.draw, act = L > 1 && r.act;
  const text = act ? (L > 2 ? r.why + (d && !/draw/i.test(r.why) ? ' ' + outsText(d) + '.' : '') : d ? outsText(d) : r.why.split('. ')[0].replace(/\.$/, '').replace(/^Win about .*, only.*/, 'The price is right').replace(/^Win about .*, but.*/, 'Not worth the price')) : d ? outsText(d) : s.board.length > 2 && s.board.length < 5 ? 'No draw' : s.board.length ? '' : 'Your starting hand';
  put(el, sc + `<span>${act ? `<b>${PLAY(r, L > 2)}</b>` : ''}${esc(text)}</span>`);
}
const recOf = (s, i) => { if (!ui.coach || ui.clevel < 2 || s.ph !== 'bet' || s.turn !== i || facing()) return null; const h = part(i, '.hand'); if (h && h.dataset.hide && !h.classList.contains('peek')) return null; return coachOf.memo.get(s.dk.slice(0, 12) + i + '.' + s.v) || null; };

/* ---------- your buttons: there only when it is your turn ---------- */
const roundTo = (x, s, l) => { const u = s.sb; let v = Math.round(x / u) * u; return Math.max(l.min, Math.min(l.max, v)); };
function presets(s, l) {
  const out = []; if (s.st === 0) [2.5, 3, 4].forEach(k => out.push([k + '×', roundTo(s.cur * k, s, l)])); else [[.5, '½ pot'], [.75, '¾ pot']].forEach(([k, n]) => out.push([n, roundTo(s.cur + k * (l.pot + l.owe), s, l)]));
  if (s.st > 0 && s.game !== 'plo') out.push(['Pot', roundTo(s.cur + l.pot + l.owe, s, l)]);
  const list = out.filter(([, v], i) => v < l.max && out.findIndex(o => o[1] === v) === i); list.push([l.allIn ? 'All in' : 'Pot', l.max]); return list;
}
function raiseWord(s, l, to) { return to === l.max && l.allIn ? 'All in' : (l.bet ? 'Bet ' : 'Raise to ') + n0(to); }
/* sitting at a finished hand with nothing left and nothing on the way */
function broke(s, i) { const p = s.seats[i]; return !!p && !!s.seats[1 - i] && p.stack < 1 && club.mine(tid(), i) && (s.ph === 'done' || s.ph === 'idle') && !playing && !club.pending(tid(), i); }
function dock(el, s, i, own, calmly) {
  const me = el.parentNode, sizing = !!(ui.raise && ui.raise.i === i && ui.raise.v === s.v && !calmly && s.turn === i && s.ph === 'bet'); me.classList.toggle('sizing', sizing);
  let tray = me.querySelector('.tray'); if (ui.tray === i && own && !sizing) { if (!tray) { tray = document.createElement('div'); tray.className = 'tray still'; const av = player(s.seats[i].pid).av; tray.innerHTML = Object.entries(A.EMOTES).map(([k, [m, t]]) => `<button data-do="emote:${k}">${A.face(av, m)}${t}</button>`).join('') + (s.seats[1 - i] ? Object.keys(A.THROW).map(k => `<button data-do="toss:${k}" aria-label="Throw: ${A.THROW[k].n}">${A.toss(k)}${A.THROW[k].n}</button>`).join('') : ''); me.append(tray); } } else if (tray) tray.remove();
  const p = s.seats[i], f = facing(), op = s.seats[1 - i], T = tid(), note = t => `<div class="wait"><p>${t}</p></div>`, cd = own && p && !calmly ? cardDock(s, i, f) : ''; let h = '';
  if (!p) h = note('You are watching this table.');
  else if (!own) h = note(esc(player(p.pid).name) + ' is playing on another phone.');
  else if (cd) h = cd;
  else if (s.ph === 'bet' && s.turn === i && !calmly && !f && darkOut !== s.dk + s.st && (club.darkAt(T, i) || {}).st === s.st && !p.acted) h = note('Played in the dark');
  else if (s.ph === 'bet' && s.turn === i && !calmly) {
    const l = E.legal(s, i), r = ui.raise && ui.raise.i === i && ui.raise.v === s.v ? ui.raise : (ui.raise && ui.raise.i === i && (ui.raise = null));
    if (r && l.canRaise) {
      const pc = l.max > l.min ? (r.to - l.min) / (l.max - l.min) * 100 : 100;
      const html = `<div class="runs"><div class="quick">${presets(s, l).map(([n, v]) => `<button data-do="size:${v}">${n}</button>`).join('')}</div><div class="sizer"><button class="btn dim x" data-do="unraise" aria-label="Back">${A.icon('x')}</button><input type="range" id="size-${i}" aria-label="Amount" min="0" max="1000" step="1"><button class="btn go" data-do="raise"></button></div></div>`;
      put(el, html + `<!--${s.v}-->`); const g = el.querySelector('.go'), t = raiseWord(s, l, r.to); if (g.textContent !== t) g.textContent = t;
      const inp = el.querySelector('input'); inp.style.setProperty('--p', pc + '%'); if (document.activeElement !== inp || !inp._drag) inp.value = pc * 10; inp.setAttribute('aria-valuetext', n0(r.to)); return;
    }
    const callAll = l.call === p.stack, tipd = recOf(s, i), rec = k => (tipd && tipd.act === k ? ' rec' : '');
    h = `<div class="acts">${l.canCheck ? '' : `<button class="btn${rec('fold')}" data-do="act:fold">Fold</button>`}<button class="btn ok${rec(l.canCheck ? 'check' : 'call')}" data-do="act:${l.canCheck ? 'check' : 'call'}">${l.canCheck ? 'Check' : (callAll ? 'All in ' : 'Call ') + n0(l.call)}</button>${l.canRaise ? `<button class="btn go${rec(l.bet ? 'bet' : 'raise')}" data-do="openraise">${l.bet ? 'Bet' : 'Raise'}</button>` : ''}</div>`;
  } else if (s.ph === 'rit') {
    const v = club.votes(T);
    h = v[i] ? note(`You picked ${v[i] === 1 ? 'one board' : v[i] + ' boards'}. ${v[1 - i] ? 'Here we go.' : 'Waiting for ' + esc(nameOf(s, 1 - i)) + '.'}`)
      : `<div class="acts">${[1, 2, 3, 4].map(n => `<button class="btn ${n === 1 ? 'ok' : 'go'}" data-do="vote:${n}">${n === 1 ? 'Once' : n + '×'}</button>`).join('')}</div>`;
  } else if (!op) {
    h = `<div class="wait"><p>${f ? 'The other seat is empty.' : 'Seat saved. Waiting for the other phone to sit down.'}</p>${f ? '' : invite ? '<button class="btn go" data-do="invite">Invite</button>' : '<claude-share hidden><button class="btn go">Invite</button></claude-share>'}</div>`;
  } else if (broke(s, i)) {
    const w = club.wallet(p.pid), asked = club.live['ask~' + p.pid];
    h = w > 0 ? `<div class="acts">${[...new Set([Math.min(w, 500), Math.min(w, 1000), w])].map(n => `<button class="btn go" data-do="top:${n}">${n === w && w > 1000 ? 'All ' : ''}${n0(n)}</button>`).join('')}</div>`
      : asked ? note('Asked the bank. Hang tight.') : `<div class="acts"><button class="btn go" data-do="beg">Ask the bank for 1,000</button></div>`;
  } else {
    const o2 = esc(nameOf(s, 1 - i)), over = s.ph === 'done' && s.res && !(playing && reveal);
    const msg = over && op.stack < 1 && !club.pending(T, 1 - i) ? o2 + ' is buying back in' : s.ph === 'bet' && s.turn === 1 - i ? (club.here && !f && !club.here(op.pid, T) ? 'Waiting for ' + o2 + ' to come back' : o2 + '\'s turn') : '';
    h = note(msg);
  }
  put(el, h);
}

/* ---------- playing each step out ---------- */
function feed() {
  if (ui.screen !== 'game') return; const s = club.table(tid());
  if (!queued || queued.v !== s.v || queued.dk !== s.dk || queued.ph !== s.ph) { queued = s; line.push(s); run(); } else if (!playing) rest();
}
/* draw the table at rest */
function rest() { if (shown) { paint(shown); chirp(); darkPlay(); } }
async function run() {
  if (playing) return; playing = true;
  try {
    while (line.length) {
      const s = line.shift(), prev = shown, skip = line.length > 1 || document.hidden || ui.screen !== 'game';
      if (!skip && prev && s.v > prev.v && s.v - prev.v < 3) { try { await step(prev, s); } catch (e) { console.error(e); } }
      reveal = null; shown = s;
      if (s.ph === 'done' && s.res && !past.some(x => x.dk === s.dk)) { past.unshift(s); if (past.length > 25) past.pop(); }
      if (s.ph === 'done' && !line.length) club.seen(tid());
    }
  } finally { playing = false; }
  rest(); if (ui.screen === 'game') draw();
}
function chirp() { const s = shown, k = s.v + ':' + s.turn; if (s.ph === 'bet' && k !== turnWas) { turnWas = k; if (!facing() && s.turn === mySeat(s)) snd('turn'); } }
const pause = ms => sleep(calm.matches ? Math.min(ms, 350) : ms);
async function step(prev, next) {
  const mv = next.mv || {}, where = q => i => { const e = part(i, q); return e && mid(e); }, who = where('.who'), hand = where('.hand');
  const spot = i => { const e = part(i, '.spot'); if (!e) return null; const p = mid(e), h = part(i, '.info'); return p.w ? p : h ? { ...mid(h), y: mid(h).y - 10 } : p; }, pots = () => { const p = mid($('pot')); return { ...p, y: p.y || innerHeight / 2 }; };
  if (mv.k === 'sit') { paint(next, { quiet: 1 }); actor(mv.s, 'act-in', 640); snd('boing'); await pause(620); return; }
  if (mv.k === 'left' && !facing()) { const i = prev.seats.findIndex((p, j) => p && !next.seats[j]); const v = i >= 0 && part(i, '.other .av, .who .av'); if (v && !quiet() && v.animate) { v.animate([{ transform: 'none' }, { transform: 'translateY(-14%)', offset: .3 }, { transform: 'translateY(110%)', opacity: .9 }], { duration: 460, easing: 'ease-in', fill: 'forwards' }); await pause(450); } return; }
  if (mv.k === 'deal' && next.hand !== prev.hand) {
    if (next.bomb) { boom('Bomb pot!', 1300); snd('allin'); quake(); await pause(700); [0, 1].forEach(i => chips(who(i), pots(), next.bomb)); await pause(420); }
    if (next.str) { boom('Straddle!', 950); snd('chip'); await pause(560); }
    if (next.game !== prev.game && prev.hand) { boom(next.game === 'plo' ? 'PLO!' : 'Hold\'em!', 1100); snd('win'); await pause(800); }
    const calmState = { ...next, turn: -1, ph: 'bet', runs: null, res: null, board: [] };
    paint(calmState, { nocards: 1, quiet: 1 }); const n = E.size(next), from = (facing() ? null : who(next.btn)) || mid($('boards')), W = parseFloat(getComputedStyle($('tbl')).getPropertyValue('--x')) || 0; actor(next.btn, 'act-push', 900);
    /* the dealer flicks the cards out, one each */
    for (let k = 0; k < n; k++) for (const i of [1 - next.btn, next.btn]) { const h = hand(i), self = seatBox(i).classList.contains('self'), size = self ? 62 : 42, wait = (k * 2 + (i === next.btn ? 1 : 0)) * 105; if (h) fly(`<div class="card">${back()}</div>`, from, { x: h.x + (k - (n - 1) / 2) * size * .6, y: h.y - (h.h ? 0 : self ? 40 : 0) }, { size, tall: 1.4, ms: 330, wait, k0: .7, r0: -30, r1: 356, lift: 34 }); setTimeout(() => snd('card'), wait + 200); }
    await pause(n * 210 + 210); paint(calmState, { deal: 1, quiet: 1 }); if (!facing()) await pause(180);
    if (next.bomb) { await pause(260); paint({ ...next, turn: -1 }, { drop: 1, quiet: 1 }); for (let i = 0; i < 3; i++) setTimeout(() => snd('card'), 90 + i * 130); await pause(750); }
    if (next.ph === 'bet') return;
    prev = calmState;
  }
  const was = prev.seats, acted = ['fold', 'check', 'call', 'raise'].includes(mv.k) && was[mv.s] && next.seats[mv.s];
  let mid1 = prev;
  if (acted) {
    mid1 = JSON.parse(JSON.stringify(prev)); mid1.turn = -1; const p = mid1.seats[mv.s]; p.stack -= mv.n; p.bet += mv.n; p.say = next.seats[mv.s].say || (mv.k === 'fold' ? { k: 'fold' } : null);
    lastWord = facing() && p.say ? nameOf(prev, mv.s) + ': ' + SAY[p.say.k](p.say.n).toLowerCase() : '';
    if (mv.k === 'fold') {
      const h = part(mv.s, '.hand'), at = h && mid(h); snd('slide'); actor(mv.s, 'act-flick', 480); paint(mid1); await pause(160);
      if (h && h.children.length) for (let k = 0; k < h.children.length; k++) fly(`<div class="card">${back()}</div>`, { x: at.x + (k - .5) * 26, y: at.y }, { x: pots().x + (k - .5) * 60, y: pots().y + 20 }, { size: 48, tall: 1.4, ms: 520, wait: k * 60, r1: 300 + k * 90, k1: .6, fade: 1, lift: 50 });
      p.fold = 1; paint(mid1); await pause(520);
    } else if (mv.n) {
      const all = p.stack === 0; actor(mv.s, all ? 'act-slam' : 'act-push', all ? 700 : 460); if (all) { snd('boing'); await pause(330); quake(); snd('thump'); gust(); }
      chips(who(mv.s), spot(mv.s), mv.n, { size: all ? 34 : 28 }); if (!all) await pause(300); paint(mid1);
      if (all) { boom('All in!'); snd('allin'); moods[mv.s] = { m: 'wow', till: Date.now() + 1500 }; await pause(1150); } await pause(260);
    } else { actor(mv.s, 'act-tap', 440); paint(mid1); setTimeout(() => snd('knock'), 90); await pause(470); }
  }
  const shut = next.ph !== 'bet' || next.st > prev.st;
  if (shut && ['fold', 'check', 'call', 'raise', 'deal'].includes(mv.k) && next.seats[0] && next.seats[1]) {
    const bets = mid1.seats.map(p => (p ? p.bet : 0)), any = bets[0] || bets[1]; if (any) { bets.forEach((b, i) => b && fly(A.pile(b), spot(i), pots(), { size: 30, ms: 360, lift: 18 })); snd('chip'); }
    const swept = JSON.parse(JSON.stringify(mid1)); swept.seats.forEach(p => { if (p) p.bet = 0; }); swept.pot = next.ph === 'done' ? next.res.pot : next.pot; swept.turn = -1; swept.cur = 0; await pause(any ? 330 : 60);
    paint(swept, { quiet: 1, pot: swept.pot }); await pause(120);
  }
  if (next.ph === 'bet' && next.st > prev.st) { const n = next.board.length - prev.board.length; paint({ ...next, turn: -1 }, { drop: 1, quiet: 1 }); for (let i = 0; i < n; i++) setTimeout(() => snd('card'), 90 + i * 130); await pause(360 + n * 130); return; }
  if (next.ph === 'rit') { paint(next, { quiet: 1, ready: 1 }); snd('allin'); await pause(500); return; }
  if (next.ph === 'done' && next.res) {
    if (next.res.how === 'show') {
      reveal = { run: 0, n: next.from }; const held = { hold: 1, quiet: 1, line: '' }, many = next.runs.length > 1; paint(next, held); await pause(next.from === 5 ? 800 : 500);
      if (next.from < 5) for (let r = 0; r < next.runs.length; r++) for (let n = next.from + 1; n <= 5; n++) {
        if (n < 3) continue; const slow = !many && n > 3 && !calm.matches; if (n > 3) await pause(many ? 520 : n === 5 ? 700 : 480);
        /* the turn and river get squeezed open; the odds only move once you can see the card */
        reveal = { run: r, n, o: slow ? n - 1 : n }; paint(next, { ...held, drop: 1, slow }); snd('card'); if (slow) { setTimeout(() => snd('slide'), 320); await pause(1130); reveal = { run: r, n }; paint(next, held); }
        if (n === 5) await pause(many ? 700 : 300);
      }
      reveal = { run: 'all', n: 5 }; paint(next, held); await pause(500);
    }
    const w = next.res.win, me = facing() ? -1 : mySeat(next), top = w[0] === w[1] ? -1 : w[0] > w[1] ? 0 : 1, big = top >= 0 && bigPot(next);
    w.forEach((n, i) => n && chips(pots(), who(i), n)); await pause(460); reveal = null; paint(next, { quiet: 1 });
    if (big) { const p = who(top), b = part(top, '.who'); p && confetti(p); if (b && !quiet()) { const y = document.createElement('div'); y.className = 'rays'; b.prepend(y); setTimeout(() => y.remove(), 3000); } }
    const bt = next.res.b72; if (bt) { await pause(260); boom('7-2!', 1500); snd('win'); chips(who(1 - bt.s), who(bt.s), bt.n); const p = who(bt.s); if (p) confetti(p); await pause(700); }
    snd(me < 0 || top === me ? 'win' : top < 0 ? 'chip' : 'lose'); await pause(500);
  }
}

/* ---------- emotes and throwing things ---------- */
let fxAt = 0;
function tellFx(i, d) { const pid = shown.seats[i].pid; if (facing()) return; if (room && room.connected()) room.emit('fx', { ...d, pid }).catch(() => {}); else club.mark(tid(), pid, { fx: { ...d, t: Date.now() } }).catch(() => {}); }
function feel(i, m, say, ms = 2600) { moods[i] = { m, say, till: Date.now() + ms }; if (!playing) rest(); setTimeout(() => !playing && rest(), ms + 40); }
function emote(i, k, tell) {
  if (!Object.prototype.hasOwnProperty.call(A.EMOTES, k) || !shown || ui.screen !== 'game' || !shown.seats[i]) return; if (tell) { if (Date.now() - fxAt < 400) return; fxAt = Date.now(); tellFx(i, { e: k }); }
  const [m, t] = A.EMOTES[k]; feel(i, m, t); snd(k === 'angry' || k === 'cry' ? 'lose' : k === 'sleep' ? 'slide' : 'pop');
}
function toss(i, k, tell) {
  if (!Object.prototype.hasOwnProperty.call(A.THROW, k) || !shown || ui.screen !== 'game') return; const a = part(i, '.who'), b = part(1 - i, '.who'); if (!a || !b || !shown.seats[1 - i]) return;
  if (tell) { if (Date.now() - fxAt < 400) return; fxAt = Date.now(); tellFx(i, { k }); }
  const t = mid(b), x = A.THROW[k]; actor(i, 'act-flick', 480); snd('slide'); fly(A.toss(k), mid(a), t, { size: Math.max(52, Math.min(92, t.w * .5)), ms: 720, lift: 130, r1: 560 });
  setTimeout(() => { feel(1 - i, x.mood, '', 1900); if (x.splat) { fly(A.splat(x.splat), t, { ...t, y: t.y + 34 }, { size: Math.max(74, t.w * .8), ms: 1300, lift: 0, fade: 1, k0: 1.1 }); snd('splat'); quake(); } else { snd(k === 'heart' ? 'turn' : 'knock'); if (k === 'heart') confetti(t, 14); } }, calm.matches ? 0 : 700);
}
/* without a live room, emotes arrive through the saved table notes instead */
const heardFx = {};
function hearFx() { if (!shown || facing()) return; shown.seats.forEach((p, i) => { if (!p || club.mine(tid(), i)) return; const x = club.flag(tid(), p.pid).fx; if (!x || heardFx[p.pid] === x.t) return; const fresh = heardFx[p.pid] !== undefined || Date.now() - x.t < 6000; heardFx[p.pid] = x.t; if (fresh) x.e ? emote(i, x.e) : toss(i, x.k); }); }

/* ---------- door and lobby ---------- */
const DEF = ['short', 'long'];
const plate = p => `<span class="plate"><b>${esc(p.name)}</b>${n0(club.wallet(p.id) + club.onTable(p.id))}</span>`;
function drawDoor() {
  if (!club || !club.ready) return; const list = club.list();
  put($('doorsay'), list.length ? (list.length > 1 ? esc(signText()) : 'Who\'s playing on this phone?') : 'Make a player for each of you. Just a name, no password.');
  put($('people'), list.map((p, i) => `<button class="who1" data-do="be:${esc(p.id)}">${A.face(p.av, i % 2 ? 'ok' : 'wave', 'full')}${plate(p)}</button>`).join(''));
  put($('doorfoot'), `<button class="btn${list.length ? '' : ' go'}" data-do="newplayer">${A.icon('plus')}New player</button>`);
}
function bringList() { const w = club.wallet(club.me); return [500, 1000, 2000].filter(n => n < w).concat(w > 0 ? [w] : []); }
function drawLobby() {
  const p = player(club.me), w = club.wallet(club.me), on = club.onTable(club.me), tb = tables(), wait = isBoss() ? club.asks().length : 0, list = bringList();
  if (!list.includes(ui.bring)) ui.bring = list.includes(1000) ? 1000 : list[list.length - 1] || 0;
  const mine = tb.mine.length > 0, first = tb.mine[0] || tb.waits[0], face = club.table(club.face).seats.some(Boolean), asked = club.live['ask~' + club.me], pal = club.list().find(q => q.id !== club.me);
  put($('lobin'), `<div class="me"><h2>${esc(p.name)}</h2><div>${A.chip('#ffc23c')}<span>${n0(w)}</span></div>${on ? `<small>${n0(on)} on a table</small>` : ''}</div>
  <button class="rnd" data-do="sheet:menu" aria-label="Menu">${A.icon('menu')}${wait ? `<span class="dot">${wait}</span>` : ''}</button>
  <div class="crowd">${A.face(p.av, 'happy', 'full')}${pal ? A.face(pal.av, 'ok', 'full') : ''}</div>
  <div class="foot">${w < 1 && !mine && !face ? `<p class="brings">${asked ? 'You asked the bank. Chips will show up here.' : 'You are out of chips.'}</p>${asked ? '' : '<button class="btn go" data-do="beg">Ask the bank for 1,000</button>'}` : `
    <button class="btn go" data-do="${tb.mine.length > 1 ? 'sheet:tables' : 'sit:' + (first ? first.t : tb.free)}" ${shared && (first || tb.free) ? '' : 'disabled'}>${tb.mine.length > 1 ? 'Back to a table' : mine ? 'Back to your seat' : first ? 'Sit down with ' + esc(player(first.o.pid).name) : tb.free ? 'Play on two phones' : 'Every table is full'}</button>
    <button class="btn" data-do="${face ? 'reface' : 'sheet:across'}">${face ? 'Back to the one-phone game' : 'Share this phone'}</button>
    ${w > 0 && !mine ? `<button class="brings" data-do="bring">Bringing ${ui.bring === w && w > 500 ? 'all ' : ''}${n0(ui.bring)} chips ${A.icon('swap')}</button>` : mine && shared ? `<button class="brings" data-do="sheet:tables">${A.icon('users')} Play someone else</button>` : ''}`}</div>`);
}

/* ---------- sheets ---------- */
const head = t => `<div class="sh"><h2 id="sheet-h">${t}</h2><button class="rnd" data-do="close" aria-label="Close">${A.icon('x')}</button></div>`;
const sw = (k, on, t, d) => `<button class="sw" role="switch" aria-checked="${!!on}" data-do="flip:${k}"><span>${t}${d ? `<small>${d}</small>` : ''}</span><i></i></button>`;
const mini = l => `<div class="cs">${l.map(c => `<div class="card up">${A.front(c)}</div>`).join('')}</div>`;
const C = t => { const r = { T: 8, J: 9, Q: 10, K: 11, A: 12 }; return t.split(' ').map(x => (r[x[0]] ?? +x[0] - 2) * 4 + 'shdc'.indexOf(x[1])); };
const tile = (d, ic, t, b) => `<button class="tile" data-do="${d}">${A.icon(ic)}${t}${b ? `<span class="dot">${b}</span>` : ''}</button>`;
const places4 = () => `<div class="places">${Object.entries(A.THEMES).map(([k, t]) => `<button class="place" data-do="skin:${k}" aria-pressed="${skin() === k}"><span data-scene="${k}"></span>${t.n}</button>`).join('')}</div>`;
const LEVEL = [['Light', 'Points out your draws. The choice is all yours.'], ['Medium', 'Also says fold, check, call, bet or raise.'], ['Strong', 'Also gives the amount, the odds and the reason.']];
const coachSet = () => `<div class="grp">${sw('coach', ui.coach, 'Coach', 'Tips only this phone can see')}${ui.coach ? `<h3>How strong a coach?</h3><div class="seg" role="group">${LEVEL.map(([n], k) => `<button data-do="clevel:${k + 1}" aria-pressed="${ui.clevel === k + 1}">${n}</button>`).join('')}</div><p>${LEVEL[ui.clevel - 1][1]}</p>${sw('cscore', ui.cscore, 'Hand strength out of 10')}` : ''}</div>`;
const pickRow = (k, l) => `<div class="seg" role="group">${l.map(([v, t]) => `<button data-do="conf:${k}:${v}" aria-pressed="${club.config[k] === v}">${t}</button>`).join('')}</div>`;
const thumbs = {};
const SHEETS = {
  /* everything that used to crowd the screen lives behind this one button */
  menu() {
    const at = ui.screen === 'game', wait = club.asks().length, bank = isBoss() ? tile('sheet:bank', 'bank', 'Bank', wait) : '';
    return head('Menu') + `<div class="menu">${at ? tile('sheet:game', 'cards', 'Game') + (mySeat(club.table(tid())) >= 0 ? tile('sheet:add', 'chips', 'Add chips') : '') : tile('look', 'smile', 'My look')}${tile('sheet:theme', 'sun', 'Place')}${bank}${tile('sheet:ranks', 'list', 'What wins')}${at ? tile('sheet:past', 'swap', 'Last hands') : ''}${tile('sheet:phone', 'sound', 'Settings')}${at ? tile('askleave', 'leave', 'Leave') : (shared ? (invite ? tile('invite', 'share', 'Invite') : `<claude-share hidden><button class="tile">${A.icon('share')}Invite</button></claude-share>`) : '') + (shared ? tile('sheet:tables', 'users', 'Other people') : '') + tile('door', 'swap', 'Switch player')}</div>`;
  },
  game() {
    const c = club.config, plo = c.plo !== 0, left = club.ploLeft(tid() || MAIN), stakes = [[1, 2], [2, 5], [5, 10], [10, 20], [25, 50], [50, 100]];
    return head('Game') + `<div class="grp"><div class="seg" role="group"><button data-do="game:0" aria-pressed="${!plo || left === 0}">Hold'em</button><button data-do="game:${ui.plo}" aria-pressed="${plo && left !== 0}">PLO</button></div>
      <p>${left === -1 ? 'PLO stays on until someone switches back.' : left > 0 ? `${left} PLO hand${left === 1 ? '' : 's'} to go, then Hold'em.` : 'Playing Hold\'em.'} Changes start next hand. The game never stops.</p></div>
      <div class="grp"><h3>PLO for how many hands?</h3><div class="seg" role="group">${[1, 3, 5, 10].map(n => `<button data-do="game:${n}" aria-pressed="${plo && left !== 0 && c.plo === n}">${n}</button>`).join('')}<button data-do="game:-1" aria-pressed="${c.plo === -1}">Until I switch</button></div>
      <div class="step"><button class="rnd" data-do="plon:-1" aria-label="Fewer hands">${A.icon('minus')}</button><b>${ui.plo > 0 ? ui.plo : 1} hand${ui.plo === 1 ? '' : 's'}</b><button class="rnd" data-do="plon:1" aria-label="More hands">${A.icon('plus')}</button><button class="btn go" style="min-height:48px;font-size:17px" data-do="game:${ui.plo > 0 ? ui.plo : 1}">Start</button></div></div>
      <div class="grp"><h3>Blinds</h3><div class="seg" role="group">${stakes.map(([a, b]) => `<button data-do="stakes:${a}:${b}" aria-pressed="${c.sb === a && c.bb === b}">${a}/${b}</button>`).join('')}</div></div>${sw('ask', c.ask, 'Run it up to 4 times', 'Asks you both when everyone is all in')}
      <div class="grp"><h3>Bomb pots</h3><p>You both put in the same amount, skip the first round of betting and start on the flop.</p>
        <h3>Every how many hands?</h3>${pickRow('bombEvery', [[0, 'Off'], [3, '3'], [5, '5'], [10, '10'], [-1, 'Surprise']])}
        <h3>How much each?</h3>${pickRow('bombX', [2, 5, 10, 20].map(k => [k, n0(k * c.bb)]))}
        <h3>Which game?</h3>${pickRow('bombG', [['', 'Same as now'], ['nlh', 'Hold\'em'], ['plo', 'PLO']])}
        <p>${c.bombEvery === -1 ? 'About one hand in eight, with no warning. ' : ''}To call just one, use Tricks at the table.</p></div>
      <div class="grp"><h3>7-2 bounty</h3>${pickRow('b72', [[0, 'Off'], ...[2, 5, 10, 20].map(k => [k, n0(k * c.bb)])])}<p>Win a Hold'em pot with 7-2, the worst hand in poker, and the other player pays you this on top. Your cards get shown.</p></div>`;
  },
  /* other people to play with */
  tables() {
    const t = tables(), full = DUOS.filter(x => club.table(x).seats.every(p => p && p.pid !== club.me)), nm = o => esc(player(o.pid).name), line = (o, a, b, d, go) => `<div class="acct">${o ? A.face(player(o.pid).av, 'ok') : ''}<div class="inf"><b>${a}</b><span>${b}</span></div><button class="btn ${go ? 'go' : ''}" data-do="${d}">${go || 'Go back'}</button></div>`;
    return head('Play with someone else') + (invite ? '<div class="grp"><p>1. Send them your invite link.<br>2. They tap New player and type a name.<br>3. One of you starts a table and the other sits down.</p><button class="btn go" data-do="invite">Send the invite link</button></div>' : '')
      + `<div class="grp"><h3>Tables</h3>${t.mine.map(x => line(x.o, x.o ? 'You and ' + nm(x.o) : 'Your table', x.o ? 'Your seat is saved' : 'Waiting for someone to sit down', 'sit:' + x.t)).join('')}${t.waits.map(x => line(x.o, nm(x.o), 'Waiting for a partner', 'sit:' + x.t, 'Sit down')).join('')}${full.map(x => { const p = club.table(x).seats; return `<div class="acct"><div class="inf"><b>${nm(p[0])} and ${nm(p[1])}</b><span>Playing each other</span></div></div>`; }).join('')}
      ${t.free && !t.mine.some(x => !x.o) && club.wallet(club.me) > 0 ? `<button class="btn" data-do="sit:${t.free}">Start a new table with ${n0(Math.min(ui.bring, club.wallet(club.me)))}</button>` : ''}</div><p>Everyone's chips stay on their own name, whichever table they play at. PLO, blinds and bomb pots are set for every table at once.</p>`;
  },
  add() {
    const i = tid() ? mySeat(club.table(tid())) : -1, w = i >= 0 ? club.wallet(club.me) : 0;
    return head('Add chips') + (w > 0 ? `<p>You have ${n0(w)} off the table. They land at the start of the next hand.</p><div class="seg">${[...new Set([500, 1000, 2000].filter(n => n < w).concat(w))].map(n => `<button data-do="topme:${n}">+${n0(n)}</button>`).join('')}</div>` : '<p>Nothing left in your account to add. Ask the bank.</p>');
  },
  theme() { return head('Pick a place') + places4() + `<div class="grp"><label for="f-sign"><h3>Name on the front door</h3></label><div class="row"><input class="field" id="f-sign" maxlength="24" placeholder="${esc(signText())}" value="${esc(club.config.sign || '')}" autocomplete="off"><button class="btn go" style="flex:none" data-do="sign">Save</button></div><p>Places change on both phones.</p></div>`; },
  phone() { return head('Settings') + `<div class="grp">${sw('sound', ui.sound, 'Sound')}${sw('four', ui.four, 'Four-colour cards', 'Blue diamonds and green clubs, easier in PLO')}${sw('hide', ui.hide, 'Hide my cards until I hold them', 'For sitting side by side')}</div>${coachSet()}<p>These are for this phone only.</p>`; },
  tricks: () => trickSheet(),
  coach() {
    const s = shown, f = facing(), i = s && ui.screen === 'game' ? (f ? s.turn : mySeat(s)) : -1, r = i >= 0 && s.ph === 'bet' && !s.seats[i].fold && !(f && ui.pick) ? coachOf.memo.get(s.dk.slice(0, 12) + i + '.' + s.v) : null, L = ui.clevel, pc = x => Math.round(x * 100) + '%', row = (a, b) => `<div class="fact"><span>${a}</span><b>${b}</b></div>`;
    let h = '';
    if (r && ui.coach && !f) {
      if (ui.cscore) h += `<div class="meter" role="img" aria-label="${r.score} out of 10"><b>${r.score}<small>/10</small></b><div>${Array.from({ length: 10 }, (_, n) => `<i class="${n < r.score ? 'on' : ''}"></i>`).join('')}</div></div><p>Better than about ${Math.min(99, Math.round(r.pct * 100))}% of the hands you could be up against.</p>`;
      const d = r.draw; h += '<div class="facts">' + (L > 1 && r.act ? row('Play', PLAY(r, L > 2)) : '') + (L > 2 && r.act ? row('Chance to win', pc(r.eq)) + (r.need ? row('Needed to call', pc(r.need)) : '') : '') + (d ? row('Draw', d.name) + row('Cards that help', d.outs) + (L > 1 ? row('Hits next card', pc(d.hit1)) + (d.hit2 ? row('Hits by the river', pc(d.hit2)) : '') : '') : '') + (L > 2 && s.board.length && s.st < 3 ? row('Board', ['Dry, few draws', 'Some draws', 'Wet, lots of draws'][r.tex]) : '') + '</div>' + (L > 1 && r.act ? `<p>${esc(r.why)}</p>` : '') + (d && s.game === 'plo' && d.fl && !d.nut ? '<p>Careful: in PLO a smaller flush often loses to a bigger one.</p>' : '');
    }
    return head('Coach') + h + coachSet();
  },
  bank() {
    if (!isBoss()) return head('The bank') + '<p>Only the owner of this page can open the bank.</p>';
    const l = club.list(), amt = ui.bank, asks = club.asks(), opt = sel => l.map(p => `<option value="${esc(p.id)}" ${sel === p.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('');
    if (!l.some(p => p.id === ui.from)) ui.from = l[0] ? l[0].id : ''; if (!l.some(p => p.id === ui.to) || ui.to === ui.from) ui.to = (l.find(p => p.id !== ui.from) || {}).id || '';
    const tabs = Object.keys(club.tables).filter(t => club.tables[t].seats.some(Boolean));
    return head('The bank') + asks.map(a => `<div class="want"><span>${esc(club.name(a.pid))} is asking for ${n0(a.amt)}</span><button class="btn" data-do="grant:${esc(a.pid)}:${a.amt | 0}">Give</button></div>`).join('') +
    `<div class="grp"><h3>Amount</h3><input class="field" id="f-amt" type="number" inputmode="numeric" min="1" max="100000000" value="${amt}" aria-label="Amount"><div class="seg">${[100, 500, 1000, 5000, 25000].map(n => `<button data-do="amt:${n}" aria-pressed="${amt === n}">${n0(n)}</button>`).join('')}</div></div>
    <div class="grp"><h3>Players</h3><p>Tap plus to give that amount, minus to take it.</p>${l.map(p => { const t = club.onTable(p.id), here = club.here && club.here(p.id); return `<div class="acct">${A.face(p.av, 'ok')}<div class="inf"><b>${here ? '<i class="on" title="Online"></i> ' : ''}${esc(p.name)}</b><span>${n0(club.wallet(p.id))}${t ? ' and ' + n0(t) + ' on a table' : ''}</span></div><button class="rnd gh" data-do="edit:${esc(p.id)}" aria-label="Edit ${esc(p.name)}">${A.icon('edit')}</button><button class="rnd" data-do="give:${esc(p.id)}:-1" aria-label="Take from ${esc(p.name)}">${A.icon('minus')}</button><button class="rnd" data-do="give:${esc(p.id)}:1" aria-label="Give to ${esc(p.name)}">${A.icon('plus')}</button></div>`; }).join('') || '<p>No players yet.</p>'}</div>
    ${l.length > 1 ? `<div class="grp"><h3>Move chips between players</h3><div class="row"><select class="field" id="f-from" aria-label="From">${opt(ui.from)}</select><span>to</span><select class="field" id="f-to" aria-label="To">${opt(ui.to)}</select></div><button class="btn go" data-do="send">Move ${n0(amt)}</button></div>` : ''}
    ${tabs.length ? `<div class="grp"><h3>Open tables</h3>${tabs.map(t => { const s = club.tables[t]; return `<div class="acct"><div class="inf"><b>${isDuo(t) ? 'Two phones' : 'Face to face'}</b><span>${s.seats.filter(Boolean).map(p => esc(club.name(p.pid)) + ' ' + n0(p.stack + (['bet', 'rit'].includes(s.ph) ? p.tot : 0))).join(', ')}</span></div><button class="btn dim" data-do="shut:${esc(t)}">Close</button></div>`; }).join('')}<p>Closing cancels an unfinished hand and sends everyone's chips home.</p></div>` : ''}
    <div class="grp"><h3>New players start with</h3><div class="seg">${[1000, 5000, 10000, 50000].map(n => `<button data-do="start:${n}" aria-pressed="${club.config.start === n}">${n0(n)}</button>`).join('')}</div>${sw('open', club.config.open, 'Let everyone open the bank')}</div>
    <div class="grp"><h3>Latest</h3><div class="log">${club.history().slice(0, 14).map(m => { const nm = esc(club.name(m.pid)), o = m.p ? esc(club.name(m.p)) : ''; return m.w === 'got' ? '' : `<div><span>${m.w === 'start' ? nm + ' joined with ' + n0(m.a) : m.w === 'sent' ? n0(-m.a) + ' from ' + nm + ' to ' + o : m.a > 0 ? 'Gave ' + nm + ' ' + n0(m.a) : 'Took ' + n0(-m.a) + ' from ' + nm}</span><span>${new Date(m.t).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</span></div>`; }).join('')}</div></div>`;
  },
  edit() {
    const p = club.players[ui.edit]; if (!p) return SHEETS.bank();
    return head(esc(p.name)) + `<div class="grp"><label for="f-re"><h3>Name</h3></label><div class="row"><input class="field" id="f-re" maxlength="${Club.NAME_MAX}" value="${esc(p.name)}" autocomplete="off"><button class="btn go" style="flex:none" data-do="rename">Save</button></div></div><button class="btn dim" data-do="${ui.sure ? 'remove' : 'sure'}">${A.icon('trash')} ${ui.sure ? 'Yes, delete ' + esc(p.name) + ' and their chips' : 'Delete this player'}</button><button class="btn" data-do="sheet:bank">Back to the bank</button>`;
  },
  across() {
    const l = club.list().filter(p => p.id !== club.me);
    return head('Who\'s across from you?') + `<div class="across">${l.map(p => { const w = club.wallet(p.id); return `<button class="who1" data-do="face:${esc(p.id)}">${A.face(p.av)}<b>${esc(p.name)}</b><span>${w ? n0(w) : 'No chips'}</span></button>`; }).join('')}<button class="who1 new" data-do="newacross">${A.icon('plus')}<b>New player</b></button></div><p>Lay the phone flat between you and hold your cards to look. You both start with up to ${n0(ui.bring)}.</p>`;
  },
  leave() {
    const s = club.table(tid()), f = facing(), i = mySeat(s), chips = i >= 0 ? s.seats[i].stack : 0, busy = s.ph === 'bet' || s.ph === 'rit';
    return head('Leave the table?') + `<p>${f ? 'Everyone takes their chips home.' : `You take ${n0(chips)} chips with you.`}${busy ? (f ? ' The unfinished hand is cancelled.' : s.ph === 'rit' ? ' The all-in runs out once first.' : ' You fold this hand.') : ''}</p><div class="row"><button class="btn" data-do="close">Stay</button><button class="btn go" data-do="leave">Leave</button></div>`;
  },
  ranks() {
    const R = [['Royal flush', 'As Ks Qs Js Ts', 'Ten to ace, one suit'], ['Straight flush', '9h 8h 7h 6h 5h', 'Five in a row, one suit'], ['Four of a kind', 'Qs Qh Qd Qc 4s', ''], ['Full house', 'Ks Kh Kd 7c 7s', 'Three of one, two of another'], ['Flush', 'Ad Jd 8d 6d 2d', 'Any five of one suit'], ['Straight', 'Ts 9h 8c 7d 6s', 'Five in a row'], ['Three of a kind', '8s 8h 8d Kc 3s', ''], ['Two pair', 'As Ah 5d 5c Js', ''], ['Pair', 'Js Jh 9d 6c 2s', ''], ['High card', 'Ah Qd 9s 5c 3h', 'Nothing matches']];
    return head('What beats what') + `<p>Best at the top. In PLO you get four cards and must use exactly two of them with three from the board.</p><div class="hr">${R.map(([n, c, d]) => mini(C(c)) + `<div>${n}${d ? `<small>${d}</small>` : ''}</div>`).join('')}</div>`;
  },
  past() {
    return head('Last hands') + (past.length ? past.map(s => { const w = s.res.win, i = w[0] >= w[1] ? 0 : 1, nm = j => (s.seats[j] ? esc(club.name(s.seats[j].pid)) : 'Player'); return `<div class="past"><b>Hand ${s.hand}, ${s.game === 'plo' ? 'PLO' : 'Hold\'em'}: ${w[0] === w[1] ? 'split ' + n0(s.res.pot) : nm(i) + (w[1 - i] ? ' wins ' + n0(w[i]) + ' of ' : ' wins ') + n0(s.res.pot)}</b>${s.runs ? `<div class="duo">${[0, 1].map(j => `<span>${nm(j)}${mini(E.hole(s, j))}</span>`).join('')}</div>${s.runs.map(r => `<div class="duo">${mini(r.b)}<span>${r.w === 2 ? 'Split' : nm(r.w) + ': ' + esc(r.n[r.w].toLowerCase())}</span></div>`).join('')}` : `<span>${nm(s.res.by)} folded</span>`}</div>`; }).join('') : '<p>Hands you finish on this phone show up here.</p>');
  },
  look() {
    const d = ui.draft, a = d.av, on = k => (a.x || []).includes(k), same = (k, v) => JSON.stringify({ ...a, [k]: v });
    const pick = (t, list, k, draw) => `<div class="grp"><h3>${t}</h3><div class="pick">${list.map((v, i) => draw(v, i)).join('')}</div></div>`, col = (k, c, i, n) => `<button class="col" style="background:${c}" data-do="set:${k}:${i}" aria-pressed="${a[k] === i}" aria-label="${n} ${i + 1}"></button>`;
    const X = { glasses: 'Glasses', shades: 'Shades', beard: 'Beard', stubble: 'Stubble', lashes: 'Lashes', hoops: 'Hoops', freckles: 'Freckles', cap: 'Cap', bow: 'Bow' };
    return head(d.id ? 'Your look' : 'New player') + `<div class="look">${A.face(a, 'happy')}</div>${d.id ? '' : `<div class="grp"><label for="f-name"><h3>Name</h3></label><input class="field" id="f-name" maxlength="${Club.NAME_MAX}" placeholder="Type a name" value="${esc(d.name || '')}" autocomplete="off" autocapitalize="words" enterkeyhint="done"></div>`}
    ${pick('Character', A.KINDS, 'k', k => `<button data-do="set:k:${k}" aria-pressed="${a.k === k}" aria-label="${k === 'me' ? 'Person' : k}">${A.face(k === 'me' ? { ...a, k: 'me' } : { k, c: k === 'cat' ? a.c % 6 : 0 })}</button>`)}
    ${a.k === 'me' ? pick('Skin', A.SKIN, 's', (c, i) => col('s', c, i, 'Skin')) + pick('Hair', A.STYLES, 'h', h => `<button data-do="set:h:${h}" aria-pressed="${a.h === h}" aria-label="${h}">${A.face({ ...a, h, x: [] })}</button>`) + pick('Hair colour', A.HAIR, 'c', (c, i) => col('c', c, i, 'Hair colour')) + pick('Shirt', A.TOPS, 't', (c, i) => col('t', c, i, 'Shirt')) + `<div class="grp"><h3>Extras</h3><div class="seg">${A.EXTRAS.map(k => `<button data-do="extra:${k}" aria-pressed="${on(k)}">${X[k]}</button>`).join('')}</div></div>` : a.k === 'cat' ? pick('Coat', A.COATS, 'c', (c, i) => `<button data-do="set:c:${i}" aria-pressed="${a.c === i}" aria-label="Coat ${i + 1}">${A.face({ k: 'cat', c: i })}</button>`) : ''}
    <button class="btn go" data-do="savelook">${d.id ? 'Save' : 'Create player'}</button>`;
  },
};
const FIELDS = ['f-sign', 'f-amt', 'f-name', 'f-re'];
function drawSheet(force) {
  if (!ui.sheet) return; const el = $('sheet'), a = document.activeElement;
  if (!force && a && el.contains(a) && /INPUT|SELECT/.test(a.tagName)) return; /* never redraw under someone's typing */
  const had = {}; if (!force) FIELDS.forEach(k => { const f = $(k); if (f && f._t) had[k] = f.value; });
  const y = el.scrollTop, xs = [...el.querySelectorAll('.pick')].map(p => p.scrollLeft);
  if (put(el, SHEETS[ui.sheet]())) { el.querySelectorAll('[data-scene]').forEach(b => { const k = b.dataset.scene; b.append(thumbs[k] = thumbs[k] || Scene.paint(k, 210, 110, { line: .82, deep: 60 })); }); el.scrollTop = y; el.querySelectorAll('.pick').forEach((p, i) => { p.scrollLeft = xs[i] || 0; }); for (const k in had) { const f = $(k); if (f) { f.value = had[k]; f._t = 1; } } }
}
let backTo = null;
function sheet(name) { const was = ui.sheet; ui.sheet = name; $('shade').hidden = !name; $('app').inert = !!name; if (name) { if (!was) { backTo = document.activeElement; $('sheet')._h = ''; } drawSheet(true); if (was !== name) $('sheet').scrollTop = 0; $('sheet').focus({ preventScroll: true }); } else if (was && backTo && backTo.isConnected) backTo.focus({ preventScroll: true }); }

/* ---------- moving between screens ---------- */
function go(name) {
  ui.screen = name; ['door', 'lobby', 'game'].forEach(k => { $(k).hidden = k !== name; }); ui.raise = null; ui.tray = -1; moods = {};
  if (name === 'game') { shown = null; queued = null; line = []; reveal = null; $('tbl')._k = ''; } sheet(null); draw();
}
function dress() { const k = skin(); if (document.body.dataset.skin !== k) { document.body.dataset.skin = k; document.querySelector('meta[name=theme-color]').content = getComputedStyle(document.body).getPropertyValue('--edge').trim(); } if (ui.screen !== 'game') world(ui.screen); document.body.classList.toggle('four', ui.four); }
let drawQ = 0;
function draw() { if (drawQ) return; drawQ = 1; Promise.resolve().then(() => { drawQ = 0; if (!club) return; dress(); if (ui.screen === 'door') drawDoor(); else if (ui.screen === 'lobby') { if (club.ready && !club.players[club.me]) { be(null); return; } drawLobby(); } else if (strayed()) { exit(); toast('You left the table'); return; } else { feed(); hearFx(); hearCards(); } drawSheet(); }); }
/* the seat is gone (left, or the bank closed the table): never leave someone staring at it */
function strayed() { if (!club.ready || playing) return false; const s = club.table(tid()); return facing() ? !s.seats.some(Boolean) : mySeat(s) < 0; }
function be(pid) { club.me = pid; keep.set('me', pid); ui.cash = undefined; tellRoom(); go(pid ? 'lobby' : 'door'); }
function enter(t) { club.at = t; keep.set('at', t); tellRoom(); go('game'); club.tick(); }
function exit() { club.at = null; keep.set('at', null); tellRoom(); go('lobby'); }
const tellRoom = () => { if (room && club) room.presence({ pid: club.me || '', at: club.at || '' }).catch(() => {}); };
/* turn cards over for the other phone: m has one bit per card */
function turnOver(m) { const p = ui.pick, s = shown; ui.pick = null; if (!p || !s || s.dk !== p.k || !club.mine(tid(), p.i)) return rest(); snd('card'); const a = club.asked(tid(), 1 - p.i); if (a && !a.ok) club.answer(tid(), p.i, m); else club.show(tid(), p.i, m); rest(); }
/* a tap only counts for the exact moment it was drawn for, so a double tap can never play twice */
const act = (i, k, to) => { const s = club.table(tid()); if (playing || !shown || shown.v !== s.v || s.turn !== i) return; ui.raise = null; const d = part(i, '.dock'); if (d) { d.parentNode.classList.remove('sizing'); put(d, '<div class="wait"></div>'); } club.act(tid(), i, k, to).then(ok => { if (!ok && !playing) rest(); }); };
/* the emote tray opens and closes without waiting for the table */
const paintTray = () => { if (!shown) return; if (!playing) return rest(); document.querySelectorAll('#game .tray').forEach(t => t.remove()); if (ui.tray >= 0) { const d = part(ui.tray, '.dock'); if (d) dock(d, shown, ui.tray, true, true); } };
const seatOf = el => { const b = el.closest('[data-seat]'); return b ? +b.dataset.seat : -1; };
async function once(el, fn) { if (el._busy) return; el._busy = 1; el.disabled = true; try { await fn(); } catch (e) { oops(e); } finally { el._busy = 0; if (el.isConnected) el.disabled = false; } }
function amount() { const f = $('f-amt'), v = f ? Math.floor(Number(f.value)) : ui.bank; if (!(v >= 1 && v <= 1e8)) { toast('Type an amount from 1 to 100,000,000'); return 0; } ui.bank = v; return v; }

const DO = {
  close: () => sheet(null), sheet: (el, k) => sheet(k), door: () => be(null), be: (el, id) => be(id),
  newplayer: () => { ui.draft = { av: { k: 'me', s: 1, h: DEF[club.list().length % 2], c: 1, t: club.list().length % 8, x: [] }, name: '', next: 'be' }; sheet('look'); },
  newacross: () => { DO.newplayer(); ui.draft.next = 'face'; },
  look: () => { ui.draft = { id: club.me, av: JSON.parse(JSON.stringify(player(club.me).av || { k: 'bear' })) }; sheet('look'); },
  set: (el, k, v) => { const f = $('f-name'); if (f) ui.draft.name = f.value; const a = ui.draft.av; a[k] = k === 'k' || k === 'h' ? v : +v; if (k === 'k' && v === 'me') Object.assign(a, { s: a.s ?? 1, h: a.h || 'short', t: a.t ?? 0, x: a.x || [] }); if (a.c === undefined) a.c = 0; if (a.k === 'cat') a.c %= 6; $('sheet')._h = ''; drawSheet(true); },
  extra: (el, k) => { const f = $('f-name'); if (f) ui.draft.name = f.value; const a = ui.draft.av, x = new Set(a.x || []), off = { glasses: 'shades', shades: 'glasses', beard: 'stubble', stubble: 'beard', cap: 'bow', bow: 'cap' }; if (x.has(k)) x.delete(k); else { x.add(k); x.delete(off[k]); } a.x = [...x]; $('sheet')._h = ''; drawSheet(true); },
  savelook: el => once(el, async () => { const d = ui.draft; if (d.id) { await club.setLook(d.id, d.av); sheet(null); return; } const f = $('f-name'); const nm = Club.clean(f.value); if (!nm) { f.focus(); throw { code: 'name', message: 'Type a name first' }; } if (club.find(nm)) throw { code: 'name', message: 'That name is taken. Pick it from the list or type another.' }; const id = await club.create(nm, d.av); if (d.next === 'face') await sitFace(id); else be(id); }),
  bring: () => { const l = bringList(); ui.bring = l[(l.indexOf(ui.bring) + 1) % l.length] || 0; snd('chip'); keep.set('bring', ui.bring); draw(); },
  sit: (el, t) => once(el, async () => { if (!isDuo(t)) return; if (!club.table(t).seats.some(p => p && p.pid === club.me)) await club.sit(t, club.me, Math.min(ui.bring, club.wallet(club.me))); sheet(null); enter(t); }),
  conf: (el, k, v) => { if (!['b72', 'bombEvery', 'bombX', 'bombG'].includes(k)) return; club.setConfig({ [k]: k === 'bombG' ? v || '' : +v }).catch(oops); snd('tick'); drawSheet(true); if (shown && !playing) rest(); },
  face: (el, id) => once(el, () => sitFace(id)), reface: () => { const s = club.table(club.face); if (!s.seats.some(p => p && p.pid === club.me)) { const p = s.seats.find(Boolean); club.me = p.pid; keep.set('me', p.pid); } enter(club.face); },
  askleave: () => { const s = club.table(tid()); if (mySeat(s) < 0) exit(); else sheet('leave'); },
  leave: el => once(el, async () => { const t = tid(); const gone = () => { const s = club.table(t); return t === club.face ? !s.seats.some(Boolean) : mySeat(s) < 0; }; try { if (facing()) await club.clear(t); else await club.leave(t, club.me); } catch (e) { await club.refresh(t); if (!gone()) throw e; } if (club.at) exit(); }),
  act: (el, k) => { snd('tick'); act(seatOf(el), k); },
  openraise: el => { const s = club.table(tid()), i = seatOf(el), l = E.legal(s, i); if (!l || !l.canRaise) return; const adv = ui.clevel > 2 && recOf(s, i), first = adv && adv.to ? Math.max(l.min, Math.min(l.max, adv.to)) : s.st === 0 ? roundTo(s.cur * (s.cur > s.bb ? 3 : 2.5), s, l) : roundTo(s.cur + .5 * (l.pot + l.owe), s, l); ui.raise = { i, v: s.v, to: first }; ui.tray = -1; rest(); },
  unraise: () => { ui.raise = null; rest(); }, size: (el, v) => { if (ui.raise) { ui.raise.to = +v; snd('tick'); rest(); } },
  nudge: (el, d) => { const r = ui.raise, s = club.table(tid()), l = r && E.legal(s, r.i); if (l) { r.to = Math.max(l.min, Math.min(l.max, r.to + d * (s.st ? s.bb : s.sb))); rest(); } },
  raise: () => { const r = ui.raise; if (r) { snd('tick'); act(r.i, 'raise', r.to); } },
  vote: (el, n) => { snd('tick'); club.vote(tid(), seatOf(el), +n); }, show: el => club.show(tid(), seatOf(el)),
  pick: el => { const i = seatOf(el), s = shown; if (!s || !s.dk) return; ui.pick = { i, k: s.dk }; ui.offer = ''; ui.raise = null; ui.tray = -1; snd('pop'); if (s.ph === 'done') club.hold(tid(), i, true); rest(); },
  unpick: () => { const p = ui.pick; ui.pick = null; if (p && shown && shown.ph === 'done') club.hold(tid(), p.i, false); rest(); },
  showall: () => turnOver(15), offer: el => { ui.offer = shown.dk; snd('pop'); club.hold(tid(), seatOf(el), true); rest(); }, unoffer: el => { ui.offer = ''; club.hold(tid(), seatOf(el), false); rest(); },
  want: (el, n) => { ui.offer = ''; snd(+n ? 'chip' : 'pop'); club.want(tid(), seatOf(el), +n); rest(); }, nope: el => { snd('tick'); club.answer(tid(), seatOf(el), 0); rest(); },
  tricks: () => { snd('pop'); sheet('tricks'); }, arm: (el, k) => { const i = mySeat(shown); if (i < 0) return; const on = !club.armed(tid(), i, k); club.arm(tid(), i, k, on); snd(on ? 'chip' : 'tick'); if (on) toast({ blind: 'Next hand: cards face down', straddle: 'Straddle is in for next hand', bomb: 'Bomb pot next hand' }[k]); drawSheet(true); if (!playing) rest(); },
  dark: (el, f) => { const s = shown, i = mySeat(s); if (i < 0 || s.v !== club.table(tid()).v || s.turn === i || s.st > 2) return sheet(null); club.dark(tid(), i, +f); snd('chip'); sheet(null); if (!playing) rest(); },
  clevel: (el, n) => { ui.clevel = +n; keep.set('clevel', +n); drawSheet(true); if (shown && !playing) rest(); },

  tray: el => { const i = seatOf(el); if (!shown || !shown.seats[i] || !club.mine(tid(), i)) return; ui.tray = ui.tray === i ? -1 : i; ui.raise = null; snd('pop'); paintTray(); }, emote: (el, k) => { const i = seatOf(el); ui.tray = -1; paintTray(); emote(i, k, true); }, toss: (el, k) => { const i = seatOf(el); ui.tray = -1; paintTray(); toss(i, k, true); },
  top: (el, n) => club.topUp(tid(), seatOf(el), +n), topme: (el, n) => { club.topUp(tid(), mySeat(club.table(tid())), +n); sheet(null); toast(n0(+n) + ' lands next hand'); },
  beg: el => once(el, async () => { const i = seatOf(el), pid = i >= 0 ? club.table(tid()).seats[i].pid : club.me; await club.ask(pid, 1000); }),
  game: (el, n) => { n = +n; if (n > 0) ui.plo = n; club.setGame(n).catch(oops); toast(n === 0 ? 'Hold\'em from the next hand' : n < 0 ? 'PLO from the next hand' : `PLO for ${n} hand${n === 1 ? '' : 's'}, starting next hand`); },
  plon: (el, d) => { ui.plo = Math.max(1, Math.min(99, (ui.plo > 0 ? ui.plo : 1) + +d)); drawSheet(true); },
  stakes: (el, a, b) => { club.setConfig({ sb: +a, bb: +b }).catch(oops); toast(`${a}/${b} from the next hand`); }, skin: (el, k) => { club.setConfig({ theme: k }).catch(oops); draw(); }, start: (el, n) => club.setConfig({ start: +n }).catch(oops),
  sign: () => { const v = Array.from($('f-sign').value.replace(/\s+/g, ' ').trim()).slice(0, 24).join(''); $('f-sign').blur(); club.setConfig({ sign: v }).catch(oops); toast(v ? 'Saved' : 'Back to your names'); drawSheet(true); },
  flip: (el, k) => { if (k === 'ask') club.setConfig({ ask: !club.config.ask }).catch(oops); else if (k === 'open') club.setConfig({ open: !club.config.open }).catch(oops); else { ui[k] = !ui[k]; keep.set(k, ui[k]); if (k === 'sound' && ui.sound) { wake(); snd('turn'); } } dress(); drawSheet(true); if (shown && !playing) rest(); },
  amt: (el, n) => { ui.bank = +n; drawSheet(true); },
  give: (el, id, d) => once(el, async () => { const a = amount(); if (!a) return; const n = await club.give(id, a * +d); snd('chip'); toast(n > 0 ? `Gave ${club.name(id)} ${n0(n)}` : n < 0 ? `Took ${n0(-n)} from ${club.name(id)}` : `${club.name(id)} has nothing to take`); }),
  grant: (el, id, n) => once(el, async () => { await club.give(id, +n); toast(`Gave ${club.name(id)} ${n0(+n)}`); }),
  send: el => once(el, async () => { const a = amount(); if (!a) return; ui.from = $('f-from').value; ui.to = $('f-to').value; if (ui.from === ui.to) return toast('Pick two different players'); const n = await club.send(ui.from, ui.to, a); toast(n ? `Moved ${n0(n)} to ${club.name(ui.to)}` : `${club.name(ui.from)} has nothing to move`); }),
  shut: (el, t) => once(el, async () => { await club.clear(t); toast('Table closed. Chips are home.'); }), edit: (el, id) => { ui.edit = id; ui.sure = 0; sheet('edit'); },
  invite: async () => { if (navigator.share) { try { await navigator.share({ title: 'Pocket Pair', url: invite }); return; } catch (e) { if (e && e.name === 'AbortError') return; } } try { await navigator.clipboard.writeText(invite); toast('Link copied'); } catch (e) { toast('Could not copy the link'); } },
  rename: el => once(el, async () => { await club.rename(ui.edit, $('f-re').value); toast('Saved'); sheet('bank'); }), sure: () => { ui.sure = 1; drawSheet(true); }, remove: el => once(el, async () => { const n = club.name(ui.edit); await club.remove(ui.edit); toast('Deleted ' + n); sheet('bank'); }),
};
async function sitFace(id) {
  const t = club.face, me = club.me, sat = p => club.table(t).seats.some(q => q && q.pid === p); if (club.wallet(id) < 1 && !sat(id)) throw { code: 'chips', message: club.name(id) + ' has no chips. Give them some in the bank.' };
  if (club.table(t).seats.some(q => q && q.pid !== me && q.pid !== id)) await club.clear(t);
  if (!sat(me)) await club.sit(t, me, Math.min(ui.bring, club.wallet(me))); if (!sat(id)) await club.sit(t, id, Math.min(ui.bring, club.wallet(id))); enter(t);
}
document.addEventListener('click', e => { wake(); const el = e.target.closest('[data-do]'); if (!el) { if (e.target.id === 'shade') sheet(null); if (ui.tray >= 0 && !e.target.closest('.tray')) { ui.tray = -1; paintTray(); } return; } const [k, ...a] = el.dataset.do.split(':'); if (DO[k]) DO[k](el, ...a); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && ui.sheet) sheet(null); if (e.key === 'Enter' && e.target.id === 'f-name') { e.preventDefault(); e.target.blur(); } });
document.addEventListener('input', e => { const t = e.target; t._t = 1; if (t.type === 'range' && ui.raise) { const s = club.table(tid()), l = E.legal(s, ui.raise.i); if (!l) return; t._drag = 1; const f = +t.value / 1000; /* gentle at the small end, where most bets are */ const x = l.min + (l.max - l.min) * f; ui.raise.to = f >= .995 ? l.max : f <= .005 ? l.min : roundTo(x, s, l); rest(); } if (t.id === 'f-amt') { const v = Math.floor(+t.value); if (v >= 1 && v <= 1e8) ui.bank = v; } });
document.addEventListener('change', e => { const t = e.target; if (t.type === 'range') { t._drag = 0; rest(); } if (t.id === 'f-from') ui.from = t.value; if (t.id === 'f-to') ui.to = t.value; if (t.id === 'f-amt') { t.blur(); drawSheet(true); } });
/* hold your cards to look at them */
const holds = new Map();
document.addEventListener('pointerdown', e => { const h = e.target.closest && e.target.closest('.hand'); if (h && h.classList.contains('pick')) { const c = e.target.closest('.card'); if (c) { e.preventDefault(); wake(); turnOver(1 << [...h.children].indexOf(c)); } return; } if (h && h.dataset.blind) { e.preventDefault(); wake(); snd('card'); club.look(tid(), seatOf(h)); if (!playing) rest(); return; } if (!h || !h.dataset.hide) return; holds.set(e.pointerId, h); h.classList.add('peek'); snd('card'); if (!playing) rest(); });
['pointerup', 'pointercancel'].forEach(k => document.addEventListener(k, e => { const h = holds.get(e.pointerId); if (!h) return; holds.delete(e.pointerId); if (![...holds.values()].includes(h)) h.classList.remove('peek'); if (!playing) rest(); }));
document.addEventListener('contextmenu', e => { if (!/INPUT/.test(e.target.tagName)) e.preventDefault(); });
document.addEventListener('gesturestart', e => e.preventDefault());

/* ---------- starting up ---------- */
function begin(store, o) {
  shared = !!store.shared; const dev = keep.get('dev', null) || Club.uid(); keep.set('dev', dev);
  club = new Club(store, { dev, boss: o.boss, onFail: oops, onError: oops, onChange: what => { if (what === 'players') payday(); if (!settled && club.ready) { settled = true; clearTimeout(slow); resume(); } draw(); },
    push: (id, s) => { if (room && isDuo(id)) { const m = { id, s }; if (new Blob([JSON.stringify(m)]).size < 3900) room.emit('s', m).catch(() => {}); } } });
  let settled = false; const slow = setTimeout(() => { if (!club.ready) put($('doorsay'), 'Still connecting. Check your signal.'); }, 10000);
  window.club_ = club; club.start(); drawDoor(); dress();
}
/* pick up exactly where this phone left off */
function resume() { const me = keep.get('me', null), at = keep.get('at', null); if (me && club.players[me]) { club.me = me; const t = at && (isDuo(at) || at === club.face) ? at : null; if (t && club.table(t).seats.some(p => p && p.pid === me)) enter(t); else be(me); } else { go('door'); } tellRoom(); }
function payday() { if (!club.me || !club.players[club.me]) return; const led = club.players[club.me].led || {}, ids = Object.keys(led).filter(k => led[k] && (led[k].w === 'bank' || led[k].w === 'got') && led[k].a > 0); if (ui.cash && ui.cash.who === club.me) { const add = ids.filter(k => !ui.cash.ids.has(k)).reduce((n, k) => n + led[k].a, 0); if (add && !ui.sheet) { toast('You got ' + n0(add) + ' chips'); snd('win'); confetti({ x: innerWidth / 2, y: innerHeight / 3 }); } } ui.cash = { who: club.me, ids: new Set(ids) }; }
async function boot() {
  put($('b-tune'), A.icon('menu')); world('door');
  const local = () => { let box = null; try { box = window.localStorage; } catch (e) { box = null; } begin(new Stores.LocalStore(box), { boss: true }); };
  const net = window.POCKET_NET, h = new URLSearchParams(location.hash.slice(1)), code = h.get('t') || keep.get('code', null), key = h.get('bank') || keep.get('bankkey', null);
  if (net && code) {
    const st = new NetStore({ ...net, code, denied: () => put($('doorsay'), 'That link does not open a table. Ask for a new one.') });
    invite = location.origin + location.pathname + '#t=' + encodeURIComponent(code);
    keep.set('code', code); if (key) keep.set('bankkey', key);
    begin(st, { boss: false });
    if (key) st.boss(key).then(ok => { if (ok) { club.boss = true; draw(); } }, () => {});
    return;
  }
  const cl = window.claude; if (!cl || typeof cl.use !== 'function') return local();
  const wait = setTimeout(() => put($('doorsay'), 'Still connecting. Check your signal.'), 10000);
  const db = await cl.use('db').catch(() => null); clearTimeout(wait); if (!db) return local();
  begin(new Stores.DbStore(db), { boss: false });
  cl.use('user').then(async u => { owner = u ? await u.isOwner().catch(() => null) : null; club.boss = owner === true || owner === null; draw(); }, () => { club.boss = true; draw(); });
  cl.use('room').then(r => { if (!r) return; room = r; tellRoom();
    const bad = () => { room = null; club.here = null; draw(); }; let up = false;
    r.onConnection(c => { up = c; club.here = c ? (pid, t) => r.peers().some(p => p.kind === 'viewer' && p.presence && p.presence.pid === pid && (!t || p.presence.at === t)) : null; if (c) tellRoom(); club.tick(); draw(); }, bad);
    r.onPeers(() => { if (up) { club.tick(); draw(); } });
    r.on('s', m => { if (!m.sameTab && m.data && isDuo(m.data.id)) club.adopt(m.data.id, m.data.s, 'push'); });
    r.on('fx', m => { if (m.sameTab || !m.data || !shown) return; const i = shown.seats.findIndex(p => p && p.pid === m.data.pid); if (i < 0) return; if (typeof m.data.e === 'string') emote(i, m.data.e); else if (typeof m.data.k === 'string') toss(i, m.data.k); });
  }, () => {});
  /* safety net: if live updates go quiet, ask for the table now and then */
  let n = 0; setInterval(() => { if (document.hidden || !club || !isDuo(club.at)) return; if (!room || !room.connected() || ++n % 4 === 0) club.refresh(club.at); }, 3500);
}
document.addEventListener('visibilitychange', () => { if (document.hidden || !club) return; if (club.at) club.refresh(club.at); club.tick(); draw(); });
let sizeT; const eyes = new ResizeObserver(() => { fit(); clearTimeout(sizeT); sizeT = setTimeout(() => { world(ui.screen); fit(); }, 120); }); eyes.observe($('mid')); eyes.observe($('app')); addEventListener('resize', () => { fit(); clearTimeout(sizeT); sizeT = setTimeout(() => { world(ui.screen); fit(); }, 120); });
boot();
})();
