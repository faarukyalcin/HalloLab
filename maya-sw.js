'use strict';
const CACHE='maya-static-v1';
const STATIC=new Set(['study.css','mobile-liquid-glass.css','hallolab-dashboard.css','maya-overview.css','maya-shell.css','favicon.svg','maya-voice-mark.svg','maya-icon-192.png','maya-icon-512.png','apple-touch-icon.png','manifest.webmanifest']);
self.addEventListener('install',event=>event.waitUntil(self.skipWaiting()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{for(const name of await caches.keys())if(name.startsWith('maya-static-')&&name!==CACHE)await caches.delete(name);await self.clients.claim()})()));
self.addEventListener('fetch',event=>{
  const req=event.request,url=new URL(req.url),scope=new URL(self.registration.scope);
  if(req.method!=='GET'||req.mode==='navigate'||req.headers.has('Authorization')||url.origin!==scope.origin||!url.pathname.startsWith(scope.pathname)||!STATIC.has(url.pathname.slice(scope.pathname.length)))return;
  event.respondWith((async()=>{const cache=await caches.open(CACHE);try{const res=await fetch(req);if(res.ok&&res.type==='basic'&&res.headers.get('Cache-Control')?.includes('no-store')!==true)await cache.put(req,res.clone());return res}catch(e){const old=await cache.match(req);if(old)return old;throw e}})());
});
