'use strict';
const $ = s => document.querySelector(s), app = $('#app'), rowsEl = $('#rows'), scr = $('#scr'), bodyEl = $('#body'), titleEl = $('#title');
const h = (tag, props, ...kids) => { const e = document.createElement(tag); for (const k in props) k === 'class' ? e.className = props[k] : k.startsWith('on') ? e.addEventListener(k.slice(2), props[k]) : e.setAttribute(k, props[k]); e.append(...kids.filter(k => k != null)); return e; };
const SVG = 'http://www.w3.org/2000/svg';
const sv = (tag, a) => { const e = document.createElementNS(SVG, tag); for (const k in a) e.setAttribute(k, a[k]); return e; };
const icon = n => { const s = sv('svg', {}); s.append(sv('use', { href: '#i-' + n })); return s; };
const phoneQ = matchMedia('(max-width:699px)'), phone = () => phoneQ.matches;
/* 컴퓨터(마우스) 넓은 화면만 설정을 가운데 창으로. 폰은 옆으로 넘어가는 화면, 아이패드는 왼쪽 칸 안에서 설정·휴지통이 열림 */
const deskQ = matchMedia('(max-width:0px)');
const FW = 'Pretendard Variable';
document.head.append(h('link', { rel: 'stylesheet', href: 'font.css' }));

/* ── 날짜 ── */
const day0 = t => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
const hm = t => new Date(t).toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit' });
function when(t) {
  const k = Math.round((day0(Date.now()) - day0(t)) / 864e5), d = new Date(t);
  const s = k <= 0 ? '' : k === 1 ? '어제' : k < 7 ? d.toLocaleDateString('ko-KR', { weekday: 'long' }) : d.toLocaleDateString('ko-KR', d.getFullYear() === new Date().getFullYear() ? { month: 'long', day: 'numeric' } : { year: 'numeric', month: 'long', day: 'numeric' });
  return s || hm(t);
}

/* ── 본문 ↔ 저장 형식 ── */
const MAP = { DIV: 'p', P: 'p', H1: 'h2', H2: 'h2', H3: 'h3', UL: 'ul', OL: 'ol', LI: 'li', B: 'b', STRONG: 'b', I: 'i', EM: 'i', U: 'u', S: 's', STRIKE: 's', DEL: 's', BR: 'br' };
const OK = new Set([...Object.values(MAP), 'figure']), BLOCK = new Set(['p', 'h2', 'h3', 'ul', 'ol', 'figure']);
const isBlock = n => Array.isArray(n) && BLOCK.has(n[0]);
function ser(node, deep = 0) {
  if (node.nodeType === 3) return node.data ? [node.data] : [];
  if (node.nodeType !== 1) return [];
  const f = node.dataset;
  if (node.tagName === 'FIGURE') return [['figure', f.ink ? { ink: f.ink, v: +f.v, h: +f.h } : f.file ? { file: f.file, name: f.name || '', size: +f.size || 0, type: f.type || '' } : { img: f.img }]];
  const tag = MAP[node.tagName], kids = [...node.childNodes].flatMap(c => ser(c, deep + 1));
  if (!tag || deep > 16) return kids;
  if (tag === 'br') return [['br', 0]];
  if (tag === 'p' && kids.some(isBlock)) return wrap(kids);
  return [[tag, tag === 'ul' && node.classList.contains('ck') ? { ck: 1 } : tag === 'li' && 'on' in f ? { on: 1 } : 0, ...kids]];
}
function wrap(ns) { const out = []; let p; for (const n of ns) if (isBlock(n)) { out.push(n); p = null; } else { if (!p) out.push(p = ['p', 0]); p.push(n); } return out; }
const serialize = () => JSON.stringify(wrap([...bodyEl.childNodes].flatMap(n => ser(n))));
function build(n) {
  if (typeof n === 'string') return document.createTextNode(n);
  if (!Array.isArray(n) || !OK.has(n[0])) return document.createTextNode('');
  const [tag, a, ...kids] = n, e = document.createElement(tag);
  if (tag === 'figure') { figure(e, a || {}); return e; }
  if (a?.ck) e.className = 'ck'; if (a?.on) e.dataset.on = '';
  e.append(...kids.map(build));
  return e;
}
const parse = b => { try { const x = JSON.parse(b); return Array.isArray(x) ? x : []; } catch { return []; } };
function figure(e, a) {
  e.contentEditable = 'false';
  if (a.ink) {
    Object.assign(e.dataset, { ink: a.ink, v: a.v || 1, h: a.h || 400 });
    const s = sv('svg', { viewBox: `0 0 1000 ${+a.h || 400}` }); e.append(s);
    Store.getInk(a.ink, a.v || 1).then(d => { if (d) { s.setAttribute('viewBox', `0 ${+d.y} 1000 ${+d.h}`); d.s.forEach(k => s.append(stroke(k))); } }).catch(() => {});
  } else if (/^[\w-]+$/.test(a.file || '')) {
    /* 첨부 파일: 확장자 표시, 이름, 크기를 한 줄로. 누르면 열고, 길게 누르면 뺄 수 있음 */
    Object.assign(e.dataset, { file: a.file, name: a.name || '파일', size: a.size || 0, type: a.type || '' }); e.classList.add('att');
    const ext = ((a.name || '').match(/\.([A-Za-z0-9]{1,5})$/)?.[1] || 'FILE').toUpperCase();
    e.append(h('i', {}, ext), h('span', {}, h('b', {}, a.name || '파일'), h('em', {}, fsize(+a.size || 0))));
  } else if (/^[\w-]+$/.test(a.img || '')) { e.dataset.img = a.img; e.append(h('img', { src: '_blob/' + a.img, alt: '사진', draggable: 'false' })); }
}
const fsize = n => n >= 1e6 ? (n / 1e6).toFixed(1) + 'MB' : n >= 1e3 ? Math.round(n / 1e3) + 'KB' : n + 'B';
/* 목록·검색용 글 추출 */
const cache = new WeakMap();
function textOf(n) {
  if (cache.has(n)) return cache.get(n);
  const lines = []; let figs = '';
  const flat = k => typeof k === 'string' ? k : k[0] === 'br' ? '\n' : k.slice(2).filter(x => !isBlock(x)).map(flat).join('');
  const walk = (k, pre) => {
    if (typeof k === 'string') return void lines.push(k);
    if (k[0] === 'figure') { figs = figs || (k[1].ink ? '그림' : k[1].file ? '파일' : '사진'); return; }
    if (k[0] === 'ul' || k[0] === 'ol') return k.slice(2).forEach((x, i) => Array.isArray(x) && walk(x, k[1]?.ck ? (x[1]?.on ? '✓ ' : '○ ') : k[0] === 'ol' ? i + 1 + '. ' : '• '));
    lines.push((pre || '') + flat(k).trimEnd()); k.slice(2).filter(isBlock).forEach(x => walk(x));
  };
  parse(n.b).forEach(k => walk(k));
  const clean = lines.map(l => l.replace(/^(✓|○|•|\d+\.) /, '').trim()).filter(Boolean);
  const r = { full: lines.join('\n'), title: n.t.trim() || clean[0] || (figs || '새 메모'), low: (n.t + '\n' + clean.join('\n')).toLowerCase(), empty: !n.t.trim() && !clean.length && !figs };
  cache.set(n, r); return r;
}

/* ── 상태 ── */
/* 폰·아이패드(왼쪽 폴더 목록이 없는 화면): 하단바 메모·폴더·휴지통으로 나눔 */
const mob = () => !deskQ.matches;
let dirs = false, home = 'all', memoTop = 0;   /* dirs: 폴더 화면, home: 메모 화면에서 보던 폴더, memoTop: 그때의 스크롤 자리 */
let folder = 'all', query = '', openId = null, dragging = false, stale = false;
let wantF = window.memoPrefs?.folder || ''; try { wantF ||= localStorage.getItem('memo.folder') || ''; } catch {}
const keepFolder = f => { try { f ? localStorage.setItem('memo.folder', f) : localStorage.removeItem('memo.folder'); } catch {} window.memoSavePref?.(f); };
/* 폴더가 살아 있는지: 자기와 모든 윗폴더가 지워지지 않았는지(단계 제한 없음, 잘못 얽힌 자료에도 멈추지 않게 60단계까지만) */
const alive = (id, k = 0) => { const f = S.meta.f[id]; return !!f && !f.del && k < 60 && (!f.u || alive(f.u, k + 1)); };
const upOf = id => S.meta.f[id]?.u || '';                      /* 하위폴더면 윗폴더 id */
/* 지워진 폴더의 메모는 남아 있는 가장 가까운 윗폴더나 전체에 보임 */
const where = n => { let w = n.f, k = 0; while (w && !alive(w) && k++ < 50) w = upOf(w); return alive(w) ? w : ''; };
/* 폴더 id와 그 위의 모든 윗폴더(가까운 것부터). 단계 제한 없음 */
const ups = id => { const out = []; let w = id, k = 0; while (w && k++ < 50) { out.push(w); w = upOf(w); } return out; };
const inside = (n, id) => ups(where(n)).includes(id);
const kids = up => Object.keys(S.meta.f).filter(id => alive(id) && upOf(id) === up).map(id => ({ id, name: S.meta.f[id].n, p: S.meta.f[id].p })).sort((a, b) => (!up && a.name === '기타') - (!up && b.name === '기타') || a.p - b.p);   /* '기타'는 늘 맨 끝 */
/* 전체에서 새로 쓴 메모가 들어갈 '기타' 폴더. 지웠으면 폴더 없이 둠 */
const etc = () => kids('').find(f => f.name === '기타')?.id || (alive('etc') && !upOf('etc') ? 'etc' : '');
/* 모든 폴더를 위에서부터 차례로. d는 깊이(0이 맨 위), kids는 하위폴더가 있는지 */
/* 폴더 없는 메모는 모두 '기타'에 둠. '기타'가 지워졌으면 다시 만듦 */
function etcId() {
  const have = etc(); if (have) return have;
  const id = S.meta.f.etc ? Store.uid() : 'etc'; Store.patchMeta({ f: { [id]: { n: '기타', p: Date.now() } } }); return id;
}
/* 메모가 가리키는 폴더의 정보가 아직 오지 않음(다른 기기에서 받는 중). 기다리면 오므로 옮기지 않음 */
const lost = n => { let w = n.f, k = 0; while (w && k++ < 50) { if (!S.meta.f[w]) return true; w = upOf(w); } return false; };
let homeT = 0;
function rehome() {
  if (!S.ready || homeT) return;
  homeT = setTimeout(() => { homeT = 0; if (!S.ready) return; const loose = [...S.notes.values()].filter(n => !where(n) && !lost(n)); if (!loose.length) return;
    const id = etcId(); for (const n of loose) Store.patch(n.id, { f: id }); render(); }, 400);
}
const tree = (up = '', d = 0) => kids(up).flatMap(f => { const k = d < 40 ? tree(f.id, d + 1) : []; return [{ ...f, d, sub: d ? 1 : 0, kids: k.length > 0 }, ...k]; });
let folds; try { folds = new Set(JSON.parse(localStorage.getItem('memo.fold') || '[]')); } catch { folds = new Set(); }
const setFold = (id, open) => { open ? folds.delete(id) : folds.add(id); try { localStorage.setItem('memo.fold', JSON.stringify([...folds])); } catch {} };
const fname = id => alive(id) ? ups(id).reverse().map(x => S.meta.f[x].n).join(' › ') : '';
const live = () => [...S.notes.values()].filter(n => !n.d);
function sorted(ns) {
  if (folder === 'trash') return ns.sort((a, b) => b.d - a.d);
  if (S.meta.sort === 'name') return ns.sort((a, b) => textOf(a).title.localeCompare(textOf(b).title, 'ko', { numeric: true }) || b.c - a.c);
  if (S.meta.sort === 'edit') return ns.sort((a, b) => (b.u || b.c) - (a.u || a.c));
  if (S.meta.sort !== 'manual') return ns.sort((a, b) => b.c - a.c);
  const ix = new Map(S.meta.order.map((id, i) => [id, i]));
  return ns.sort((a, b) => (ix.get(a.id) ?? -1) - (ix.get(b.id) ?? -1) || b.c - a.c);
}
/* 폴더를 아직 모르는 메모(다른 기기에서 받는 중)가 안 보이는 일이 없게 '기타'(없으면 첫 폴더)에 보여 줌 */
const looseAt = () => etc() || kids('')[0]?.id || '';
function visible() {
  const q = query.trim().toLowerCase(), all = folder === 'all' || (q && mob()), lo = folder === looseAt();   /* 검색은 모든 폴더에서 찾음 */
  let ns = folder === 'trash' ? [...S.notes.values()].filter(n => n.d) : live().filter(n => all || inside(n, folder) || (lo && !where(n)));
  if (q) ns = ns.filter(n => textOf(n).low.includes(q));
  return sorted(ns);
}

