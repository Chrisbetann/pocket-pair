/* Pocket Pair on the open web: the same calls as the other stores, talking to a small database over plain requests.
   Every phone asks "what changed since last time?" a couple of times a second while the game is on screen. */
(function (root) {
'use strict';
const sleep = ms => new Promise(r => setTimeout(r, ms)), copy = x => JSON.parse(JSON.stringify(x));
class NetStore {
  constructor(o) {
    this.o = { fast: 600, slow: 2000, wait: 8000, ...o }; this.fetch = o.fetch || root.fetch.bind(root);
    this.shared = true; this.tab = 't' + Math.random().toString(36).slice(2);
    this.have = new Map(); this.over = new Map(); this.subs = []; this.at = new Map(); this.since = 0; this.loaded = false; this.moved = Date.now(); this.last = 0;
    this.loop();
  }
  async call(fn, args) {
    const stop = new AbortController(), t = setTimeout(() => stop.abort(), this.o.wait); let r, body;
    try {
      r = await this.fetch(this.o.url + '/rest/v1/rpc/pocket_' + fn, { method: 'POST', signal: stop.signal, cache: 'no-store', headers: { apikey: this.o.key, 'content-type': 'application/json' }, body: JSON.stringify({ code: this.o.code, ...args }) });
      body = await r.text();
    } catch (e) { throw { code: 'unavailable', message: 'No connection' }; } finally { clearTimeout(t); }
    if (r.ok) return body ? JSON.parse(body) : null;
    let m = ''; try { m = JSON.parse(body).message || ''; } catch (e) { m = ''; }
    throw { code: m === 'bad code' ? 'denied' : m === 'missing' ? 'invalid_argument' : r.status === 429 || r.status >= 500 || r.status === 408 ? 'unavailable' : 'failed', message: m || 'Error ' + r.status };
  }
  /* one line per place, so writes from this phone land in order */
  run(path, fn) { const job = (this.at.get(path) || Promise.resolve()).catch(() => {}).then(fn); this.at.set(path, job); job.catch(() => {}).then(() => { if (this.at.get(path) === job) this.at.delete(path); }); return job; }
  async try(fn) { for (let i = 0; ; i++) try { return await fn(); } catch (e) { if (i >= 3 || e.code !== 'unavailable') throw e; await sleep(250 * (i + 1) + Math.random() * 250); } }
  /* newest numbered change wins, whatever order the answers come back in */
  learn(path, n, data) { const h = this.have.get(path); if (h && h.n >= n) return false; this.have.set(path, { n, v: data == null ? null : JSON.stringify(data) }); return true; }
  tell(col) { if (!this.loaded) return; for (const s of this.subs) if (s.col === col) s.cb(this.all(col), false); }
  all(col) { const out = {}; for (const p of new Set([...this.have.keys(), ...this.over.keys()])) { if (!p.startsWith(col + '/')) continue; const v = this.over.has(p) ? this.over.get(p) : this.have.get(p).v; if (v != null) out[p.slice(col.length + 1)] = JSON.parse(v); } return out; }
  watch(col, cb, err) { const s = { col, cb, err }; this.subs.push(s); if (this.loaded) Promise.resolve().then(() => this.subs.includes(s) && cb(this.all(col), false)); return () => { this.subs = this.subs.filter(x => x !== s); }; }
  async pull() {
    if (this.busy) return this.busy;
    return this.busy = (async () => {
      const fresh = !this.loaded || Date.now() - this.last > 864e5, r = await this.call('pull', { since: fresh ? 0 : this.since }), cols = new Set(), first = !this.loaded;
      if (fresh && !first) { const kept = new Set(r.docs.map(d => d[0])); for (const p of this.have.keys()) if (!kept.has(p)) { this.have.delete(p); cols.add(p.split('/')[0]); } }
      for (const [p, n, d] of r.docs) if (this.learn(p, n, d)) cols.add(p.split('/')[0]);
      this.since = r.n; this.last = Date.now(); if (cols.size) this.moved = Date.now(); this.loaded = true;
      if (first) this.subs.map(s => s.col).forEach(c => cols.add(c)); cols.forEach(c => this.tell(c));
    })().finally(() => { this.busy = null; });
  }
  async loop() {
    let miss = 0;
    while (!this.dead) {
      if (root.document && root.document.hidden) { await sleep(400); continue; }
      try { await this.pull(); miss = 0; } catch (e) { miss++; if (e.code === 'denied') { this.dead = true; this.o.denied && this.o.denied(); return; } }
      await sleep(miss ? Math.min(500 * miss, 4000) : Date.now() - this.moved < 9e4 ? this.o.fast : this.o.slow);
    }
  }
  async get(path) { const r = await this.try(() => this.call('get', { path })); if (r && r.n != null && this.learn(path, r.n, r.data)) this.tell(path.split('/')[0]); return r && r.data != null ? r.data : null; }
  async show(path, data, send) {
    const col = path.split('/')[0], v = data === null ? null : JSON.stringify(data); this.over.set(path, v); this.tell(col); this.moved = Date.now();
    try { this.learn(path, await send(), data); } finally { if (this.over.get(path) === v) this.over.delete(path); this.tell(col); }
  }
  set(path, data) { data = copy(data); return this.run(path, () => this.show(path, data, () => this.try(() => this.call('set', { path, data })))); }
  once(path, data) { data = copy(data); return this.run(path, () => this.show(path, data, () => this.call('set', { path, data }))); }
  merge(path, data) { data = copy(data); return this.run(path, async () => { const r = await this.try(() => this.call('merge', { path, data })); this.moved = Date.now(); if (this.learn(path, r.n, r.data)) this.tell(path.split('/')[0]); }); }
  del(path) { return this.run(path, () => this.show(path, null, () => this.try(() => this.call('del', { path })))); }
  async lock(name, fn) {
    const holder = this.tab + Math.random().toString(36).slice(2);
    for (let i = 0; i < 24; i++) { if (await this.try(() => this.call('lock', { name, holder, ttl: 2000 }))) { const r = await fn(); this.call('lock', { name, holder, ttl: -1 }).catch(() => {}); return r; } await sleep(250 + Math.random() * 250); }
    throw { code: 'busy', message: 'The table is busy' };
  }
  boss(key) { return this.try(() => this.call('boss', { key })); }
}
if (typeof module !== 'undefined' && module.exports) module.exports = { NetStore }; else root.NetStore = NetStore;
})(typeof globalThis !== 'undefined' ? globalThis : self);
