/* CRM offline shell. The page itself (index.html) is network first, so a new release shows on the next open;
   the cached copy is used only when the network fails. Versioned files (?v=) are cache first.
   Apps Script calls are never cached: they always go to the network. Bump V (and ?v=) when any file changes. */
var V='crm-v20';
var FILES=['./','index.html','css/app.css?v=16','css/day.css?v=1','js/logic.js?v=13','js/data.js?v=7','js/day.js?v=1','js/app.js?v=16','manifest.webmanifest',
 'icons/icon-192.png','icons/icon-512.png','icons/apple-touch-icon.png','assets/fonts/gabarito-500.woff2','assets/fonts/gabarito-600.woff2','assets/fonts/gabarito-700.woff2',
 'assets/fonts/hanken-grotesk-latin-wght-normal.woff2','assets/fonts/hanken-grotesk-latin-ext-wght-normal.woff2'];
self.addEventListener('install',function(e){e.waitUntil(caches.open(V).then(function(c){return c.addAll(FILES)}).then(function(){return self.skipWaiting()}))});
self.addEventListener('activate',function(e){e.waitUntil(caches.keys().then(function(k){return Promise.all(k.filter(function(x){return x.indexOf('crm-')===0&&x!==V}).map(function(x){return caches.delete(x)}))}).then(function(){return self.clients.claim()}))});
function cachedPage(){return caches.open(V).then(function(c){return c.match('index.html').then(function(h){return h||c.match('./')})})}
self.addEventListener('fetch',function(e){
 var u=new URL(e.request.url);
 /* Apps Script (another site, or /exec on the test server) and every POST go straight to the network */
 if(e.request.method!=='GET'||u.origin!==location.origin||/\/exec$/.test(u.pathname))return;
 /* the page itself: network first (kept as index.html for offline), the cached copy only when the network fails */
 if(e.request.mode==='navigate'){
  e.respondWith(fetch(e.request,{cache:'no-store'}).then(function(r){
   if(r&&r.ok){var copy=r.clone();e.waitUntil(caches.open(V).then(function(c){return c.put('index.html',copy)}));return r}
   if(r&&r.type==='opaqueredirect')return r;
   /* a server error or 404: the cached page if there is one, else the server's answer */
   return cachedPage().then(function(h){return h||r})},
   function(){return cachedPage().then(function(h){return h||Response.error()})}));return}
 e.respondWith(caches.match(e.request).then(function(h){return h||fetch(e.request)}))});
