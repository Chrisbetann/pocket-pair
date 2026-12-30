/* Pocket Pair: accounts, chips and tables. No screen code in here.

   Chips: every account has a list of chip moves (led). The balance is their sum, so two phones
   writing at the same moment can never lose or invent chips. Each time someone sits at a table there is
   one entry, "s-<seat id>": minus what they brought, plus what they left with. The table is always the
   truth for that entry and rewrites it if they differ. Any later casino game can use the same entry.

   Tables: the player whose turn it is writes the next step. Steps nobody owns (deal the next hand,
   run out the board) are written by one phone, with the other stepping in if it has gone quiet. */
(function (root) {
'use strict';
const E = typeof require === 'function' && typeof module !== 'undefined' ? require('./engine.js') : root.Engine;
const uid = () => Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4);
const isInt = n => Number.isInteger(n);
const NAME_MAX = 14;
const DEFAULTS = { sb: 5, bb: 10, plo: 0, gid: '', ask: true, theme: 'pocket', start: 5000, open: false, sign: '' };

class Club {
  constructor(store, o = {}) {
    this.store = store; this.o = o; this.me = null; this.at = null; this.boss = !!o.boss;
    this.dev = o.dev || uid(); this.face = 'face-' + this.dev;
    this.players = {}; this.tables = {}; this.live = {}; this.config = { ...DEFAULTS };
    this.got = {}; this.jobs = new Map(); this.shownAt = {}; this.since = {}; this.here = null; this.dead = false;
    this.speed = o.speed || 1; this.busy = 0;
  }
  start() {
    const w = (name, fn) => this.store.watch(name, (all, cached) => { if (this.dead) return; fn(all, cached); if (!cached) this.got[name] = true; this.change(name); },
      e => this.o.onError && this.o.onError(e));
    this.stops = [
      w('players', a => { this.players = a; }),
      w('live', a => { this.live = a; }),
      w('config', a => { this.config = { ...DEFAULTS, ...(a.main || {}) }; }),
      w('tables', (a, cached) => { for (const id in a) this.adopt(id, a[id], cached ? 'cache' : 'db'); }),
    ];
  }
  stop() { this.dead = true; (this.stops || []).forEach(f => f && f()); this.jobs.forEach(clearTimeout); this.jobs.clear(); }
  get ready() { return !!(this.got.players && this.got.tables && this.got.config && this.got.live); }
  change(what) { if (this.dead) return; this.tick(); this.o.onChange && this.o.onChange(what); }
  fail(e) { this.o.onFail && this.o.onFail(e); }

  /* ---------- table copies ---------- */
  static good(s) { return !!s && isInt(s.v) && Array.isArray(s.seats) && s.seats.length === 2 && typeof s.ph === 'string' && Array.isArray(s.board) && Array.isArray(s.outs); }
  adopt(id, s, src) {
    if (!Club.good(s)) return;
    const cur = this.tables[id], now = Date.now();
    if (cur && s.v < cur.v && src !== 'force') {
      /* an older copy: normally just late, so look again before going backwards */
      if (src === 'db') this.later('back' + id + cur.v, 2500, async () => { const f = await this.store.get('tables/' + id); if (f && this.tables[id] && this.tables[id].v === cur.v) this.put(id, f); });
      return;
    }
    if (cur && s.v === cur.v && src !== 'force' && JSON.stringify(cur) === JSON.stringify(s)) return;
    this.tables[id] = s; if (!cur || cur.v !== s.v) this.since[id] = now;
    if (src !== 'db' && src !== 'cache') this.change('tables');
  }
  put(id, s) { this.adopt(id, s, 'force'); }
  table(id) { return this.tables[id] || E.newTable(); }
  async refresh(id) { try { const f = await this.store.get('tables/' + id); if (f) this.adopt(id, f, 'push'); } catch (e) { /* the next change will catch up */ } }
  /* A step only this phone should be writing. Show it now, save it, then tell the other phone. */
  async commit(id, next) {
    if (!Club.good(next)) return false;
    const before = this.tables[id], text = JSON.stringify(next); this.adopt(id, next, 'mine'); this.busy++;
    try {
      for (let i = 0; ; i++) {
        try { await this.store.once('tables/' + id, next); break; }
        catch (e) {
          if (i >= 4 || !e || !['unavailable', 'resource_exhausted'].includes(e.code)) throw e;
          await rest(300 * (i + 1) / this.speed);
          const f = await this.store.get('tables/' + id);
          if (f && f.v >= next.v) { if (JSON.stringify(f) === text) break; this.put(id, f); return false; }
        }
      }
      this.o.push && this.o.push(id, next); return true;
    } catch (e) {
      try { const f = await this.store.get('tables/' + id); this.put(id, f || before || E.newTable()); } catch (x) { if (before) this.put(id, before); }
      this.fail(e); return false;
    } finally { this.busy--; }
  }
  /* A step either phone might write at the same moment (sit, leave, close the table). */
  async guarded(id, fn) {
    for (let i = 0; ; i++) {
      try {
        return await this.store.lock('table~' + id, async () => {
          const cur = (await this.store.get('tables/' + id)) || E.newTable(), next = fn(cur);
          if (!next) { this.adopt(id, cur, 'push'); return null; }
          await this.store.once('tables/' + id, next); this.adopt(id, next, 'mine'); this.o.push && this.o.push(id, next);
          return next;
        });
      } catch (e) { if (i >= 3 || !e || e.code !== 'unavailable') throw e; await rest(400 * (i + 1) / this.speed); }
    }
  }

  /* ---------- accounts ---------- */
  list() { return Object.entries(this.players).map(([id, p]) => ({ id, ...p })).sort((a, b) => (a.born || 0) - (b.born || 0)); }
  name(pid) { const p = this.players[pid]; return (p && p.name) || 'Player'; }
  find(name) { const n = clean(name).toLowerCase(); const hit = this.list().find(p => p.name.toLowerCase() === n); return hit ? hit.id : null; }
  async create(name, av) {
    name = clean(name); if (!name) throw { code: 'name', message: 'Type a name first' };
    const had = this.find(name); if (had) return had;
    const id = 'p-' + uid(), start = isInt(this.config.start) ? this.config.start : DEFAULTS.start;
    const doc = { name, av, born: Date.now(), led: { start: { a: start, w: 'start', t: Date.now() } } };
    await this.store.set('players/' + id, doc);
    if (!this.players[id]) this.players = { ...this.players, [id]: doc };
    return id;
  }
  async rename(pid, name) {
    name = clean(name); if (!name) throw { code: 'name', message: 'Type a name first' };
    const had = this.find(name); if (had && had !== pid) throw { code: 'name', message: 'That name is taken' };
    await this.store.merge('players/' + pid, { name });
  }
  setLook(pid, av) { return this.store.merge('players/' + pid, { av }); }
  async remove(pid) { if (this.seated(pid).length) throw { code: 'seated', message: 'Close their table first' }; await this.store.del('players/' + pid); }

  /* ---------- chips ---------- */
  /* what one sit-down is worth to the account, according to a table; undefined if the table never saw it */
  static worth(s, sid) {
    const p = s.seats.find(q => q && q.sid === sid); if (p) return -p.buy;
    const o = s.outs.find(q => q.sid === sid); return o ? o.amt - o.buy : undefined;
  }
  static visits(s) { return s.seats.filter(Boolean).concat(s.outs).map(q => ({ pid: q.pid, sid: q.sid, a: Club.worth(s, q.sid) })); }
  saved(pid, sid) { const p = this.players[pid], m = p && p.led && p.led['s-' + sid]; return m ? m.a : undefined; }
  /* chips not on a table, counting moves that are still being saved */
  wallet(pid) {
    const p = this.players[pid]; if (!p) return 0;
    let n = 0; for (const k in p.led || {}) if (p.led[k] && isInt(p.led[k].a)) n += p.led[k].a;
    for (const id in this.tables) Club.visits(this.tables[id]).forEach(m => { if (m.pid === pid) n += m.a - (this.saved(pid, m.sid) || 0); });
    return n;
  }
  onTable(pid) { let n = 0; for (const id in this.tables) this.tables[id].seats.forEach(q => { if (q && q.pid === pid) n += q.stack + (['bet', 'rit'].includes(this.tables[id].ph) ? q.tot : 0); }); return n; }
  seated(pid) { return Object.keys(this.tables).filter(id => this.tables[id].seats.some(q => q && q.pid === pid)); }
  move(pid, a, w, extra) { return this.store.merge('players/' + pid, { led: { ['m-' + uid()]: { a, w, t: Date.now(), ...extra } } }); }
  async give(pid, amt) {
    if (!isInt(amt) || amt === 0) return 0;
    if (amt < 0) amt = -Math.min(-amt, Math.max(0, this.wallet(pid)));
    if (amt) await this.move(pid, amt, 'bank');
    if (amt > 0 && this.live['ask~' + pid]) await this.store.del('live/ask~' + pid);
    return amt;
  }
  async send(from, to, amt) {
    amt = Math.min(amt, Math.max(0, this.wallet(from))); if (!isInt(amt) || amt < 1 || from === to) return 0;
    const k = 'm-' + uid(), t = Date.now(), put = (pid, a, w, p) => this.store.merge('players/' + pid, { led: { [k]: { a, w, p, t } } });
    await put(from, -amt, 'sent', to);
    /* both halves or neither */
    for (let i = 0; ; i++) {
      try { await put(to, amt, 'got', from); return amt; }
      catch (e) { if (i < 2) { await rest(600 / this.speed); continue; } await put(from, 0, 'void', to); throw e; }
    }
  }
  ask(pid, amt) { return this.store.set('live/ask~' + pid, { ask: 1, pid, amt, t: Date.now() }); }
  asks() { return Object.values(this.live).filter(l => l.ask && this.players[l.pid]); }
  clear(id) { return this.guarded(id, s => E.apply(s, { t: 'clear' })); }
  history() {
    const all = []; this.list().forEach(p => { for (const k in p.led || {}) { const m = p.led[k]; if (m && ['bank', 'sent', 'got', 'start'].includes(m.w)) all.push({ pid: p.id, ...m, k }); } });
    return all.sort((a, b) => b.t - a.t);
  }

  /* ---------- settings, shared by both phones; the game never stops for them ---------- */
  async setConfig(patch) { this.config = { ...this.config, ...patch }; const { ...all } = this.config; this.o.onChange && this.o.onChange('config'); await this.store.set('config/main', all); }
  setGame(plo) { return this.setConfig({ plo, gid: uid() }); }
  /* how many PLO hands are still to come at this table: -1 means until someone switches back */
  ploLeft(id) { const s = this.table(id); return s.gid === this.config.gid ? s.gl : this.config.plo; }

  /* ---------- at the table ---------- */
  lid(tid, pid) { return tid + '~' + pid; }
  mark(tid, pid, patch) { const id = this.lid(tid, pid), doc = { ...(this.live[id] || {}), tid, pid, ...patch }; this.live = { ...this.live, [id]: doc }; this.change('live'); return this.store.set('live/' + id, doc); }
  flag(tid, pid) { return this.live[this.lid(tid, pid)] || {}; }
  mine(tid, i) { const p = this.table(tid).seats[i]; return !!p && (tid === this.face || (p.pid === this.me && this.at === tid)); }
  async sit(tid, pid, amt) {
    if (!isInt(amt) || amt < 1 || amt > this.wallet(pid)) throw { code: 'chips', message: 'Not enough chips' };
    const sid = uid();
    const s = await this.guarded(tid, cur => E.apply(cur, { t: 'sit', pid, sid, amt, nonce: noise() }));
    if (!s && !this.table(tid).seats.some(p => p && p.pid === pid)) throw { code: 'full', message: 'Both seats are taken' };
    return s;
  }
  act(tid, i, k, to) {
    const s = this.table(tid); if (!this.mine(tid, i)) return Promise.resolve(false);
    const next = E.apply(s, { t: 'act', seat: i, k, to, on: s.v, ask: this.config.ask, nonce: noise() });
    return next ? this.commit(tid, next) : Promise.resolve(false);
  }
  vote(tid, i, n) { const s = this.table(tid); if (s.ph !== 'rit' || !this.mine(tid, i)) return Promise.resolve(); return this.mark(tid, s.seats[i].pid, { vote: { h: s.hand, sid: s.seats[i].sid, n } }).catch(e => this.fail(e)); }
  votes(tid) { const s = this.table(tid); return s.seats.map(p => { const f = p && this.flag(tid, p.pid).vote; return f && f.h === s.hand && f.sid === p.sid && f.n >= 1 && f.n <= 4 ? f.n : 0; }); }
  show(tid, i) { const s = this.table(tid); return this.mark(tid, s.seats[i].pid, { show: s.dk.slice(0, 12) }).catch(e => this.fail(e)); }
  shown(tid, i) { const s = this.table(tid), p = s.seats[i]; return !!p && !!s.dk && this.flag(tid, p.pid).show === s.dk.slice(0, 12); }
  topUp(tid, i, amt) {
    const p = this.table(tid).seats[i]; amt = Math.min(amt, this.wallet(p.pid)); if (!isInt(amt) || amt < 1) return Promise.resolve();
    return this.mark(tid, p.pid, { top: { id: uid(), sid: p.sid, amt } }).catch(e => this.fail(e));
  }
  /* chips waiting to land at the start of the next hand */
  pending(tid, i) {
    const p = this.table(tid).seats[i], t = p && this.flag(tid, p.pid).top;
    if (!t || t.sid !== p.sid || p.top === t.id) return null;
    const amt = Math.min(t.amt, this.wallet(p.pid)); return isInt(amt) && amt > 0 ? { pid: p.pid, id: t.id, amt } : null;
  }
  async leave(tid, pid) {
    const s = this.table(tid), i = s.seats.findIndex(p => p && p.pid === pid); if (i < 0) return;
    const sid = s.seats[i].sid; await this.mark(tid, pid, { left: sid });
    await this.guarded(tid, cur => { const j = cur.seats.findIndex(p => p && p.sid === sid); return j < 0 ? null : E.apply(cur, { t: 'leave', seat: j, sid }); });
  }
  /* the screen calls this once it has finished showing the result of a hand */
  seen(tid) { this.shownAt[tid] = this.table(tid).v; this.tick(); }

  /* ---------- steps nobody owns ---------- */
  later(key, ms, fn) {
    if (this.dead || this.jobs.has(key)) return;
    this.jobs.set(key, setTimeout(async () => { this.jobs.delete(key); if (this.dead) return; try { await fn(); } catch (e) { this.later(key + '!', 3000, () => this.tick()); } }, ms / this.speed));
  }
  around(tid, i) { const p = this.table(tid).seats[i]; return !p || this.mine(tid, i) || !this.here || this.here(p.pid, tid); }
  /* Write a step for a phone that has gone quiet, but only if the saved table has not moved on. */
  async stepIn(tid, v, make) { const f = await this.store.get('tables/' + tid); if (!f || f.v !== v) { if (f) this.adopt(tid, f, 'push'); return; } const n = make(f); if (n) await this.commit(tid, n); }

  tick() {
    if (this.dead || !this.ready) return;
    for (const tid in this.tables) {
      const s = this.tables[tid], v = s.v, still = () => this.table(tid).v === v;
      this.settle(tid, s);
      if (tid !== this.face && this.at !== tid) continue;
      const own = i => this.mine(tid, i), any = own(0) || own(1); if (!any) continue;

      s.seats.forEach((p, i) => { /* someone chose to leave but closed the page before it was saved */
        if (p && this.flag(tid, p.pid).left === p.sid) this.later('gone' + tid + p.sid + v, own(i) ? 4000 : 6000, () => this.guarded(tid, c => { const j = c.seats.findIndex(q => q && q.sid === p.sid); return j < 0 ? null : E.apply(c, { t: 'leave', seat: j, sid: p.sid }); }));
      });

      if (s.ph === 'rit') {
        const vs = this.votes(tid);
        if (vs[0] && vs[1]) {
          const make = c => E.apply(c, { t: 'run', n: Math.min(...vs) });
          if (own(s.btn)) this.later('run' + tid + v, 500, () => still() && this.commit(tid, make(this.table(tid))));
          else this.later('runx' + tid + v, 4000, () => still() && this.stepIn(tid, v, make));
        }
      }
      if ((s.ph === 'idle' || s.ph === 'done') && s.seats[0] && s.seats[1]) {
        const able = s.seats.every((p, i) => p.stack > 0 || this.pending(tid, i));
        const calm = s.ph === 'idle' || this.shownAt[tid] === v || Date.now() - this.since[tid] > (s.res && s.res.how === 'show' ? 24000 : 9000) / this.speed;
        if (!calm) this.later('calm' + tid + v, 2000, () => this.change('tables'));
        else if (able) {
          const dealer = s.hand ? 1 - s.btn : 0, wait = s.ph === 'idle' ? 1500 : s.res.how === 'show' ? 3200 + 900 * (s.runs.length - 1) : 1500;
          const make = c => E.apply(c, { t: 'next', cfg: this.config, ask: this.config.ask, tops: [0, 1].map(i => this.pending(tid, i)).filter(Boolean) });
          if (!this.around(tid, 0) || !this.around(tid, 1)) this.later('idle' + tid + v, 1500, () => this.change('tables'));
          else if (own(dealer)) this.later('next' + tid + v, wait, () => still() && this.commit(tid, make(this.table(tid))));
          else this.later('nextx' + tid + v, wait + 5000, () => still() && this.stepIn(tid, v, make));
        }
      }
    }
  }
  /* Copy each sit-down into the account. The value always comes from the saved table, so repeats and late writes fix themselves. */
  settle(tid, s) {
    const known = new Set();
    Club.visits(s).forEach(m => {
      known.add(m.sid);
      const had = this.players[m.pid] && this.players[m.pid].led && this.players[m.pid].led['s-' + m.sid], open = s.seats.some(q => q && q.sid === m.sid) ? tid : '';
      if (!this.players[m.pid] || (had && had.a === m.a && (had.on || '') === open)) return;
      this.later('set' + m.sid + ':' + m.a + open, m.pid === this.me || tid === this.face ? 900 : 3000, () => this.record(tid, m.pid, m.sid));
    });
    /* a sit-down the table has no memory of, because an old save landed on top of it: give those chips back */
    for (const pid in this.players) for (const k in this.players[pid].led || {}) {
      const m = this.players[pid].led[k];
      if (m && m.on === tid && !known.has(k.slice(2))) this.later('lost' + k, 5000, () => this.record(tid, pid, k.slice(2)));
    }
  }
  async record(tid, pid, sid) {
    const f = await this.store.get('tables/' + tid); if (!f) return;
    const a = Club.worth(f, sid), seated = f.seats.some(p => p && p.sid === sid), m = this.players[pid] && this.players[pid].led['s-' + sid];
    if (a === undefined) { this.adopt(tid, f, 'push'); if (m && m.on === tid) await this.store.merge('players/' + pid, { led: { ['s-' + sid]: { a: 0, w: 'table', on: '', t: Date.now() } } }); return; }
    if (!m || m.a !== a || (m.on || '') !== (seated ? tid : '')) await this.store.merge('players/' + pid, { led: { ['s-' + sid]: { a, w: 'table', on: seated ? tid : '', t: Date.now() } } });
  }
}
const rest = ms => new Promise(r => setTimeout(r, ms));
function clean(n) { return String(n || '').replace(/[\u0000-\u001f\u007f\u200b-\u200f\u2028-\u202e]/g, '').replace(/\s+/g, ' ').trim().slice(0, NAME_MAX).trim(); }
function noise() {
  const c = (typeof self !== 'undefined' && self.crypto) || (typeof globalThis !== 'undefined' && globalThis.crypto);
  if (c && c.getRandomValues) return Array.from(c.getRandomValues(new Uint32Array(4)), x => x.toString(36)).join('');
  return Math.random().toString(36) + Math.random().toString(36);
}
Club.clean = clean; Club.uid = uid; Club.NAME_MAX = NAME_MAX;
if (typeof module !== 'undefined' && module.exports) module.exports = Club; else root.Club = Club;
})(typeof self !== 'undefined' ? self : this);
