/* CRM data: the people, purchases (orders), touchlog, stagelog, crmcfg and teamdata (read only, for GSV) tabs of the HQ Data Google Sheet,
   reached through the same AJHQ Apps Script web app that HQ and Library use (same link and secret code).
   The last good read is kept on this device, so the app opens at once and works offline. Changes wait in a queue
   on this device until Apps Script says it saved them. */
'use strict';
var CFG={url:'',token:''};
var K={cfg:'crm-cfg',cache:'crm-cache',queue:'crm-queue',ui:'crm-ui',ver:'crm-ver'};
var TABS=['people','purchases','touchlog','stagelog','crmcfg','teamdata','crmday'];
/* dayRead: the shared day (tab crmday) came back in a read this session, so this device may write it
   teamErr: why the teamdata tab (GSV) did not come back, or '' ; teamWait: no copy of it on this device yet */
var D={base:null,at:0,err:'',warn:'',loading:0,offline:0,teamErr:'',teamWait:1,reads:0,dayRead:0};
var Q=[];
function lsGet(k,d){try{var v=localStorage.getItem(k);return v==null?d:JSON.parse(v)}catch(e){return d}}
var FULLTOLD=0;
function lsSet(k,v){try{localStorage.setItem(k,JSON.stringify(v));return true}catch(e){if(!FULLTOLD){FULLTOLD=1;toast('This device has no room to keep a copy of your people. It still works, but it will not open offline.')}return false}}
function uid(){return Date.now().toString(36)+Math.random().toString(36).slice(2,7)}

/* Connection: crm-cfg, or the Library or HQ link on this same site (same {url, token} shape) */
function cfgLoad(){
 var c=lsGet(K.cfg,null);
 if(!c||!c.url||!c.token){
  var o=lsGet('lib-cfg',null);if(!o||!o.url||!o.token)o=lsGet('hq-sync',null);
  if(o&&o.url&&o.token){c={url:String(o.url),token:String(o.token)};lsSet(K.cfg,c)}}
 if(c&&c.url)CFG={url:String(c.url).trim(),token:String(c.token||'').trim()};
 var cache=lsGet(K.cache,null);
 if(cache&&cache.tabs&&Array.isArray(cache.tabs.people)){D.base=fillTabs(cache.tabs);D.at=+cache.at||0;D.teamWait=Array.isArray(cache.tabs.teamdata)?0:1}
 Q=lsGet(K.queue,[]);if(!Array.isArray(Q))Q=[]}
function cfgSave(url,token){D.dayRead=0;CFG={url:String(url||'').trim(),token:String(token||'').trim()};lsSet(K.cfg,CFG)}
function connected(){return !!(CFG.url&&CFG.token)}
function fillTabs(t){var o={};TABS.forEach(function(n){o[n]=Array.isArray(t[n])?t[n]:[]});return o}

/* ---------- talking to Apps Script (same calls as Library) ---------- */
function apiErr(j){var e=new Error(j.error==='server'?'server:'+(j.message||''):String(j.error));e.api=1;e.code=String(j.error);e.msg=j.message?String(j.message):'';return e}
function getTab(n,cfg){cfg=cfg||CFG;return fetch(cfg.url+'?token='+encodeURIComponent(cfg.token)+'&name='+encodeURIComponent(n),{cache:'no-store'}).then(function(r){return r.json()}).then(function(j){if(j&&j.error)throw apiErr(j);if(!j||!Array.isArray(j.rows))throw new Error('norows');return j.rows})}
/* days=N only trims teamdata's snap rows on the HQ side (older months keep their last snapshot day), other tabs come back whole */
function getTabs(names,cfg,days){
 cfg=cfg||CFG;
 return fetch(cfg.url+'?token='+encodeURIComponent(cfg.token)+'&name='+names[0]+'&names='+names.join(',')+(days>0?'&days='+days:''),{cache:'no-store'}).then(function(r){return r.json()}).then(function(j){
  if(j&&j.error)throw apiErr(j);
  if(j&&j.tabs)return j.tabs;
  /* an older Apps Script has no batch read: read the tabs one by one */
  var out={};return names.reduce(function(p,n){return p.then(function(){return getTab(n,cfg).then(function(r){out[n]={rows:r}},function(e){out[n]={error:String(e.message||e)}})})},Promise.resolve()).then(function(){return out})})}