/* ── 목록 그리기: 행을 재사용하고 바뀐 글자만 고침 ── */
const rowOf = new Map();
function mkRow(id) {
  const b = h('b'), t = h('time'), face = h('div', { class: 'face', role: 'button', tabindex: '0' }, b, t);
  const el = h('div', { class: 'row' }, face); el.dataset.id = id; el.face = face;
  el.fill = n => {
    const key = day0(Date.now()); if (el.n === n && el.key === key) return; el.n = n; el.key = key;
    const x = textOf(n);
    const left = Math.max(0, 30 - Math.floor((Date.now() - n.d) / 864e5)), time = n.d ? 'D-' + (left || 'Day') : when(n.c);
    t.classList.toggle('near', !!n.d && left <= 3);
    if (b.textContent !== x.title) b.textContent = x.title;
    if (t.textContent !== time) t.textContent = time;
  };
  rowOf.set(id, el); return el;
}
function sync(parent, want) {
  let at = parent.firstChild;
  for (const el of want) { if (el === at) at = at.nextSibling; else parent.insertBefore(el, at); }
  while (at) { const n = at.nextSibling; at.remove(); at = n; }
}
const secs = {};
function section(key, label) { const s = secs[key] ||= { lab: h('p', { class: 'lab' }), card: h('div', { class: 'card' }) }; s.lab.textContent = label; return s; }
let shape = '';
function render(move) {
  /* 마지막에 보던 폴더를 앱을 다시 열어도 그대로 엶(폴더 목록이 늦게 와도 기다렸다가 엶, 지워진 폴더면 모든 메모) */
  if (wantF && folder === 'all') { if (alive(wantF)) { folder = wantF; wantF = ''; } else if (S.ready) { wantF = ''; keepFolder(''); } }
  if (folder !== 'all' && folder !== 'trash' && !alive(folder)) folder = 'all';
  if (folder === 'all' && !wantF && mob()) folder = kids('')[0]?.id || 'all';   /* 전체 보기 없음: 늘 맨 위 폴더 하나가 골라져 있음 */
  if (folder !== 'trash') home = folder;
  if (dragging) { stale = true; return; }
  const view = visible(), trash = folder === 'trash', pin = trash ? [] : view.filter(n => n.p), rest = trash ? view : view.filter(n => !n.p);
  const now = [folder, ...pin.map(n => n.id), '|', ...rest.map(n => n.id)].join();
  if (now === shape && view.length) { for (const n of view) { const el = rowOf.get(n.id); el.fill(n); el.classList.toggle('sel', n.id === openId); } renderNav(); return; }
  shape = now;
  const top = scr.getBoundingClientRect(), old = new Map();
  if (move) for (const [id, el] of rowOf) if (el.isConnected) { const y = el.getBoundingClientRect().top; if (y > top.top - 100 && y < top.bottom + 100) old.set(id, y); }
  const out = [];
  for (const [key, label, ns] of [['pin', '', pin], ['rest', '', rest]]) {
    if (!ns.length) continue;
    const s = section(key, label);
    sync(s.card, ns.map(n => { const el = rowOf.get(n.id) || mkRow(n.id); el.fill(n); el.classList.toggle('sel', n.id === openId); return el; }));
    if (label) out.push(s.lab); out.push(s.card);
  }
  if (!out.length) out.push(emptyView());
  sync(rowsEl, out);
  for (const [id, el] of rowOf) if (!S.notes.has(id)) { el.remove(); rowOf.delete(id); }
  if (move) for (const [id, y] of old) { const el = rowOf.get(id); if (el?.isConnected) { const d = y - el.getBoundingClientRect().top; if (d) el.animate([{ transform: `translateY(${d}px)` }, { transform: 'none' }], { duration: 380, easing: 'cubic-bezier(.22,1,.36,1)' }); } }
  renderNav();
}
function emptyView() {
  const [a, b] = query ? ['찾는 메모가 없음', ''] : folder === 'trash' ? ['', ''] : S.status === 'load' && !S.ready ? ['불러오는 중', ''] : ['', ''];
  return h('div', { class: 'empty' }, a ? h('b', {}, a) : null, b || null);   /* 안내 문구 없음: 메모가 없으면 빈 화면 */
}
let navSig = '', subBase = '';
function renderNav() {
  rehome();
  const fs = tree(), cnt = { all: 0 };
  for (const n of live()) { cnt.all++; for (const u of ups(where(n))) cnt[u] = (cnt[u] || 0) + 1; }
  const bin = [...S.notes.values()].some(n => n.d), sig = JSON.stringify([fs, cnt, folder, bin, [...folds], dirs, query ? 1 : 0, mob()]); renderDirs(fs); if (sig === navSig) return; navSig = sig;
  /* 맨 위 줄은 맨 위 폴더들. 폴더를 고르면 그 폴더의 하위폴더가 바로 아래 새 줄로 나오고, 하위폴더를 고르면 그 아래 줄이 또 생김(단계마다 한 줄) */
  const path = alive(folder) ? ups(folder).reverse() : [], top = path[0] || folder;
  const levels = query && mob() ? [] : path.filter(p => kids(p).length);                 /* 하위폴더가 있는 고른 폴더마다 한 줄 */
  subBase = folder;
  const chip = (id, name, on) => h('button', { 'data-fd': id, class: on ? 'on' : '' }, name), tabOf = (id, name, on) => h('button', { 'data-fd': id, class: on ? 'on' : '' }, h('span', {}, name));
  const rowEl = i => { const id = i ? 'subs' + (i + 1) : 'subs'; let r = $('#' + id);
    if (!r) { r = h('div', { id, class: 'chips sub' }); (i ? rowEl(i - 1) : $('#chips')).after(r); }
    return r; };
  const keep = [$('#chips').scrollLeft, ...levels.map((_, i) => rowEl(i).scrollLeft)];
  /* 맨 위 줄은 파일 앱과 같은 글자 탭(고른 폴더 밑에 밑줄) */
  $('#chips').replaceChildren(...fs.filter(f => !f.sub).map(f => tabOf(f.id, f.name, f.id === top))); $('#chips').hidden = !fs.length;
  levels.forEach((p, i) => { const r = rowEl(i); r.hidden = false; r.dataset.up = p; r.style.setProperty('--k', String(0.9 ** i));   /* 첫 줄은 42, 그 아래는 단계마다 바로 위 줄의 90% 크기(파일 앱과 같음) */
    r.replaceChildren(...kids(p).map(f => chip(f.id, f.name, path.includes(f.id)))); r.scrollLeft = keep[i + 1]; });
  for (let i = levels.length; ; i++) { const r = $('#' + (i ? 'subs' + (i + 1) : 'subs')); if (!r) break; if (i) r.remove(); else { r.hidden = true; r.replaceChildren(); } }
  $('#chips').scrollLeft = keep[0];
  /* 넓은 화면 폴더 목록: 단계마다 들여 쓰고, 하위폴더가 있으면 꺾쇠로 접고 펼침 */
  const line = f => h('button', { 'data-fd': f.id, class: 'nv' + (f.d ? ' sub' : '') + (f.id === folder ? ' on' : ''), style: f.d ? `--d:${Math.min(f.d, 6)}` : null },
    icon(f.id === 'all' ? 'all' : 'dir'), h('span', {}, f.name), h('em', {}, String(cnt[f.id] || 0)),
    f.kids ? h('i', { class: 'fold' + (folds.has(f.id) ? '' : ' open'), 'data-fold': f.id, 'aria-label': folds.has(f.id) ? '펼치기' : '접기' }, icon('back')) : null);
  let hide = -1; const shown = fs.filter(f => { if (hide >= 0 && f.d > hide) return false; hide = f.kids && folds.has(f.id) ? f.d : -1; return true; });
  $('#nav').replaceChildren(line({ id: 'all', name: '전체', d: 0 }), ...shown.map(line), h('button', { class: 'nv add', 'data-act': 'addTop' }, icon('plus'), h('span', {}, '새 폴더')));
  $('.foot [data-fd=trash]').classList.toggle('on', folder === 'trash');
  app.classList.toggle('trash', folder === 'trash'); $('.emptyb').hidden = folder !== 'trash' || !bin;
  app.classList.toggle('dirs', dirs && folder !== 'trash');
  const on = folder === 'trash' ? 'trash' : dirs ? 'dirs' : 'memo'; $('#ltitle').textContent = { trash: '휴지통', dirs: '폴더', memo: '메모' }[on]; $('#ltitle').dataset.t = on;
  for (const b of $('#tabs').children) { b.classList.toggle('on', b.dataset.tab === on); b.setAttribute('aria-current', String(b.dataset.tab === on)); }
}
/* ── 폴더 화면: 폴더 목록(만들기·이름 변경·삭제·순서)과 화면·가져오기·연동 ── */
let editing = false, armed = '', dirSig = '', dirDrag = false, dirAt = 0;   /* armed: 빼기를 한 번 누른 폴더 */
const LOOKS = [['light', '밝게'], ['dark', '어둡게'], ['auto', '기기 설정대로']];
function renderDirs(fs = tree()) {
  if (!mob() || dirDrag) return;
  const sig = JSON.stringify([fs, [...folds], editing, armed, Look.get()]); if (sig === dirSig) return; dirSig = sig;
  let hide = -1; const shown = fs.filter(f => { if (hide >= 0 && f.d > hide) return false; hide = f.kids && folds.has(f.id) ? f.d : -1; return true; });
  const line = f => { const fixed = f.d === 0 && f.name === '기타', box = h('div', { class: 'dr' + (f.d ? ' sub' : ''), 'data-fd': f.id, role: 'button', tabindex: '0', style: `--d:${Math.min(f.d, 6)}` }, icon('dir'), h('span', {}, f.name));
    if (editing && !fixed) box.append(h('button', { class: 'dk', 'data-dk': 'pen', 'aria-label': '이름 변경' }, icon('pen1')),
      h('button', { class: 'dk red' + (armed === f.id ? ' arm' : ''), 'data-dk': 'del', 'aria-label': '폴더 삭제' }, armed === f.id ? '삭제 확인' : icon('minus')), h('i', { class: 'grip', 'aria-label': '순서 바꾸기' }, icon('grip')));
    if (!editing && f.kids) box.append(h('button', { class: 'dfold' + (folds.has(f.id) ? '' : ' open'), 'data-dk': 'fold', 'aria-label': folds.has(f.id) ? '펼치기' : '접기' }, icon('next')));
    return box; };
  const opt = (k, name, val, go) => h(go ? 'button' : 'div', { class: 'so', 'data-so': k }, h('span', {}, name), val, go ? icon('next') : null);
  const y = $('#dirs').scrollTop;
  $('#dirs').replaceChildren(h('div', { class: 'dcard', id: 'dlist' }, ...shown.map(line)), editing ? '' : h('div', { class: 'dcard' },
    opt('look', '화면', h('em', {}, LOOKS.find(x => x[0] === Look.get())?.[1] || ''), true),
    (window.memoNative || window.memoCloud)?.pick ? opt('import', '메모 가져오기', null, true) : null,
    opt('sync', '연동', h('em', { class: 'sync' }, h('span', {})))));
  $('#dirs').scrollTop = y; $('.editb').textContent = editing ? '완료' : '편집'; $('.editb').classList.toggle('go', editing); app.classList.toggle('dedit', editing);
  S.onchange('status');
}
/* 하단바로 화면 바꾸기. 메모 화면은 보던 폴더와 자리 그대로 돌아옴 */
function setPage(p) {
  const now = folder === 'trash' ? 'trash' : dirs ? 'dirs' : 'memo'; disarm();
  if (p === now) { if (p === 'memo') scr.scrollTo({ top: 0, behavior: 'smooth' }); return; }
  closeRow(); $('#q').blur(); if (now === 'memo') memoTop = scr.scrollTop;
  if (query) { query = ''; $('#q').value = ''; }
  editing = false; dirs = p === 'dirs'; folder = p === 'trash' ? 'trash' : home; if (folder !== 'trash' && folder !== 'all' && !alive(folder)) folder = 'all';
  if (p === 'dirs') $('#dirs').scrollTop = 0;
  render(); scr.scrollTop = p === 'memo' ? memoTop : 0;
}
const setPage2memo = () => { if (dirs || folder === 'trash') setPage('memo'); };   /* 단축키로 검색할 때 */
/* 두 번 눌러야 지워지는 버튼(폴더 빼기·휴지통 비우기)을 처음 상태로 */
function disarm() { if (armed) { armed = ''; renderDirs(); } const b = $('.emptyb'); if (b.classList.contains('arm')) { b.classList.remove('arm'); b.textContent = '비우기'; } }
function dropFolder(id) { const up = upOf(id); Store.patchMeta({ f: { [id]: { del: 1 } } }); if (ups(folder).includes(id)) { folder = up || 'all'; keepFolder(up); } render(); }
/* 고르는 작은 메뉴(정렬·화면): 지금 값에 체크 */
function pickMenu(b, opts, now, set) {
  const r = b.getBoundingClientRect();
  if (window.memoNative) return memoNative.pickMenu(opts.map(x => ({ t: x[1], on: x[0] === now })), r).then(i => { if (i >= 0) set(opts[i][0]); });
  return pop(h('div', { class: 'nmenu l ck2' }, ...opts.map(([k, s]) => { const e = h('button', { class: 'opt', onclick() { shut(); set(k); } }, h('span', {}, s)); if (k === now) e.append(icon('ok')); return e; })), { left: r.left, right: r.right, top: r.top, bottom: r.bottom });
}
$('#tabs').addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (b) setPage(b.dataset.tab); });
$('#dirs').addEventListener('click', async e => {
  const so = e.target.closest('[data-so]');
  if (so) { if (so.dataset.so === 'look') pickMenu(so, LOOKS, Look.get(), v => { Look.set(v); renderDirs(); }); if (so.dataset.so === 'import') bringIn(); return; }
  const row = e.target.closest('.dr'), k = e.target.closest('[data-dk]')?.dataset.dk; if (!row) return disarm(); const id = row.dataset.fd;
  if (k === 'fold') { setFold(id, folds.has(id)); navSig = ''; return renderNav(); }
  if (k === 'pen') { armed = ''; renderDirs(); return renameFolder(id); }
  if (k === 'del') { if (armed !== id) { armed = id; dirAt = Date.now(); renderDirs(); } else if (Date.now() - dirAt > TWO) { armed = ''; dropFolder(id); } return; }
  if (armed) return disarm(); if (editing) return;
  dirs = false; setFolder(id);
});
async function renameFolder(id) { const was = S.meta.f[id]?.n; if (!was) return; const n = await ask('이름 변경', '', '저장', 'go', was); if (n && n !== was && alive(id)) Store.patchMeta({ f: { [id]: { n } } }); render(); }
/* 편집 중 오른쪽 두 줄을 끌어 같은 단계 안에서 순서를 바꿈. 하위 폴더는 같이 움직이고 '기타'는 늘 맨 끝 */
{ let s = null; const box = $('#dirs');
  const shift = () => { let to = s.from; const t = s.top + s.dy, b2 = t + s.h;   /* 끄는 묶음의 앞쪽 끝이 다른 묶음의 가운데를 넘으면 자리를 바꿈 */
    s.blocks.forEach((b, i) => { if (i < s.from && t < b.top + b.h / 2) to = Math.min(to, i); if (i > s.from && b2 > b.top + b.h / 2) to = Math.max(to, i); }); s.to = to;
    s.blocks.forEach((b, i) => { const y = i === s.from ? s.dy : i > s.from && i <= to ? -s.h : i < s.from && i >= to ? s.h : 0; for (const r of b.rows) r.style.transform = y ? `translate3d(0,${y}px,0)` : ''; }); };
  box.addEventListener('pointerdown', e => {
    const g = e.target.closest('.grip'); if (!g || s || e.button) return; e.preventDefault(); armed = ''; renderDirs();
    const id = g.closest('.dr').dataset.fd, up = upOf(id), all = [...$('#dlist').children], blocks = [];
    for (const f of kids(up)) { if (!up && f.name === '기타') continue; const i = all.findIndex(r => r.dataset.fd === f.id); if (i < 0) continue; const rows = [all[i]]; for (let j = i + 1; j < all.length && ups(all[j].dataset.fd).includes(f.id); j++) rows.push(all[j]);
      blocks.push({ id: f.id, rows, top: rows[0].offsetTop, h: rows.length * rows[0].offsetHeight }); }
    const from = blocks.findIndex(b => b.id === id); if (from < 0) return;
    s = { pid: e.pointerId, y: e.clientY, sc: box.scrollTop, dy: 0, from, to: from, blocks, top: blocks[from].top, h: blocks[from].h }; dirDrag = true; navigator.vibrate?.(8);
    try { box.setPointerCapture(e.pointerId); } catch {} $('#dlist').classList.add('mv'); for (const r of blocks[from].rows) r.classList.add('up');
  });
  box.addEventListener('pointermove', e => { if (!s || e.pointerId !== s.pid) return; const lo = s.blocks[0].top - s.top, last = s.blocks.at(-1), hi = last.top + last.h - s.h - s.top; s.dy = Math.max(lo, Math.min(hi, e.clientY - s.y + box.scrollTop - s.sc)); shift(); });
  const up = e => { if (!s || (e.pointerId !== undefined && e.pointerId !== s.pid)) return; const t = s; s = null; if (e.type === 'pointercancel') t.to = t.from;
    /* 놓은 자리로 부드럽게 간 뒤 순서를 저장 */
    const a = t.blocks, y = t.to > t.from ? a.slice(t.from + 1, t.to + 1).reduce((v, b) => v + b.h, 0) : -a.slice(t.to, t.from).reduce((v, b) => v + b.h, 0);
    a.forEach((b, i) => { const q = i === t.from ? y : i > t.from && i <= t.to ? -t.h : i < t.from && i >= t.to ? t.h : 0; for (const r of b.rows) { if (i === t.from) r.classList.remove('up'); r.style.transform = q ? `translate3d(0,${q}px,0)` : ''; } });
    setTimeout(() => { dirDrag = false; dirSig = ''; if (t.to !== t.from) { const ids = a.map(b => b.id), [x] = ids.splice(t.from, 1); ids.splice(t.to, 0, x); const f = {}; ids.forEach((id, i) => { if (alive(id)) f[id] = { p: i + 1 }; }); Store.patchMeta({ f }); } navSig = ''; render(); }, 240); };
  for (const k of ['pointerup', 'pointercancel']) box.addEventListener(k, up);
  box.addEventListener('touchmove', e => { if (s && e.cancelable) e.preventDefault(); }, { passive: false }); }
