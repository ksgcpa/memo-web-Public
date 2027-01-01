'use strict';
/* 윈도우(브라우저)용 저장소: 아이폰·아이패드 앱과 같은 아이클라우드(CloudKit, iCloud.com.seunggu.memo의 Memo 구역)를 씀.
   - 모든 메모는 먼저 이 컴퓨터(IndexedDB)에 저장하고, 인터넷이 되면 아이클라우드로 올림 → 오프라인에서 쓴 메모도 연결되자마자 올라감
   - 받은 메모와 이 컴퓨터에서 고친 메모가 겹치면 아이폰 앱(Merge.swift)과 같은 규칙으로 합치고, 본문을 양쪽에서 고쳤으면 사본을 남김
   - 화면 코드(store.js·app.js)는 웹판과 같은 claude.use('db'·'user'·'assets') 모양으로 씀 */
(() => {
  const CFG = window.MEMO_CK || {};
  const ZONE = { zoneName: 'Memo' }, TYPE = 'Item';

  /* ── 이 컴퓨터 저장(IndexedDB) ── */
  const idb = new Promise((ok, no) => {
    const r = indexedDB.open('memo', 1);
    r.onupgradeneeded = () => { const d = r.result; d.createObjectStore('items'); d.createObjectStore('blobs'); d.createObjectStore('meta'); };
    r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
  });
  const tx = async (store, mode, fn) => { const d = await idb; return new Promise((ok, no) => { const t = d.transaction(store, mode), s = t.objectStore(store); const r = fn(s); t.oncomplete = () => ok(r?.result); t.onerror = () => no(t.error); }); };
  const iget = (s, k) => tx(s, 'readonly', x => x.get(k));
  const iput = (s, k, v) => tx(s, 'readwrite', x => x.put(v, k));
  const idel = (s, k) => tx(s, 'readwrite', x => x.delete(k));
  const iall = async s => { const d = await idb; return new Promise((ok, no) => { const out = new Map(), t = d.transaction(s, 'readonly'), c = t.objectStore(s).openCursor(); c.onsuccess = () => { const x = c.result; if (x) { out.set(x.key, x.value); x.continue(); } }; t.oncomplete = () => ok(out); t.onerror = () => no(t.error); }); };
  window.memoBlob = id => iget('blobs', id);   /* sw.js가 /_blob/ 주소에 쓰려고 */

  /* ── 합치기 규칙(Merge.swift와 같음) ── */
  const isObj = x => x && typeof x === 'object' && !Array.isArray(x);
  const sortK = v => Array.isArray(v) ? v.map(sortK) : isObj(v) ? Object.keys(v).sort().reduce((o, k) => (o[k] = sortK(v[k]), o), {}) : v;
  const text = d => JSON.stringify(sortK(d));
  const dict = s => { try { const v = JSON.parse(s); return isObj(v) ? v : null; } catch { return null; } };
  const canonical = s => { const d = dict(s); return d ? text(d) : s; };
  const same = (a, b) => a === undefined && b === undefined || (a !== undefined && b !== undefined && text({ v: a }) === text({ v: b }));
  function three(base, local, remote) {
    const out = { ...remote };
    for (const k of new Set([...Object.keys(local), ...(base ? Object.keys(base) : [])])) {
      const l = local[k], r = remote[k], b = base?.[k];
      if (isObj(l) && isObj(r)) out[k] = three(isObj(b) ? b : null, l, r);
      else if (!base) { if (r === undefined && l !== undefined) out[k] = l; }
      else if (!same(l, b)) { if (l === undefined) delete out[k]; else out[k] = l; }
    }
    return out;
  }
  function mergeNote(base, local, remote) {
    const l = dict(local), r = dict(remote); if (!l || !r) return { merged: remote };
    const b = dict(base), m = three(b, l, r);
    const mine = !b || !same(l.r, b.r), theirs = !b || !same(r.r, b.r), from = theirs ? r : l;
    for (const k of ['t', 'b', 'r', 'u']) if (from[k] !== undefined) m[k] = from[k];
    let copy = null;
    if (mine && theirs && !(same(l.t, r.t) && same(l.b, r.b))) copy = { ...l, t: (l.t || '새 메모') + ' (사본)', p: 0 };
    return { merged: text(m), copy };
  }
  const mergeSettings = (base, local, remote) => { const l = dict(local), r = dict(remote); return l && r ? text(three(dict(base), l, r)) : remote; };
  const DEFS = new Set(['cpa', 'univ', 'etc', 'y27', 'audit', 'adv', 'daily', 'book', 'work', 'trip']);   /* store.js가 처음에 만드는 기본 폴더 */
  const newId = () => (crypto.randomUUID?.() || Date.now().toString(36) + Math.random().toString(36).slice(2)).toLowerCase();

  /* ── 기록: key → { j, base, tag, dirty, sent } (아이폰 CloudStore의 Item과 같은 뜻) ── */
  let items = new Map(), gone = new Set(), problem = null, signed = false, configured = false, online = navigator.onLine, sending = false, fetched = false, waited = false;
  const recs = new Map(), subs = [];
  const first = (async () => {
    items = await iall('items'); gone = new Set((await iget('meta', 'gone')) || []); fetched = !!(await iget('meta', 'fetched'));
    for (const [k, it] of items) if (k[0] !== 'i' && it.j) { const v = dict(it.j); if (v) recs.set(k, v); }
  })();
  setTimeout(() => { waited = true; status(); }, 8000);
  const put = (k, it) => { items.set(k, it); return iput('items', k, it); };
  const drop = async k => { items.delete(k); recs.delete(k); await idel('items', k); if (k.startsWith('i-')) await idel('blobs', k.slice(2)); };

  let wait = null;
  function tell(keys) {
    wait ??= (setTimeout(() => { const ks = [...wait]; wait = null; for (const s of subs) if (ks.includes('*') || ks.some(s.hit)) s.fire(); }), new Set());
    for (const k of keys) wait.add(k);
  }
  const meta = () => ({ fromCache: !ready() });
  const docSnap = k => ({ id: k.slice(2), exists: recs.has(k), data: () => recs.get(k), metadata: meta() });
  function sub(hit, snap, cb) { const s = { hit, fire: () => cb(snap()) }; subs.push(s); first.then(s.fire); return () => { const i = subs.indexOf(s); if (i >= 0) subs.splice(i, 1); }; }
  const err = (code, m) => Object.assign(new Error(m || code), { code });
  const keyOf = p => { const m = p.match(/\/lists\/(notes|ink)\/([\w-]+)$/); return m ? (m[1] === 'notes' ? 'n-' : 'k-') + m[2] : p.endsWith('/settings') ? 'm-settings' : null; };
  const deep = (a, b) => { const o = { ...a }; for (const k in b) o[k] = isObj(b[k]) && isObj(o[k]) ? deep(o[k], b[k]) : b[k]; return o; };

  async function setLocal(k, v) {
    const j = canonical(JSON.stringify(v)), it = items.get(k) || {};
    recs.set(k, v); tell([k]);
    if (it.j === j && !it.dirty) return;
    await put(k, { ...it, j, dirty: true }); gone.delete(k); later();
  }
  async function delLocal(k) {
    recs.delete(k); tell([k]);
    if (!items.has(k)) return;
    await drop(k); gone.add(k); await iput('meta', 'gone', [...gone]); later();
  }
  function doc(path) {
    const k = keyOf(path);
    return {
      get: async () => { await first; return docSnap(k); },
      set: async v => { await first; await setLocal(k, v); },
      update: async p => { await first; if (!recs.has(k)) throw err('invalid_argument', '없는 기록'); await setLocal(k, deep(recs.get(k), p)); },
      delete: async () => { await first; await delLocal(k); },
      onSnapshot: cb => sub(x => x === k, () => docSnap(k), cb)
    };
  }
  function collection(path) {
    const pre = path.endsWith('/notes') ? 'n-' : 'k-';
    return { doc: id => doc(path + '/' + id),
      onSnapshot: cb => sub(x => x.startsWith(pre), () => ({ docs: [...recs.keys()].filter(k => k.startsWith(pre)).map(docSnap), metadata: meta() }), cb) };
  }
  const assets = {
    upload: async blob => { await first; const id = newId(); await iput('blobs', id, blob); await put('i-' + id, { j: '', dirty: true }); gone.delete('i-' + id); later(); return { id }; },
    delete: async id => { await first; await delLocal('i-' + id); }
  };
  window.claude = { use: async n => ({ db: { doc, collection }, user: { id: async () => 'me' }, assets })[n] || null };

  /* ── 상태 글자(설정·왼쪽 아래) ── */
  /* 아이클라우드 내용을 한 번 다 받기 전에는 '빈 저장소'로 보지 않음 → 이 컴퓨터가 기본 폴더를 새로 만들어 아이폰 폴더를 덮지 않게 */
  let decided = false;
  const ready = () => fetched || waited || (decided && !signed);
  let lastReady = false;
  function status() {
    const r = ready(); if (r !== lastReady) { lastReady = r; tell(['*']); }
    try { S.onchange('status'); } catch {}   /* store.js의 S(전역) */
  }
  window.memoCloud = {
    text: () => problem || (!configured ? '이 기기에만 저장됨' : !signed ? 'iCloud 로그인 필요' : !online ? '오프라인, 이 기기에 저장됨'
      : sending || [...items.values()].some(x => x.dirty) || gone.size ? '올리는 중' : '연동됨'),
    /* 메모 가져오기: 내보낸 파일(.json)을 골라 넣음. 이미 있는 메모는 건드리지 않아서 여러 번 해도 안전함(아이폰 앱과 같은 규칙) */
    pick: () => new Promise((ok, no) => {
      const i = Object.assign(document.createElement('input'), { type: 'file', accept: '.json,application/json' });
      i.oncancel = () => ok(null);
      i.onchange = async () => { try {
        if (!i.files[0]) return ok(null);
        const f = JSON.parse(await i.files[0].text()); if (f.app !== 'memo') throw err('bad_file'); await first;
        if (f.settings) await setLocal('m-settings', deep(f.settings, recs.get('m-settings') || {}));
        for (const x of f.images || []) { const k = 'i-' + x.id; if (!/^[\w-]+$/.test(x.id) || items.has(k)) continue;
          const b = atob(String(x.d).replace(/^data:[^,]*,/, '')), u = Uint8Array.from(b, c => c.charCodeAt(0));
          await iput('blobs', x.id, new Blob([u], { type: 'image/jpeg' })); gone.delete(k); await put(k, { j: '', dirty: true }); }
        let n = 0;
        for (const x of f.ink || []) if (!recs.has('k-' + x.id)) await setLocal('k-' + x.id, x.v);
        for (const x of f.notes || []) if (!recs.has('n-' + x.id)) { await setLocal('n-' + x.id, x.v); n++; }
        later(); ok(n);
      } catch (e) { no(e); } };
      i.click();
    })
  };

  /* ── 아이클라우드 ── */
  let db = null, timer = 0, running = false, again = false;
  const later = (ms = 600) => { clearTimeout(timer); timer = setTimeout(sync, ms); };
  const codeOf = e => e?.ckErrorCode || e?.serverErrorCode || '';

  function record(k, it) {
    const r = { recordType: TYPE, recordName: k, fields: {} };
    if (it.tag) r.recordChangeTag = it.tag;
    return r;
  }
  async function fields(k, it) {
    if (k.startsWith('i-')) { const b = await iget('blobs', k.slice(2)); return b ? { a: { value: b } } : null; }
    if (it.j.length > 500000) return { a: { value: new Blob([it.j], { type: 'text/plain' }) } };
    return { j: { value: it.j } };
  }
  async function payload(r) {
    const f = r.fields || {};
    if (typeof f.j?.value === 'string') return canonical(f.j.value);
    const u = f.a?.value?.downloadURL; if (!u) return null;
    try { return canonical(await (await fetch(u.replace('${f}', 'a'))).text()); } catch { return null; }
  }
  /* 받은 기록을 이 컴퓨터 것과 합침(CloudStore.take와 같음) */
  async function take(r) {
    const k = r.recordName, tag = r.recordChangeTag;
    if (gone.has(k)) return;
    if (k.startsWith('i-')) {
      const u = r.fields?.a?.value?.downloadURL;
      if (u && !(await iget('blobs', k.slice(2)))) { try { await iput('blobs', k.slice(2), await (await fetch(u.replace('${f}', 'a'))).blob()); } catch { return; } }
      await put(k, { j: '', base: '', tag, dirty: false });
      for (const i of document.querySelectorAll(`img[src$="_blob/${k.slice(2)}"]`)) i.src = i.getAttribute('src');   /* 사진이 메모보다 늦게 오면 그때 다시 보여 줌 */
      return;
    }
    const remote = await payload(r); if (remote == null) return;
    const mine = items.get(k), changed = [];
    if (!mine || !mine.dirty || mine.j === remote) {
      if (mine?.j !== remote) changed.push(k);
      await put(k, { j: remote, base: remote, tag, dirty: false, sent: mine?.sent });
    } else {
      let merged = remote;
      if (k.startsWith('n-')) {
        const own = (dict(remote)?.r && mine.sent?.includes(dict(remote).r)) || false;
        const m = mergeNote(own ? remote : mine.base, mine.j, remote); merged = m.merged;
        if (m.copy) { const ck = 'n-' + newId(), cj = text(m.copy); await put(ck, { j: cj, dirty: true }); recs.set(ck, dict(cj)); changed.push(ck); }
      } else if (k.startsWith('m-')) {
        if (mine.base == null) {
          /* 이 컴퓨터가 아이클라우드를 처음 만남: 아이폰 폴더를 그대로 쓰고, 여기서 새로 만든 폴더만 더함(기본 폴더가 아이폰에서 지운 폴더를 되살리지 않게) */
          const l = dict(mine.j) || {}, r = dict(remote) || {}; r.f = r.f || {};
          for (const [id, x] of Object.entries(l.f || {})) if (!(id in r.f) && !DEFS.has(id)) r.f[id] = x;
          merged = text(r);
        } else merged = mergeSettings(mine.base, mine.j, remote);
      }
      else merged = mine.j;
      await put(k, { j: merged, base: remote, tag, dirty: merged !== remote, sent: mine.sent });
      changed.push(k);
    }
    for (const c of changed) { if (c === k) { const v = dict(items.get(k).j); if (v) recs.set(k, v); } }
    if (changed.length) tell(changed);
  }
  async function pull() {
    let token = await iget('meta', 'token');
    for (let n = 0; n < 50; n++) {
      const res = await db.fetchRecordZoneChanges({ zoneID: ZONE, syncToken: token || undefined, resultsLimit: 200 });
      if (res.hasErrors) { const e = res.errors[0]; if (codeOf(e) === 'ZONE_NOT_FOUND') { await db.saveRecordZones(ZONE); token = null; continue; } if (token && n === 0) { token = null; continue; } throw e; }   /* 받은 위치표가 오래되어 거절되면 처음부터 다시 받음 */
      const z = res.zones?.[0]; if (!z) break;
      for (const r of z.records || []) {
        if (r.deleted) {
          const it = items.get(r.recordName); if (!it) continue;
          if (it.dirty) await put(r.recordName, { ...it, tag: undefined, base: undefined });   /* 지워진 뒤 고친 메모는 살림 */
          else { await drop(r.recordName); tell([r.recordName]); }
        } else await take(r);
      }
      token = z.syncToken; await iput('meta', 'token', token);
      if (!z.moreComing) break;
    }
    if (!fetched) { fetched = true; await iput('meta', 'fetched', true); tell(['*']); }
  }
  async function push() {
    /* 지운 것 */
    if (gone.size) {
      const names = [...gone], res = await db.deleteRecords(names, { zoneID: ZONE });
      const bad = new Set((res.errors || []).filter(e => !['NOT_FOUND', 'UNKNOWN_ITEM'].includes(codeOf(e))).map(e => e.recordName));
      for (const n of names) if (!bad.has(n)) gone.delete(n);
      await iput('meta', 'gone', [...gone]);
    }
    /* 새로 쓰거나 고친 것: 한 번에 100개씩 */
    const keys = [...items].filter(([, it]) => it.dirty).map(([k]) => k);
    for (let i = 0; i < keys.length; i += 100) {
      const batch = [], sentJ = new Map();
      for (const k of keys.slice(i, i + 100)) {
        const it = items.get(k); if (!it?.dirty) continue;
        const f = await fields(k, it); if (!f) { await put(k, { ...it, dirty: false }); continue; }   /* 이 컴퓨터에 사진 파일이 없으면 올릴 수 없으니 기다리지 않음 */
        if (k.startsWith('n-')) { const r = dict(it.j)?.r; if (r && !it.sent?.includes(r)) { it.sent = [...(it.sent || []), r].slice(-8); await put(k, it); } }
        batch.push({ ...record(k, it), fields: f }); sentJ.set(k, it.j);
      }
      if (!batch.length) continue;
      const res = await db.saveRecords(batch, { zoneID: ZONE });
      for (const r of res.records || []) {
        const k = r.recordName, it = items.get(k); if (!it) continue;
        const sent = sentJ.get(k) ?? it.j;
        await put(k, { ...it, tag: r.recordChangeTag, base: sent, dirty: it.j !== sent });
      }
      for (const e of res.errors || []) {
        const k = e.recordName, c = codeOf(e), it = items.get(k);
        if (c === 'CONFLICT') { const f = await db.fetchRecords([k], { zoneID: ZONE }); if (f.records?.[0]) await take(f.records[0]); again = true; }
        else if (c === 'ZONE_NOT_FOUND') { await db.saveRecordZones(ZONE); if (it) await put(k, { ...it, tag: undefined }); again = true; }
        else if (c === 'NOT_FOUND' || c === 'UNKNOWN_ITEM') { if (it) await put(k, { ...it, tag: undefined, base: undefined }); again = true; }
        else if (c === 'QUOTA_EXCEEDED') problem = 'iCloud 저장 공간이 가득 참';
        else if (c === 'AUTHENTICATION_REQUIRED' || c === 'AUTHENTICATION_FAILED') signed = false;
      }
    }
  }
  async function sync() {
    if (!db || !signed || !navigator.onLine) { status(); return; }
    if (running) { again = true; return; }
    running = true; sending = true; again = false; status();
    try { problem = null; await push(); await pull(); await push(); }
    catch (e) { const c = codeOf(e); if (c === 'AUTHENTICATION_REQUIRED' || c === 'AUTHENTICATION_FAILED') { signed = false; showSignIn(true); } else if (c === 'QUOTA_EXCEEDED') problem = 'iCloud 저장 공간이 가득 참'; }
    running = false; sending = false; status();
    if (again) later(300);
  }

  /* 로그인 창: 로그인하지 않았을 때만 뜨고, '나중에'를 누르면 이 컴퓨터에만 저장하며 계속 씀 */
  function showSignIn(on) { const el = document.getElementById('ck'); if (el) el.hidden = !on; }
  /* 로그인 창에 연결 오류를 짧게 보여 줌(무엇이 막혔는지 알 수 있게) */
  function fail(e) {
    const c = codeOf(e) || e?.name || '', m = document.getElementById('ck-err');
    if (m) m.textContent = 'iCloud 연결 오류' + (c ? ': ' + c : '') + (e?.reason && e.reason !== c ? ' (' + String(e.reason).slice(0, 80) + ')' : '');
    showSignIn(true);
  }
  /* 애플 로그인 창(팝업): 열렸는지·막혔는지·닫혔는지 로그인 칸에 적고, 막히면 직접 여는 버튼, 닫히면 로그인 버튼을 다시 눌리게 */
  const wopen = (Window.prototype.open || window.open).bind(window);
  let ctRef = null, goRef = null, popUrl = '', popFeat = '';
  const note = t => { const m = document.getElementById('ck-err'); if (m) m.textContent = t; showSignIn(true); };
  const reopenBtn = on => { const b = document.getElementById('ck-open'); if (b) b.hidden = !on; };
  function watchPop(w) {
    const t0 = Date.now(), iv = setInterval(() => {
      if (signed) { clearInterval(iv); return; }
      let closed = false; try { closed = w.closed; } catch {}
      if (closed && Date.now() - t0 > 1500) { clearInterval(iv);
        setTimeout(() => { if (signed) return; note('로그인 창이 닫혔음'); reopenBtn(true);
          ctRef?.setUpAuth().then(u => goRef?.(u)).catch(() => {}); }, 1200); }
    }, 500);
  }
  function openPop() {
    const w = wopen(popUrl, 'ck-signin', popFeat);
    if (!w) { note('로그인 창이 막혔음: 주소창 오른쪽 팝업 아이콘에서 허용'); reopenBtn(true); return null; }
    try { w.focus(); } catch {}
    note(''); reopenBtn(false); watchPop(w); return w;
  }
  window.open = function (url, name, feat) {
    if (typeof url !== 'string' || !/^https:\/\/[^/]*apple\.com\//.test(url)) return wopen(url, name, feat);
    popUrl = url; popFeat = feat || 'width=520,height=640'; return openPop();
  };
  async function connect() {
    await first;
    if (!CFG.token || !window.CloudKit) { decided = true; status(); return; }
    try {
      CloudKit.configure({ containers: [{ containerIdentifier: CFG.container || 'iCloud.com.seunggu.memo', environment: CFG.env || 'production',
        apiTokenAuth: { apiToken: CFG.token, persist: true, signInButton: { id: 'apple-sign-in-button', theme: 'white-with-outline' }, signOutButton: { id: 'apple-sign-out-button', theme: 'black' } } }] });
      configured = true;
      const ct = CloudKit.getDefaultContainer(); db = ct.privateCloudDatabase; ctRef = ct;
      const go = u => { signed = !!u; decided = true; showSignIn(!u); status();
        if (!u) setTimeout(() => { if (!signed && !document.querySelector('#apple-sign-in-button > *')) fail({ name: '로그인 버튼을 받지 못함' }); }, 2500); if (u) { later(0); ct.whenUserSignsOut().then(() => { signed = false; showSignIn(true); status(); waitIn(); }); } else waitIn(); };
      goRef = u => { if (u) { reopenBtn(false); note(''); go(u); } };
      const waitIn = () => ct.whenUserSignsIn().then(go).catch(() => {});
      go(await ct.setUpAuth());
      /* 아이폰·아이패드에서 고치면 아이클라우드가 바로 알려 줌(되면). 안 되더라도 15초마다 받아옴 */
      try { await ct.registerForNotifications(); ct.addNotificationListener(() => later(0)); } catch {}
    } catch (e) { decided = true; fail(e); status(); }
  }
  let loading = null;
  function loadKit() {
    if (window.CloudKit || loading) return loading;
    return loading = new Promise(ok => { const sc = document.createElement('script'); sc.src = 'https://cdn.apple-cloudkit.com/ck/2/cloudkit.js'; sc.onload = sc.onerror = () => { loading = null; ok(); }; document.head.append(sc); });
  }
  addEventListener('online', async () => { online = true; if (!db && CFG.token) { await loadKit(); if (window.CloudKit && !configured) connect(); } later(0); });
  addEventListener('offline', () => { online = false; status(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) later(0); });
  setInterval(() => { if (!document.hidden) later(0); }, 15000);   /* 다른 기기에서 쓴 메모를 15초마다 받아옴 */
  addEventListener('DOMContentLoaded', () => {
    document.getElementById('ck-later')?.addEventListener('click', () => showSignIn(false));
    document.getElementById('ck-open')?.addEventListener('click', () => { if (popUrl) openPop(); });
    document.addEventListener('click', e => { if (e.target.closest('.sync,[data-so=sync]') && configured && !signed) showSignIn(true); });   /* 폴더 화면의 연동 줄을 누르면 다시 로그인 창 */
    connect();
  });
  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    navigator.serviceWorker.register('sw.js').catch(() => {});
    /* 처음 켤 때는 sw.js가 아직 사진을 못 받아 줄 수 있음 → 받을 수 있게 되면 사진을 다시 불러옴 */
    navigator.serviceWorker.addEventListener('controllerchange', () => { for (const i of document.querySelectorAll('img[src*="_blob/"]')) i.src = i.getAttribute('src'); });
  }
})();