function postJSON(o){o.token=CFG.token;return fetch(CFG.url,{method:'POST',headers:{'Content-Type':'text/plain'},body:JSON.stringify(o)}).then(function(r){return r.json()}).then(function(j){if(j&&j.error)throw apiErr(j);return j})}

var NEEDS_UPDATE="Your Apps Script doesn't have the CRM update yet. Paste the new crm file and deploy a new version (see Settings > Setup).";
function isOld(e){return !!e&&(String(e.msg||'').indexOf('__op__')>-1)}
function isNet(e){return !!e&&!e.api&&e.name==='TypeError'}
/* a plain sentence for every way a request can fail */
function why(e){
 var m=String(e&&e.message||e);
 if(isOld(e))return NEEDS_UPDATE;
 if(m==='nosync')return 'Closer is not connected to your Google Sheet yet. Open Settings and connect it, because your people come through it.';
 if(m==='token')return (e&&e.msg)||'The secret code does not match the one in your Apps Script, so it refused. Check the code in Settings.';
 if(m==='stale')return 'Someone changed that tab while you were editing. Try again.';
 if(m==='empty-refused')return 'Apps Script refused to save an empty list.';
 if(m==='norows')return 'Apps Script answered without the list it was asked for. It may need a new deployment.';
 if(m==='nopeople')return 'Apps Script answered, but the people tab did not come back: ';
 if(m.indexOf('server:')===0)return 'Apps Script hit an error while reading or writing the Sheet: '+m.slice(7,160);
 if(e&&e.msg)return e.msg;
 if(m==='bad-request')return 'Apps Script did not understand the request. Your Apps Script may be an older version: deploy a new version.';
 if(e&&e.name==='SyntaxError')return 'Apps Script sent back something that is not data. Check the Apps Script link in Settings: it should end in /exec.';
 if(e&&e.name==='TypeError')return 'Could not reach Apps Script. Check your internet connection and try again.';
 return m.slice(0,180)}

/* ---------- reading the Sheet ---------- */
var PULL=null;
function pull(){
 if(!connected())return Promise.reject(new Error('nosync'));
 if(PULL)return PULL;
 D.loading=1;
 PULL=getTabs(TABS,null,400).then(function(t){
  var p=t.people;
  if(!p||p.error||!Array.isArray(p.rows)){var e=new Error(p&&p.error?p.error:'norows');if(p&&p.error==='token')e=apiErr({error:'token'});throw e}
  var miss=[],tabs={};
  TABS.forEach(function(n){var x=t[n];if(x&&Array.isArray(x.rows))tabs[n]=x.rows;else{tabs[n]=D.base&&D.base[n]?D.base[n]:[];if(n!=='crmcfg'&&n!=='teamdata'&&n!=='crmday')miss.push(n)}});
  /* teamdata only feeds the GSV ring: if it fails, everything else still works and the ring says why */
  var td=t.teamdata;D.teamErr=td&&Array.isArray(td.rows)?'':(td&&td.error?String(td.error):'not returned');if(!D.teamErr)D.teamWait=0;
  if(t.crmday&&Array.isArray(t.crmday.rows))D.dayRead=1;
  D.base=fillTabs(tabs);D.at=Date.now();D.reads++;D.err='';D.offline=0;
  D.warn=miss.length?'These tabs did not come back from Apps Script: '+miss.join(', ')+'. Their numbers may be out of date.':'';
  lsSet(K.cache,{at:D.at,tabs:D.base});
  D.loading=0;PULL=null}).catch(function(e){D.loading=0;PULL=null;if(isNet(e))D.offline=1;throw e});
 return PULL}