function setFolder(f) { closeRow(); if (mob() && query) { clearTimeout(qT); query = ''; $('#q').value = ''; }
  if (f === 'trash' && query) { query = ''; $('#q').value = ''; } folder = f; wantF = ''; if (f !== 'trash') keepFolder(f === 'all' ? '' : f); scr.scrollTop = 0; render(); for (const b of document.querySelectorAll('#list .chips .on')) { const p = b.parentNode, x = b.offsetLeft - p.offsetLeft, to = x - 20 < p.scrollLeft ? x - 20 : x + b.offsetWidth + 20 > p.scrollLeft + p.clientWidth ? x + b.offsetWidth + 20 - p.clientWidth : null; if (to !== null) p.scrollTo({ left: to, behavior: 'smooth' }); } if (!phone() && openId && !visible().some(n => n.id === openId)) close(); }

/* ── 메모 열기·저장 ── */
let typing = false, commitT;
const fit = () => { titleEl.style.height = 'auto'; titleEl.style.height = titleEl.scrollHeight + 'px'; };
const voidCheck = () => bodyEl.classList.toggle('void', !bodyEl.textContent && !bodyEl.querySelector('figure,li,h2,h3') && bodyEl.children.length < 2);
function fill(n) {
  titleEl.value = n.t; bodyEl.replaceChildren(...parse(n.b).map(build));
  if (!bodyEl.firstChild) bodyEl.append(h('p', {}, h('br')));
  fixEmpty(); info(n); voidCheck(); fit(); lastRange = null; $('.pinb').classList.toggle('on', !!n.p);
}
function fixEmpty() { for (const e of bodyEl.querySelectorAll('p,li,h2,h3')) if (!e.firstChild) e.append(h('br')); }
function info(n) { $('#info').textContent = when(n.c); }
let opens = 0;   /* 메모를 연 횟수. 뒤로 넘어가는 도중에 다른 메모를 열었는지 알아내는 데 씀 */
function openNote(id, focus) {
  if (openId && openId !== id) leave();
  const n = S.notes.get(id); if (!n) return;
  openId = id; opens++; setFwd(null); fill(n); $('#page').scrollTop = 0; app.classList.add('open');
  const ro = !!n.d; bodyEl.contentEditable = ro ? 'false' : 'true'; titleEl.readOnly = ro;
  for (const [i, el] of rowOf) el.classList.toggle('sel', i === id);
  if (focus) titleEl.focus({ preventScroll: true });
  try { localStorage.setItem('memo.open', id); } catch {}
}
function commit() {
  clearTimeout(commitT); if (!typing || !openId) return; typing = false;
  const n = S.notes.get(openId); if (!n) return;
  const t = titleEl.value.replace(/\n/g, ' '), b = serialize(); if (t === n.t && b === n.b) return;
  if (S.fresh === openId) { if (textOf({ ...n, t, b }).empty) return; S.fresh = null; S.notes.set(n.id, { ...n, t, b, u: Date.now() }); Store.put('n:' + n.id, { p: Store.body(S.notes.get(n.id)) }); }
  else Store.patch(openId, { t, b, u: Date.now() });
  info(S.notes.get(openId)); render(!phone());  /* 폰은 목록이 가려져 있어 움직임을 계산하지 않음 */
}
function touch() { typing = true; clearTimeout(commitT); commitT = setTimeout(commit, 300); voidCheck(); }
function leave() {
  commit(); const id = openId; if (id && S.fresh === id) { S.fresh = null; Store.drop(id, false); render(); }
}
let fwd = null;   /* 뒤로 나온 화면. 목록 오른쪽 끝에서 밀면 다시 들어감 */
const setFwd = v => { fwd = phone() ? v : null; app.classList.toggle('fwd', !!fwd); };
function close() {
  const was = openId; setFwd(was && S.notes.get(was) && S.fresh !== was ? { note: was } : null);
  leave(); openId = null; document.activeElement?.blur(); app.classList.remove('open', 'typing'); dock();
  for (const el of rowOf.values()) el.classList.remove('sel');
  try { localStorage.removeItem('memo.open'); } catch {}
}
function newNote() {
  if (folder === 'trash' || dirs) { if (mob()) setPage('memo'); else setFolder('all'); }
  if (query) { query = $('#q').value = ''; }
  leave(); const n = Store.create({ f: folder === 'all' || folder === 'trash' ? etcId() : folder }); S.fresh = n.id;
  openNote(n.id, true); render(); 
}
S.onremote = id => { if (id !== openId) return; const n = S.notes.get(id); clearTimeout(commitT); typing = false; if (!n || n.d) close(); else { const y = $('#page').scrollTop; fill(n); $('#page').scrollTop = y; } };
S.onconflict = () => toast('다른 기기에서도 고친 메모라 이 기기 내용은 사본으로 남김');
S.onchange = (what, code) => {
  if (what === 'list') render(true);
  if (what === 'bad') toast(code === 'quota_exceeded' ? '저장 공간이 가득 참. 휴지통을 비우면 됨' : '메모 하나가 너무 길어 동기화하지 못함. 나눠 적으면 됨');
  if (what === 'late') toast('서버에 연결되지 않음. 쓴 내용은 이 기기에 남아 있음');
  const s = (window.memoNative || window.memoCloud)?.text() || { load: '연결하는 중', save: '저장하는 중', off: '오프라인, 이 기기에 저장됨', local: '이 기기에만 저장됨', ok: '모든 기기와 동기화됨' }[S.status];
  for (const e of document.querySelectorAll('.sync span')) if (e.textContent !== s) e.textContent = s;
  const em = rowsEl.querySelector('.empty'); if (em && !query && folder !== 'trash') em.replaceWith(emptyView());
};

