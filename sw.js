'use strict';
/* 인터넷이 없어도 앱이 열리게 화면 파일을 이 컴퓨터에 두고, 사진·첨부(/_blob/아이디)는 이 컴퓨터 저장소(IndexedDB)에서 꺼내 줌 */
const CACHE = 'memo-v5';
const SHELL = ['./', 'index.html', 'app.css', 'app.js', 'store.js', 'cloud.js', 'config.js', 'font.css', 'manifest.webmanifest', 'icon2-192.png', 'icon2-512.png', 'icon2-maskable-512.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
const blob = id => new Promise(ok => {
  const r = indexedDB.open('memo', 1);
  r.onsuccess = () => { try { const g = r.result.transaction('blobs').objectStore('blobs').get(id); g.onsuccess = () => ok(g.result || null); g.onerror = () => ok(null); } catch { ok(null); } };
  r.onerror = () => ok(null);
});
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  const m = u.pathname.match(/\/_blob\/([\w-]+)$/);
  if (m) { e.respondWith(blob(m[1]).then(b => b ? new Response(b, { headers: { 'Content-Type': b.type || 'image/jpeg' } }) : new Response('', { status: 404 }))); return; }
  /* 아이클라우드 요청은 그대로 보냄. 화면 파일·글꼴은 새것을 먼저 받고, 안 되면 저장해 둔 것을 씀 */
  if (u.hostname.endsWith('apple-cloudkit.com') && !u.pathname.endsWith('cloudkit.js')) return;
  e.respondWith(fetch(e.request).then(r => { if ((r.ok && u.origin === location.origin) || ((r.ok || r.type === 'opaque') && /cloudkit\.js$|font|pretendard/i.test(u.href))) { const c = r.clone(); caches.open(CACHE).then(x => x.put(e.request, c)); } return r; })
    .catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || (e.request.mode === 'navigate' ? caches.match('index.html') : new Response('', { status: 504 })))));
});
