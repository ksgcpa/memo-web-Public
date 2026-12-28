'use strict';
/* 저장·동기화: 화면은 항상 S(메모리)를 읽고, 바뀐 부분은 box에 쌓아 이 기기에 먼저 남긴 뒤 서버로 보냄 */
const S = { notes: new Map(), meta: { f: {}, sort: 'recent', order: [] }, box: {}, status: 'load', ready: false, onchange() {}, onremote() {}, onconflict() {} };
const Store = (() => {
  const DEF = { cpa: { n: 'CPA', p: 1 }, univ: { n: '대학', p: 2 }, etc: { n: '기타', p: 3 },
    y27: { n: '2027', p: 1, u: 'cpa' }, audit: { n: '감사', p: 2, u: 'cpa' }, adv: { n: '고급', p: 3, u: 'cpa' } };
  /* 첫 버전의 기본 폴더. 비어 있고 이름도 그대로면 한 번만 정리함 */
  const OLD = { daily: '일상', book: '책', work: '업무', trip: '여행' };
  const ls = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } } };
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const seen = new Map(), wrote = new Map(), inks = new Map();
  let db, assets, col, inkCol, metaRef, metaExists = false, metaReady = false, busy = false, flying = null, retry = 0, timer, cacheT, lateT;

  const know = (id, r) => { if (!seen.has(id)) seen.set(id, new Set()); if (r) seen.get(id).add(r); };
  const saveBox = () => ls.set('memo.box', flying ? { ...S.box, [flying.k]: merge(flying.e, S.box[flying.k]) } : S.box);
  const saveCache = () => { clearTimeout(cacheT); cacheT = setTimeout(() => ls.set('memo.cache', { notes: [...S.notes.values()], meta: S.meta }), 1500); };
  function mergeMeta(a, b) { const o = { ...a, ...b }; if (a.f || b.f) { o.f = { ...a.f }; for (const k in b.f) o.f[k] = { ...o.f[k], ...b.f[k] }; } return o; }
  function merge(a, b) {
    if (!b) return a; if (!a) return b;
    if (b.del || b.set) return b;
    if (a.del) return a;
    return { ...a, p: a.meta ? mergeMeta(a.p, b.p) : { ...a.p, ...b.p }, base: a.base ?? b.base };
  }
  function put(k, e) { S.box[k] = merge(S.box[k], e); saveBox(); saveCache(); status(); clearTimeout(timer); timer = setTimeout(flush, 500); }

  /* 메모 */
  function patch(id, p) {
    const n = S.notes.get(id); if (!n) return;
    const base = n.r;
    if ('b' in p || 't' in p) { p.r = uid(); know(id, base); know(id, p.r); }
    S.notes.set(id, { ...n, ...p });
    put('n:' + id, { p, base });
  }
  function create(p) {
    const n = { id: uid(), t: '', b: '[]', f: '', p: 0, c: Date.now(), u: Date.now(), d: 0, r: uid(), ...p };
    know(n.id, n.r); S.notes.set(n.id, n); return n;
  }
  function drop(id, wasSaved = true) {
    S.notes.delete(id);
    if (wasSaved) put('n:' + id, { del: 1 }); else { delete S.box['n:' + id]; saveBox(); }
  }
  function patchMeta(p) { S.meta = mergeMeta(S.meta, p); put('meta', { meta: 1, p }); }

  /* 그림 */
  function putInk(id, v, data) { inks.set(id + '.' + v, data); put('k:' + id, { set: data }); }
  async function getInk(id, v) {
    const key = id + '.' + v, w = S.box['k:' + id]?.set || (flying?.k === 'k:' + id && flying.e.set);
    if (inks.has(key)) return inks.get(key);
    if (w) return w;
    if (!inkCol) return null;
    const s = await inkCol.doc(id).get(); if (!s.exists) return null;
    const d = JSON.parse(s.data().j); inks.set(key, d); return d;
  }

  function tidy() {
    if (!metaReady || !S.ready || S.meta.v === 2) return;
    const f = {}, on = Object.entries(S.meta.f).filter(([, x]) => !x.del), find = (n, u) => on.find(([, x]) => x.n === n && (x.u || '') === u)?.[0], ups = new Set(on.map(([, x]) => x.u));
    const id = {}; /* 이미 같은 이름으로 만들어 둔 폴더가 있으면 그 폴더를 씀 */
    for (const k in DEF) { const u = DEF[k].u ? id[DEF[k].u] : ''; id[k] = find(DEF[k].n, u) || k; if (id[k] === k && !S.meta.f[k]) f[k] = u ? { ...DEF[k], u } : DEF[k]; }
    for (const k in OLD) {
      const c = S.meta.f[k], used = [...S.notes.values()].filter(n => n.f === k);
      if (c?.del) continue;
      if (k === 'trip' && !ups.has(k) && (!c || c.n === OLD[k])) for (const n of used.splice(0)) patch(n.id, { f: id.etc });  /* 여행은 빼고 메모는 기타로 */
      if (used.length || ups.has(k) || (c && c.n !== OLD[k])) f[k] = { n: c?.n || OLD[k], p: 10 + Object.keys(OLD).indexOf(k) };
      else if (c) f[k] = { del: 1 };
    }
    patchMeta({ v: 2, f }); S.onchange('list');
  }

  function status() {
    const dirty = flying || Object.keys(S.box).length;
    S.status = db === null ? 'local' : !db || !S.ready ? 'load' : retry ? 'off' : dirty ? 'save' : 'ok';
    S.onchange('status');
  }
  const same = (a, b) => ['t', 'b', 'f', 'p', 'c', 'u', 'd', 'r'].every(k => a[k] === b[k]);
  const body = n => ({ t: n.t, b: n.b, f: n.f, p: n.p, c: n.c, u: n.u, d: n.d, r: n.r });

  async function write(k, e) {
    if (k === 'meta') {
      if (metaExists) return metaRef.update(e.p);
      await metaRef.set({ f: S.meta.f, sort: S.meta.sort, order: S.meta.order, v: S.meta.v || 0 }); metaExists = true; return;
    }
    const id = k.slice(2);
    if (k[0] === 'k') return e.del ? inkCol.doc(id).delete() : inkCol.doc(id).set({ j: JSON.stringify(e.set) });
    const ref = col.doc(id);
    if (e.del) return ref.delete();
    wrote.set(id, Date.now());
    try { await ref.update(e.p); }
    catch (x) {
      if (x?.code !== 'invalid_argument') throw x;
      const n = S.notes.get(id), s = await ref.get();
      if (s.exists || !n) throw x;
      await ref.set(body(n));
    }
    wrote.set(id, Date.now());
  }
  async function flush() {
    if (busy || !db || !S.ready) return;
    busy = true; clearTimeout(timer);
    for (;;) {
      const k = Object.keys(S.box).find(k => !S.box[k].bad && (k !== 'meta' || metaReady)); if (!k) break;
      const e = S.box[k]; flying = { k, e }; delete S.box[k]; status();
      try { await write(k, e); flying = null; retry = 0; saveBox(); }
      catch (x) {
        flying = null; S.box[k] = merge(e, S.box[k]);
        if (['invalid_argument', 'quota_exceeded'].includes(x?.code)) {
          S.box[k].bad = 1; S.onchange('bad', x.code);
        } else { retry = Math.min(retry + 1, 6); saveBox(); timer = setTimeout(flush, 1000 * 2 ** retry); break; }
        saveBox();
      }
    }
    busy = false; status();
  }

  function onNotes(q) {
    const got = new Set();
    let changed = false;
    if (!q.metadata.fromCache) { S.ready = true; retry = 0; clearTimeout(lateT); }
    for (const d of q.docs) {
      const id = d.id, k = 'n:' + id; got.add(id);
      const pend = merge(flying?.k === k ? flying.e : null, S.box[k]);
      if (pend?.del) continue;
      let sv = { id, ...d.data() }; const cur = S.notes.get(id);
      if (cur && cur.r !== sv.r) {
        if (pend?.p?.r && !seen.get(id)?.has(sv.r)) {
          /* 다른 기기에서 먼저 바뀐 내용이 있으면 둘 다 남김 */
          if (cur.b !== sv.b || cur.t !== sv.t) {
            const c = create({ ...body(cur), id: uid(), t: (cur.t || '새 메모') + ' (사본)', r: uid(), p: 0 });
            put('n:' + c.id, { p: body(c) }); S.onconflict();
          }
          const e = S.box[k]; if (e?.p) { for (const x of ['t', 'b', 'r', 'u']) delete e.p[x]; if (!Object.keys(e.p).length) delete S.box[k]; saveBox(); }
          know(id, sv.r); S.notes.set(id, sv); S.onremote(id); changed = true; continue;
        }
        if (seen.get(id)?.has(sv.r) && (pend?.p?.r || Date.now() - (wrote.get(id) || 0) < 8000)) sv = { ...sv, t: cur.t, b: cur.b, r: cur.r, u: cur.u };
      }
      if (pend?.p) sv = { ...sv, ...pend.p };
      know(id, sv.r);
      if (!cur || !same(cur, sv)) { S.notes.set(id, sv); changed = true; if (cur && cur.b + cur.t !== sv.b + sv.t) S.onremote(id); }
    }
    if (!q.metadata.fromCache) for (const id of [...S.notes.keys()]) {
      const k = 'n:' + id;
      if (got.has(id) || S.box[k] || flying?.k === k || S.fresh === id || Date.now() - (wrote.get(id) || 0) < 8000) continue;
      S.notes.delete(id); changed = true; S.onremote(id);
    }
    if (changed) { saveCache(); S.onchange('list'); }
    status(); tidy(); if (S.ready) flush();
  }
  function onMeta(s) {
    if (!s.metadata.fromCache) { metaReady = true; metaExists = s.exists; }
    if (s.exists) {
      let m = { f: {}, sort: 'recent', order: [], ...s.data() };
      for (const e of [flying?.k === 'meta' && flying.e, S.box.meta]) if (e) m = mergeMeta(m, e.p);
      if (JSON.stringify(m) !== JSON.stringify(S.meta)) { S.meta = m; saveCache(); S.onchange('list'); }
    }
    tidy(); if (metaReady) flush();
  }

  function load() {
    const c = ls.get('memo.cache'), b = ls.get('memo.box');
    if (c) { for (const n of c.notes) { S.notes.set(n.id, n); know(n.id, n.r); } S.meta = c.meta; }
    if (!Object.keys(S.meta.f).length) S.meta.f = { ...DEF };
    if (b) {
      S.box = b;
      for (const k in b) {
        delete b[k].bad;
        if (k === 'meta') S.meta = mergeMeta(S.meta, b[k].p);
        else if (k[0] === 'n') {
          const id = k.slice(2);
          if (b[k].del) S.notes.delete(id);
          else { know(id, b[k].base); know(id, b[k].p.r); const cur = S.notes.get(id); if (cur || 'c' in b[k].p) S.notes.set(id, { ...(cur || { id }), ...b[k].p }); }
        }
      }
    }
  }
  async function connect() {
    if (!window.claude?.use) { db = null; status(); return; }
    const [d, u, a] = await Promise.all(['db', 'user', 'assets'].map(n => claude.use(n).catch(() => null)));
    const me = d && u ? await u.id() : null;
    if (!d || !me) { db = null; status(); return; }
    db = d; assets = a;
    const root = 'data/users/' + me;
    col = db.collection(root + '/lists/notes'); inkCol = db.collection(root + '/lists/ink'); metaRef = db.doc(root + '/settings');
    lateT = setTimeout(() => { retry = retry || 1; S.ready || S.onchange('late'); }, 10000);
    const dead = () => { clearTimeout(lateT); retry = 1; status(); S.onchange('late'); };
    col.onSnapshot(onNotes, dead); metaRef.onSnapshot(onMeta, dead);
    status();
  }
  addEventListener('online', () => { retry = 0; flush(); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') flush(); });

  return { uid, load, connect, patch, create, drop, put, body, patchMeta, putInk, getInk, flush,
    /* 다른 기기에서 그림이 바뀌면 기억해 둔 것을 버림 */
    forgetInk: id => { for (const k of [...inks.keys()]) if (k.startsWith(id + '.') && !S.box['k:' + id] && flying?.k !== 'k:' + id) inks.delete(k); },
    dropInk: id => put('k:' + id, { del: 1 }),
    get assets() { return assets; }, get canWrite() { return db !== null; } };
})();
