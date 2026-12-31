/* Pocket Pair: the coach. It is only ever told what the player can see: their cards, the board and the betting.
   How it thinks: guess the other hand from the betting, play the rest of the board out many times against that guess,
   then compare folding, calling, checking and a sensible bet, and say the best one in plain words. */
(function (root) {
'use strict';
/* ---------- a quick hand rater, same numbers as the engine's rate() ---------- */
const STR = new Int8Array(8192).fill(-1);
for (let m = 0; m < 8192; m++) { for (let h = 12; h >= 4; h--) if (((m >> (h - 4)) & 31) === 31) { STR[m] = h; break; } if (STR[m] < 0 && (m & 0x100F) === 0x100F) STR[m] = 3; }
const hi = m => 31 - Math.clz32(m);
function best(m, k, v) { for (let i = 0; i < k; i++) { if (m) { const h = hi(m); v = v * 16 + h; m &= ~(1 << h); } else v *= 16; } return v; }
const five = [1, 16, 256, 4096, 65536, 1048576];
const sm = [0, 0, 0, 0], sn = [0, 0, 0, 0];
function rate(c, n) {
  let c1 = 0, c2 = 0, c3 = 0, c4 = 0; sm[0] = sm[1] = sm[2] = sm[3] = sn[0] = sn[1] = sn[2] = sn[3] = 0;
  for (let i = 0; i < n; i++) { const r = 1 << (c[i] >> 2), s = c[i] & 3; c4 |= c3 & r; c3 |= c2 & r; c2 |= c1 & r; c1 |= r; sm[s] |= r; sn[s]++; }
  let f = -1; for (let s = 0; s < 4; s++) if (sn[s] >= 5) f = s;
  if (f >= 0) { const h = STR[sm[f]]; if (h >= 0) return (8 * 16 + h) * five[4]; }
  if (c4) { const h = hi(c4); return best(c1 & ~(1 << h), 1, 7 * 16 + h) * five[3]; }
  if (c3) { const h = hi(c3), p = c2 & ~(1 << h); if (p) return ((6 * 16 + h) * 16 + hi(p)) * five[3]; }
  if (f >= 0) return best(sm[f], 5, 5);
  const st = STR[c1]; if (st >= 0) return (4 * 16 + st) * five[4];
  if (c3) { const h = hi(c3); return best(c1 & ~(1 << h), 2, 3 * 16 + h) * five[2]; }
  if (c2) { const h = hi(c2), q = c2 & ~(1 << h); if (q) { const g = hi(q); return best(c1 & ~(1 << h) & ~(1 << g), 1, (2 * 16 + h) * 16 + g) * five[2]; } return best(c1 & ~(1 << h), 3, 16 + h) * 16; }
  return best(c1, 5, 0);
}
const buf = [0, 0, 0, 0, 0, 0, 0], T3 = [];
for (let a = 0; a < 5; a++) for (let b = a + 1; b < 5; b++) for (let c = b + 1; c < 5; c++) T3.push([a, b, c]);
function strength(hole, board, game) {
  const nb = board.length;
  if (game !== 'plo') { buf[0] = hole[0]; buf[1] = hole[1]; for (let i = 0; i < nb; i++) buf[i + 2] = board[i]; return rate(buf, nb + 2); }
  let top = -1;
  for (const t of T3) { if (t[2] >= nb) continue; buf[2] = board[t[0]]; buf[3] = board[t[1]]; buf[4] = board[t[2]];
    for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) { buf[0] = hole[i]; buf[1] = hole[j]; const v = rate(buf, 5); if (v > top) top = v; } }
  return top;
}
const cat = v => Math.floor(v / five[5]);

/* ---------- starting hands: how each ranks from 0 (worst) to 1 (best) ---------- */
const PRE = /*PRE*/[49.7,11.9,16.1,17.6,14.9,16.4,20.1,26.1,37,45.7,54.3,67.4,79,1.4,61.6,23.4,24.6,20.4,17.9,24.9,33,39.7,49,57.6,68.6,82.4,2.3,6.8,73.5,32.7,28.5,27.3,29.7,33.3,42.7,51.9,63.2,72.2,84.6,4.1,9.5,14.3,83.9,36.3,36.7,38.2,39.4,45.4,56.4,65.6,74.2,86.1,0.5,7.7,11.3,18.6,90.4,43.9,45.1,46.9,49.3,58.2,65.9,77.8,86.4,3.2,5,13.4,19.5,27.9,94.5,52.2,57.9,58.5,63.5,70.7,80.2,88.2,5.9,8.6,12.5,21.9,31.2,35.7,96.8,62.9,67.1,71.9,77.2,82.7,90.8,10.4,15.5,17,24,30.3,40.3,48.4,97.5,73.9,77.5,84.3,87.6,92.6,21,22.8,25.5,26.7,34.8,44.5,52.8,60.9,98,84.9,87.9,91.4,94.1,29.1,32.1,33.9,37.6,41.2,46.3,57,64.1,72.9,98.4,91.1,93.8,96.1,38.8,42.1,43.3,47.5,50.4,53.7,60,70.1,78.4,81.7,98.9,94.9,96.4,51.3,54.9,55.8,59.1,62.3,65,69.2,75.7,83.3,87,89.7,99.3,97.1,66.5,68,71.3,76.6,74.8,79.6,80.8,85.5,88.8,92,93.2,95.5,99.8]/*END*/;
const PLOW = /*PLOW*/{w:[0.3031,0.2837,0.0047,0.0099,0.0845,0.0126,0.0411,-0.0325,0.0057,-0.0069,0.0338,0.004,-0.0096],q:[0.394,0.408,0.416,0.423,0.428,0.433,0.437,0.442,0.446,0.449,0.453,0.456,0.459,0.462,0.465,0.468,0.471,0.473,0.476,0.479,0.481,0.484,0.487,0.489,0.492,0.495,0.498,0.5,0.503,0.506,0.509,0.512,0.516,0.519,0.523,0.526,0.53,0.535,0.54,0.545,0.55,0.557,0.565,0.573,0.583,0.596,0.61,0.63,0.659]}/*END*/;
function kind(h) { let a = h[0] >> 2, b = h[1] >> 2; if (a < b) [a, b] = [b, a]; return a === b || (h[0] & 3) !== (h[1] & 3) ? a * 13 + b : b * 13 + a; }
/* what makes a four-card hand good: pairs, suits with a high top card, and ranks that work together */
function shape(h) {
  const r = h.map(c => c >> 2).sort((a, b) => b - a), cnt = {}, su = [[], [], [], []]; r.forEach(x => { cnt[x] = (cnt[x] || 0) + 1; }); h.forEach(c => su[c & 3].push(c >> 2));
  const pairs = Object.keys(cnt).filter(k => cnt[k] === 2).map(Number), trips = Object.values(cnt).some(x => x > 2) ? 1 : 0, u = [...new Set(r)]; let link = 0, dang = 0;
  for (let i = 0; i < u.length; i++) { let near = 0; for (let j = 0; j < u.length; j++) if (i !== j) { const d = Math.abs(u[i] - u[j]); if (d <= 4) { link += (5 - d) / 2; near = 1; } } if (!near && u[i] < 11) dang++; }
  let suit = 0, nut = 0, flat = 0; for (const s of su) { if (s.length >= 2) { suit++; if (Math.max(...s) === 12) nut++; } if (s.length > 2) flat++; }
  return [1, r.reduce((a, b) => a + b, 0) / 48, u.includes(12) ? 1 : 0, pairs.length ? 1 : 0, pairs.length ? Math.max(...pairs) / 12 : 0, pairs.includes(12) ? 1 : 0, pairs.length > 1 ? 1 : 0, trips, link / 9, dang, suit, nut, flat];
}
const ploRaw = h => shape(h).reduce((s, x, i) => s + x * PLOW.w[i], 0);
function pre(h, game) {
  if (game !== 'plo') return PRE[kind(h)] / 100;
  const x = ploRaw(h), q = PLOW.q; let i = 0; while (i < q.length && q[i] < x) i++; return i / q.length;
}

/* ---------- draws ---------- */
function draws(hole, board, game) {
  if (board.length < 3 || board.length > 4) return null;
  const seen = new Set([...hole, ...board]), now = strength(hole, board, game), c0 = cat(now), left = 52 - seen.size; let fl = 0, st = 0, both = 0, full = 0, fs = -1; const ranks = new Set();
  for (let c = 0; c < 52; c++) {
    if (seen.has(c)) continue; const b = board.concat(c), v = strength(hole, b, game), k = cat(v); if (k <= c0 || k < 4) continue;
    if (game !== 'plo' && b.length === 5 && v <= rate(b, 5)) continue; /* the board alone does not count as your draw */
    if (k === 5 || k === 8) { fl++; fs = c & 3; if (k === 8 || straightWith(hole, b, game)) both++; } else if (k === 4) { st++; ranks.add(c >> 2); } else full++;
  }
  const outs = fl + st + full; if (!outs) {
    if (c0 === 0 && game !== 'plo' && board.length === 3) { const top = Math.max(...board.map(c => c >> 2)), over = hole.filter(c => c >> 2 > top).length; if (over === 2) return { outs: 6, name: 'Two overcards', big: 0, soft: 1, hit1: 6 / left, hit2: 1 - (left - 6) * (left - 7) / (left * (left - 1)) }; }
    return null;
  }
  let name = '', nut = false;
  if (fl) { const out = new Set(board.filter(c => (c & 3) === fs).map(c => c >> 2)); let top = 12; while (out.has(top)) top--; nut = hole.includes(top * 4 + fs); }
  const sAll = st + both, sName = game === 'plo' && sAll > 8 ? 'wrap' : ranks.size >= 2 || sAll >= 6 ? (openEnded(hole, board, game) ? 'open-ended straight draw' : 'double gutshot') : 'gutshot';
  if (fl && st) name = (nut ? 'nut ' : '') + 'flush draw + ' + (sName === 'open-ended straight draw' ? 'straight draw' : sName); else if (fl) name = (nut ? 'nut ' : '') + 'flush draw'; else if (st) name = sName; else name = 'full house draw';
  return { outs, name: name[0].toUpperCase() + name.slice(1), nut, fl, st, full, big: outs >= 8 && (fl || st) ? 1 : 0, hit1: outs / left, hit2: board.length === 3 ? 1 - (left - outs) * (left - outs - 1) / (left * (left - 1)) : 0 };
}
function straightWith(hole, b, game) { const f = game === 'plo' ? sets(hole, b) : [hole.concat(b)]; return f.some(s => STR[s.reduce((m, c) => m | 1 << (c >> 2), 0)] >= 0); }
function sets(hole, b) { const o = []; for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) for (const t of T3) if (t[2] < b.length) o.push([hole[i], hole[j], b[t[0]], b[t[1]], b[t[2]]]); return o; }
function openEnded(hole, board, game) { const run = m => { for (let h = 11; h >= 3; h--) if (((m >> (h - 3)) & 15) === 15) return true; return false; }; const mask = l => l.reduce((m, c) => m | 1 << (c >> 2), 0);
  if (game !== 'plo') return run(mask(hole.concat(board))); for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) if (run(mask([hole[i], hole[j], ...board]))) return true; return false; }