/* ── 두 번 눌러 지우기 ── 첫 번째 누름에 '삭제 확인'으로 바뀌고 두 번째에 실행. 다른 곳을 누르거나 메뉴를 닫으면 처음으로.
   너무 빠른 두 번째 누름(잘못 눌린 것)은 넘김 */
const TWO = 350;
const sure = s => s.replace(/^.*(삭제|빼기)$/, '$1') + ' 확인';
let armB = null, armT = '', armAt = 0;
const armTx = b => b.querySelector('span') || b;
function armOff() { if (!armB) return; const b = armB; armB = null; b.classList.remove('sure'); armTx(b).textContent = armT; }
function twice(b) {
  if (armB === b) { if (Date.now() - armAt <= TWO) return false; armOff(); return true; }
  armOff(); armB = b; armT = armTx(b).textContent; armAt = Date.now(); armTx(b).textContent = sure(armT); b.classList.add('sure'); navigator.vibrate?.(8); return false;
}
document.addEventListener('pointerdown', e => { if (armB && !armB.contains(e.target)) armOff(); }, true);

/* ── 메모 동작 ── */
let toastT;
function toast(msg) {
  const t = $('#toast'); t.replaceChildren(h('span', {}, msg)); t.classList.add('on');
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), msg.length > 20 ? 3000 : 1800);
}
const act = {
  pin(id) { const n = S.notes.get(id); if (!n) return; Store.patch(id, { p: n.p ? 0 : 1 }); if (id === openId) $('.pinb').classList.toggle('on', !n.p); render(true); },
  del(id) {
    if (id === openId) { commit(); if (S.fresh === id) return close(); }
    Store.patch(id, { d: Date.now() }); if (id === openId) close(); render(true);
  },
  restore(id) { Store.patch(id, { d: 0 }); if (id === openId) close(); render(true); toast('복원함'); },
  purge(id) { purge(id, true); render(true); },
  move(id, at) { moveMenu(id, at); },
  to(id, f) {
    if (!S.notes.has(id) || S.notes.get(id).f === f) return;
    Store.patch(id, { f }); if (id === openId) info(S.notes.get(id)); render(true);
    toast(f ? `'${fname(f)}' 폴더로 옮김` : '폴더에서 뺌');
  }
};
function purge(id, byHand) {
  const n = S.notes.get(id); if (!n) return; if (id === openId) close();
  const others = [...S.notes.values()].filter(x => x.id !== id).map(x => x.b).join();
  for (const [, a] of parse(n.b).filter(k => k[0] === 'figure')) {
    const ref = a.ink || a.img || a.file; if (!ref || others.includes(ref)) continue;
    if (a.ink) Store.dropInk(ref); else if (byHand) Store.assets?.delete(ref).catch(() => {});
  }
  Store.drop(id);
}

/* ── 스와이프, 길게 눌러 옮기기 ── */
let g = null, opened = null, quiet = 0;
const L = 78, R = 148;
function acts(row) {
  if (row.l) return; const t = folder === 'trash';
  const b = (c, d, i, s) => h('button', { class: c, 'data-do': d, tabindex: '-1' }, icon(i), h('span', {}, s)), pinned = S.notes.get(row.dataset.id)?.p;
  row.l = h('div', { class: 'acts l' }, t ? b('a', 'restore', 'undo', '복원') : b('a', 'pin', 'pin', pinned ? '고정해제' : '고정'));
  row.r = h('div', { class: 'acts r' }, ...(t ? [b('d', 'purge', 'del', '삭제')] : [b('m', 'move', 'dir', '이동'), b('d', 'del', 'del', '삭제')]));
  row.prepend(row.l, row.r); row.R = t ? L : R; row.x = 0;
}
function slide(row, x, go) {
  row.x = x; row.face.classList.toggle('go', !!go); row.face.style.transform = x ? `translate3d(${x}px,0,0)` : '';
  if (!row.l) return;
  const w = Math.abs(x), full = w > row.w * .55;
  if (x > 0) row.l.style.width = Math.max(L, w) + 'px'; if (x < 0) row.r.style.width = Math.max(row.R, w) + 'px';
  row.l.style.visibility = x > 0 ? '' : go && !x ? row.l.style.visibility : 'hidden'; row.r.style.visibility = x < 0 ? '' : go && !x ? row.r.style.visibility : 'hidden';
  if (!go && full !== row.full) { row.full = full; row.r.classList.toggle('full', full); if (full) navigator.vibrate?.(8); }
}
function closeRow(now) {
  const r = opened; if (!r) return false; opened = null; if (armB && r.contains(armB)) armOff(); slide(r, 0, !now);
  setTimeout(() => { if (opened !== r && g?.row !== r) wipe(r); }, now ? 0 : 440); return true;
}
function wipe(r) { r.l?.remove(); r.r?.remove(); r.l = r.r = null; r.full = false; r.face.classList.remove('go'); r.face.style.transform = ''; r.x = 0; }
function settle(row, v) {
  const x = row.x;
  if (row.full) {
    const id = row.dataset.id, d = x < 0 ? (folder === 'trash' ? 'purge' : 'del') : folder === 'trash' ? 'restore' : 'pin'; opened = null;
    /* 끝까지 밀어도 바로 지우지 않음: 열린 크기로 돌아와 '삭제 확인' 버튼을 내놓음(파일 앱과 같음) */
    if (x < 0) { row.full = false; row.r.classList.remove('full'); opened = row; slide(row, -row.R, true); row.r.style.width = row.R + 'px'; twice(row.r.querySelector('.d')); }
    else { slide(row, 0, true); setTimeout(() => { wipe(row); act[d](id); }, 240); }
    return;
  }
  const to = x < -56 || (x < -8 && v < -.35) ? -row.R : x > 40 || (x > 8 && v > .35) ? L : 0;
  opened = row; if (!to) return closeRow();
  slide(row, to, true); (to < 0 ? row.r : row.l).style.width = Math.abs(to) + 'px';
}
rowsEl.addEventListener('pointerdown', e => {
  if (e.button || g) return; const face = e.target.closest('.face'); if (!face) return;
  const row = face.parentNode; quiet = 0;
  if (opened && opened !== row) { closeRow(); quiet = 1; return; }
  g = { row, id: row.dataset.id, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, t: e.timeStamp, pid: e.pointerId, mode: '', v: 0, base: opened === row ? row.x : 0, mouse: e.pointerType === 'mouse' };
  row.w = row.offsetWidth;
  if (!g.mouse || phone()) g.timer = setTimeout(() => { if (g && !g.mode && !opened) lift(); }, 400);
});
document.addEventListener('pointermove', e => {
  if (!g || e.pointerId !== g.pid) return;
  const dx = e.clientX - g.x0, dy = e.clientY - g.y0, dt = e.timeStamp - g.t;
  if (dt > 0) g.v = .6 * g.v + .4 * (e.clientX - g.x) / dt; g.x = e.clientX; g.y = e.clientY; g.t = e.timeStamp;
  if (!g.mode) {
    if (Math.hypot(dx, dy) < 8) return; clearTimeout(g.timer);
    if (g.mouse && !phone()) { lift(); if (!g) return; }
    else if (Math.abs(dx) > Math.abs(dy)) { g.mode = 'swipe'; quiet = 1; g.x0 = e.clientX; acts(g.row); try { g.row.setPointerCapture(e.pointerId); } catch {} return; }
    else { g = null; closeRow(); return; }
  }
  if (g.mode === 'swipe') { g.raf ||= requestAnimationFrame(() => { if (g?.mode !== 'swipe') return; g.raf = 0; slide(g.row, Math.max(-g.row.w, Math.min(g.row.w, g.base + g.x - g.x0))); }); }
  else g.hot = true;  /* 다음 프레임에 auto()가 한 번만 옮김 */
});
function end(e) {
  if (!g || e.pointerId !== g.pid) return; clearTimeout(g.timer); cancelAnimationFrame(g.raf);
  const s = g;
  if (s.mode === 'drag') { hover(); land(e.type === 'pointercancel'); return; }
  g = null;
  if (s.mode === 'swipe') { slide(s.row, Math.max(-s.row.w, Math.min(s.row.w, s.base + s.x - s.x0))); if (e.type === 'pointercancel') s.row.full = false; settle(s.row, s.v); }
}
document.addEventListener('pointerup', end); document.addEventListener('pointercancel', end);
rowsEl.addEventListener('touchmove', e => { if (g?.mode === 'drag' && e.cancelable) e.preventDefault(); }, { passive: false });
rowsEl.addEventListener('dragstart', e => e.preventDefault());
rowsEl.addEventListener('click', e => {
  const d = e.target.closest('[data-do]');
  if (d) { if (d.classList.contains('d') && !twice(d)) return; const row = d.closest('.row'), id = row.dataset.id, r = d.getBoundingClientRect(); closeRow(d.dataset.do !== 'move'); act[d.dataset.do](id, r); return; }
  const f = e.target.closest('.face'); if (!f) return; if (quiet) { quiet = 0; return; } if (closeRow()) return;
  openNote(f.parentNode.dataset.id);
});
rowsEl.addEventListener('keydown', e => {
  const row = e.target.closest('.row'); if (!row || e.target !== row.face) return;
  if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openNote(row.dataset.id); }
  if (e.key === 'Delete') { const id = row.dataset.id, del = () => act[folder === 'trash' ? 'purge' : 'del'](id); ask('메모를 삭제하시겠습니까?', '', '삭제', 'bad').then(y => { if (y) del(); }); }
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); const all = [...rowsEl.querySelectorAll('.row')]; all[all.indexOf(row) + (e.key === 'ArrowDown' ? 1 : -1)]?.face.focus(); }
});
rowsEl.addEventListener('contextmenu', e => {
  const row = e.target.closest('.row'); if (!row) return; e.preventDefault(); if (e.pointerType === 'touch' || g?.mode) return;
  const id = row.dataset.id, at = { left: e.clientX, right: e.clientX, top: e.clientY, bottom: e.clientY }; noteMenu(id, at);
});
/* 트랙패드 두 손가락 스와이프 */
let wh = null, whT;
scr.addEventListener('wheel', e => {
  if (Math.abs(e.deltaX) <= Math.abs(e.deltaY) || g) return; const row = e.target.closest?.('.row'); if (!row && !wh) return; e.preventDefault();
  if (!wh) { if (opened && opened !== row) closeRow(); wh = row; row.w = row.offsetWidth; acts(row); }
  slide(wh, Math.max(-wh.R, Math.min(L, (wh.x || 0) - e.deltaX))); clearTimeout(whT); whT = setTimeout(() => { const r = wh; wh = null; r.full = false; settle(r, 0); }, 110);
}, { passive: false });