/* ---------- the change queue: one change at a time, in order, kept until Apps Script answers ok ---------- */
function saveQ(){lsSet(K.queue,Q)}
/* the change is written to this device (localStorage) before anything else, so it survives the app being closed or suspended.
   later: redraw just after instead of now (a WhatsApp or Instagram tap: redrawing removes the link before it can open) */
function enqueue(b,label,later){Q.push({id:uid(),b:b,label:label==null?'Saved':label,t:Date.now(),block:''});saveQ();
 if(typeof onData==='function'){if(later)setTimeout(onData,0);else onData()}return flush()}
/* changes that hang together (logic.js restOps): the later ones depend on the first, and only the last one has the toast */
function enqueueChain(ops,label){var first='';
 ops.forEach(function(b,i){var it={id:uid(),b:b,label:i===ops.length-1?label:'',t:Date.now(),block:''};if(i)it.dep=first;else first=it.id;Q.push(it)});
 saveQ();if(typeof onData==='function')onData();return flush()}
var FL=null,FLT=0,NETTOLD=0;
function flush(){
 if(FL)return FL;
 if(!connected()||!Q.length)return Promise.resolve();
 clearTimeout(FLT);
 var done=[];
 FL=(function next(){
  var it=Q[0];
  if(!it||it.block)return Promise.resolve();
  return postJSON(JSON.parse(JSON.stringify(it.b))).then(function(j){
   Q.shift();saveQ();if(it.label)done.push(it.label);
   applySaved(it.b,j);
   D.offline=0;NETTOLD=0;
   return next()},function(e){
   if(isNet(e)){D.offline=1;if(!NETTOLD){NETTOLD=1;toast('Saved on this device. It goes to the Sheet when you are online again.')}FLT=setTimeout(flush,30000);return}
   if(isOld(e)){Q.forEach(function(x){if(x.b.op)x.block=NEEDS_UPDATE});if(!it.block)it.block=NEEDS_UPDATE;saveQ();toast(NEEDS_UPDATE);return}
   /* Apps Script refused this one change (moved by someone else, person gone, ...): drop it and show why */
   Q.shift();Q=dropDeps(Q,it.id);saveQ();toast('Not saved: '+why(e));
   return pull().catch(function(){}).then(next)})})().then(function(){
  FL=null;
  if(done.length)toast(done.length===1?done[0]:done.length+' changes saved to the Sheet');
  if(typeof onData==='function')onData();
  /* a change added while the last answer was on its way */
  if(Q.length&&!Q[0].block&&!D.offline)setTimeout(flush,0)},function(e){FL=null;if(typeof onData==='function')onData()});
 return FL}
/* a change Apps Script saved: put it in the Sheet copy on this device (with the values Apps Script wrote) */
function applySaved(b,j){
 if(!D.base)return;
 applyOp(D.base,b,todayIn());
 if(j&&j.person&&b.op==='set')Object.keys(j.person).forEach(function(k){D.base.people.forEach(function(r){if(String(r.id)===String(j.person.id)&&String(r.stage)!=='Merged')r[k]=j.person[k]})});
 lsSet(K.cache,{at:D.at,tabs:D.base})}
/* Add phone or IG: the same op set as the queue sends, but sent at once (not queued), so the form can stay open and say why
   if it fails. No touch, so no touchlog line and no lastContact change. */
function saveContact(pid,set){
 if(!connected())return Promise.reject(new Error('nosync'));
 var b={action:'move',op:'set',from:'__op__',personId:String(pid),set:{phone:String(set.phone||''),ig:String(set.ig||'')}};
 return postJSON(JSON.parse(JSON.stringify(b))).then(function(j){
  /* only a reply that echoes the phone and ig back counts as saved; anything else is an older Apps Script */
  if(!contactSaved(j,b.personId)){var e=new Error('not-confirmed');e.api=1;e.code='not-confirmed';throw e}
  applySaved(b,j);D.offline=0;return j},function(e){if(isNet(e))D.offline=1;throw e})}