/* how many draws the board offers: 0 dry, 1 some, 2 wet */
function texture(board) {
  if (board.length < 3) return 0; const s = [0, 0, 0, 0], r = [...new Set(board.map(c => c >> 2))].sort((a, b) => a - b); board.forEach(c => s[c & 3]++);
  const suit = Math.max(...s); let link = 0; for (let i = 1; i < r.length; i++) if (r[i] - r[i - 1] <= 2) link++;
  return Math.min(2, (suit >= 3 ? 2 : suit === 2 ? 1 : 0) + (link >= 2 ? 1 : 0) + (link === 1 && suit === 2 && r[r.length - 1] > 5 ? .4 : 0) | 0);
}

/* ---------- a repeatable dice roll, so the advice never flickers ---------- */
function dice(seed) { let a = seed >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

/* play the board out many ways against a spread of possible hands */
function deal(v) {
  const size = v.game === 'plo' ? 4 : 2, gone = new Set([...v.hole, ...v.board]), left = []; for (let c = 0; c < 52; c++) if (!gone.has(c)) left.push(c);
  const roll = dice(v.hole.concat(v.board).reduce((a, c) => Math.imul(a, 53) + c + 1 | 0, 7)), N = v.game === 'plo' ? 170 : 300, need = 5 - v.board.length, opp = [];
  if (size === 2 && need === 0) { for (let i = 0; i < left.length; i++) for (let j = i + 1; j < left.length; j++) opp.push([left[i], left[j]]); }
  else while (opp.length < N) { const h = new Set(); while (h.size < size) h.add(left[roll() * left.length | 0]); opp.push([...h]); }
  const runs = []; if (!need) runs.push([]); else if (need === 1) left.forEach(c => runs.push([c]));
  else { const laps = v.game === 'plo' ? 2 : 4; for (let l = 0; l < laps; l++) for (const c of left) { const x = [c]; while (x.length < need) { const d = left[roll() * left.length | 0]; if (!x.includes(d)) x.push(d); } runs.push(x); } }
  const n = opp.length, q = new Float64Array(n), cnt = new Float64Array(n), h = new Float64Array(n); let meUp = 0, meN = 0;
  for (const x of runs) {
    const b = v.board.concat(x), mine = strength(v.hole, b, v.game), val = [];
    for (let j = 0; j < n; j++) { if (opp[j].some(c => x.includes(c))) continue; const s = strength(opp[j], b, v.game); val.push([s, j]); const w = mine > s ? 1 : mine === s ? .5 : 0; q[j] += w; cnt[j]++; meUp += w; meN++; }
    val.sort((a, c) => a[0] - c[0]); for (let i = 0; i < val.length;) { let k = i; while (k < val.length && val[k][0] === val[i][0]) k++; const mid = (i + k) / 2 / val.length; for (; i < k; i++) h[val[i][1]] += mid; }
  }
  for (let j = 0; j < n; j++) if (cnt[j]) { q[j] /= cnt[j]; h[j] /= cnt[j]; } else q[j] = .5;
  return { opp, q, h, me: meUp / meN, n };
}

/* ---------- what the betting says about the other hand ---------- */
const soft = (x, at, w) => 1 / (1 + Math.exp((at - x) / w));
function weigh(v, d) {
  const w = new Float64Array(d.n).fill(1), p = d.opp.map(o => pre(o, v.game)), him = 1 - v.me, log = v.log || [];
  const place = () => { const ix = [...w.keys()].sort((a, b) => d.h[a] - d.h[b]), r = new Float64Array(d.n); let sum = 0, all = 0; w.forEach(x => { all += x; }); ix.forEach(j => { r[j] = (sum + w[j] / 2) / all; sum += w[j]; }); return r; };
  for (const [st, seat, k, n, pot, to] of log) {
    if (seat !== him) continue;
    if (st === 0) {
      const R = to / v.bb;
      if (k === 'raise') { const top = R <= 4 ? .72 : R <= 14 ? .2 : R <= 40 ? .08 : v.deep < 25 ? .25 : .06; for (let j = 0; j < d.n; j++) w[j] *= .02 + soft(p[j], 1 - top, .05); }
      else if (k === 'call') { const top = R <= 1 ? .95 : R <= 4 ? .62 : R <= 14 ? .3 : .12; for (let j = 0; j < d.n; j++) w[j] *= (.03 + soft(p[j], 1 - top, .06)) * (p[j] > .95 ? .4 : 1); }
      continue;
    }
    /* earlier streets are read more loosely, because the board has moved on since */
    const r = place(), late = st === v.st ? 1 : .6, size = n / Math.max(1, pot), was = log.some(e => e[0] === st && e[1] !== him && e[2] === 'raise');
    for (let j = 0; j < d.n; j++) {
      let x = 1; const y = r[j];
      if (k === 'raise') { const top = was ? .28 : Math.max(.3, .6 - .22 * Math.min(1.3, size)); x = .12 + soft(y, 1 - top, .05) + (y < .25 ? .22 : 0); }
      else if (k === 'call') { const top = 1 / (1 + size) + .05; x = .06 + soft(y, 1 - top, .06); if (y > .93) x *= .6; }
      else if (k === 'check') x = y > .8 ? .55 : 1;
      w[j] *= late === 1 ? x : Math.pow(x, late);
    }
  }
  return w;
}

/* ---------- picking the play ---------- */
const clean = (x, v) => { const u = v.sb || 1; return Math.max(v.min, Math.min(v.max, Math.round(x / u) * u)); };
function read(v) {
  const d = v.board.length ? deal(v) : null, dr = draws(v.hole, v.board, v.game), tex = texture(v.board), out = { draw: dr, tex, st: v.st };
  let pct; if (!d) pct = pre(v.hole, v.game); else { let under = 0; for (let j = 0; j < d.n; j++) under += d.h[j] < d.me - 1e-9 ? 1 : Math.abs(d.h[j] - d.me) < 1e-9 ? .5 : 0; pct = under / d.n; }
  out.pct = pct; out.score = Math.max(1, Math.min(10, Math.ceil(pct * 10 + 1e-9)));
  if (!v.turn) return out;
  const D = d || deal(v), w = weigh(v, D); let all = 0, eq = 0; for (let j = 0; j < D.n; j++) { all += w[j]; eq += w[j] * D.q[j]; } eq /= all;
  const back = Math.max(0, v.owe - v.call), P = v.pot - back, c = v.call, ip = v.st === 0 ? !v.button : v.button, river = v.st === 3, shut = c >= v.stack || v.other === 0;
  out.eq = eq; out.need = c ? c / (P + c) : 0;
  const outs = dr && !dr.soft ? dr.outs : 0;
  let r = river || shut ? 1 : ip ? .99 : .9; if (!river && !shut) { if (outs >= 8) r *= ip ? 1.12 : 1.06; else if (eq < .36 && outs < 4) r *= .84; else if (eq > .65) r *= 1.03; }
  const passive = v.canCheck ? Math.min(.98, r * eq) * P : Math.min(.98, r * eq) * (P + c) - c; let act = v.canCheck ? 'check' : passive > 0 ? 'call' : 'fold', ev = Math.max(v.canCheck ? passive : 0, passive), to = 0;
  if (v.st === 0) return Object.assign(out, preflop(v, out, act));
  if (v.canRaise) {
    /* the last to raise before the flop gets more respect on a dry one */
    const pf = (v.log || []).filter(e => e[0] === 0 && e[2] === 'raise').pop(), lead = v.st === 1 && tex === 0 && pf && pf[1] === v.me;
    const ix = [...D.h.keys()].sort((a, b) => D.h[b] - D.h[a]), sizes = v.bet ? (v.st === 1 ? [[.33, .5, .7][tex]] : v.st === 2 ? [.5, .7] : [.4, .75]) : [0];
    for (const k of sizes) {
      let t = v.bet ? k * P : (v.game === 'plo' ? 3.2 : ip ? 3 : 3.5) * v.cur; t = clean(t, v); if (t - v.mine > .6 * v.stack && v.allIn) t = v.max;
      const put = t - v.mine, more = Math.min(t - v.his, v.other), last = put >= v.stack || more >= v.other, stay = Math.max(.2, Math.min(.95, P / (P + put) + (river ? .03 : lead ? .02 : .08))) * all;
      let used = 0, sum = 0, re = 0; const reW = last ? 0 : .13 * stay; let reQ = 0, reN = 0; for (const j of ix) { if (reN >= reW) break; reN += w[j]; reQ += w[j] * D.q[j]; } const flat = reN ? reQ / reN : 1;
      for (const j of ix) { if (used >= stay) break; const x = Math.min(w[j], stay - used); used += x; const real = river || last ? 1 : ip ? 1 : .93; let e = D.q[j] * real * (P + put + more) - put; if (used <= reW && flat < .42) e = -put; sum += x * e; }
      const val = ((all - used) * P + sum) / all; if (val > ev + (v.bet ? .02 : .08) * P) { ev = val; act = v.bet ? 'bet' : 'raise'; to = t; let ce = 0; used = 0; for (const j of ix) { if (used >= stay) break; const x = Math.min(w[j], stay - used); used += x; ce += x * D.q[j]; } out.called = ce / used; }
    }
  }
  return Object.assign(out, { act, to }, why(v, out, act, outs, tex, river, ip));
}
/* before the flop: ranges coaches teach for two players, then plain odds once the raises get big */
function preflop(v, o, odds) {
  const p = o.pct, R = v.cur / v.bb, plo = v.game === 'plo', deep = Math.min(v.stack + v.mine, v.other + v.his) / v.bb, raises = (v.log || []).filter(e => e[0] === 0 && e[2] === 'raise').length, say = (act, t, w) => ({ act, to: t ? clean(t, v) : 0, why: w });
  if (!raises && v.owe) {
    if (!plo && deep <= 10) return p > .42 && v.canRaise ? say('raise', v.max, 'Short stack. Shove good hands, fold the rest.') : v.canRaise ? say('fold', 0, 'Short stack and weak cards. Wait for better.') : say(odds, 0, 'Getting a good price.');
    if (p > (plo ? .2 : .25) && v.canRaise) return say('raise', 3 * v.cur, p > .8 ? 'Strong start. Build the pot.' : v.button ? 'You act last after the flop, so play most hands.' : 'Good enough to raise over the straddle.');
    if (v.b72 >= 5 && !plo && v.hole.map(c => c >> 2).sort((a, b) => a - b).join() === '0,5' && v.canRaise && v.button) return say('raise', 3 * v.cur, 'Worst hand in poker, but the 7-2 bounty makes a bluff worth it.');
    return say('fold', 0, 'One of the weakest starts. Let it go.');
  }
  if (!raises) return p > (plo ? .7 : .62) && v.canRaise ? say('raise', 4 * v.cur, 'They only called. Raise your good hands.') : say('check', 0, 'See the flop for free.');
  if (shutIn(v)) return say(odds === 'check' ? 'call' : odds, 0, odds === 'fold' ? 'Not enough chance for that price.' : 'You have the odds to call.');
  const re = raises === 1 ? (plo ? .92 : .9) : raises === 2 ? .955 : .985;
  if (p > re && v.canRaise) { const t = raises === 1 ? 3.4 * v.cur : 2.4 * v.cur; return say('raise', t - v.mine > .4 * v.stack && v.allIn ? v.max : t, 'Premium hand. Raise while they\'ll still pay.'); }
  const floor = raises === 1 ? (R <= 2.2 ? .25 : R <= 3.2 ? .42 : R <= 4.6 ? .58 : R <= 8 ? .75 : .86) : raises === 2 ? (R <= 11 ? .66 : .8) : .93;
  if (p > floor - (plo ? .1 : 0) && (o.eq > o.need || raises === 1)) return say('call', 0, raises === 1 ? 'Good enough to see a flop.' : 'Strong enough to call, not to go bigger.');
  return say('fold', 0, 'Too weak for that raise.');
}
const shutIn = v => v.call >= v.stack || v.other === 0;
function why(v, o, act, outs, tex, river, ip) {
  const e = Math.round(o.eq * 100), n = Math.round(o.need * 100); let w = '';
  if (act === 'bet') w = o.called > .5 ? (tex === 2 && !river ? 'Likely ahead. Charge the draws.' : 'Likely ahead. Worse hands can pay you.') : outs >= 4 ? 'Win it now, or hit your draw.' : river ? 'You can\'t win by checking. Tell a strong story.' : 'Put them to a decision.';
  else if (act === 'raise') w = o.called > .5 ? 'You\'re well ahead. Get more in.' : outs >= 4 ? 'Big draw. They may fold, and you can still hit.' : 'They look weak here. Push back.';
  else if (act === 'check') w = river ? (o.eq > .45 ? 'Only better hands would call. Show it down.' : 'Not worth a bet. Hope to see a cheap showdown.') : outs >= 4 ? 'Take the next card for free.' : o.eq > .62 ? 'Good hand. Keep it small and let them bluff.' : o.eq > .45 ? 'Decent, not great. Keep the pot small.' : 'Not much here. See a free card.';
  else if (act === 'call') w = `Win about ${e}%, only need ${n}%.`;
  else w = outs >= 4 ? 'The price is too high to chase.' : `Win about ${e}%, but you need ${n}%.`;
  return { why: w };
}
/* the only door between the table and the coach. The shuffle and the other hand never go through it. */
function view(s, i, E) {
  const me = s.seats[i], op = s.seats[1 - i], l = E.legal(s, i), bet = s.ph === 'bet';
  return { game: s.game, st: s.st, board: s.board.slice(), hole: E.hole(s, i), turn: !!l, me: i, button: s.btn === i, bb: s.bb, sb: s.sb, b72: s.bt ? s.bt / s.bb : 0, cur: s.cur, mine: me.bet, his: op ? op.bet : 0, stack: me.stack, other: op ? op.stack : 0,
    deep: op ? Math.min(me.stack + me.bet, op.stack + op.bet) / s.bb : 0, log: bet && s.log && s.log.h === s.hand ? s.log.a : [], ...(l || {}) };
}
const Coach = { view, rate, strength, pre, kind, shape, draws, texture, deal, weigh, read };
if (typeof module !== 'undefined' && module.exports) module.exports = Coach; else root.Coach = Coach;
/* running on its own thread: take a question, send back the answer */
if (typeof window === 'undefined' && typeof postMessage === 'function' && typeof module === 'undefined') root.onmessage = m => { const { id, v } = m.data; try { postMessage({ id, r: read(v) }); } catch (e) { postMessage({ id, r: null }); } };
})(typeof self !== 'undefined' ? self : globalThis);