function lift() {
  const row = g.row, id = g.id; if (folder === 'trash') { if (!g.mouse) { const r = row.getBoundingClientRect(); quiet = 1; navigator.vibrate?.(12); noteMenu(id, { left: g.x, right: g.x, top: r.top, bottom: r.bottom }); } g = null; return; }
  const r = row.getBoundingClientRect(), card = row.parentNode;
  closeRow(true); g.mode = 'drag'; dragging = true; quiet = 1; navigator.vibrate?.(12);
  g.H = r.height; g.card = card; g.rows = [...card.children]; g.from = g.to = g.rows.indexOf(row); g.off = g.y - r.top; g.offx = g.x - r.left; g.left = r.left;
  const gh = h('div', { id: 'ghost' }, row.face.cloneNode(true)); gh.style.cssText = `left:0;top:0;width:${r.width}px;height:${r.height}px;transform:translate3d(${r.left}px,${r.top}px,0)`;
  gh.firstChild.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.03)' }], { duration: 180, fill: 'forwards', easing: 'ease-out' });
  document.body.append(gh); g.ghost = gh; row.classList.add('hold'); card.classList.add('drag'); hover(); auto();
}
function hover() {
  const mouse = g.mouse && !phone(), x = mouse ? g.x - g.offx : g.left + (g.x - g.x0) * .35;
  g.ghost.style.transform = `translate3d(${x}px,${g.y - g.off}px,0)`;
  const t = document.elementFromPoint(g.x, g.y)?.closest('[data-fd]');
  if (t !== g.t2) { g.t2?.classList.remove('drop'); g.t2 = t && !['trash'].includes(t.dataset.fd) ? t : null; g.t2?.classList.add('drop'); g.ghost.classList.toggle('over', !!g.t2); }
  const top = g.card.getBoundingClientRect().top, to = query ? g.from : Math.max(0, Math.min(g.rows.length - 1, Math.floor((g.y - g.off + g.H / 2 - top) / g.H)));
  if (to === g.to) return; g.to = to;
  g.rows.forEach((el, i) => { const d = i > g.from && i <= to ? -g.H : i < g.from && i >= to ? g.H : 0; el.style.transform = d ? `translateY(${d}px)` : ''; });
}
function auto() {
  if (g?.mode !== 'drag') return; const r = scr.getBoundingClientRect(), z = 60;
  const s = g.y < r.top + z && g.y > r.top - 20 ? -(r.top + z - g.y) / 7 : g.y > r.bottom - z ? (g.y - r.bottom + z) / 7 : 0;
  let c = 0; for (const b of document.querySelectorAll('#list .chips')) { const q = b.getBoundingClientRect(); if (g.y > q.top && g.y < q.bottom) { c = g.x > q.right - 44 ? 6 : g.x < q.left + 44 ? -6 : 0; b.scrollLeft += c; } }
  if (s || c || g.hot) { g.hot = false; if (s) scr.scrollTop += s; hover(); } requestAnimationFrame(auto);
}
function land(cancel) {
  const s = g; g = { mode: 'land', pid: -1 }; s.t2?.classList.remove('drop');
  const done = () => { s.ghost.remove(); s.row.classList.remove('hold'); s.card.classList.remove('drag'); s.rows.forEach(e => e.style.transform = ''); g = null; dragging = false; };
  const tr = s.ghost.style.transform, o = { duration: 280, easing: 'cubic-bezier(.22,1,.36,1)' };
  if (s.t2 && !cancel) {
    const r = s.t2.getBoundingClientRect(), f = s.t2.dataset.fd;
    s.ghost.style.transformOrigin = '0 0';
    s.ghost.animate([{ transform: tr, opacity: 1 }, { transform: `translate3d(${r.left}px,${r.top}px,0) scale(.2)`, opacity: 0 }], o).finished.then(() => { done(); if (S.notes.has(s.id) && (f === 'all' ? '' : f) !== where(S.notes.get(s.id))) act.to(s.id, f === 'all' ? '' : f); render(); }); return;
  }
  const to = cancel ? s.from : s.to, y = s.card.getBoundingClientRect().top + to * s.H;
  s.ghost.firstChild.getAnimations().forEach(a => a.reverse());
  s.ghost.animate([{ transform: tr }, { transform: `translate3d(${s.left}px,${y}px,0)` }], o).finished.then(() => {
    done(); if (to !== s.from) reorder(s.id, s.rows.map(e => e.dataset.id), s.from, to); render();
  });
}
function reorder(id, ids, from, to) {
  if (!S.notes.has(id)) return;
  ids.splice(from, 1); ids.splice(to, 0, id);
  const keep = folder; folder = 'all'; const all = sorted(live()).map(n => n.id).filter(x => x !== id); folder = keep;
  const next = ids[to + 1], prev = ids[to - 1], at = next && all.includes(next) ? all.indexOf(next) : all.indexOf(prev) + 1; all.splice(at, 0, id);
  const was = S.meta.sort; Store.patchMeta({ sort: 'manual', order: all });
  if (was !== 'manual') toast('직접 정한 순으로 보여줌');
}

/* ── 팝업: 폰은 아래에서 올라오는 시트, 넓은 화면은 버튼 옆 메뉴나 가운데 창 ── */
let shut = () => {};
function pop(node, at, cls = '') {
  shut(); const sheet = cls === 'sheet' || (!at && phone() && !cls), mid = !sheet && (cls.startsWith('mid') || cls === 'panel' || !at);
  const veil = h('div', { id: 'veil', class: sheet || mid ? 'dim' : '' }), p = h('div', { class: 'pop ' + (sheet ? 'sheet' : mid ? cls || 'mid' : ''), role: 'dialog' }, sheet ? h('div', { class: 'grab' }) : null, node);
  if (!at || sheet) $('#toast').classList.remove('on');
  let res; const done = new Promise(r => res = r);
  shut = v => { shut = () => {}; veil.remove(); p.classList.add('out'); setTimeout(() => p.remove(), 220); res(v); };
  veil.addEventListener('pointerdown', e => { e.preventDefault(); setTimeout(() => shut()); });
  if (at && !sheet) p.addEventListener('mousedown', e => e.preventDefault());
  if (sheet) pull(p);
  document.body.append(veil, p);
  if (at && !sheet) { const w = p.offsetWidth, hh = p.offsetHeight, low = window.memoNative ? innerHeight - memoNative.over : vv ? Math.min(innerHeight, vv.offsetTop + vv.height) : innerHeight;  /* 키보드에 가려지지 않는 아래 끝 */
    p.style.left = Math.max(10, Math.min(innerWidth - w - 10, at.right - at.left ? at.right - w + 4 < 10 ? at.left : Math.min(at.left, at.right - w + 4) : at.left)) + 'px'; p.style.top = (at.bottom + hh + 14 > low ? Math.max(10, at.top - hh - 6) : at.bottom + 6) + 'px'; }
  return done;
}
/* 시트를 아래로 끌어 닫기 */
function pull(p) {
  let y = 0, d = 0, on = false;
  p.addEventListener('pointerdown', e => { if (p.scrollTop > 0 || !e.target.closest('.grab,.shead')) return; if (e.target.closest('button')) return; on = true; y = e.clientY; d = 0; p.setPointerCapture(e.pointerId); p.style.transition = 'none'; });
  p.addEventListener('pointermove', e => { if (on) { d = Math.max(0, e.clientY - y); p.style.transform = `translate3d(0,${d}px,0)`; } });
  const up = () => { if (!on) return; on = false; p.style.transition = ''; if (d > 70) { p.style.transform = 'translateY(100%)'; shut(); } else p.style.transform = ''; };
  p.addEventListener('pointerup', up); p.addEventListener('pointercancel', up);
}
const item = (i, s, fn, cls = '') => h('button', { class: 'it ' + cls, onclick(e) { if (cls === 'red' && !twice(e.currentTarget)) return; shut(); fn(); } }, icon(i), h('span', {}, s));
const menu = (items, at, title) => pop(h('div', {}, title ? h('p', { class: 'mt' }, title) : null, h('div', { class: 'grp' }, ...items)), phone() ? null : at);
/* 누른 버튼 밑에 뜨는 작은 목록. 메모 메뉴와 폴더 메뉴가 같은 모양을 씀 */
const small = (list, w = 0, cls = '') => h('div', { class: 'nmenu ' + cls, style: `min-width:${w}px` }, ...list.map(([i, s, fn, c]) => h('button', { class: 'opt ' + (c || ''), onclick(e) { if (c === 'red' && !twice(e.currentTarget)) return; shut(); fn(); } }, icon(i), h('span', {}, s))));
/* 메모 하나에 대한 메뉴: 누른 버튼 바로 아래에 뜸. 폰은 폭을 글자에 맞춘 작은 목록 */
function noteMenu(id, at, top) {
  const n = S.notes.get(id), del = !!n.d;
  const list = del ? [['undo', '복원', () => act.restore(id)], ['del', '삭제', () => act.purge(id), 'red']]
    : [top ? null : ['pin', n.p ? '고정해제' : '고정', () => act.pin(id)], ['dir', '이동', () => act.move(id, at)], ['share', '공유', () => share(id)], ['del', '삭제', () => act.del(id), 'red']].filter(Boolean);  /* 점 3개 메뉴에는 고정이 없음 */
  if (!phone()) return at.right - at.left ? pop(small(list), { left: at.left, right: at.right - 4, top: at.top, bottom: at.bottom }) : pop(small(list, 0, 'l'), at);
  /* 폭과 양 끝을 위의 공유·점 3개 칸에 맞춤 */
  const cap = $('.moreb').parentElement.getBoundingClientRect();
  if (window.memoNative) return memoNative.menu(list, [cap.left, cap.right, at.top, at.bottom], cap.width);
  return pop(small(list, cap.width), { left: at.left, right: cap.right - 4, top: at.top, bottom: at.bottom });
}
function moveMenu(id, at) {
  const n = S.notes.get(id), cur = where(n);
  const it = (f, name, d) => { const b = item('dir', name, () => act.to(id, f), d ? 'sub' : ''); if (d) b.style.setProperty('--d', Math.min(d, 6)); if (f === cur) b.append(icon('ok')); return b; };
  menu(tree().map(f => it(f.id, f.name, f.d)), at);
}
/* 가운데 창: 확인(input 없음)과 이름 입력(input 있음)이 같은 모양을 씀 */
function ask(title, text, ok, cls = 'go', input) {
  if (window.memoNative) return memoNative.ask({ title, text, ok, bad: cls === 'bad', input: input ?? null });
  const box = input != null && h('input', { id: 'askin', maxlength: '20', 'aria-label': title, placeholder: '폴더 이름', autocomplete: 'off', enterkeyhint: 'done' });
  const yes = () => { if (!box) shut(true); else if (box.value.trim()) shut(box.value.trim()); };
  const go = h('button', { class: cls, onclick: yes }, ok);
  if (box) {
    const chk = () => { go.disabled = !box.value.trim(); };
    box.value = input; chk(); box.addEventListener('input', chk);
    /* 한글을 조합하던 중에 엔터를 눌러도 한 번에 만들어지게 함 */
    let enter = false;
    box.addEventListener('keydown', e => { if (e.key !== 'Enter') return; if (e.isComposing) enter = true; else yes(); });
    box.addEventListener('compositionend', () => { if (enter) { enter = false; setTimeout(yes); } });
  }
  const p = pop(h('div', {}, h('h2', {}, title), text ? h('p', {}, text) : null, box ? h('label', { class: 'fld' }, icon('dir'), box) : null, h('div', { class: 'two' }, h('button', { onclick: () => shut() }, '취소'), go)), null, box ? 'mid name' : 'mid');
  const el = $('.pop:not(.out)'); el.tabIndex = -1;
  box ? (box.focus(), box.select()) : phone() ? el.focus() : go.focus(); return p;
}
async function addFolder(up = '') {
  const n = await ask('새 폴더', '', '만들기', 'go', ''); if (!n) return null;
  const id = Store.uid(); Store.patchMeta({ f: { [id]: { n, p: Date.now(), ...(up ? { u: up } : {}) } } }); if (up) setFold(up, true); navSig = ''; render(); return id;
}
function folderMenu(f, at) {
  const list = [
    ['plus', '하위 폴더', () => run.addSub(f.id)],
    ['pen', '이름 변경', () => renameFolder(f.id)],
    ['del', '폴더 삭제', () => dropFolder(f.id), 'red']].filter((x, i) => !i || f.d || f.name !== '기타');   /* '기타'는 이름과 자리가 고정 */
  if (window.memoNative) return memoNative.menu(list, [at.left, null, at.top, at.bottom], 0);
  pop(small(list, 0, 'l'), { left: at.left, right: at.left, top: at.top, bottom: at.bottom });
}
const sortNow = () => ['manual', 'name', 'edit'].includes(S.meta.sort) ? S.meta.sort : 'recent';
function setSort(k) { Store.patchMeta(k === 'manual' && !S.meta.order.length ? { sort: k, order: live().sort((a, b) => b.c - a.c).map(n => n.id) } : { sort: k }); render(true); }
/* 컴퓨터 화면의 설정 창. 폰·아이패드는 폴더 화면 아래와 정렬 버튼에 나눠 둠 */
function settings() {
  const pick = (now, opts, set) => { const box = h('div', { class: 'box', role: 'radiogroup' }, ...opts.map(([k, s]) => { const ok = icon('ok'); ok.classList.add('ok'); return h('button', { class: 'opt' + (now() === k ? ' on' : ''), role: 'radio', 'aria-checked': String(now() === k), onclick(e) { set(k); for (const b of box.children) { const me = b === e.currentTarget; b.classList.toggle('on', me); b.setAttribute('aria-checked', String(me)); } } }, h('span', {}, s), ok); })); return box; };
  const lab = s => h('p', { class: 'lab', role: 'heading', 'aria-level': '2' }, s);
  const inst = h('div', { class: 'box', hidden: '' }), trash = [...S.notes.values()].filter(n => n.d).length;
  const body = [
    h('div', { class: 'box' }, h('button', { class: 'opt', onclick: () => { shut(); setFolder('trash'); } }, h('span', {}, '휴지통'), h('em', {}, trash ? `${trash}개` : '비어 있음'), icon('next'))),
    lab('정렬'), pick(sortNow, [['name', '제목'], ['recent', '생성일'], ['edit', '편집일']], setSort),
    lab('화면'), pick(() => Look.get(), [['light', '밝게'], ['dark', '어둡게'], ['auto', '기기 설정대로']], Look.set),
    lab('연동'), h('div', { class: 'box' }, h('div', { class: 'opt' }, h('span', {}, '상태'), h('em', { class: 'sync' }, h('span', {}))),
      window.memoNative ? h('button', { class: 'opt', onclick: bringIn }, h('span', {}, '메모 가져오기'), icon('next')) : null), inst];
  pop(h('div', {}, h('div', { class: 'shead line' }, h('b', {}, '설정'), h('button', { onclick: () => shut() }, '완료')), ...body), null, 'panel');
  S.onchange('status');
  desk?.install?.state().then(s => { if (s === 'available') { inst.hidden = false; inst.append(h('button', { class: 'opt acc', onclick: () => desk.install.request().catch(() => toast('설치하지 못함')) }, h('span', {}, '이 컴퓨터에 앱으로 설치'))); } }).catch(() => {});
}
/* 아이폰 앱에서만: 웹앱에서 쓰던 메모를 파일로 가져옴 */
async function bringIn() {
  try { const n = await (window.memoNative || window.memoCloud).pick(); if (n !== null) toast(n ? `메모 ${n}개를 가져옴` : '새로 가져올 메모가 없음'); }
  catch { toast('메모 파일이 아니라서 가져오지 못함'); }
}
const leaveTrash = () => setFolder('all');
let emptyAt = 0;
function emptyTrash() {
  const ids = [...S.notes.values()].filter(n => n.d).map(n => n.id); if (!ids.length) return;
  const b = $('.emptyb'); if (!b.classList.contains('arm')) { emptyAt = Date.now(); b.classList.add('arm'); b.textContent = '비우기 확인'; return; }   /* 한 번 더 눌러야 비워짐 */
  if (Date.now() - emptyAt <= TWO) return; disarm();
  for (const id of ids) if (S.notes.get(id)?.d) purge(id, true);
  render(true);
}
/* 폴더 이름을 꾹 누르거나(폰·태블릿) 오른쪽 클릭하면(윈도우) 이름 바꾸기·삭제 */
{ let t, held = false, x, y;
  const fd = e => { const b = e.target.closest('[data-fd]'), f = b && tree().find(f => f.id === b.dataset.fd); return f && [f, b.getBoundingClientRect()]; };
  for (const el of [$('#list'), $('#nav')]) {
    el.addEventListener('pointerdown', e => { held = false; clearTimeout(t); const hit = e.button === 0 && fd(e); if (!hit) return; x = e.clientX; y = e.clientY; t = setTimeout(() => { held = true; navigator.vibrate?.(12); folderMenu(...hit); }, 450); });
    el.addEventListener('pointermove', e => { if (Math.hypot(e.clientX - x, e.clientY - y) > 8) clearTimeout(t); });
    for (const k of ['pointerup', 'pointercancel', 'pointerleave']) el.addEventListener(k, () => clearTimeout(t));
    el.addEventListener('click', e => { if (held) { held = false; e.stopPropagation(); e.preventDefault(); } }, true);
    el.addEventListener('contextmenu', e => { e.preventDefault(); clearTimeout(t); const hit = !held && fd(e); if (hit) { held = e.pointerType === 'touch'; folderMenu(hit[0], held ? hit[1] : { left: e.clientX, right: e.clientX, top: e.clientY, bottom: e.clientY }); }   /* 마우스 오른쪽 버튼은 누른 자리에 */ });
  }
}
async function share(id) {
  commit(); const n = S.notes.get(id), t = [n.t.trim(), textOf(n).full].filter(Boolean).join('\n\n');
  if ((phone() || window.memoNative) && navigator.canShare?.({ text: t })) try { return await navigator.share({ text: t }); } catch (e) { if (e.name === 'AbortError') return; }
  try { await navigator.clipboard.writeText(t); toast('메모 내용을 복사함. 원하는 곳에 붙여넣으면 됨'); } catch { toast('복사가 막혀 있음. 글을 길게 눌러 복사하면 됨'); }
}

