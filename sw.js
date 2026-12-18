/* CRM offline shell: the app files are kept so it opens without a connection (cache first).
   Apps Script calls are never cached: they always go to the network. Bump V (and ?v=) when any file changes. */
var V='crm-v11';
var FILES=['./','index.html','css/app.css?v=10','js/logic.js?v=6','js/data.js?v=4','js/app.js?v=9','manifest.webmanifest',
 'icons/icon-192.png','icons/icon-512.png','icons/apple-touch-icon.png','assets/fonts/gabarito-500.woff2','assets/fonts/gabarito-600.woff2','assets/fonts/gabarito-700.woff2'];
self.addEventListener('install',function(e){e.waitUntil(caches.open(V).then(function(c){return c.addAll(FILES)}).then(function(){return self.skipWaiting()}))});
self.addEventListener('activate',function(e){e.waitUntil(caches.keys().then(function(k){return Promise.all(k.filter(function(x){return x.indexOf('crm-')===0&&x!==V}).map(function(x){return caches.delete(x)}))}).then(function(){return self.clients.claim()}))});
self.addEventListener('fetch',function(e){
 var u=new URL(e.request.url);
 /* Apps Script (another site, or /exec on the test server) and every POST go straight to the network */
 if(e.request.method!=='GET'||u.origin!==location.origin||/\/exec$/.test(u.pathname))return;
 /* the page itself: cached copy at once, refreshed in the background so the next open has the newest */
 if(e.request.mode==='navigate'){
  e.respondWith(caches.open(V).then(function(c){return c.match('index.html').then(function(hit){
   var net=fetch(e.request).then(function(r){if(r&&r.ok)c.put('index.html',r.clone());return r});
   return hit||net.catch(function(){return c.match('./')})})}));return}
 e.respondWith(caches.match(e.request).then(function(h){return h||fetch(e.request)}))});
