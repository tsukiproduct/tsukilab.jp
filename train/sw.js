const cacheName='suwareru-v1',base=self.registration.scope,files=['./','index.html','lines.js','route.js','app.js','app.webmanifest','icon.svg'].map(f=>new URL(f,base).href)
self.oninstall=e=>e.waitUntil(caches.open(cacheName).then(c=>c.addAll(files)).then(()=>self.skipWaiting()))
self.onactivate=e=>e.waitUntil(self.clients.claim())
self.onfetch=e=>{if(files.includes(e.request.url))e.respondWith(caches.open(cacheName).then(async c=>{try{let r=await fetch(e.request);if(r.ok)await c.put(e.request,r.clone());return r}catch{return c.match(e.request)}}))}