/* ── 편집 ── */
let lastRange = null;
const inBody = n => n && bodyEl.contains(n);
document.addEventListener('selectionchange', () => { const s = getSelection(); if (s.rangeCount && inBody(s.anchorNode)) lastRange = s.getRangeAt(0).cloneRange(); });
function focusBody() {
  const s = getSelection(); if (document.activeElement === bodyEl && s.rangeCount && inBody(s.anchorNode)) return;
  bodyEl.focus({ preventScroll: true }); s.removeAllRanges();
  if (lastRange && inBody(lastRange.startContainer)) s.addRange(lastRange);
  else { let e = bodyEl.lastElementChild; if (!e || e.tagName === 'FIGURE') bodyEl.append(e = h('p', {}, h('br'))); const r = document.createRange(); r.selectNodeContents(e); r.collapse(false); s.addRange(r); }
}
const near = sel => { const n = getSelection().anchorNode; const e = (n?.nodeType === 3 ? n.parentNode : n)?.closest?.(sel); return inBody(e) && e !== bodyEl ? e : null; };
const ex = (c, v) => document.execCommand(c, false, v);
/* 브라우저가 목록을 문단 안에 넣는 경우를 풀어줌 */
function unnest() { for (const p of bodyEl.querySelectorAll('p>ul,p>ol,p>p,p>h2,p>h3')) { const s = getSelection(), r = s.rangeCount && s.getRangeAt(0), a = r && [r.startContainer, r.startOffset, r.endContainer, r.endOffset]; const o = p.parentNode; if (o?.tagName === 'P') { o.replaceWith(...o.childNodes); if (a && a[0].isConnected && a[2].isConnected) s.setBaseAndExtent(...a); } } }
/* 줄 모양을 바꿀 때 커서가 줄 앞으로 튀지 않게 글자 자리를 지킴 */
function stay() {
  const s = getSelection(); if (!s.rangeCount) return () => {};
  const r = s.getRangeAt(0), row = near('li,p,h2,h3'); if (!r.collapsed || !row || r.startContainer.nodeType !== 3) return () => {};
  const m = document.createRange(); m.selectNodeContents(row); m.setEnd(r.startContainer, r.startOffset); const at = m.toString().length;
  return () => {
    const now = near('li,p,h2,h3'); if (!now) return;
    const w = document.createTreeWalker(now, NodeFilter.SHOW_TEXT); let n, left = at;
    while ((n = w.nextNode())) { if (left <= n.length) return s.collapse(n, left); left -= n.length; }
  };
}
function list(kind) {
  focusBody(); const back = stay(), li = near('li'), cur = li?.parentNode, is = cur && (cur.className === 'ck' ? 'ck' : cur.tagName.toLowerCase());
  if (is === kind) ex(cur.tagName === 'OL' ? 'insertOrderedList' : 'insertUnorderedList');
  else {
    if (near('h2,h3')) ex('formatBlock', 'p');
    if (!(cur && cur.tagName === (kind === 'ol' ? 'OL' : 'UL'))) ex(kind === 'ol' ? 'insertOrderedList' : 'insertUnorderedList');
    unnest(); const l = near('ul,ol'); if (l) { l.className = kind === 'ck' ? 'ck' : ''; if (kind !== 'ck') l.querySelectorAll('[data-on]').forEach(x => delete x.dataset.on); }
  }
  unnest(); back(); touch();
}
function block(tag) { focusBody(); const back = stay(), l = near('li')?.parentNode; if (l) ex(l.tagName === 'OL' ? 'insertOrderedList' : 'insertUnorderedList'); ex('formatBlock', tag); unnest(); back(); touch(); }
function fmt(at) {
  focusBody();
  const st = c => { try { return document.queryCommandState(c); } catch { return false; } }, tag = near('h2') ? 'h2' : near('h3') ? 'h3' : near('li') ? '' : 'p', li = near('li')?.parentNode;
  const b = (s, on, fn, css) => { const e = h('button', { class: on ? 'on' : '', onclick() { fn(); fmt(at); } }, s); if (css) e.style.cssText = css; return e; };
  const ic = c => () => { ex(c); touch(); };
  pop(h('div', {}, h('div', { class: 'seg' }, b('제목', tag === 'h2', () => block('h2')), b('소제목', tag === 'h3', () => block('h3')), b('본문', tag === 'p', () => block('p'))),
    h('div', { class: 'seg' }, b('굵게', st('bold'), ic('bold'), 'font-weight:800'), b('기울임', st('italic'), ic('italic'), 'font-style:italic'), b('밑줄', st('underline'), ic('underline'), 'text-decoration:underline'), b('취소선', st('strikeThrough'), ic('strikeThrough'), 'text-decoration:line-through')),
    h('div', { class: 'seg' }, b('• 목록', li?.tagName === 'UL' && li.className !== 'ck', () => list('ul')), b('1. 번호', li?.tagName === 'OL', () => list('ol')))), at, ' ');
}
bodyEl.addEventListener('beforeinput', e => { if (/^format/.test(e.inputType) && !/Bold|Italic|Underline|Strike/.test(e.inputType)) e.preventDefault(); });
bodyEl.addEventListener('input', e => {
  if (e.inputType === 'insertParagraph') {
    const li = near('li'); if (li && !li.textContent) delete li.dataset.on;
    if (!li) { const x = near('h2,h3'); if (x && !x.textContent) ex('formatBlock', 'p'); }
    unnest();
  }
  if (/^(delete|insertFrom)/.test(e.inputType)) { for (const x of bodyEl.querySelectorAll('[style]')) x.removeAttribute('style'); if (!bodyEl.firstElementChild) { bodyEl.replaceChildren(h('p', {}, h('br'))); getSelection().collapse(bodyEl.firstChild, 0); } }
  touch();
});
bodyEl.addEventListener('paste', e => {
  e.preventDefault(); const f = [...e.clipboardData.files].filter(f => f.type.startsWith('image/')); if (f.length) return addImages(f);
  const lines = e.clipboardData.getData('text/plain').replace(/\r/g, '').split('\n'); while (lines.length > 1 && !lines.at(-1)) lines.pop();
  if (lines.length === 1) ex('insertText', lines[0]);
  else ex('insertHTML', lines.map(l => { const p = h('p'); l ? p.textContent = l : p.append(h('br')); return p.outerHTML; }).join(''));
  unnest(); touch();
});
bodyEl.addEventListener('drop', e => { e.preventDefault(); const f = [...e.dataTransfer.files].filter(f => f.type.startsWith('image/')); if (f.length) addImages(f); });
bodyEl.addEventListener('dragover', e => e.preventDefault());
bodyEl.addEventListener('keydown', e => {
  if (e.isComposing) return;
  if (e.key === 'Tab' && near('li')) { e.preventDefault(); ex(e.shiftKey ? 'outdent' : 'indent'); const l = near('ul'); if (l?.parentNode.closest('.ck')) l.className = 'ck'; touch(); }
  if (e.key === 'Backspace') { const li = near('li'), s = getSelection(); if (li && s.isCollapsed && !li.previousElementSibling && !li.textContent) { e.preventDefault(); ex(li.parentNode.tagName === 'OL' ? 'insertOrderedList' : 'insertUnorderedList'); unnest(); touch(); } }
});
const box = e => { const li = e.target.closest?.('.ck>li'); return li && e.clientX - li.getBoundingClientRect().left < 33 ? li : null; };
for (const t of ['pointerdown', 'mousedown']) bodyEl.addEventListener(t, e => { if (box(e) || e.target.closest('figure')) e.preventDefault(); });
bodyEl.addEventListener('click', e => {
  const li = box(e); if (S.notes.get(openId)?.d) return;
  if (li) { 'on' in li.dataset ? delete li.dataset.on : li.dataset.on = ''; navigator.vibrate?.(6); touch(); return; }
  const f = e.target.closest('figure'); if (!f) return;
  if (f.dataset.file) { if (heldFile) { heldFile = false; return; } return openFile(f); }
  f.classList.add('on');
  menu([f.dataset.ink ? item('pen', '이어서 그리기', () => draw(f)) : null, item('del', '메모에서 빼기', () => { f.remove(); touch(); }, 'red')].filter(Boolean), { left: e.clientX, right: e.clientX, top: e.clientY, bottom: e.clientY }).then(() => f.classList.remove('on'));
});
titleEl.addEventListener('input', () => { fit(); touch(); });
titleEl.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing && e.keyCode !== 229) { e.preventDefault(); const r = document.createRange(); r.setStart(bodyEl.firstElementChild || bodyEl, 0); lastRange = r; focusBody(); } });
$('#page').addEventListener('click', e => { if (e.target.id === 'page' || e.target.tagName === 'ARTICLE') { if (S.notes.get(openId)?.d) return; const l = bodyEl.lastElementChild; if (!l || l.tagName === 'FIGURE' || (l.textContent && /^(UL|OL)$/.test(l.tagName))) bodyEl.append(h('p', {}, h('br'))); lastRange = null; focusBody(); } });
$('#ed').addEventListener('focusin', e => { if (e.target === bodyEl || e.target === titleEl) { app.classList.add('typing'); dock(); } });
$('#ed').addEventListener('focusout', () => setTimeout(() => { if (!$('#ed').contains(document.activeElement) || ![bodyEl, titleEl].includes(document.activeElement)) { app.classList.remove('typing'); dock(); } }));

