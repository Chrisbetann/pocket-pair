/* Pocket Pair: where things are saved. Two stores with the same calls:
   DbStore   shared by every phone that opens the page
   LocalStore this phone only, used when shared saving is not available
   Calls: watch(collection, cb, err) get(path) set(path, data) merge(path, data) del(path) lock(name, fn) */
(function (root) {
'use strict';
const sleep = ms => new Promise(r => setTimeout(r, ms));

/* Writes to the same place go one at a time, in order. */
class Line {
  constructor() { this.at = new Map(); }
  run(path, fn) {
    const before = this.at.get(path) || Promise.resolve();
    const job = before.catch(() => {}).then(fn);
    this.at.set(path, job);
    job.catch(() => {}).then(() => { if (this.at.get(path) === job) this.at.delete(path); });
    return job;
  }
}

class DbStore {
  constructor(db) { this.db = db; this.line = new Line(); this.shared = true; this.tab = 't' + Math.random().toString(36).slice(2); }
  watch(name, cb, err) {
    return this.db.collection(name).onSnapshot(q => {
      const all = {}; q.docs.forEach(d => { all[d.id] = d.data(); });
      cb(all, !!(q.metadata && q.metadata.fromCache));
    }, err);
  }
  async try(fn) {
    for (let i = 0; ; i++) {
      try { return await fn(); }
      catch (e) { if (i >= 3 || !e || !['unavailable', 'resource_exhausted'].includes(e.code)) throw e; await sleep(250 * (i + 1) + Math.random() * 250); }
    }
  }
  async get(path) { const s = await this.try(() => this.db.doc(path).get()); return s.exists ? JSON.parse(JSON.stringify(s.data())) : null; }
  set(path, data) { return this.line.run(path, () => this.try(() => this.db.doc(path).set(data))); }
  /* one attempt, no retry: for tables, where a late repeat could land on top of newer play */
  once(path, data) { return this.line.run(path, () => this.db.doc(path).set(data)); }
  merge(path, data) { return this.line.run(path, () => this.try(() => this.db.doc(path).update(data))); }
  del(path) { return this.line.run(path, () => this.try(() => this.db.doc(path).delete())); }
  /* Only one phone at a time gets past here for the same name. */
  async lock(name, fn) {
    const holder = this.tab + Math.random().toString(36).slice(2);
    for (let i = 0; i < 24; i++) {
      const r = await this.try(() => this.db.doc('locks/' + name).acquire({ holder, ttlMs: 2000 }));
      if (r.acquired) return fn();
      await sleep(250 + Math.random() * 250);
    }
    throw { code: 'busy', message: 'The table is busy' };
  }
}

class LocalStore {
  constructor(box) {
    this.box = box || null; this.mem = {}; this.shared = false; this.subs = {}; this.line = new Line();
    try { const raw = this.box && this.box.getItem('pocketpair'); if (raw) this.mem = JSON.parse(raw); } catch (e) { this.mem = {}; }
  }
  save() { try { this.box && this.box.setItem('pocketpair', JSON.stringify(this.mem)); } catch (e) { /* private browsing: keep playing without saving */ } }
  tell(col) { const all = {}; for (const p in this.mem) if (p.startsWith(col + '/')) all[p.slice(col.length + 1)] = JSON.parse(JSON.stringify(this.mem[p])); (this.subs[col] || []).forEach(f => f(all, false)); }
  watch(col, cb) { (this.subs[col] = this.subs[col] || []).push(cb); Promise.resolve().then(() => this.tell(col)); return () => { this.subs[col] = this.subs[col].filter(f => f !== cb); }; }
  async get(path) { return this.mem[path] ? JSON.parse(JSON.stringify(this.mem[path])) : null; }
  async put(path, fn) { fn(); this.save(); this.tell(path.split('/')[0]); }
  set(path, data) { return this.put(path, () => { this.mem[path] = JSON.parse(JSON.stringify(data)); }); }
  once(path, data) { return this.set(path, data); }
  merge(path, data) {
    const mix = (a, b) => { for (const k in b) if (b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) && a[k] && typeof a[k] === 'object') mix(a[k], b[k]); else a[k] = b[k]; return a; };
    if (!this.mem[path]) return Promise.reject({ code: 'invalid_argument', message: 'missing' });
    return this.put(path, () => mix(this.mem[path], JSON.parse(JSON.stringify(data))));
  }
  del(path) { return this.put(path, () => { delete this.mem[path]; }); }
  lock(name, fn) { return this.line.run('lock' + name, fn); }
}
const Stores = { DbStore, LocalStore };
if (typeof module !== 'undefined' && module.exports) module.exports = Stores; else root.Stores = Stores;
})(typeof self !== 'undefined' ? self : this);