var CONTACT_OLD="Update the CRM Apps Script first. Paste the new CRM script and make a new deployment, then try again.";
/* an Apps Script from before Add phone or IG refuses the phone and ig fields (bad-field), or op set altogether (the __op__ message),
   or answers without confirming the save (not-confirmed) */
function contactWhy(e){return e&&(e.code==='bad-field'||e.code==='not-confirmed'||isOld(e))?CONTACT_OLD:why(e)}
function retryBlocked(){Q.forEach(function(x){x.block=''});saveQ();return flush()}
function discardQueue(){Q=[];saveQ();if(typeof onData==='function')onData()}
window.addEventListener('online',function(){flush()});

/* what the screens show: the Sheet copy plus the changes still waiting */
function viewTabs(today){
 var b=D.base||fillTabs({});
 var T={people:b.people.slice(),purchases:b.purchases.slice(),touchlog:b.touchlog.slice(),stagelog:b.stagelog.slice(),crmcfg:b.crmcfg,teamdata:b.teamdata};
 return applyQueue(T,Q,today)}

/* ---------- settings: the small crmcfg tab, written whole with base (refused as stale if it changed meanwhile) ---------- */
function saveCfgTab(c){
 if(!connected())return Promise.reject(new Error('nosync'));
 function once(){return getTab('crmcfg').catch(function(e){if(e.message==='norows')return [];throw e}).then(function(rows){
  var mine=cfgRows(c),have={};mine.forEach(function(r){have[r.key]=1});
  var keep=rows.filter(function(r){var k=String(r.key||'').trim();return k&&!have[k]}).map(function(r){return {key:String(r.key),value:String(r.value==null?'':r.value)}});
  var out=mine.concat(keep);
  return postJSON({name:'crmcfg',rows:out,base:rows.length}).then(function(){return out})})}
 return once().catch(function(e){if(e.code==='stale')return once();throw e}).then(function(out){
  if(D.base){D.base.crmcfg=out;lsSet(K.cache,{at:D.at,tabs:D.base})}return out})}

/* ---------- Check Apps Script: a harmless op. The old crm file answers with its "not __op__" message; one before Add phone or IG says crm:2,
   one before drag and drop crm:3. The version is kept on this device (for this Apps Script link), so drag and drop works offline too. ---------- */
function scriptVersion(anyId){
 if(!connected())return Promise.reject(new Error('nosync'));
 return postJSON({action:'move',op:'ping',from:'__op__',personId:anyId||'x'}).then(function(j){var v=scriptVer(j);noteVer(v);return v},function(e){
  if(isOld(e)||e.code==='not-found'||e.code==='changed'){noteVer(0);return 0}throw e})}
function pingScript(anyId){return scriptVersion(anyId).then(function(v){return v>=3?'ok':'old'})}
function noteVer(v){lsSet(K.ver,{url:CFG.url,v:v,at:Date.now()})}
/* the last version a ping answered for this link, or -1 when not known */
function knownVer(){var s=lsGet(K.ver,null);return s&&s.url===CFG.url&&s.v>=0?+s.v:-1}
/* drag and drop needs crm:4. Known 4 or more: yes at once. Otherwise ask Apps Script (one ping at a time; an answer under 4
   is trusted for 15 seconds, so a drag right after a drop does not ping again). Resolves true or false; rejects when it can't ask. */
var VERP=null,VERNO=0;
function dragReady(anyId){
 if(knownVer()>=DRAG_VER)return Promise.resolve(true);
 if(knownVer()>-1&&Date.now()-VERNO<15000)return Promise.resolve(false);
 if(!VERP)VERP=scriptVersion(anyId).then(function(v){VERP=null;if(v<DRAG_VER)VERNO=Date.now();return v>=DRAG_VER},function(e){VERP=null;throw e});
 return VERP}