/* 키보드 높이를 알 수 있는 환경이면 도구 줄을 키보드 바로 위에 붙임. 모르면 위쪽 줄에 둠 */
const vv = window.visualViewport; let full = 0, fullW = 0;
function dock() {
  if (window.memoNative) return;  /* 아이폰 앱은 키보드 높이를 앱에서 받음(native.js) */
  const top = vv ? Math.max(0, vv.offsetTop) : 0, zoom = vv ? vv.scale : 1, low = Math.min(innerHeight, vv ? top + vv.height : innerHeight), typing = app.classList.contains('typing');
  if (innerWidth !== fullW) { fullW = innerWidth; full = low - top; }
  full = typing ? Math.max(full, low - top) : Math.max(low - top, document.activeElement === document.body ? 0 : full);
  const on = typing && phone() && zoom < 1.05 && full - (low - top) > 120, ed = $('#ed'), was = app.classList.contains('kb');
  app.classList.toggle('kb', on); ed.style.top = on ? top + 'px' : ''; ed.style.bottom = on ? innerHeight - low + 'px' : '';
  if (on && !was) { const s = getSelection(), c = s.rangeCount && inBody(s.anchorNode) && s.getRangeAt(0).getBoundingClientRect(), box = $('#page').getBoundingClientRect(); if (c && c.bottom > box.bottom - 20) $('#page').scrollTop += c.bottom - box.bottom + 40; }
}
for (const t of ['resize', 'scroll']) vv?.addEventListener(t, dock);
addEventListener('resize', dock); dock();

/* after: 여러 개를 한꺼번에 넣을 때 바로 앞에 넣은 것. 그 뒤에 이어 넣어 고른 순서를 지킴 */
function insertFigure(a, after) {
  const e = h('figure'); figure(e, a); let at = inBody(after) ? after : lastRange && inBody(lastRange.startContainer) ? lastRange.startContainer : null;
  while (at && at.parentNode !== bodyEl) at = at.parentNode;
  if (at && at !== bodyEl) at.after(e); else bodyEl.append(e);
  if (at?.tagName === 'P' && !at.textContent && !at.querySelector('figure')) at.remove();
  if (!e.nextElementSibling) e.after(h('p', {}, h('br')));
  touch(); commit(); return e;
}
async function addImages(files) {
  const id = openId; let last; if (!Store.assets) return toast('지금은 사진을 넣을 수 없음. 인터넷 연결을 확인하면 됨');
  for (const f of files) {
    toast('사진 넣는 중');
    try {
      const bmp = await createImageBitmap(f, { imageOrientation: 'from-image' }), k = Math.min(1, 1800 / Math.max(bmp.width, bmp.height)), c = h('canvas', { width: Math.round(bmp.width * k), height: Math.round(bmp.height * k) });
      const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(bmp, 0, 0, c.width, c.height);
      const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', .86)), up = await Store.assets.upload(blob);
      if (openId === id) last = insertFigure({ img: up.id }, last);
      else { const n = S.notes.get(id); if (n) Store.patch(id, { b: JSON.stringify([...parse(n.b), ['figure', { img: up.id }]]), u: Date.now() }); }
      toast('사진을 넣음');
    } catch (e) { toast(e?.code === 'quota_or_state' ? '사진 저장 공간이 가득 참' : '사진을 넣지 못함. 잠시 뒤 다시 해보면 됨'); }
  }
}
$('#file').addEventListener('change', e => { addImages([...e.target.files]); e.target.value = ''; });
/* ── 파일 첨부 ── */
async function addFiles(files) {
  const id = openId; let last; if (!Store.assets) return toast('지금은 파일을 넣을 수 없음. 인터넷 연결을 확인하면 됨');
  for (const f of files) {
    if (f.size > 50e6) { toast('50MB가 넘는 파일은 넣을 수 없음'); continue; }
    toast('파일 넣는 중');
    try { const up = await Store.assets.upload(f); last = putFile({ file: up.id, name: f.name, size: f.size, type: f.type }, id, last); toast('파일을 넣음'); }
    catch (e) { toast(e?.code === 'quota_or_state' ? '저장 공간이 가득 참' : '파일을 넣지 못함. 잠시 뒤 다시 해보면 됨'); }
  }
}
function putFile(a, id = openId, after) {
  if (openId === id) return insertFigure(a, after);
  else { const n = S.notes.get(id); if (n) Store.patch(id, { b: JSON.stringify([...parse(n.b), ['figure', a]]), u: Date.now() }); }
}
async function attach() {
  if (window.memoNative?.pickFile) { const id = openId, r = await memoNative.pickFile(), got = r?.files || []; let last; for (const a of got) last = putFile({ file: a.id, name: a.name, size: a.size, type: a.type || '' }, id, last); if (r?.skipped) toast('50MB가 넘거나 읽을 수 없는 파일은 넣지 못함'); else if (got.length) toast('파일을 넣음'); return; }
  $('#attach').click();
}
$('#attach').addEventListener('change', e => { addFiles([...e.target.files]); e.target.value = ''; });
function openFile(f) {
  if (window.memoNative?.openFile) return memoNative.openFile(f.dataset.file, f.dataset.name).then(ok => { if (!ok) toast('파일을 아직 받지 못함. 잠시 뒤 다시 누르면 됨'); });
  const a = h('a', { href: '_blob/' + f.dataset.file, download: f.dataset.name || '파일', target: '_blank' }); document.body.append(a); a.click(); a.remove();
}
/* 첨부 파일을 길게 누르면(0.5초) 메모에서 뺄 수 있음 */
let heldFile = false;
{ let t = null, at = null;
  const stop = () => { clearTimeout(t); t = null; };
  bodyEl.addEventListener('pointerdown', e => { const f = e.target.closest('figure[data-file]'); if (!f || S.notes.get(openId)?.d) return; at = [e.clientX, e.clientY]; heldFile = false;
    t = setTimeout(() => { heldFile = true; f.classList.add('on'); navigator.vibrate?.(8); if (window.memoNative) memoNative.haptic?.();
      const r = f.getBoundingClientRect(), del = () => { f.remove(); touch(); };
      (window.memoNative?.menu ? memoNative.menu([['del', '메모에서 빼기', del, 'red']], [r.left + 40, null, r.top, r.bottom], 0) : menu([item('del', '메모에서 빼기', del, 'red')], { left: r.left + 40, right: r.left + 40, top: r.top, bottom: r.bottom })).then(() => f.classList.remove('on')); }, 500); });
  bodyEl.addEventListener('pointermove', e => { if (t && at && Math.hypot(e.clientX - at[0], e.clientY - at[1]) > 8) stop(); });
  for (const k of ['pointerup', 'pointercancel']) bodyEl.addEventListener(k, stop); }

/* ── 그리기 ── */
const INK = { k: 'currentColor', g: 'var(--tint)', r: 'var(--red)', b: 'var(--blue)' };
function path(p) { const a = p.split(','); let d = `M${a[0]} ${a[1]}`; if (a.length < 4) return d + 'h.1'; for (let i = 2; i < a.length - 2; i += 2) d += `Q${a[i]} ${a[i + 1]} ${(+a[i] + +a[i + 2]) / 2} ${(+a[i + 1] + +a[i + 3]) / 2}`; return d + `L${a.at(-2)} ${a.at(-1)}`; }
function stroke(s) { const e = sv('path', { d: path(String(s.p)), 'stroke-width': +s.w || 5 }); e.style.stroke = INK[s.c] || INK.k; e.data = s; return e; }
let D = null;
async function draw(fig) {
  const old = fig ? await Store.getInk(fig.dataset.ink, +fig.dataset.v).catch(() => null) : null;
  if (fig && !old) return toast('그림을 아직 불러오지 못함');
  document.activeElement?.blur(); const el = $('#ink'); $('#draw').hidden = false;
  D = { fig, c: 'k', undo: [], pen: false };
  const r = el.getBoundingClientRect(), H = Math.round(1000 * r.height / r.width), y = old ? Math.min(0, old.y) : 0, hh = old ? Math.max(H, old.y + old.h - y) : H;
  el.setAttribute('viewBox', `0 ${y} 1000 ${hh}`); el.replaceChildren(...(old ? old.s.map(stroke) : [])); pens();
}
function pens() {
  $('#pens').replaceChildren(...[['k', '검정'], ['g', '초록'], ['r', '빨강'], ['b', '파랑']].map(([c, n]) => { const i = h('i'); i.style.background = INK[c]; return h('button', { class: D.c === c ? 'on' : '', 'aria-label': n, onclick() { D.c = c; pens(); } }, i); }),
    h('button', { class: D.c === 'x' ? 'on' : '', 'aria-label': '지우개', onclick() { D.c = 'x'; pens(); } }, icon('erase')));
}
const inkEl = $('#ink');
inkEl.addEventListener('pointerdown', e => {
  if (!D || D.cur || e.button) return; if (e.pointerType === 'pen') D.pen = true; else if (D.pen && e.pointerType === 'touch') return;
  e.preventDefault(); inkEl.setPointerCapture(e.pointerId); D.m = inkEl.getScreenCTM().inverse(); D.id = e.pointerId;
  if (D.c === 'x') { D.cur = 'x'; D.gone = []; rub(e); return; }
  const s = { c: D.c, w: +Math.max(3, Math.min(9, 2.6 * D.m.a)).toFixed(1), p: '' }; D.pts = []; D.cur = stroke({ ...s, p: '0,0' }); D.cur.data = s; add(e); inkEl.append(D.cur);
});
const pt = e => [Math.round(e.clientX * D.m.a + D.m.e), Math.round(e.clientY * D.m.d + D.m.f)];
function add(e) { const [x, y] = pt(e), n = D.pts.length; if (n && Math.hypot(x - D.pts[n - 2], y - D.pts[n - 1]) < 3) return; D.pts.push(x, y); D.dirty ||= requestAnimationFrame(() => { if (D) { D.dirty = 0; D.cur?.setAttribute?.('d', path(D.pts.join())); } }); }
function rub(e) { const [x, y] = pt(e); for (const k of [...inkEl.children]) { const a = k.data.p.split(','); for (let i = 0; i < a.length; i += 2) if (Math.hypot(a[i] - x, a[i + 1] - y) < 22) { D.gone.push(k); k.remove(); break; } } }
inkEl.addEventListener('pointermove', e => { if (!D?.cur || e.pointerId !== D.id) return; const c = e.getCoalescedEvents?.() || []; for (const x of c.length ? c : [e]) D.cur === 'x' ? rub(x) : add(x); });
function penUp(e) { if (!D?.cur || e.pointerId !== D.id) return; if (D.cur === 'x') { if (D.gone.length) D.undo.push(D.gone); } else { D.cur.data.p = D.pts.join(); D.cur.setAttribute('d', path(D.cur.data.p)); D.undo.push(D.cur); } D.cur = null; }
inkEl.addEventListener('pointerup', penUp); inkEl.addEventListener('pointercancel', penUp);
$('#draw').addEventListener('click', async e => {
  const d = e.target.closest('[data-d]')?.dataset.d; if (!d || !D) return;
  if (d === 'undo') { const u = D.undo.pop(); Array.isArray(u) ? inkEl.append(...u) : u?.remove(); return; }
  const cur = D;
  if (d === 'cancel' && D.undo.length) { if (!await ask('그림을 저장하지 않고 닫으시겠습니까?', '', '닫기', 'bad')) return; }
  $('#draw').hidden = true; D = null; if (d === 'cancel') return;
  const s = [...inkEl.children].map(k => k.data), { fig } = cur;
  if (!s.length) { if (fig) { fig.remove(); touch(); } return; }
  let a = 1e9, b = -1e9; for (const k of s) k.p.split(',').forEach((v, i) => { if (i % 2) { a = Math.min(a, v); b = Math.max(b, v); } });
  const data = { y: Math.round(a - 40), h: Math.max(200, Math.round(b - a + 80)), s };
  if (JSON.stringify(data).length > 240000) toast('그림이 커서 일부 기기에 늦게 보일 수 있음');
  if (fig) { const v = +fig.dataset.v + 1, id = fig.dataset.ink; Store.putInk(id, v, data); const n = h('figure'); figure(n, { ink: id, v, h: data.h }); fig.replaceWith(n); touch(); }
  else { const id = Store.uid(); Store.putInk(id, 1, data); insertFigure({ ink: id, v: 1, h: data.h }); }
});

