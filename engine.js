/* Pocket Pair: poker rules. No screen code in here, so it can be tested on its own.
   A card is a number 0-51: rank = card >> 2 (0 is a two, 12 is an ace), suit = card & 3 (s h d c).
   apply(state, event) returns the next state, or null when the event is not legal.
   Every step gives the same answer on both phones, so a step written twice does no harm. */
(function (root) {
'use strict';

const RANK = ['2','3','4','5','6','7','8','9','10','J','Q','K','A'];
const ONE = ['two','three','four','five','six','seven','eight','nine','ten','jack','queen','king','ace'];
const MANY = ['twos','threes','fours','fives','sixes','sevens','eights','nines','tens','jacks','queens','kings','aces'];
const copy = o => JSON.parse(JSON.stringify(o));

/* ---------- SHA-256, used to mix randomness from both phones into each shuffle ---------- */
const K = [], H0 = [];
{
  const frac = x => ((x - Math.floor(x)) * 4294967296) | 0;
  for (let n = 2; K.length < 64; n++) {
    let prime = true;
    for (let i = 2; i * i <= n; i++) if (n % i === 0) { prime = false; break; }
    if (!prime) continue;
    if (H0.length < 8) H0.push(frac(Math.sqrt(n)));
    K.push(frac(Math.cbrt(n)));
  }
}
function words(str) {
  const bytes = [];
  for (const ch of unescape(encodeURIComponent(str))) bytes.push(ch.charCodeAt(0));
  const bits = bytes.length * 8;
  bytes.push(128);
  while (bytes.length % 64 !== 56) bytes.push(0);
  bytes.push(0, 0, 0, 0, bits >>> 24, (bits >>> 16) & 255, (bits >>> 8) & 255, bits & 255);
  const h = H0.slice(), w = new Array(64), r = (x, n) => (x >>> n) | (x << (32 - n));
  for (let o = 0; o < bytes.length; o += 64) {
    for (let i = 0; i < 16; i++) w[i] = (bytes[o+i*4] << 24) | (bytes[o+i*4+1] << 16) | (bytes[o+i*4+2] << 8) | bytes[o+i*4+3];
    for (let i = 16; i < 64; i++) {
      const a = w[i-15], b = w[i-2];
      w[i] = (w[i-16] + (r(a,7) ^ r(a,18) ^ (a >>> 3)) + w[i-7] + (r(b,17) ^ r(b,19) ^ (b >>> 10))) | 0;
    }
    let [a,b,c,d,e,f,g,q] = h;
    for (let i = 0; i < 64; i++) {
      const t1 = (q + (r(e,6) ^ r(e,11) ^ r(e,25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) | 0;
      const t2 = ((r(a,2) ^ r(a,13) ^ r(a,22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
      q = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
    }
    [a,b,c,d,e,f,g,q].forEach((x, i) => { h[i] = (h[i] + x) | 0; });
  }
  return h.map(x => x >>> 0);
}
const sha = s => words(s).map(x => x.toString(16).padStart(8, '0')).join('');

/* An endless, repeatable stream of random numbers from a seed; below(n) has no bias. */
function stream(seed) {
  let n = 0, buf = [];
  const next = () => { if (!buf.length) buf = words(seed + ':' + n++); return buf.pop(); };
  return { below(k) { const top = Math.floor(4294967296 / k) * k; let x; do x = next(); while (x >= top); return x % k; } };
}
function shuffled(seed) {
  const d = Array.from({ length: 52 }, (_, i) => i), r = stream(seed);
  for (let i = 51; i > 0; i--) { const j = r.below(i + 1); [d[i], d[j]] = [d[j], d[i]]; }
  return d;
}

/* ---------- Hand strength ---------- */
function straight(mask) {
  for (let h = 12; h >= 4; h--) if (((mask >> (h - 4)) & 31) === 31) return h;
  return (mask & 0x100F) === 0x100F ? 3 : -1;
}
/* Best five of 5 to 7 cards as one number; bigger wins. */
function rate(cards) {
  const n = [0,0,0,0,0,0,0,0,0,0,0,0,0], suit = [0,0,0,0], many = [0,0,0,0];
  let all = 0;
  for (const c of cards) { const r = c >> 2, s = c & 3; n[r]++; suit[s] |= 1 << r; many[s]++; all |= 1 << r; }
  const pack = (cat, ks) => { let v = cat; for (let i = 0; i < 5; i++) v = v * 16 + (ks[i] || 0); return v; };
  const top = (mask, k) => { const o = []; for (let r = 12; r >= 0 && o.length < k; r--) if (mask & (1 << r)) o.push(r); return o; };
  const f = many.findIndex(x => x >= 5);
  if (f >= 0) { const h = straight(suit[f]); if (h >= 0) return pack(8, [h]); }
  const quad = [], trip = [], pair = [];
  for (let r = 12; r >= 0; r--) { if (n[r] === 4) quad.push(r); else if (n[r] === 3) trip.push(r); else if (n[r] === 2) pair.push(r); }
  if (quad.length) return pack(7, [quad[0], ...top(all & ~(1 << quad[0]), 1)]);
  if (trip.length && (trip.length > 1 || pair.length)) return pack(6, [trip[0], Math.max(trip[1] ?? -1, pair[0] ?? -1)]);
  if (f >= 0) return pack(5, top(suit[f], 5));
  const h = straight(all);
  if (h >= 0) return pack(4, [h]);
  if (trip.length) return pack(3, [trip[0], ...top(all & ~(1 << trip[0]), 2)]);
  if (pair.length > 1) return pack(2, [pair[0], pair[1], ...top(all & ~(1 << pair[0]) & ~(1 << pair[1]), 1)]);
  if (pair.length) return pack(1, [pair[0], ...top(all & ~(1 << pair[0]), 3)]);
  return pack(0, top(all, 5));
}
function pick(list, k) {
  const out = [];
  (function go(from, got) {
    if (got.length === k) { out.push(got); return; }
    for (let i = from; i <= list.length - (k - got.length); i++) go(i + 1, got.concat(list[i]));
  })(0, []);
  return out;
}
/* PLO: exactly two from the hand and three from the board. */
function strength(hole, board, game) {
  if (game !== 'plo') return rate(hole.concat(board));
  let best = -1;
  const threes = pick(board, 3);
  for (let i = 0; i < hole.length; i++) for (let j = i + 1; j < hole.length; j++)
    for (const t of threes) { const v = rate([hole[i], hole[j], t[0], t[1], t[2]]); if (v > best) best = v; }
  return best;
}
/* The five cards that make the hand, for lighting them up at showdown. */
function bestFive(hole, board, game) {
  let best = -1, cards = [];
  const sets = game === 'plo'
    ? pick(hole, 2).flatMap(h => pick(board, 3).map(b => h.concat(b)))
    : pick(hole.concat(board), 5);
  for (const s of sets) { const v = rate(s); if (v > best) { best = v; cards = s; } }
  return cards;
}
function handName(v) {
  const k = []; let x = v;
  for (let i = 0; i < 5; i++) { k.unshift(x % 16); x = Math.floor(x / 16); }
  switch (x) {
    case 8: return k[0] === 12 ? 'Royal flush' : 'Straight flush, ' + ONE[k[0]] + ' high';
    case 7: return 'Four ' + MANY[k[0]];
    case 6: return 'Full house, ' + MANY[k[0]] + ' over ' + MANY[k[1]];
    case 5: return 'Flush, ' + ONE[k[0]] + ' high';
    case 4: return 'Straight, ' + ONE[k[0]] + ' high';
    case 3: return 'Three ' + MANY[k[0]];
    case 2: return 'Two pair, ' + MANY[k[0]] + ' and ' + MANY[k[1]];
    case 1: return 'Pair of ' + MANY[k[0]];
    default: return ONE[k[0]][0].toUpperCase() + ONE[k[0]].slice(1) + ' high';
  }
}
/* What a player is holding right now, in words. */
function holding(hole, board, game) {
  if (board.length >= 3) return handName(strength(hole, board, game));
  if (game === 'plo') {
    const s = [0,0,0,0]; hole.forEach(c => s[c & 3]++);
    const two = s.filter(x => x >= 2).length;
    return two === 2 ? 'Double suited' : two === 1 ? 'Single suited' : 'Rainbow';
  }
  const [a, b] = hole.map(c => c >> 2).sort((x, y) => y - x);
  if (a === b) return 'Pocket ' + MANY[a];
  const t = ONE[a] + '-' + ONE[b] + ((hole[0] & 3) === (hole[1] & 3) ? ' suited' : '');
  return t[0].toUpperCase() + t.slice(1);
}
/* Chance to win for seat 0 and seat 1 with cards face up: exact late, sampled early (same sample on both phones). */
function equity(holes, board, game, dead, seed) {
  const gone = new Set([...holes[0], ...holes[1], ...board, ...(dead || [])]);
  const left = []; for (let i = 0; i < 52; i++) if (!gone.has(i)) left.push(i);
  const need = 5 - board.length; let a = 0, b = 0, n = 0;
  const run = extra => {
    const full = board.concat(extra), x = strength(holes[0], full, game), y = strength(holes[1], full, game);
    n++; if (x > y) a++; else if (y > x) b++; else { a += .5; b += .5; }
  };
  if (need === 0) run([]);
  else if (need <= 2) pick(left, need).forEach(run);
  else {
    const r = stream('eq' + seed), times = game === 'plo' ? 900 : 4000;
    for (let t = 0; t < times; t++) {
      const d = left.slice(), got = [];
      for (let i = 0; i < need; i++) { const j = i + r.below(d.length - i); [d[i], d[j]] = [d[j], d[i]]; got.push(d[i]); }
      run(got);
    }
  }
  return [a / n, b / n];
}

/* ---------- The table ---------- */
const newTable = () => ({ v: 0, ph: 'idle', hand: 0, btn: 0, seed: 'pair', dk: '', game: 'nlh', gid: '', gl: 0, sb: 5, bb: 10,
  seats: [null, null], board: [], st: 0, pot: 0, cur: 0, mr: 10, turn: -1, runs: null, res: null, outs: [], mv: null });

const size = s => (s.game === 'plo' ? 4 : 2);
let memo = { dk: null, d: null };
function deck(s) { if (memo.dk !== s.dk) memo = { dk: s.dk, d: shuffled(s.dk) }; return memo.d; }
/* Seat i's own cards. The table only stores the shuffle, never a list of cards. */
function hole(s, i) {
  if (!s.dk || !s.seats[i] || !s.seats[i].in) return [];
  const d = deck(s), first = i === s.btn ? 1 : 0, out = [];
  for (let k = 0; k < size(s); k++) out.push(d[first + k * 2]);
  return out;
}
const total = s => s.pot + s.seats.reduce((n, p) => n + (p ? p.bet : 0), 0);

/* What the player to act may do. */
function legal(s, i) {
  if (s.ph !== 'bet' || s.turn !== i) return null;
  const me = s.seats[i], op = s.seats[1 - i];
  const owe = Math.max(0, s.cur - me.bet), call = Math.min(owe, me.stack);
  const reach = Math.min(me.bet + me.stack, op.bet + op.stack);
  const cap = s.game === 'plo' ? Math.min(reach, s.cur + total(s) + owe) : reach;
  const canRaise = op.stack > 0 && me.stack > owe && cap > s.cur;
  const min = Math.min(cap, s.cur === 0 ? s.bb : s.cur + Math.max(s.mr, s.bb));
  return { owe, call, canCheck: owe === 0, canRaise, min: canRaise ? min : 0, max: canRaise ? cap : 0,
    allIn: canRaise && cap === reach, pot: total(s), bet: s.cur === 0 };
}

function finish(s, win) {
  s.ph = 'done'; s.turn = -1; s.res.win = win;
  s.seats.forEach((p, i) => { p.stack += win[i]; p.bet = 0; });
  s.res.pot = s.pot; s.pot = 0;
  /* the 7-2 bounty: win the whole pot with the worst hand in poker and the other player pays extra */
  const w = win[0] && !win[1] ? 0 : win[1] && !win[0] ? 1 : -1;
  if (s.bt && w >= 0 && isSevenTwo(s, w)) { const n = Math.min(s.bt, s.seats[1 - w].stack); if (n > 0) { s.seats[1 - w].stack -= n; s.seats[w].stack += n; s.res.b72 = { s: w, n }; } }
}
function isSevenTwo(s, i) { const r = hole(s, i).map(c => c >> 2).sort((a, b) => a - b); return s.game === 'nlh' && r.length === 2 && r[0] === 0 && r[1] === 5; }
function gather(s) {
  const [a, b] = s.seats;
  /* chips nobody matched go straight back */
  if (a.bet !== b.bet) { const big = a.bet > b.bet ? a : b, d = Math.abs(a.bet - b.bet); big.bet -= d; big.stack += d; big.tot -= d; }
  s.pot += a.bet + b.bet; a.bet = b.bet = 0; s.cur = 0;
}
function foldOut(s, i) {
  gather(s);
  s.seats[i].fold = 1;
  const win = [0, 0]; win[1 - i] = s.pot;
  s.res = { how: 'fold', by: i }; s.runs = null;
  finish(s, win);
}
function runOut(s, n) {
  const d = deck(s); let at = size(s) * 2 + s.board.length; const win = [0, 0], h = [hole(s, 0), hole(s, 1)];
  s.runs = []; s.from = s.board.length;
  for (let r = 0; r < n; r++) {
    const b = s.board.slice(); while (b.length < 5) b.push(d[at++]);
    const x = strength(h[0], b, s.game), y = strength(h[1], b, s.game);
    const part = Math.floor(s.pot / n) + (r < s.pot % n ? 1 : 0), got = [0, 0];
    if (x > y) got[0] = part; else if (y > x) got[1] = part;
    else { const half = Math.floor(part / 2); got[s.btn] = half; got[1 - s.btn] = part - half; }
    win[0] += got[0]; win[1] += got[1];
    s.runs.push({ b, got, w: x > y ? 0 : y > x ? 1 : 2, n: [handName(x), handName(y)] });
  }
  s.res = { how: 'show' }; finish(s, win);
}
function closeStreet(s, ask) {
  gather(s);
  const stuck = s.seats.some(p => p.stack === 0);
  if (s.board.length === 5) return runOut(s, 1);
  if (stuck) { if (ask) { s.ph = 'rit'; s.turn = -1; } else runOut(s, 1); return; }
  s.st++;
  const d = deck(s), want = s.st + 2, base = size(s) * 2;
  while (s.board.length < want) s.board.push(d[base + s.board.length]);
  s.seats.forEach(p => { p.acted = 0; });
  s.mr = s.bb; s.turn = 1 - s.btn;
}

const whole = n => Number.isInteger(n) && n > 0;
/* chips one player promised the other for a look at a card. Only between hands, and never someone's last chip. */
function treat(s, list) {
  if (s.ph !== 'done') return;
  for (const g of (list || []).slice(0, 2)) {
    const a = s.seats.find(p => p && p.pid === g.from), b = s.seats.find(p => p && p.pid === g.to); if (!a || !b || a === b || !whole(g.amt)) continue;
    const n = Math.min(g.amt, a.stack - 1); if (n > 0) { a.stack -= n; b.stack += n; }
  }
}
function apply(old, ev) {
  const s = copy(old), i = ev.seat, me = s.seats[i];
  s.v++; s.mv = null;
  if (ev.nonce) s.seed = sha(s.seed + '|' + ev.nonce);
  switch (ev.t) {
    case 'sit': {
      if (!whole(ev.amt) || !ev.pid || !ev.sid || s.seats.some(p => p && p.pid === ev.pid)) return null;
      const at = s.seats[0] ? 1 : 0;
      if (s.seats[at]) return null;
      s.seats[at] = { pid: ev.pid, sid: ev.sid, stack: ev.amt, buy: ev.amt, top: '', bet: 0, tot: 0, fold: 0, acted: 0, in: 0, say: null };
      if (s.ph === 'done') { s.ph = 'idle'; s.runs = null; s.res = null; s.board = []; }
      s.mv = { k: 'sit', s: at };
      return s;
    }
    case 'next': {
      if (s.ph !== 'idle' && s.ph !== 'done') return null;
      if (!s.seats[0] || !s.seats[1]) return null;
      treat(s, ev.gifts);
      for (const p of s.seats) {
        const top = (ev.tops || []).find(t => t.pid === p.pid && whole(t.amt) && t.id && t.id !== p.top);
        if (top) { p.stack += top.amt; p.buy += top.amt; p.top = top.id; }
      }
      if (s.seats.some(p => p.stack < 1)) return null;
      const c = ev.cfg || {};
      if (whole(c.sb) && whole(c.bb) && c.bb >= c.sb) { s.sb = c.sb; s.bb = c.bb; }
      if (c.gid !== undefined && c.gid !== s.gid) { s.gid = c.gid; s.gl = Number.isInteger(c.plo) ? c.plo : 0; }
      s.btn = s.hand === 0 ? parseInt(sha(s.seed + 'btn')[0], 16) % 2 : 1 - s.btn;
      s.hand++;
      s.seed = sha(s.seed + '|hand'); s.dk = sha(s.seed + '|deal');
      /* A bomb pot: both put in the same amount and the hand starts on the flop. It is called by a player, comes round
         every so many hands, or turns up at random. Nobody is ever put all in by it. */
      const often = c.bombEvery, due = !!ev.bomb || (whole(often) && s.hand % often === 0) || (often === -1 && parseInt(s.dk.slice(-6), 16) % 8 === 0);
      const ante = due ? Math.min((whole(c.bombX) ? c.bombX : 5) * s.bb, Math.min(s.seats[0].stack, s.seats[1].stack) - s.bb) : 0; s.bomb = ante >= s.bb ? ante : 0;
      const set = s.bomb && ['nlh', 'plo'].includes(c.bombG) ? c.bombG : '';
      s.game = set || (s.gl !== 0 ? 'plo' : 'nlh'); if (s.gl > 0 && !set) s.gl--;
      s.bt = whole(c.b72) ? c.b72 * s.bb : 0;
      Object.assign(s, { ph: 'bet', board: [], st: 0, pot: 0, runs: null, res: null, from: 0, log: { h: s.hand, a: [] } });
      s.seats.forEach(p => Object.assign(p, { bet: 0, tot: 0, fold: 0, acted: 0, in: 1, say: null }));
      const a = s.seats[s.btn], b = s.seats[1 - s.btn];
      const pay = (p, n) => { const x = Math.min(n, p.stack); p.stack -= x; p.bet = x; p.tot = x; };
      if (s.bomb) {
        s.seats.forEach(p => { p.stack -= s.bomb; p.tot = s.bomb; }); s.pot = s.bomb * 2; s.str = 0;
        const d = deck(s), base = size(s) * 2; s.board = [d[base], d[base + 1], d[base + 2]];
        s.st = 1; s.cur = 0; s.mr = s.bb; s.turn = 1 - s.btn; s.mv = { k: 'deal' }; return s;
      }
      /* a straddle: the dealer puts in two big blinds unseen, the other player goes first and the dealer goes last */
      s.str = ev.straddle && ev.straddle === a.pid && a.stack > s.bb * 2 && b.stack > s.bb * 2 ? 1 : 0;
      pay(a, s.str ? s.bb * 2 : s.sb); pay(b, s.bb);
      s.cur = Math.max(a.bet, b.bet); s.mr = s.str ? s.bb * 2 : s.bb; s.turn = s.str ? 1 - s.btn : s.btn; s.mv = { k: 'deal' };
      if ((a.stack === 0 && b.bet >= a.bet) || (b.stack === 0 && a.bet >= b.bet)) closeStreet(s, ev.ask);
      return s;
    }
    case 'act': {
      if (ev.on !== undefined && ev.on !== old.v) return null;
      const l = legal(s, i); if (!l) return null;
      const op = s.seats[1 - i]; let put = 0;
      const note = (k, n, to) => { s.log = s.log && s.log.h === s.hand ? s.log : { h: s.hand, a: [] }; s.log.a.push([s.st, i, k, n, total(old), to]); }; /* the betting so far, for the coach */
      if (ev.k === 'fold') { me.say = { k: 'fold' }; s.mv = { k: 'fold', s: i, n: 0 }; foldOut(s, i); return s; }
      if (ev.k === 'check') { if (!l.canCheck) return null; me.say = { k: 'check' }; }
      else if (ev.k === 'call') { if (l.canCheck) return null; put = l.call; me.say = { k: put === me.stack ? 'allin' : 'call', n: put }; }
      else if (ev.k === 'raise') {
        if (!l.canRaise || !whole(ev.to) || ev.to < l.min || ev.to > l.max) return null;
        put = ev.to - me.bet;
        s.mr = Math.max(s.mr, ev.to - s.cur);
        me.say = { k: put === me.stack ? 'allin' : l.bet ? 'bet' : 'raise', n: ev.to };
        s.cur = ev.to; op.acted = 0;
      } else return null;
      me.stack -= put; me.bet += put; me.tot += put; me.acted = 1;
      s.mv = { k: ev.k, s: i, n: put };
      note(ev.k, put, me.bet);
      const shut = ev.k !== 'raise' && (op.acted || op.stack === 0 || me.stack === 0);
      if (shut) closeStreet(s, ev.ask); else s.turn = 1 - i;
      return s;
    }
    case 'run': {
      if (s.ph !== 'rit' || !(ev.n >= 1 && ev.n <= 4 && Number.isInteger(ev.n))) return null;
      runOut(s, ev.n); s.mv = { k: 'run', n: ev.n };
      return s;
    }
    case 'leave': {
      if (!me || (ev.sid && ev.sid !== me.sid)) return null;
      let won = null; treat(s, ev.gifts); if (s.ph === 'bet') s.bt = 0; /* walking away costs the pot, not a bounty too */
      if (s.ph === 'rit') runOut(s, 1);
      else if (s.ph === 'bet') { foldOut(s, i); won = { s: 1 - i, n: s.res.pot }; }
      s.outs = s.outs.concat({ sid: me.sid, pid: me.pid, amt: me.stack, buy: me.buy }).slice(-12);
      s.seats[i] = null;
      const o = s.seats[1 - i];
      if (o) Object.assign(o, { bet: 0, tot: 0, fold: 0, acted: 0, in: 0, say: null });
      Object.assign(s, { ph: 'idle', board: [], runs: null, res: null, pot: 0, cur: 0, turn: -1, dk: '', mv: { k: 'left', pid: me.pid, won } });
      return s;
    }
    case 'clear': { /* the bank closes the table: an unfinished hand is cancelled and every chip goes home */
      if (!s.seats[0] && !s.seats[1]) return null;
      treat(s, ev.gifts);
      s.seats.forEach((p, j) => {
        if (!p) return;
        const back = s.ph === 'bet' || s.ph === 'rit' ? p.tot : 0;
        s.outs = s.outs.concat({ sid: p.sid, pid: p.pid, amt: p.stack + back, buy: p.buy }).slice(-12);
        s.seats[j] = null;
      });
      Object.assign(s, { ph: 'idle', board: [], runs: null, res: null, pot: 0, cur: 0, turn: -1, dk: '', mv: { k: 'clear' } });
      return s;
    }
  }
  return null;
}
/* Every chip on the table, wherever it is. */
const chips = s => s.pot + s.seats.reduce((n, p) => n + (p ? p.stack + p.bet : 0), 0);

const Engine = { RANK, newTable, apply, legal, hole, total, chips, size, sha, shuffled, stream, rate, strength, bestFive, handName, holding, equity, pick };
if (typeof module !== 'undefined' && module.exports) module.exports = Engine; else root.Engine = Engine;
})(typeof self !== 'undefined' ? self : this);