/* ── 버튼·단축키 ── */
const run = {
  new: newNote, back: close,
  /* 아이패드: 왼쪽 목록을 숨기고 편집 칸을 화면 전체로(다시 누르면 목록이 돌아옴) */
  wide(b) { const on = app.classList.toggle('full'); if (on) disarm(); const e = $('.expb'); e.classList.toggle('shrink', on); e.querySelector('use').setAttribute('href', on ? '#i-shrink' : '#i-exp'); e.setAttribute('aria-label', on ? '목록 보기' : '넓게 보기'); },
  addTop: async () => { const f = await addFolder(); if (f && !mob()) setFolder(f); }, addSub: async (up, b) => { const f = await addFolder(typeof up === 'string' ? up : b?.value || subBase || folder); if (f && !dirs) setFolder(f); }, done() { commit(); document.activeElement?.blur(); }, settings, leaveTrash, emptyTrash,
  sort: b => pickMenu(b, [['name', '제목'], ['recent', '생성일'], ['edit', '편집일']], sortNow(), setSort),
  editDirs() { armed = ''; editing = !editing; renderDirs(); },
  fmt: b => { const r = b.getBoundingClientRect(); fmt({ left: r.left, right: r.left, top: r.top, bottom: r.bottom }); }, ck: () => list('ck'), img: () => $('#file').click(), attach: () => attach(), draw: () => draw(),
  pin: () => { commit(); if (S.fresh !== openId) act.pin(openId); }, share: () => share(openId),
  more: b => { commit(); const r = b.getBoundingClientRect(); noteMenu(openId, r, true); }
};
document.addEventListener('mousedown', e => { if (e.target.closest('.tools,#bar,.tb')) e.preventDefault(); });
document.addEventListener('click', e => {
  const b = e.target.closest('[data-act]'); if (b) { if (S.notes.get(openId)?.d && ['fmt', 'ck', 'img', 'attach', 'draw', 'pin'].includes(b.dataset.act)) return toast('복원한 뒤 고칠 수 있음'); return run[b.dataset.act](b); }
  const fo = e.target.closest('[data-fold]'); if (fo) { setFold(fo.dataset.fold, folds.has(fo.dataset.fold)); navSig = ''; renderNav(); return; }
  const f = e.target.closest('[data-fd]'); if (f) { const row = f.parentNode; if (row?.id === 'dlist') return; setFolder(row?.classList.contains('sub') && f.classList.contains('on') ? row.dataset.up : f.dataset.fd); }   /* 고른 하위 폴더를 한 번 더 누르면 윗폴더로 */
});
/* 두 번 눌러야 지워지는 버튼은 다른 곳을 누르면 풀림 */
document.addEventListener('pointerdown', e => { if (!e.target.closest('.emptyb,#dlist')) disarm(); }, true);
let qT; $('#q').addEventListener('input', e => { clearTimeout(qT); qT = setTimeout(() => { query = e.target.value; closeRow(true); render(); }, 60); });
$('#q').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) e.target.blur(); });
addEventListener('keydown', e => {
  const c = e.ctrlKey || e.metaKey;
  if ((c || e.altKey) && !e.shiftKey && e.code === 'KeyN') { e.preventDefault(); newNote(); }
  if (c && e.code === 'KeyF') { e.preventDefault(); if (mob()) { if (app.classList.contains('full')) run.wide(); setPage2memo(); } $('#q').focus(); $('#q').select(); }
  if (e.key === 'Escape') { if ($('.pop:not(.out)')) shut(); else if (D) $('[data-d=cancel]').click(); else if (document.activeElement === $('#q')) { query = $('#q').value = ''; render(); $('#q').blur(); } else if (editing) run.editDirs(); else if (armB) armOff(); else if (phone() && openId) close(); }
});
/* 왼쪽 가장자리에서 밀어 뒤로. 손가락이 어떻게 떨어지든(아이폰이 터치를 가져가도) 꼭 끝까지 가거나 제자리로 돌아오게 함 */
{ let s = null; const ed = $('#ed'), li = $('#list'), edge = $('#edge');
  edge.addEventListener('pointerdown', e => { s = { x: e.clientX, l: e.clientX, t: e.timeStamp, v: 0 }; edge.setPointerCapture(e.pointerId); ed.style.transition = li.style.transition = 'none'; });
  const W = () => innerWidth, lx = d => -0.26 * W() * (1 - d / W());
  /* 앱의 유리 버튼도 화면과 같은 자리로(메모 화면 왼쪽 끝 d, 목록 왼쪽 끝 lx) */
  const draw = () => { if (!s) return; s.raf = 0; ed.style.transform = `translate3d(${s.d}px,0,0)`; li.style.transform = `translate3d(${lx(s.d)}px,0,0)`; if (s.d > 3) { NATIVE()?.slideStart(); NATIVE()?.slide(s.d, lx(s.d)); } };
  edge.addEventListener('pointermove', e => { if (!s) return; s.v = (e.clientX - s.l) / Math.max(1, e.timeStamp - s.t); s.l = e.clientX; s.t = e.timeStamp; s.d = Math.max(0, e.clientX - s.x); s.raf ||= requestAnimationFrame(draw); });
  /* 손을 떼면 끝까지 가거나 제자리로: 화면과 유리가 같은 시간·같은 곡선으로 움직인 뒤 상태를 바꿈 */
  const up = () => { if (!s) return; const go = s.d > W() * .35 || (s.d > 20 && s.v > .4), n = opens; s = null;
    const T = 'transform .46s cubic-bezier(.22,1,.36,1)'; ed.style.transition = li.style.transition = T;
    ed.style.transform = `translate3d(${go ? W() : 0}px,0,0)`; li.style.transform = `translate3d(${go ? 0 : lx(0)}px,0,0)`;
    NATIVE()?.slide(go ? W() : 0, go ? 0 : lx(0), .46);
    setTimeout(() => { ed.style.transition = li.style.transition = 'none'; const out = go && n === opens;   /* 넘어가는 사이에 다른 메모를 열었으면 그 메모를 닫지 않음 */
      if (out) close(); ed.style.transform = li.style.transform = ''; ed.offsetWidth; ed.style.transition = li.style.transition = ''; NATIVE()?.slideEnd(out ? 'top' : 'under'); }, 470); };
  edge.addEventListener('pointerup', up); edge.addEventListener('pointercancel', up); edge.addEventListener('lostpointercapture', up); for (const t of ['touchend', 'touchcancel']) document.addEventListener(t, up, true); addEventListener('blur', up); }

/* 목록: 오른쪽 가장자리에서 왼쪽으로 밀면 방금 나온 메모로 다시 들어감 */
{ let s = null; const edge = $('#fedge');
  edge.addEventListener('pointerdown', e => { if (!fwd) return; s = { x: e.clientX, l: e.clientX, t: e.timeStamp, v: 0, d: 0, el: $('#ed') }; edge.setPointerCapture(e.pointerId); s.el.style.transition = 'none'; s.el.style.visibility = 'visible'; s.el.style.transform = `translate3d(${innerWidth}px,0,0)`; });
  /* 앞으로 넘기기: 목록 유리는 들어오는 화면이 덮은 만큼 가려지고, 들어온 화면의 유리는 그 화면과 같이 들어옴 */
  edge.addEventListener('pointermove', e => { if (!s) return; s.v = (s.l - e.clientX) / Math.max(1, e.timeStamp - s.t); s.l = e.clientX; s.t = e.timeStamp; s.d = Math.max(0, s.x - e.clientX); s.el.style.transform = `translate3d(${innerWidth - s.d}px,0,0)`; if (s.d > 3) { NATIVE()?.slideStart(); NATIVE()?.slide(innerWidth - s.d, 0); } });
  const up = () => {
    if (!s) return; const { el } = s, W = innerWidth, f = fwd, ok = (f?.note && S.notes.get(f.note) && !S.notes.get(f.note).d), go = ok && (s.d > W * .35 || (s.d > 20 && s.v > .4)); s = null;
    el.offsetWidth; el.style.transition = '';
    NATIVE()?.slide(go ? 0 : W, go ? -0.26 * W : 0, .46);
    if (go && f?.note) openNote(f.note);
    el.style.transform = ''; el.style.visibility = '';
    setTimeout(() => NATIVE()?.slideEnd(go ? 'under' : 'top'), 470);
  };
  edge.addEventListener('pointerup', up); edge.addEventListener('pointercancel', up); edge.addEventListener('lostpointercapture', up); for (const t of ['touchend', 'touchcancel']) document.addEventListener(t, up, true); addEventListener('blur', up); }

/* ── 시작 ── */
let desk = null;
addEventListener('pagehide', () => commit());
document.addEventListener('visibilitychange', () => { if (document.hidden) { commit(); Store.flush(); } else { navSig = ''; render(); } });
setInterval(() => { if (!document.hidden) render(); }, 60000);
/* 아이폰 앱일 때만 있는 연결(유리 버튼을 화면과 같이 옮기기) */
function NATIVE() { return window.memoNative?.slideStart ? window.memoNative : null; }
/* 화면 틀(전체·목록·설정·편집)은 스스로 밀리면 안 됨. 아이폰이 입력칸을 보이게 하려고 틀을 옆으로 밀어 두는 일이 있어 바로 제자리로 돌림 */
for (const el of [document.scrollingElement, app, $('#list'), $('#ed')]) el?.addEventListener('scroll', () => { if (el.scrollLeft) el.scrollLeft = 0; if (el.scrollTop) el.scrollTop = 0; }, { passive: true });
phoneQ.addEventListener('change', () => { closeRow(true); fit(); });
{ const tab = () => { app.classList.toggle('mob', mob()); app.classList.toggle('tab', !phone() && mob()); }; tab(); phoneQ.addEventListener('change', tab); deskQ.addEventListener('change', () => { dirs = false; navSig = ''; tab(); render(); }); }
ex('defaultParagraphSeparator', 'p'); ex('styleWithCSS', false);
Store.load(); render(); S.onchange('status');
{ let id; try { id = localStorage.getItem('memo.open'); } catch {} if (id && S.notes.get(id) && !S.notes.get(id).d) { openNote(id); render(); } }
window.claude?.hot?.snapshot?.(() => { commit(); return {}; });
document.fonts?.ready.then(fit);
Store.connect().then(() => setTimeout(() => { if (S.ready) for (const n of [...S.notes.values()]) if (n.d && Date.now() - n.d > 30 * 864e5) purge(n.id); render(); }, 5000));
window.claude?.use?.('desktop').then(d => {
  desk = d; if (!d?.app) return; $('#kNew').textContent = 'Ctrl N';
  const c = h('canvas', { width: 256, height: 256 }), x = c.getContext('2d');
  x.fillStyle = '#1d6a56'; x.beginPath(); x.roundRect(14, 14, 228, 228, 52); x.fill(); x.fillStyle = '#fff'; x.beginPath(); x.roundRect(68, 58, 120, 140, 16); x.fill();
  x.fillStyle = '#1d6a56'; for (const [y, w] of [[88, 80], [118, 80], [148, 48]]) x.fillRect(88, y, w, 10);
  d.app.dock.setIcon(c.toDataURL('image/png')).catch(() => {});
}).catch(() => {});
