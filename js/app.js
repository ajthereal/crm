/* CRM screens: Today (power hour), Pipeline (this month), Customers (reorders and VIPs), Scoreboard.
   Rendering and taps only; the numbers come from logic.js, the Sheet from data.js. */
'use strict';
var UI=Object.assign({front:true,tab:'today',track:'cust',cg:'due'},lsGet(K.ui,{}));
UI.ym='';UI.phc='';UI.showAll=false;UI.showOlder=false;UI.showLater=false;UI.colAll={};UI.method={};UI.pcol='';
var M=null,TODAY='';
var TABN=[['today','Today','today'],['pipeline','Pipeline','pipeline'],['customers','Customers','customers'],['score','Scoreboard','score']];
var CAT={msg:'Messaged today',hot:'Hot deals',overdue:'Overdue',today:'Due today',stalled:'Stalled',reorder:'Reorder due',retry:'Try again',new:'New names'};
var OUTC=[WAIT_CHOICE,'Replied','No reply','Meeting set','Presented','Said yes','Ordered','Not now'];
var WHEN=[[1,'Tomorrow'],[3,'3 days'],[7,'1 week'],[14,'2 weeks'],[30,'1 month']];
var DAYS=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
var COLCAP=25;
var LEGX=0; /* the legend's sideways scroll, kept across redraws */

/* ---------- small helpers ---------- */
function h(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
var IC={
 today:'<circle cx="12" cy="12" r="9"/><path d="M8 12.5l2.7 2.7L16 9.8"/>',
 pipeline:'<rect x="3" y="4" width="5" height="16" rx="1.5"/><rect x="10" y="4" width="5" height="11" rx="1.5"/><rect x="17" y="4" width="4" height="7" rx="1.5"/>',
 customers:'<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.6-3.6 3.2-5.5 6.5-5.5s5.9 1.9 6.5 5.5"/><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18 14.8c2 .7 3.2 2.4 3.6 5.2"/>',
 score:'<path d="M5 20V11M11 20V5M17 20v-6M3 20h18"/>',
 search:'<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>',
 refresh:'<path d="M20 11a8 8 0 0 0-14.3-4.9L4 8"/><path d="M4 3v5h5"/><path d="M4 13a8 8 0 0 0 14.3 4.9L20 16"/><path d="M20 21v-5h-5"/>',
 gear:'<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
 chat:'<path d="M4 20l1.3-3.8A8 8 0 1 1 8 19z"/>',
 insta:'<rect x="3.5" y="3.5" width="17" height="17" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.2" cy="6.8" r=".7" fill="currentColor"/>',
 clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>',
 x:'<path d="M6 6l12 12M18 6L6 18"/>',plus:'<path d="M12 5v14M5 12h14"/>',left:'<path d="M15 5l-7 7 7 7"/>',right:'<path d="M9 5l7 7-7 7"/>',check:'<path d="M5 12.5l4.5 4.5L19 7.5"/>',arrow:'<path d="M5 12h13M13 7l5 5-5 5"/>'};
function ic(n,s){s=s||22;return '<svg width="'+s+'" height="'+s+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+IC[n]+'</svg>'}
var TT=0;function toast(m){var t=document.getElementById('toast');if(!t)return;t.textContent=m;t.classList.add('on');clearTimeout(TT);TT=setTimeout(function(){t.classList.remove('on')},Math.min(9000,2600+m.length*45))}
function hhmm(t){try{return new Date(t).toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit',timeZone:'Asia/Jakarta'})}catch(e){return ''}}
function updated(){return D.loading?'Updating…':D.at?'Last updated '+hhmm(D.at):'Not loaded yet'}
function updCls(){return D.loading?'busy':D.err?'bad':D.at?'':'stale'}
function updTag(){return '<span class="upd '+updCls()+'">'+h(updated())+'</span>'}
var MARK='<svg width="32" height="32" viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="9" fill="#1E3A8A"/><rect x="7.5" y="17" width="4" height="7" rx="2" fill="#fff"/><rect x="14" y="13" width="4" height="11" rx="2" fill="#fff"/><rect x="20.5" y="12" width="4" height="12" rx="2" fill="#fff"/><circle cx="22.5" cy="7.6" r="2.6" fill="#F97316"/></svg>';
function longDate(iso){return DAYS[(dnum(iso)+4)%7]+', '+MONL[+iso.slice(5,7)-1]+' '+(+iso.slice(8,10))}
function stCls(st){return {'Relationship':'s-talk','Prospect':'s-pres','Closing':'s-pres','Warming Partner':'s-build','Partner':'s-build','Customer':'s-close','TRME Active':'s-close','Not Now':'s-no'}[st]||''}
function stChip(st){return st?'<span class="chip '+stCls(st)+'">'+h(st)+'</span>':''}
function pname(p){return '<span class="pname" translate="no">'+h(nameOf(p))+'</span>'}
function pid(a){return a.getAttribute('data-id')||''}
function saveUI(){lsSet(K.ui,{front:UI.front,tab:UI.tab,track:UI.track,cg:UI.cg,dragged:UI.dragged})}
function person(id){return M&&M.byId[id]||null}
/* on iPhone (below 768px) #main scrolls and the page does not (see the shell in app.css); on iPad the window scrolls */
var PHONE=window.matchMedia?matchMedia('(max-width:767.98px)'):null;
function scroller(){return PHONE&&PHONE.matches?document.getElementById('main'):null}
function scrollTop0(){var el=scroller();if(el)el.scrollTop=0;else window.scrollTo(0,0)}

/* ---------- data to screen ---------- */
function rebuild(){TODAY=todayIn();M=model(viewTabs(TODAY),TODAY)}
function onData(){rebuild();render();if(SH&&(SH.kind==='person'||SH.kind==='source')){var a=document.activeElement;if(!(a&&SH.el.contains(a)&&/INPUT|TEXTAREA/.test(a.tagName)))drawSheet()}openLink()}
function refresh(quiet){
 if(!connected()){openSheet('settings');return Promise.resolve()}
 D.loading=1;render();dayCal();
 return flush().then(function(){return pull()}).then(function(){D.err=''},function(e){D.err=(D.base&&D.base.people.length?'Showing the copy from '+(D.at?hhmm(D.at):'earlier')+'. ':'')+why(e);if(!quiet)toast(why(e))}).then(function(){D.loading=0;onData()})}

/* ---------- shell ---------- */
function render(){
 /* while a card is held for drag and drop, wait: redrawing would pull the card out from under the finger */
 if(DRAG){DRAG.dirty=true;return}
 var front=dayOn();dayShell(front);
 if(front){renderDay();return}
 var nav=document.getElementById('nav'),main=document.getElementById('main');
 nav.innerHTML='<div class="brand mark" translate="no">'+MARK+'<span>CRM</span></div>'+TABN.map(function(t){return '<button data-act="tab" data-v="'+t[0]+'"'+(UI.tab===t[0]?' aria-current="page"':'')+'>'+ic(t[2],22)+'<span>'+t[1]+'</span></button>'}).join('')+
  '<div class="foot">'+updTag()+'</div>';
 var f={today:renderToday,pipeline:renderPipeline,customers:renderCustomers,score:renderScore}[UI.tab]||renderToday;
 var lg=main.querySelector('.legend');if(lg)LEGX=lg.scrollLeft;
 main.innerHTML=f();
 lg=main.querySelector('.legend');if(lg)lg.scrollLeft=LEGX}
function header(title,sub,extra){
 return '<header class="hd"><div><h1>'+h(title)+'</h1><p class="sub">'+(sub?'<span>'+h(sub)+'</span>':'')+updTag()+'<button class="linkb" style="margin-left:auto" data-act="dfront">Day view</button></p></div><div class="hda">'+(extra||'')+
  '<button class="ib" data-act="search" aria-label="Search people">'+ic('search',20)+'</button>'+
  '<button class="ib'+(D.loading?' spin':'')+'" data-act="refresh" aria-label="Refresh from the Sheet">'+ic('refresh',20)+'</button></div></header>'+banners()}
function banners(){
 var o='';
 if(!connected())o+='<div class="banner bad"><span>Not connected to your Google Sheet yet, so there is nothing to show.<div class="bt"><button data-act="settings">Open Settings</button></div></span></div>';
 else if(D.err)o+='<div class="banner bad"><span>'+h(D.err)+'<div class="bt"><button data-act="refresh">Try again</button></div></span></div>';
 if(D.warn)o+='<div class="banner"><span>'+h(D.warn)+'</span></div>';
 var bl=Q.filter(function(x){return x.block});
 if(bl.length)o+='<div class="banner bad"><span>'+plural(Q.length,'change')+' not saved to the Sheet. '+h(bl[0].block)+'<div class="bt"><button data-act="qretry">Try again</button><button data-act="qdiscard">Discard</button></div></span></div>';
 else if(Q.length&&!FL)o+='<div class="banner"><span>'+plural(Q.length,'change')+' waiting to go to the Sheet'+(D.offline?' (offline)':'')+'.<div class="bt"><button data-act="qretry">Send now</button></div></span></div>';
 return o}
function contactBtns(p){
 var wa=waUrl(p),ig=igUrl(p),id=h(p.id),o='';
 if(wa)o+='<a class="ab green" href="'+h(wa)+'" target="_blank" rel="noopener" data-m="whatsapp" data-id="'+id+'">'+ic('chat',16)+'WhatsApp</a>';
 if(ig)o+='<a class="ab'+(wa?' ig2':'')+'" href="'+h(ig)+'" target="_blank" rel="noopener" data-m="instagram" data-id="'+id+'" aria-label="Instagram, '+h(nameOf(p))+'">'+ic('insta',16)+'<span class="lbl2">Instagram</span></a>';
 if(!wa&&!ig)o+='<button class="ab" data-act="contact" data-id="'+id+'" aria-label="Add phone or Instagram for '+h(nameOf(p))+'">'+ic('plus',16)+'Add phone or IG</button>';
 return o}
function emptyCard(t,line,btn){return '<div class="empty"><b>'+h(t)+'</b>'+h(line)+(btn||'')+'</div>'}
function noData(){
 if(!connected())return emptyCard('Connect your Sheet','Open Settings and paste your Apps Script link and secret code.','<button class="btn" data-act="settings">Open Settings</button>');
 if(D.loading&&!D.base)return emptyCard('Loading your people','This takes a few seconds the first time.');
 if(!D.base)return emptyCard('Nothing loaded yet','Tap refresh to read your Sheet.','<button class="btn" data-act="refresh">Refresh</button>');
 return ''}

/* ---------- Today ---------- */
var CATK=['msg','hot','overdue','today','stalled','reorder','retry','new'];
function renderToday(){
 var s=todayStats(M),list=powerHour(M);
 var o=header('Today',longDate(TODAY));
 /* GSV this month, the same number and target as the Scoreboard ring (teamdata tab) */
 var g=gsvCell(s.gsv,s.gsvTarget,D.teamErr,D.teamWait&&D.loading,s.settle);
 o+='<section class="readout" aria-label="Your numbers"><div class="figs">'+
  '<div class="fig"><b>'+s.chatsToday+'</b><span>Chats today</span></div>'+
  '<div class="fig"><b>'+s.presentations+'</b><span>Presented this month</span></div>'+
  '<div class="fig'+(g.win?' win':'')+'"><b>'+h(g.big)+'</b><span>'+h(g.label)+'</span><span class="meter" aria-hidden="true"><i style="width:'+g.pct+'%"></i></span></div></div>';
 var nd=noData();
 if(nd||!list.length){o+='</section><div class="sec"><h2>Power hour</h2></div>';
  return o+(nd||emptyCard('Nothing due today. Nice.','Everyone has a next step in the future. Add new names to keep the pipeline full.'))}
 var cnt={};list.forEach(function(x){cnt[x.cat]=(cnt[x.cat]||0)+1});
 var cats=CATK.filter(function(k){return cnt[k]}).concat(Object.keys(cnt).filter(function(k){return CATK.indexOf(k)<0}));
 /* legend filter: one category (UI.phc) or all; a category that has emptied falls back to All */
 if(UI.phc&&!cnt[UI.phc]){UI.phc='';UI.showAll=false}
 var view=UI.phc?list.filter(function(x){return x.cat===UI.phc}):list,ph=phShown(view,M.cfg,UI.showAll),cap=ph.cap,shown=ph.shown;
 var leg=function(k,label,n){return '<button'+(k?' class="k-'+h(k)+'"':'')+' data-act="phc" data-v="'+h(k)+'" aria-pressed="'+(UI.phc===k)+'">'+h(label)+' <b>'+n+'</b></button>'};
 o+='<div class="mixw"><div class="mixh"><h2>Power hour</h2><span>'+(view.length>cap&&!UI.showAll?cap+' of '+view.length:view.length+(view.length===1?' person':' people'))+'</span></div>'+
  '<div class="mix" role="img" aria-label="'+h(cats.map(function(k){return cnt[k]+' '+(CAT[k]||k).toLowerCase()}).join(', '))+'">'+cats.map(function(k){return '<i class="k-'+h(k)+'" style="flex:'+cnt[k]+'"></i>'}).join('')+'</div>'+
  '<div class="legend" role="group" aria-label="Show">'+leg('','All',list.length)+cats.map(function(k){return leg(k,CAT[k]||k,cnt[k])}).join('')+'</div></div></section>';
 var last='';
 shown.forEach(function(x){if(x.cat!==last){var n=shown.filter(function(y){return y.cat===x.cat}).length;
  o+=(last?'</div>':'')+'<h3 class="cat k-'+h(x.cat)+(last?'':' first')+'">'+h(CAT[x.cat]||x.cat)+' <em>'+(n<cnt[x.cat]?n+' of '+cnt[x.cat]:n)+'</em></h3><div class="list">';last=x.cat}o+=pcard(x)});
 o+='</div>';
 if(view.length>cap)o+='<button class="more" data-act="showall">'+(UI.showAll?'Show fewer':'Show all '+view.length)+'</button>';
 return o}
function pcard(x){var p=x.p,id=h(p.id);
 return '<article class="pc"><button class="pc-main" data-act="person" data-id="'+id+'"><span class="pc-top">'+pname(p)+stChip(p.stage)+'</span><span class="why '+x.tone+'">'+h(x.why)+'</span></button>'+
  '<div class="pc-acts">'+contactBtns(p)+'<button class="ab ico" data-act="rest" data-id="'+id+'" aria-label="Contact '+h(nameOf(p))+' later">'+ic('clock',18)+'</button><button class="ab done" data-act="done" data-id="'+id+'" aria-label="Done with '+h(nameOf(p))+'">'+ic('check',16)+'Done</button></div></article>'}

/* ---------- Pipeline ---------- */
function mini(p,line,tn,chip){return '<button class="mini" data-act="person" data-id="'+h(p.id)+'"><span class="pc-top">'+pname(p)+(chip?stChip(p.stage):'')+'</span><span class="why '+(tn||'')+'">'+h(line)+'</span></button>'}
function capList(key,arr,fn){
 var all=UI.colAll[key],sh=all?arr:arr.slice(0,COLCAP),o=sh.map(fn).join('');
 if(arr.length>COLCAP)o+='<button class="linkb" data-act="colall" data-v="'+key+'">'+(all?'Show fewer':'Show all '+arr.length)+'</button>';
 return o}
/* a pipeline column: k = its key (and colour), body = its rows ('' shows the empty line), after = anything under the rows */
function col(k,title,n,sub,body,after,emptyTxt){return '<section class="col p-'+k+(UI.pcol===k?' on':'')+'" data-col="'+k+'" aria-label="'+h(title)+'"><div class="col-h"><h2><i aria-hidden="true"></i>'+h(title)+(sub?'<small>'+h(sub)+'</small>':'')+'</h2><b>'+n+'</b></div>'+
 (body?'<div class="stack">'+body+'</div>':'<div class="empty">'+h(emptyTxt||'No one here yet.')+'</div>')+(after||'')+'</section>'}
function funnel(items){if(!items.some(function(x){return x[0]===UI.pcol}))UI.pcol=items[0][0];
 return '<div class="funnel" role="group" aria-label="Column" style="--n:'+items.length+'">'+items.map(function(x){return '<button class="p-'+x[0]+'" data-act="pcol" data-v="'+x[0]+'" aria-pressed="'+(UI.pcol===x[0])+'"><b>'+x[2]+'</b><span>'+h(x[1])+'</span></button>'}).join('')+'</div>'}
/* "Jan 22"; the year only when it is far enough off to be unclear */
function backDate(iso){return fmtD(iso,iso>addM(TODAY,11)?TODAY:'')}
function openMini(p){return mini(p,nextLine(p,TODAY),tone(p,TODAY),false)}
function renderPipeline(){
 var P=pipeline(M),c=P.cust,b=P.build;
 var o=header('Pipeline',monthName(P.ym));
 if(!UI.dragged)o+='<p class="note dnd-hint">Hold a card, then drag it to another column'+(PHONE&&PHONE.matches?' or onto a column button at the top':'')+' to change the stage.</p>';
 o+='<div class="segc" role="group" aria-label="Track"><button data-act="track" data-v="cust" aria-pressed="'+(UI.track==='cust')+'">Customers <em>'+c.closed.length+'</em></button><button data-act="track" data-v="build" aria-pressed="'+(UI.track==='build')+'">Builders <em>'+b.partners.length+'</em></button></div>';
 var nd=noData();if(nd)return o+nd;
 if(UI.track==='build'){
  o+=funnel([['wp','Warming Partner',b.warming.length],['partner','Partner this month',b.partners.length]]);
  o+='<div class="cols" style="--n:2">'+
   col('wp','Warming Partner',b.warming.length,'presented the business',b.warming.length?capList('wp',b.warming,function(p){return mini(p,nextLine(p,TODAY),tone(p,TODAY))}):'')+
   col('partner','Partner this month',b.partners.length,'joined in '+MONL[+P.ym.slice(5,7)-1],b.partners.length?b.partners.map(function(x){return mini(x.p,'Joined '+fmtD(x.date,TODAY),'')}).join(''):'')+'</div>';
  if(P.incomplete)o+='<p class="note">Stage history starts Dec 17, 2026, so earlier partners this month may be missing.</p>';
  return o}
 var newBody=c.newNames.length?capList('new',c.newNames,function(p){return mini(p,'Added '+fmtD(pd(p.added),TODAY)+(pd(p.lastContact)?'':' · not contacted'),tone(p,TODAY))}):'',newAfter='';
 if(c.older.length){newAfter+='<button class="linkb" data-act="older">'+(UI.showOlder?'Hide older names':'+'+c.older.length+' older names')+'</button>';
  if(UI.showOlder)newAfter+='<div class="stack">'+capList('older',c.older,openMini)+'</div>'}
 if(c.later.length){newAfter+='<button class="linkb" data-act="later">'+(UI.showLater?'Hide coming back later':c.later.length+' coming back later')+'</button>';
  if(UI.showLater)newAfter+='<div class="stack">'+capList('later',c.later,function(p){var r=reasonLabel(p.noReason);return mini(p,'Back '+backDate(pd(p.nextDate))+(r?' · '+r:''),'')})+'</div>'}
 o+=funnel([['new','New',c.newNames.length],['talk','Talking',c.talking.length],['pres','Presented',c.presented.length],['closed','Closed',c.closed.length]]);
 o+='<div class="cols" style="--n:4">'+
  col('new','New',c.newNames.length,'added this month · '+P.newToday+' today',newBody,newAfter,'No new names added this month yet.')+
  col('talk','Talking',c.talking.length,'Relationship',c.talking.length?capList('talk',c.talking,openMini):'')+
  col('pres','Presented',c.presented.length,'Prospect and Closing',c.presented.length?capList('pres',c.presented,function(p){return mini(p,nextLine(p,TODAY),tone(p,TODAY),true)}):'')+
  col('closed','Closed this month',c.closed.length,'',c.closed.map(function(x){return mini(x.p,(x.via==='order'?'First order ':'Closed ')+fmtD(x.date,TODAY)+(x.to?' · '+x.to:''),'ok')}).join(''),
   P.incomplete?'<p class="note">Stage history starts Dec 17, 2026, so earlier closes this month may be missing.</p>':'','No closes yet this month.')+'</div>';
 return o}
/* ---------- Customers ---------- */
var CGS=[['due','Due to reorder'],['slipping','Slipping'],['lapsed','Lapsed'],['active','Active'],['vip','VIP'],['none','No order date']];
function cgNote(g,c){return {due:'Reorder date within '+c.dueWindow+' days of today, either side.',slipping:'Reorder date passed '+(c.dueWindow+1)+' to '+c.lapsedDays+' days ago.',
 lapsed:'Reorder date passed more than '+c.lapsedDays+' days ago.',active:'Still stocked: reorder date more than '+c.dueWindow+' days ahead.',
 vip:c.vipOrders+' or more orders, or '+fmtRp(c.vipAmount)+' or more, in the last 365 days. Highest spend first.',none:'Customers with no order logged at all. Log their last order so reorders show up.'}[g]}
function renderCustomers(){
 var L=customers(M),G=customerGroups(L),c=M.cfg;
 var o=header('Customers',plural(L.length,'customer'),'<button class="pillb" data-act="order">'+ic('plus',18)+'Order</button>');
 var nd=noData();if(nd)return o+nd;
 o+='<div class="chips scroll" role="group" aria-label="Group" style="margin-top:14px">'+CGS.map(function(g){return '<button class="tc'+(g[0]==='vip'?' vipc':'')+'" data-act="cg" data-v="'+g[0]+'" aria-pressed="'+(UI.cg===g[0])+'">'+g[1]+' <em>'+G[g[0]].length+'</em></button>'}).join('')+'</div>';
 o+='<p class="note">'+h(cgNote(UI.cg,c))+'</p>';
 var arr=G[UI.cg]||[];
 if(!arr.length)return o+'<div style="margin-top:14px">'+emptyCard('No one here right now.',UI.cg==='due'?'No reorders due this week.':'')+'</div>';
 return o+'<div class="clist">'+capList('c-'+UI.cg,arr,crow)+'</div>'}
function dueTxt(x){var W=M.cfg.dueWindow;if(!x.due)return ['No order date',''];
 if(x.rel>0)return ['Reorder '+fmtD(x.due,TODAY)+' (in '+plural(x.rel,'day')+')',x.rel<=W?'warn':'ok'];
 if(x.rel===0)return ['Reorder due today','warn'];
 return ['Reorder was due '+fmtD(x.due,TODAY)+' ('+plural(-x.rel,'day')+' late)',-x.rel<=W?'warn':'crit']}
function crow(x){var p=x.p,d=dueTxt(x);
 return '<div class="crow"><button class="pc-main" data-act="person" data-id="'+h(p.id)+'"><span class="pc-top">'+pname(p)+(x.vip?'<span class="chip vip">VIP</span>':'')+stChip(p.stage)+'</span>'+
  '<span class="meta">'+(x.last?'Last order '+fmtD(x.last,TODAY)+' · '+plural(x.count,'order')+(x.total?' · '+fmtRp(x.total):''):'No orders logged')+'</span>'+
  '<span class="due why '+d[1]+'">'+h(d[0])+'</span></button><button class="ab" data-act="order" data-id="'+h(p.id)+'" aria-label="Log order for '+h(nameOf(p))+'">'+ic('plus',16)+'<span class="lbl2">Log order</span></button></div>'}

/* ---------- Scoreboard ---------- */
function metric(label,n,goal,extra){
 var pc=goal>0?Math.min(100,Math.round(n/goal*100)):0;
 return '<div class="goal'+(goal>0&&n>=goal?' done':'')+'"><div class="goal-h"><span>'+h(label)+(extra?' · '+h(extra):'')+'</span><b>'+n+(goal>0?'<small> / '+goal+'</small>':'')+'</b></div>'+(goal>0?'<div class="bar" role="img" aria-label="'+pc+'% of goal"><i class="'+(n>=goal?'ok':'')+'" style="width:'+pc+'%"></i></div>':'')+'</div>'}
function step(a,ka,b,kb){return '<span class="stp"><i class="p-'+ka+'"></i>'+a+ic('arrow',14)+'<i class="p-'+kb+'"></i>'+b+'</span>'}
function renderScore(){
 var cur=TODAY.slice(0,7);if(!UI.ym||UI.ym>cur)UI.ym=cur;
 var s=scoreboard(M,UI.ym),C=2*Math.PI*60,has=s.gsv!=null,tg=s.gsvTarget,f=has&&tg>0?Math.min(1,Math.max(0,s.gsv/tg)):0;
 var o=header('Scoreboard','','<button class="ib" data-act="settings" aria-label="Settings">'+ic('gear',20)+'</button>');
 o+='<div class="mnav"><button class="ib" data-act="ym" data-v="-1" aria-label="Previous month">'+ic('left',18)+'</button><b aria-live="polite">'+monthName(UI.ym)+'</b><button class="ib" data-act="ym" data-v="1" aria-label="Next month"'+(UI.ym>=cur?' disabled':'')+'>'+ic('right',18)+'</button></div>';
 var nd=noData();if(nd)return o+nd;
 /* current month: days to the settle-by day (Settings) and to the month's last day, plus a tick on the ring at the settle day */
 var si=UI.ym===cur?settleInfo(TODAY,M.cfg.settleDay):null,left=si?settleLine(si):'',tick='',tickLab='';
 if(si){var a=2*Math.PI*si.settleDay/si.daysInMonth,ca=Math.cos(a),sa=Math.sin(a);tickLab='Settle by '+fmtD(si.settleDate);
  tick='<g class="tick"><title>'+h(tickLab)+'</title><line x1="'+(70+52*ca).toFixed(2)+'" y1="'+(70+52*sa).toFixed(2)+'" x2="'+(70+68*ca).toFixed(2)+'" y2="'+(70+68*sa).toFixed(2)+'"/></g>'}
 var need=has?Math.max(0,tg-s.gsv):0,hit=has&&tg>0&&s.gsv>=tg,big=has?fmtN(s.gsv):'0',bc=big.length>6?' xl':big.length>4?' lg':'';
 /* GSV comes from HQ's team volume update (teamdata tab); say plainly when it is missing, unreadable or still loading */
 var src=s.gsvAsOf?'As of '+fmtD(s.gsvAsOf,TODAY)+' · from your team volume update':'From your team volume update',head,sub;
 if(has){var over=Math.round(s.gsv)-Math.round(tg);head=hit?(over>0?'Target hit: '+fmtN(over)+' over '+fmtN(tg)+' GSV':'Target hit: '+fmtN(tg)+' GSV'):UI.ym<cur?'Ended '+fmtN(need)+' short of '+fmtN(tg)+' GSV':fmtN(need)+' more to hit '+fmtN(tg)+' GSV';
  sub=src+'.'+(D.teamErr?' Could not read team volume just now, so this is the last copy on this device.':'')+(left&&UI.ym===cur?' '+left:'')}
 else if(D.teamErr){head='Could not read team volume.';sub='Apps Script did not send the teamdata tab ('+D.teamErr.slice(0,80)+'). Press refresh to try again.'}
 else if(D.teamWait&&D.loading){head='Reading team volume…';sub=''}
 else{head='No GSV yet for this month.';sub='It comes from your team volume update in HQ.'+(left&&UI.ym===cur?' '+left:'')}
 o+='<div class="sgrid"><section class="panel ringcard'+(hit?' hit':'')+'"><div class="ring" role="img" aria-label="'+(has?h(big)+' of '+h(fmtN(tg))+' GSV':'No GSV for this month')+(tickLab?'. '+h(tickLab):'')+'"><svg viewBox="0 0 140 140" aria-hidden="true"><circle class="bgc" cx="70" cy="70" r="60" fill="none" stroke-width="12"/><circle class="fgc" cx="70" cy="70" r="60" fill="none" stroke-width="12" stroke-linecap="round" stroke-dasharray="'+C.toFixed(2)+'" stroke-dashoffset="'+(C*(1-f)).toFixed(2)+'"'+(f>0?'':' style="opacity:0"')+'/>'+tick+'</svg>'+
  '<div class="lab" aria-hidden="true"><b class="'+bc.trim()+'">'+(has?h(big):'–')+'</b><span>of '+h(fmtN(tg))+' GSV</span></div></div><div><h2>'+h(head)+'</h2>'+(sub?'<p>'+h(sub)+'</p>':'')+'</div></section>'+
  '<section class="panel goals" aria-label="Goals">'+metric('Closes',s.closeCount,s.closeTarget)+metric('Chats logged',s.chats,s.chatsGoal)+metric('Presentations',s.presentations,s.presentationsGoal)+metric('New names',s.newNames,s.newNamesGoal)+metric('Builders',s.builders,s.builderTarget)+'</section>'+
  '<section class="panel figrow" aria-label="Orders"><div class="fig"><b>'+s.orders+'</b><span>Orders</span></div><div class="fig"><b>'+h(fmtRp(s.revenue))+'</b><span>Revenue</span></div><div class="fig"><b>'+Math.round(s.gv)+'</b><span>GV</span></div></section></div>';
 o+='<div class="split"><div><div class="sec"><h2>Stage moves</h2></div><div class="panel conv"><div>'+step('New','new','Talking','talk')+'<b>'+s.conv.newTalk+'</b></div><div>'+step('Talking','talk','Presented','pres')+'<b>'+s.conv.talkPres+'</b></div><div>'+step('Presented','pres','Closed','closed')+'<b>'+s.conv.presClosed+'</b></div><div><span class="stp"><i style="--c:var(--slate)"></i>Said no</span><b>'+s.conv.saidNo+'</b></div></div></div>';
 o+='<div><div class="sec"><h2>Closes by source</h2><span>Tap a name to set where they came from</span></div><div class="panel">'+(s.bySource.length?s.bySource.map(function(g){
  return '<div class="srcg"><h3>'+h(g.source)+' <em>'+g.list.length+'</em></h3><div class="chips">'+g.list.map(function(x){return '<button class="tc" data-act="source" data-id="'+h(x.id)+'" translate="no">'+h(nameOf(x.p))+'</button>'}).join('')+'</div></div>'}).join(''):'<div class="empty">No closes in this month.</div>')+'</div></div></div>';
 o+='<p class="note">Closes are people who became a customer or partner, or placed their first order.</p>';
 if(s.incomplete)o+='<p class="note">Stage history starts Dec 17, 2026, so presentations, builders, stage moves and closes before that date are missing.</p>';
 return o}

/* ---------- sheets ---------- */
var SH=null;
function openSheet(kind,st){
 closeSheet();
 var bg=document.createElement('div');bg.className='sheet-bg';bg.innerHTML='<div class="sheet" role="dialog" aria-modal="true" aria-labelledby="shT"></div>';
 bg.addEventListener('click',function(e){if(e.target===bg)closeSheet()});
 document.body.appendChild(bg);document.body.style.overflow='hidden';
 SH={kind:kind,st:st||{},el:bg};drawSheet();
 var f=bg.querySelector('[autofocus]')||bg.querySelector('h2');if(f){if(f.tagName==='H2')f.tabIndex=-1;try{f.focus({preventScroll:true})}catch(e){}}}
function drawSheet(){
 if(!SH)return;var html=SHEETS[SH.kind](SH.st);if(html==null){closeSheet();return}
 var box=SH.el.firstChild,top=box.scrollTop;
 box.innerHTML='<div class="grab" aria-hidden="true"></div><button class="ib x" data-act="close" aria-label="Close">'+ic('x',18)+'</button>'+html;box.scrollTop=top}
function closeSheet(){if(SH&&SH.el)SH.el.remove();SH=null;document.body.style.overflow=''}
var FLDN=0;
/* a labelled field: the label names the group, and the first input or textarea inside gets it as its name for VoiceOver */
function fld(label,body){var id='fl'+(++FLDN);
 body=String(body).replace(/<(input|textarea)(?![^>]*aria-label)/,'<$1 aria-labelledby="'+id+'"').replace(/ data-k="(\w+)"/g,' name="$1" data-k="$1"');
 return '<div class="fld" role="group" aria-labelledby="'+id+'"><div class="lbl" id="'+id+'">'+h(label)+'</div>'+body+'</div>'}
function chipBtn(f,v,label,on,cls){return '<button class="tc '+(cls||'')+'" data-act="ds" data-f="'+f+'" data-v="'+h(v)+'" aria-pressed="'+!!on+'">'+h(label)+'</button>'}

var SHEETS={};
SHEETS.done=function(st){
 var p=person(st.id);if(!p)return null;var ups=UP[p.stage]||[];
 var o='<h2 id="shT">Done with '+h(nameOf(p))+'</h2><p class="lead">'+h(p.stage||'No stage')+' · '+h(nextLine(p,TODAY))+'</p>';
 o+=fld('What happened','<div class="chips">'+OUTC.map(function(r){return chipBtn('result',r,r,st.result===r,r==='Not now'?'danger':'')}).join('')+'</div>');
 if((st.result==='Said yes'||st.result==='Presented')&&ups.length)o+=fld('Move them up?','<div class="chips">'+chipBtn('move','','Stay in '+p.stage,!st.move)+ups.map(function(u){return chipBtn('move',u,'Move to '+u,st.move===u)}).join('')+'</div>');
 if(st.result==='Not now'){
  o+=fld('Why not now? (optional)',reasonChips(st))+fld('Contact again in','<div class="chips">'+[1,2,3].map(function(n){return chipBtn('months',String(n),plural(n,'month'),st.months===String(n))}).join('')+'</div>'+restNote(addM(TODAY,+st.months)))}
 o+=fld('Note (optional)','<textarea class="inp" data-k="note" rows="2" placeholder="What did they say?">'+h(st.note||'')+'</textarea>');
 if(st.result===WAIT_CHOICE)o+='<p class="note">They\'ll come back to Today in 2 days, or sooner if you change it.</p>';
 else if(st.result!=='Not now'){
  var dflt=defaultNext(p);
  o+=fld('Next step','<input class="inp" data-k="next" value="'+h(st.next||'')+'" placeholder="e.g. Send the TRME video…" autocomplete="off">');
  o+=fld('When','<div class="chips">'+WHEN.map(function(w){var d=addD(TODAY,w[0]);return chipBtn('nd',d,w[1],st.nd===d)}).join('')+'</div><input class="inp" type="date" data-k="nd" value="'+h(st.nd||'')+'" aria-label="Pick a date" style="margin-top:10px">'+
   '<p class="note">'+(st.nd?'Next contact '+h(longDate(st.nd))+'.':'No date picked: next contact '+h(fmtD(dflt,TODAY))+'.')+'</p>')}
 if(st.result==='Ordered')o+='<p class="note">After saving, the order form opens.</p>';
 return o+'<button class="btn" data-act="doneSave">'+(st.result==='Ordered'?'Save and log the order':'Save')+'</button>'};
function reasonChips(st){return '<div class="chips">'+REASONS.map(function(r){return chipBtn('reason',r,reasonLabel(r),st.reason===r)}).join('')+'</div>'}
function restNote(d){return '<p class="note">Hidden from Today until '+(d?h(backDate(d)):'then')+'. Comes back under Try again.</p>'}
/* contact again later: queue the ops from logic.js, with one toast for the pair */
function restPerson(p,months,reason){enqueueChain(restOps(p,months,reason,TODAY),nameOf(p)+' comes back '+backDate(addM(TODAY,months)))}
SHEETS.rest=function(st){
 var p=person(st.id);if(!p)return null;var nd=pd(p.nextDate);
 var o='<h2 id="shT">Contact '+h(nameOf(p))+' later</h2><p class="lead">'+stChip(p.stage)+(p.stage==='Not Now'&&nd>TODAY?' Now back '+h(backDate(nd)):'')+'</p>';
 o+=fld('Why? (optional)',reasonChips(st));
 o+='<div class="rest">'+[1,2,3].map(function(n){return '<button class="btn" data-act="restGo" data-v="'+n+'"><span>In '+plural(n,'month')+'</span><span>'+h(backDate(addM(TODAY,n)))+'</span></button>'}).join('')+'</div>';
 return o+restNote('')};
function defaultNext(p){var nd=pd(p.nextDate);return nd&&nd>TODAY?nd:addD(TODAY,CAD[p.stage]||14)}

SHEETS.person=function(st){
 var p=person(st.id);if(!p)return null;
 var ups=UP[p.stage]||[],full=String(p.name||'').trim(),O=M.orders[String(p.id)]||[];
 var o='<h2 id="shT">'+h(nameOf(p))+'</h2><p class="lead">'+(full&&full!==nameOf(p)?h(full)+' · ':'')+stChip(p.stage)+(String(p.hot)==='1'?' <span class="chip vip">Hot</span>':'')+'</p>';
 o+='<div class="pc-acts" style="margin-top:14px">'+contactBtns(p)+'<button class="ab done" data-act="done" data-id="'+h(p.id)+'">'+ic('check',16)+'Done</button></div>';
 o+=fld('Next step','<input class="inp" data-k="next" value="'+h(st.next)+'" placeholder="What is the next step?" autocomplete="off">')+
  '<div class="row2" style="margin-top:10px"><input class="inp" type="date" data-k="nd" value="'+h(st.nd)+'" aria-label="Next date"><button class="btn alt" style="margin:0;min-height:48px" data-act="pnext">Save next step</button></div>'+
  '<p class="note why '+tone(p,TODAY)+'">'+h(nextLine(p,TODAY))+'</p>';
 o+='<div class="fld"><button class="tog" data-act="pflag" data-f="hot" aria-pressed="'+(String(p.hot)==='1')+'"><span>Hot</span><i></i></button><button class="tog" data-act="pflag" data-f="waiting" aria-pressed="'+(String(p.waiting)==='1')+'"><span>Waiting on them (hide from Today until the next date)</span><i></i></button></div>';
 var mv=ups.map(function(u){return '<button class="btn" data-act="pmove" data-v="'+h(u)+'">Move to '+h(u)+'</button>'}).join('');
 mv+='<button class="btn alt long" data-act="rest" data-id="'+h(p.id)+'">'+ic('clock',18)+'Contact again later</button>';
 o+=fld('Stage','<div class="btns">'+mv+'</div>');
 o+='<div class="btns"><button class="btn alt" data-act="order" data-id="'+h(p.id)+'">'+ic('plus',16)+'Log an order</button></div>';
 var srcs=M.cfg.sourceList.slice();if(p.source&&srcs.indexOf(p.source)<0)srcs.push(p.source);
 o+=fld('Source','<div class="chips">'+srcs.map(function(s){return '<button class="tc" data-act="psrc" data-v="'+h(s)+'" aria-pressed="'+(p.source===s)+'">'+h(s)+'</button>'}).join('')+'</div>');
 var F=[['Phone',p.phone],['Instagram',igN(p.ig)?'@'+igN(p.ig):''],['Market',p.market],['Tags',p.tags],['Sponsor',p.sponsor],['Last contact',fmtD(pd(p.lastContact),TODAY)],
  ['Last order',fmtD(pd(p.lastOrder),TODAY)],['Added',fmtD(pd(p.added),TODAY)],['TRME start',fmtD(pd(p.trmeStart),TODAY)],['Birthday',p.birthday],['Email',p.email],['Exposures',p.exposures],
  ['Not now reason',reasonLabel(p.noReason)],['Source',p.source],['Verify',p.verify],['Notes',p.notes]].filter(function(x){return String(x[1]||'').trim()});
 o+=fld('Details',F.length?'<dl class="kv">'+F.map(function(x){return '<dt>'+h(x[0])+'</dt><dd>'+h(x[1])+'</dd>'}).join('')+'</dl>':'<p class="note">No details yet.</p>');
 var T=M.touch.filter(function(t){return t.pid===String(p.id)}).sort(function(a,b){return a.date<b.date?1:a.date>b.date?-1:b.i-a.i}).slice(0,5);
 o+=fld('Last contacts',T.length?T.map(function(t){return '<div class="tl"><small>'+h(fmtD(t.date,TODAY)||'No date')+'</small> · '+h([t.type,t.result,t.method].filter(Boolean).join(', ')||'Contact')+(t.note?'<br>'+h(t.note):'')+'</div>'}).join(''):'<p class="note">No contacts logged yet.</p>');
 o+=fld('Orders',O.length?O.slice(0,12).map(function(x){return '<div class="tl"><small>'+h(fmtD(x.date,TODAY)||'No date')+'</small> · '+h(x.product||(x.src==='seed'?'Order (from last order date)':'Order'))+(Number(x.qty)>1?' x'+h(x.qty):'')+(x.amount?' · '+h(fmtRp(x.amount)):'')+'</div>'}).join('')+(O.length>12?'<p class="note">'+(O.length-12)+' older orders not shown.</p>':''):'<p class="note">No orders logged.</p>');
 return o};

/* drag and drop onto Presented or Closed: which stage */
SHEETS.dmove=function(st){
 var p=person(st.id);if(!p)return null;
 var o='<h2 id="shT">Move '+h(nameOf(p))+' to '+h(DROP_NAME[st.col]||st.col)+'</h2><p class="lead">Now in '+h(p.stage||'no stage')+'. Pick the stage.</p>';
 o+='<div class="btns" style="margin-top:18px">'+st.opts.map(function(s){return '<button class="btn" data-act="dpick" data-v="'+h(s)+'">'+h(s)+'</button>'}).join('')+'</div>';
 if(st.col==='pres'&&st.opts.indexOf('Warming Partner')>-1)o+='<p class="note">Warming Partner shows under Builders.</p>';
 return o+'<button class="btn alt" data-act="close">Cancel</button>'};

SHEETS.contact=function(st){
 var p=person(st.id);if(!p)return null;
 return '<h2 id="shT">Add phone or IG</h2><p class="lead">'+h(nameOf(p))+'</p>'+
  fld('Phone','<input class="inp" type="tel" inputmode="tel" data-k="phone" value="'+h(st.phone)+'" placeholder="0812 3456 7890" autocomplete="off" autofocus>')+
  fld('Instagram username','<input class="inp" data-k="ig" value="'+h(st.ig)+'" placeholder="username" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false">')+
  (st.msg?'<p class="msg bad" role="alert">'+h(st.msg)+'</p>':'<p class="note">Fill in one or both. The WhatsApp or Instagram button shows once it is saved.</p>')+
  '<button class="btn" data-act="cSave"'+(st.busy?' disabled':'')+'>'+(st.busy?'Saving…':'Save')+'</button>'};

SHEETS.order=function(st){
 var p=st.id?person(st.id):null,o='<h2 id="shT">Log an order</h2>';
 if(!p){o+=fld('Who ordered','<input class="inp" data-k="q" value="'+h(st.q||'')+'" placeholder="Search name, phone or Instagram…" autocomplete="off" autofocus><div id="ores" style="margin-top:6px">'+pickRes(st.q)+'</div>');return o}
 var closed=['Customer','TRME Active','Partner','Warming Partner'].indexOf(p.stage)>-1;
 if(st.mark==null)st.mark=!closed;
 o+=fld('Who ordered','<div class="picked"><span>'+h(nameOf(p))+' '+stChip(p.stage)+'</span>'+(st.global?'<button class="linkb" data-act="ochange">Change</button>':'')+'</div>');
 o+='<div class="row2">'+fld('Date','<input class="inp" type="date" data-k="date" value="'+h(st.date)+'">')+fld('Quantity','<input class="inp" data-k="qty" inputmode="numeric" autocomplete="off" value="'+h(st.qty)+'">')+'</div>';
 var prods=pastProducts();
 o+=fld('Product','<input class="inp" data-k="product" list="prodlist" value="'+h(st.product||'')+'" placeholder="e.g. ageLOC TRME kit" autocomplete="off"><datalist id="prodlist">'+prods.map(function(x){return '<option value="'+h(x)+'">'}).join('')+'</datalist>'+
  (prods.length?'<div class="chips" style="margin-top:8px">'+prods.slice(0,5).map(function(x){return chipBtn('product',x,x,st.product===x)}).join('')+'</div>':''));
 o+=fld('Amount (optional)','<input class="inp" data-k="amount" inputmode="numeric" autocomplete="off" value="'+h(st.amount||'')+'" placeholder="Rp 0"><p class="note" id="amtv">'+(num(st.amount)?h(fmtRp(num(st.amount))):'Leave empty if you do not know.')+'</p>');
 o+=fld('Note (optional)','<textarea class="inp" data-k="note" rows="2">'+h(st.note||'')+'</textarea>');
 if(!closed)o+='<div class="fld"><button class="tog" data-act="otog" aria-pressed="'+!!st.mark+'"><span>Also mark as Customer</span><i></i></button></div>';
 return o+'<button class="btn" data-act="oSave">Save order</button>'};
function pickRes(q){var L=search(M?M.people:[],q,20);if(!String(q||'').trim())return '<p class="note">Type a name to find who ordered.</p>';if(!L.length)return '<p class="note">No one matches. Check the spelling.</p>';
 return L.map(function(p){return '<button class="res" data-act="opick" data-id="'+h(p.id)+'"><b>'+h(nameOf(p))+'</b><small>'+h([p.stage,p.phone,igN(p.ig)?'@'+igN(p.ig):''].filter(Boolean).join(' · '))+'</small></button>'}).join('')}
function pastProducts(){var c={};Object.keys(M.orders).forEach(function(k){M.orders[k].forEach(function(o){var s=o.product.trim();if(s)c[s]=(c[s]||0)+1})});return Object.keys(c).sort(function(a,b){return c[b]-c[a]||a.localeCompare(b)}).slice(0,30)}

SHEETS.search=function(st){return '<h2 id="shT">Find a person</h2>'+fld('Name, nickname, phone or Instagram','<input class="inp" data-k="q" value="'+h(st.q||'')+'" placeholder="Start typing…" autocomplete="off" autofocus>')+'<div id="sres" style="margin-top:8px">'+searchRes(st.q)+'</div>'};
function searchRes(q){if(!String(q||'').trim())return '';var L=search(M?M.people:[],q,40);if(!L.length)return '<p class="note">No one matches.</p>';
 return L.map(function(p){return '<button class="res" data-act="person" data-id="'+h(p.id)+'"><b>'+h(nameOf(p))+'</b><small>'+h([p.stage,p.phone,igN(p.ig)?'@'+igN(p.ig):''].filter(Boolean).join(' · '))+'</small></button>'}).join('')}

SHEETS.source=function(st){var p=person(st.id);if(!p)return null;var srcs=M.cfg.sourceList;
 return '<h2 id="shT">Where did '+h(nameOf(p))+' come from?</h2><p class="lead">Now: '+h(p.source||'Not set')+'</p><div class="chips" style="margin-top:16px">'+srcs.map(function(s){return '<button class="tc" data-act="ssrc" data-v="'+h(s)+'" aria-pressed="'+(p.source===s)+'">'+h(s)+'</button>'}).join('')+'</div>'+
  (p.source?'<button class="btn alt" data-act="ssrc" data-v="">Clear source</button>':'')};

var CFGF=[['gsvTarget','GSV target'],['settleDay','Settle points by (day of month)'],['closeTarget','Closes target'],['builderTarget','Builders target'],['chatsGoal','Chats goal'],['presentationsGoal','Presentations goal'],['newNamesGoal','New names goal'],['powerHour','Power hour size'],
 ['vipOrders','VIP: orders in a year'],['vipAmount','VIP: spend in a year (Rp)'],['dueWindow','Reorder window (days)'],['lapsedDays','Lapsed after (days)']];
SHEETS.settings=function(st){
 var o='<h2 id="shT">Settings</h2>';
 o+='<h3 style="margin-top:16px">Targets and goals</h3><div class="row2">'+CFGF.map(function(f){return fld(f[1],'<input class="inp" data-k="c_'+f[0]+'" inputmode="numeric" autocomplete="off" value="'+h(st['c_'+f[0]])+'">')}).join('')+'</div>';
 o+=fld('Sources (comma between them)','<textarea class="inp" data-k="sources" rows="2">'+h(st.sources)+'</textarea>');
 o+='<button class="btn" data-act="cfgSave"'+(st.busy==='cfg'?' disabled':'')+'>'+(st.busy==='cfg'?'Saving…':'Save targets')+'</button>'+(st.cfgMsg?'<p class="msg '+st.cfgOk+'">'+h(st.cfgMsg)+'</p>':'');
 o+='<div class="divider"></div><h3 style="margin-top:14px">Connection</h3><p class="note" style="margin-left:0">The same Apps Script link and secret code as HQ and Library.</p>';
 o+=fld('Apps Script link (ends in /exec)','<input class="inp" type="url" data-k="url" value="'+h(st.url)+'" placeholder="https://script.google.com/macros/s/.../exec" autocomplete="off" autocapitalize="off" spellcheck="false">');
 o+=fld('Secret code','<input class="inp" type="password" data-k="token" value="'+h(st.token)+'" autocomplete="off" autocapitalize="off" spellcheck="false">');
 o+='<div class="btns"><button class="btn alt" data-act="ctest"'+(st.busy==='test'?' disabled':'')+'>'+(st.busy==='test'?'Testing…':'Test')+'</button><button class="btn" data-act="csave">Save connection</button></div>'+(st.conMsg?'<p class="msg '+st.conOk+'">'+h(st.conMsg)+'</p>':'');
 o+='<div class="divider"></div><h3 style="margin-top:14px">Setup</h3><ol class="setup"><li>In your Apps Script project, paste the new CRM script over the whole crm file and save.</li><li>Deploy > Manage deployments > Edit > Version: New version > Deploy.</li><li>Press Check Apps Script below. It should say Up to date.</li></ol>';
 o+='<button class="btn alt" data-act="ping"'+(st.busy==='ping'?' disabled':'')+'>'+(st.busy==='ping'?'Checking…':'Check Apps Script')+'</button>'+(st.pingMsg?'<p class="msg '+st.pingOk+'">'+h(st.pingMsg)+'</p>':'');
 if(Q.length)o+='<div class="divider"></div><h3 style="margin-top:14px">Waiting changes</h3><p class="note" style="margin-left:0">'+plural(Q.length,'change')+' on this device not in the Sheet yet'+(Q.some(function(x){return x.block})?': '+h(Q.filter(function(x){return x.block})[0].block):'.')+'</p><div class="btns"><button class="btn alt" data-act="qretry">Try again</button><button class="btn danger" data-act="qdiscard">Discard them</button></div>';
 return o+'<p class="ver" translate="no">CRM v3</p>'+(st.diag?'<p class="diag" translate="no">'+h(st.diag)+'</p>':'')};
function syncSt(){if(!SH)return;var p=person(SH.st.id);if(p){SH.st.next=String(p.nextAction||'');SH.st.nd=pd(p.nextDate)}}
/* one muted line at the bottom of Settings, to check a real phone from a screenshot: the web view's height against the
   screen's, the home indicator inset (env(safe-area-inset-bottom) read off a hidden probe), and home-screen app or browser */
function screenDiag(){
 var n=0;try{var pr=document.createElement('div');pr.style.cssText='position:fixed;left:0;bottom:0;width:0;height:0;visibility:hidden;pointer-events:none;padding-bottom:env(safe-area-inset-bottom,0px)';
  document.body.appendChild(pr);n=Math.round(parseFloat(getComputedStyle(pr).paddingBottom)||0);pr.remove()}catch(e){console.warn('inset probe',e)}
 var sa=false;try{sa=matchMedia('(display-mode: standalone)').matches||navigator.standalone===true}catch(e){}
 return 'Screen: '+window.innerHeight+' of '+(screen&&screen.height||'?')+' · bottom inset '+n+' · '+(sa?'standalone':'browser')}
function settingsState(){var c=M.cfg,st={url:CFG.url,token:CFG.token,sources:c.sourceList.join(', '),diag:screenDiag()};CFGF.forEach(function(f){st['c_'+f[0]]=String(c[f[0]])});return st}

/* ---------- actions ---------- */
function send(b,label){enqueue(b,label);render()}
/* a WhatsApp or Instagram tap counts as a chat with that person, once a day (Done adds its own line later).
   Runs inside the tap itself: on iPhone the app is suspended the moment WhatsApp opens, so a timer might never run.
   The change is saved on this device at once; the screen redraws just after (later=true), so the link still opens. */
var TAPPED={};
function countTap(id,how){
 if(!M||TAPPED[TODAY+'|'+id])return;
 var b=tapOp(M,id,how,TODAY);if(!b)return;
 TAPPED[TODAY+'|'+id]=1;enqueue(b,'Counted as a chat',true)}
/* ---------- drag and drop on the Pipeline ----------
   Touch: hold a card about 350ms to pick it up (moving more than 8px before that scrolls the page as usual), drag it onto
   another column, or on iPhone onto a column button at the top, and let go. Mouse or trackpad: press and drag.
   A drop on the card's own column, or outside any column, changes nothing. The move is saved like the person sheet's
   Move buttons (queued, shown at once, put back with the reason if Apps Script refuses), with free:true (needs crm:4). */
var DRAG=null,DRAG_END=0,HOLD_MS=350,SLOP=8;
var DRAG_OLD='Drag and drop needs the new CRM script. Paste it in Apps Script and make a new deployment (see Settings > Setup), then try again.';
function dragSrc(t){return t&&t.closest?t.closest('.col[data-col] .mini[data-id]'):null}
function dragStart(src,x,y,mouse){
 if(DRAG||SH||UI.tab!=='pipeline')return;
 var c=src.closest('.col[data-col]');if(!c)return;
 DRAG={src:src,id:pid(src),from:c.getAttribute('data-col'),x0:x,y0:y,x:x,y:y,on:false,mouse:!!mouse,t:null,k:'',dirty:false,raf:0,g:null};
 /* a finger lifts the card after a hold; a mouse or trackpad lifts it once it moves (see dragMove), so a slow click is still a click */
 if(!mouse)DRAG.timer=setTimeout(dragLift,HOLD_MS)}
function dragLift(){
 var d=DRAG;if(!d||d.on)return;clearTimeout(d.timer);
 if(!d.src.isConnected){dragStop();return}
 var r=d.src.getBoundingClientRect(),g=d.src.cloneNode(true);
 d.on=true;d.dx=d.x0-r.left;d.dy=d.y0-r.top;
 g.removeAttribute('data-act');g.removeAttribute('data-id');g.className='mini drag-ghost';g.setAttribute('aria-hidden','true');g.style.width=r.width+'px';
 document.body.appendChild(g);d.g=g;
 d.src.classList.add('drag-src');document.documentElement.classList.add('dragging');
 try{if(navigator.vibrate)navigator.vibrate(10)}catch(e){}
 /* start the Apps Script version check now (it only asks when the version is not known), so the drop is quick */
 dragReady(d.id).catch(function(){});
 dragPos();dragHit();d.raf=requestAnimationFrame(dragScroll)}
function dragPos(){var d=DRAG;d.g.style.transform='translate3d('+Math.round(d.x-d.dx)+'px,'+Math.round(d.y-d.dy)+'px,0) scale(1.03)'}
/* the column (or iPhone column button) under the finger; the card's own column is not a target */
function dragHit(){
 var d=DRAG,el=document.elementFromPoint(d.x,d.y),t=null,k='';
 if(el){var f=el.closest('.funnel button[data-v]');if(f){t=f;k=f.getAttribute('data-v')}else{var c=el.closest('.col[data-col]');if(c){t=c;k=c.getAttribute('data-col')}}}
 if(k===d.from){t=null;k=''}
 if(t!==d.t){if(d.t)d.t.classList.remove('drop-on');if(t)t.classList.add('drop-on');d.t=t}
 d.k=k}
/* true while a card is held (the caller then stops the page from scrolling) */
function dragMove(x,y){
 var d=DRAG;if(!d)return false;d.x=x;d.y=y;
 if(!d.on){
  if(Math.abs(x-d.x0)<=SLOP&&Math.abs(y-d.y0)<=SLOP)return false;
  if(!d.mouse){dragStop();return false} /* a finger that moves first is scrolling */
  dragLift();if(!DRAG||!DRAG.on)return false}
 dragPos();dragHit();return true}
/* near the top or bottom edge the page scrolls by itself (on iPhone #main scrolls, on iPad the window) */
function dragScroll(){
 var d=DRAG;if(!d||!d.on)return;
 var H=window.innerHeight,zt=80,zb=PHONE&&PHONE.matches?130:80,v=0;
 if(d.y<zt)v=-Math.ceil((zt-Math.max(0,d.y))/zt*14);else if(d.y>H-zb)v=Math.ceil((Math.min(H,d.y)-(H-zb))/zb*14);
 if(v){var el=scroller();if(el)el.scrollTop+=v;else window.scrollBy(0,v);dragHit()}
 d.raf=requestAnimationFrame(dragScroll)}
/* tidy up; returns the drag if a card was held */
function dragStop(){
 var d=DRAG;if(!d)return null;DRAG=null;clearTimeout(d.timer);cancelAnimationFrame(d.raf);
 if(d.g)d.g.remove();if(d.t)d.t.classList.remove('drop-on');d.src.classList.remove('drag-src');document.documentElement.classList.remove('dragging');
 if(d.on)DRAG_END=Date.now();
 /* a redraw that waited: now after a drag, a moment later after a tap (so the tap still reaches its card) */
 if(d.dirty){if(d.on)render();else setTimeout(render,400)}
 return d.on?d:null}
function dragEnd(){var d=dragStop();if(d&&d.k){try{dropOn(d.id,d.k)}catch(err){console.error(err);toast('Not moved: '+String(err&&err.message||err).slice(0,120))}}}
function dropOn(id,k){
 var p=person(id);if(!p){toast('That person is not in your list any more. Refresh to update.');return}
 var st=String(p.stage||''),opts=dropTargets(k,st);
 if(!opts.length){toast(nameOf(p)+' is already in '+(st||'no stage')+'.');return}
 var slow=setTimeout(function(){toast('Checking your Apps Script…')},500);
 dragReady(id).then(function(ok){
  clearTimeout(slow);
  if(!ok){toast(DRAG_OLD);return}
  var q=person(id);if(!q){toast('That person is not in your list any more. Refresh to update.');return}
  if(String(q.stage||'')!==st){toast(nameOf(q)+' is in '+(q.stage||'no stage')+' now. Try again.');return}
  if(dropAsks(k))openSheet('dmove',{id:id,col:k,from:st,opts:opts});else moveFree(q,opts[0])},
  function(e){clearTimeout(slow);toast('Not moved. Could not check your Apps Script: '+why(e))})}
function moveFree(p,to){
 if(!freeOk(p.stage,to)){toast(nameOf(p)+' cannot be moved to '+to+' here.');return}
 UI.dragged=true;saveUI(); /* one drag done: the Pipeline hint goes */
 send({action:'move',personId:String(p.id),from:String(p.stage||''),toStage:to,free:true},nameOf(p)+' moved to '+to)}

var ACT={
 tab:function(a){UI.tab=a.getAttribute('data-v');UI.showAll=false;saveUI();render();scrollTop0()},
 refresh:function(){refresh()},
 search:function(){openSheet('search',{q:''})},
 settings:function(){openSheet('settings',settingsState())},
 close:function(){closeSheet()},
 person:function(a){var id=pid(a),p=person(id);if(!p){toast('That person is not in your list any more. Refresh to update.');return}openSheet('person',{id:id,next:String(p.nextAction||''),nd:pd(p.nextDate)})},
 done:function(a){var p=person(pid(a));if(!p)return;openSheet('done',{id:String(p.id),result:'',note:'',next:String(p.nextAction||''),nd:'',move:'',reason:'',months:'3'})},
 contact:function(a){var p=person(pid(a));if(!p){toast('That person is not in your list any more. Refresh to update.');return}
  openSheet('contact',{id:String(p.id),phone:String(p.phone||'').trim(),ig:igN(p.ig)||String(p.ig||'').trim(),msg:'',busy:false,back:!!(SH&&SH.kind==='person')})},
 cSave:function(){
  var st=SH.st;if(st.busy)return;var p=person(st.id);if(!p){closeSheet();toast('That person is not in your list any more. Refresh to update.');return}
  var c=contactCheck(st.phone,st.ig);
  if(c.error){st.msg=c.message;drawSheet();return}
  st.busy=true;st.msg='';drawSheet();
  saveContact(st.id,c.set).then(function(){
   if(!SH||SH.st!==st){onData();toast('Saved');return}
   closeSheet();onData();
   var q=person(st.id);if(st.back&&q)openSheet('person',{id:st.id,next:String(q.nextAction||''),nd:pd(q.nextDate)});
   toast('Saved')},
   function(e){st.busy=false;st.msg=contactWhy(e);if(SH&&SH.st===st)drawSheet();else toast('Not saved: '+st.msg)})},
 order:function(a){var id=pid(a);openSheet('order',{id:id,global:!id,q:'',date:TODAY,product:'',qty:'1',amount:'',note:''})},
 showall:function(){UI.showAll=!UI.showAll;render()},
 older:function(){UI.showOlder=!UI.showOlder;render()},
 later:function(){UI.showLater=!UI.showLater;render()},
 colall:function(a){var k=a.getAttribute('data-v');UI.colAll[k]=!UI.colAll[k];render()},
 track:function(a){UI.track=a.getAttribute('data-v');saveUI();render()},
 pcol:function(a){UI.pcol=a.getAttribute('data-v');render()},
 phc:function(a){var k=a.getAttribute('data-v');UI.phc=UI.phc===k?'':k;UI.showAll=false;render()},
 cg:function(a){UI.cg=a.getAttribute('data-v');saveUI();render()},
 ym:function(a){var cur=TODAY.slice(0,7),n=monthShift(UI.ym||cur,+a.getAttribute('data-v'));if(n>cur)return;UI.ym=n;render()},
 source:function(a){openSheet('source',{id:pid(a)})},
 ds:function(a){var f=a.getAttribute('data-f'),v=a.getAttribute('data-v');SH.st[f]=(SH.st[f]===v&&f!=='move'&&f!=='months')?'':v;drawSheet()},
 doneSave:function(){
  var st=SH.st,p=person(st.id);if(!p)return closeSheet();
  if(!st.result){toast('Pick what happened first.');return}
  var nm=nameOf(p),touch={type:'chat',result:st.result===WAIT_CHOICE?WAIT_RESULT:st.result,note:String(st.note||'').trim(),method:UI.method[st.id]||''};
  if(st.result===WAIT_CHOICE){var set=doneSet(p,{result:st.result},TODAY);closeSheet();
   send({action:'move',op:'set',from:'__op__',personId:st.id,set:set,touch:touch},'Saved. Back on Today '+fmtD(set.nextDate,TODAY));return}
  if(st.result==='Not now'){
   closeSheet();
   enqueue({action:'move',op:'set',from:'__op__',personId:st.id,set:doneSet(p,{result:st.result},TODAY),touch:touch},'');
   restPerson(person(st.id),+st.months,st.reason);return}
  var nd=st.nd&&pd(st.nd)?pd(st.nd):defaultNext(p);
  enqueue({action:'move',op:'set',from:'__op__',personId:st.id,set:doneSet(p,{result:st.result,next:st.next,nd:nd},TODAY),touch:touch},'Saved. Next contact '+fmtD(nd,TODAY));
  if(st.move&&(st.result==='Said yes'||st.result==='Presented'))enqueue({action:'move',personId:st.id,from:String(p.stage||''),toStage:st.move},nm+' moved to '+st.move);
  if(st.result==='Ordered'){render();openSheet('order',{id:st.id,global:false,q:'',date:TODAY,product:'',qty:'1',amount:'',note:''});return}
  closeSheet();render()},
 pnext:function(){var st=SH.st,p=person(st.id);if(!p)return;var nd=String(st.nd||'');if(nd&&!pd(nd)){toast('That date does not look right.');return}
  send({action:'move',op:'set',from:'__op__',personId:st.id,set:{nextAction:String(st.next||'').trim(),nextDate:pd(nd)}},'Next step saved');drawSheet()},
 pflag:function(a){var st=SH.st,p=person(st.id),f=a.getAttribute('data-f');if(!p)return;var on=String(p[f])==='1',set={};set[f]=on?'':'1';
  send({action:'move',op:'set',from:'__op__',personId:st.id,set:set},(f==='hot'?'Hot ':'Waiting ')+(on?'off':'on'));drawSheet()},
 pmove:function(a){var p=person(SH.st.id),to=a.getAttribute('data-v');if(!p)return;send({action:'move',personId:String(p.id),from:String(p.stage||''),toStage:to},nameOf(p)+' moved to '+to);syncSt();drawSheet()},
 rest:function(a){var p=person(pid(a));if(!p){toast('That person is not in your list any more. Refresh to update.');return}openSheet('rest',{id:String(p.id),reason:''})},
 restGo:function(a){var st=SH.st,p=person(st.id);closeSheet();if(!p){toast('That person is not in your list any more. Refresh to update.');return}
  restPerson(p,+a.getAttribute('data-v'),st.reason)},
 dpick:function(a){var st=SH.st,p=person(st.id),to=a.getAttribute('data-v');closeSheet();
  if(!p){toast('That person is not in your list any more. Refresh to update.');return}
  if(String(p.stage||'')!==st.from){toast(nameOf(p)+' is in '+(p.stage||'no stage')+' now. Try again.');return}
  moveFree(p,to)},
 psrc:function(a){var p=person(SH.st.id),v=a.getAttribute('data-v');if(!p)return;if(p.source===v)v='';send({action:'move',op:'set',from:'__op__',personId:String(p.id),set:{source:v}},v?'Source set to '+v:'Source cleared');drawSheet()},
 ssrc:function(a){var p=person(SH.st.id),v=a.getAttribute('data-v');if(!p)return;closeSheet();send({action:'move',op:'set',from:'__op__',personId:String(p.id),set:{source:v}},v?nameOf(p)+': '+v:'Source cleared')},
 opick:function(a){SH.st.id=pid(a);SH.st.mark=null;drawSheet()},
 ochange:function(){SH.st.id='';SH.st.mark=null;drawSheet()},
 otog:function(){SH.st.mark=!SH.st.mark;drawSheet()},
 oSave:function(){
  var st=SH.st,p=person(st.id);if(!p){toast('Pick who ordered first.');return}
  var d=pd(st.date);if(!d){toast('Pick the order date.');return}
  var q=Math.round(num(st.qty));if(!(q>=1)){toast('Quantity should be 1 or more.');return}
  var amt=num(st.amount);
  var b={action:'move',op:'order',from:'__op__',personId:String(p.id),oid:'crm'+Date.now().toString(36)+Math.random().toString(36).slice(2,6),date:d,product:String(st.product||'').trim(),qty:String(q),days:'',gv:'',amount:amt?String(Math.round(amt)):'',note:String(st.note||'').trim(),markCustomer:!!st.mark};
  closeSheet();send(b,'Order saved for '+nameOf(p))},
 cfgSave:function(){
  var st=SH.st,c={},bad='';
  CFGF.forEach(function(f){var v=String(st['c_'+f[0]]||'').trim(),n=num(v);if(!/^[\d.,\s]+$/.test(v)||(n<1&&f[0]!=='builderTarget'))bad=bad||f[1];c[f[0]]=Math.round(n)});
  if(!bad&&c.settleDay>28)bad='Settle points by (day of month)';
  if(bad){st.cfgMsg=bad+(bad==='Settle points by (day of month)'?' needs a day from 1 to 28':' needs a number'+(bad==='Builders target'?'':' of 1 or more'))+'.';st.cfgOk='bad';drawSheet();return}
  c.sourceList=String(st.sources||'').split(/[,\n]/).map(function(s){return s.trim()}).filter(Boolean);
  if(!c.sourceList.length){st.cfgMsg='Add at least one source.';st.cfgOk='bad';drawSheet();return}
  st.busy='cfg';st.cfgMsg='';drawSheet();
  saveCfgTab(c).then(function(){st.busy='';st.cfgMsg='Saved to the Sheet.';st.cfgOk='ok';onData();if(SH&&SH.st===st)drawSheet()},function(e){st.busy='';st.cfgMsg='Not saved: '+why(e);st.cfgOk='bad';if(SH&&SH.st===st)drawSheet()})},
 ctest:function(){
  var st=SH.st,c={url:String(st.url||'').trim(),token:String(st.token||'').trim()};
  if(!/^https?:\/\//.test(c.url)||!c.token){st.conMsg='Fill in both: the Apps Script link and the secret code.';st.conOk='bad';drawSheet();return}
  st.busy='test';st.conMsg='';drawSheet();
  getTabs(['people'],c).then(function(t){var p=t.people;if(!p||!Array.isArray(p.rows))throw new Error(p&&p.error?p.error:'norows');
   st.conMsg='Connected. '+p.rows.filter(isLive).length+' people found.';st.conOk='ok'},function(e){st.conMsg=why(e);st.conOk='bad'}).then(function(){st.busy='';if(SH&&SH.st===st)drawSheet()})},
 csave:function(){
  var st=SH.st,u=String(st.url||'').trim(),t=String(st.token||'').trim();
  if(!/^https?:\/\//.test(u)||!t){st.conMsg='Fill in both: the Apps Script link and the secret code.';st.conOk='bad';drawSheet();return}
  var changed=u!==CFG.url||t!==CFG.token;cfgSave(u,t);
  if(changed){D.err='';D.base=null;D.at=0;lsSet(K.cache,null)}
  st.conMsg='Saved. Reading your Sheet…';st.conOk='ok';drawSheet();
  refresh(true).then(function(){if(SH&&SH.st===st){st.conMsg=D.err?D.err:'Saved and read '+M.people.length+' people.';st.conOk=D.err?'bad':'ok';drawSheet()}})},
 ping:function(){
  var st=SH.st;if(!connected()){st.pingMsg=why(new Error('nosync'));st.pingOk='bad';drawSheet();return}
  st.busy='ping';st.pingMsg='';drawSheet();
  scriptVersion(M.people[0]?String(M.people[0].id):'x').then(function(v){
   st.pingMsg=v>=DRAG_VER?'Up to date (version '+v+'). The CRM app can save to your Sheet, drag and drop included.':
    v>=3?'Version '+v+'. Saving works, but drag and drop on the Pipeline needs version '+DRAG_VER+'. Follow the 3 steps above.':
    'Needs the CRM update (version '+DRAG_VER+'). Follow the 3 steps above.';
   st.pingOk=v>=DRAG_VER?'ok':'bad';if(v>=3&&Q.some(function(x){return x.block}))retryBlocked()},
   function(e){st.pingMsg=why(e);st.pingOk='bad'}).then(function(){st.busy='';if(SH&&SH.st===st)drawSheet()})},
 qretry:function(){retryBlocked();render()},
 qdiscard:function(){if(!confirm('Discard '+plural(Q.length,'change')+' that are not in the Sheet yet?'))return;discardQueue();toast('Waiting changes discarded.');if(SH&&SH.kind==='settings')drawSheet()}
};
document.addEventListener('click',function(e){
 /* the click a browser may send after a drag ends is not a tap */
 if(DRAG||Date.now()-DRAG_END<500){if(e.target.closest&&e.target.closest('#main')){e.preventDefault();e.stopPropagation();return}}
 var m=e.target.closest('a[data-m]');if(m){var mid=pid(m),how=m.getAttribute('data-m');UI.method[mid]=how;
  if(m.closest('#day'))dayHold();
  /* no preventDefault: the link still opens WhatsApp or Instagram. The count is saved now (before the app is suspended); the redraw waits. */
  try{countTap(mid,how)}catch(err){console.error(err);toast('This chat was not counted: '+String(err&&err.message||err).slice(0,120))}return}
 var a=e.target.closest('[data-act]');if(!a||a.disabled)return;
 var f=ACT[a.getAttribute('data-act')];if(!f)return;
 if(a.tagName==='A')return;
 e.preventDefault();
 try{f(a,e)}catch(err){console.error(err);toast('Something went wrong on this screen: '+String(err&&err.message||err).slice(0,120))}});
document.addEventListener('input',function(e){
 var el=e.target;if(!SH||!SH.el.contains(el))return;var k=el.getAttribute('data-k');if(!k)return;
 SH.st[k]=el.value;
 if(k==='q'&&SH.kind==='search'){var r=document.getElementById('sres');if(r)r.innerHTML=searchRes(el.value)}
 else if(k==='q'&&SH.kind==='order'){var o=document.getElementById('ores');if(o)o.innerHTML=pickRes(el.value)}
 else if(k==='amount'){var v=document.getElementById('amtv');if(v)v.textContent=num(el.value)?fmtRp(num(el.value)):'Leave empty if you do not know.'}
 else if(k==='nd'&&SH.kind==='done'){drawSheet()}});
document.addEventListener('keydown',function(e){if(e.key==='Escape'){if(DRAG){dragStop();return}if(SH)closeSheet()}});
/* drag and drop: touch (iPhone, iPad) and mouse or trackpad. The touch listeners sit on #main, which never changes, and
   touchmove is not passive so it can stop the page from scrolling, but it only does that while a card is held. */
(function(){
 var main=document.getElementById('main');
 main.addEventListener('touchstart',function(e){
  if(e.touches.length!==1){if(DRAG)dragStop();return}
  var s=dragSrc(e.target);if(s)dragStart(s,e.touches[0].clientX,e.touches[0].clientY,false)},{passive:true});
 main.addEventListener('touchmove',function(e){
  if(!DRAG)return;var t=e.touches[0];if(!t)return;
  if(dragMove(t.clientX,t.clientY)&&e.cancelable)e.preventDefault()},{passive:false});
 main.addEventListener('touchend',function(e){
  if(!DRAG)return;var on=DRAG.on;
  if(on&&e.cancelable)e.preventDefault(); /* no click on the card after a drop */
  if(on)dragEnd();else dragStop()},{passive:false});
 main.addEventListener('touchcancel',function(){if(DRAG)dragStop()});
 /* iOS: no callout or text selection on a held card (CSS does the same); Android and desktop: no context menu */
 main.addEventListener('contextmenu',function(e){if(DRAG||dragSrc(e.target))e.preventDefault()});
 main.addEventListener('pointerdown',function(e){
  if(e.pointerType!=='mouse'||e.button!==0)return;
  var s=dragSrc(e.target);if(s)dragStart(s,e.clientX,e.clientY,true)});
 window.addEventListener('pointermove',function(e){
  if(!DRAG||!DRAG.mouse)return;if(dragMove(e.clientX,e.clientY))e.preventDefault()});
 window.addEventListener('pointerup',function(e){
  if(!DRAG||!DRAG.mouse)return;if(DRAG.on){DRAG.x=e.clientX;DRAG.y=e.clientY;dragHit();dragEnd()}else dragStop()});
 window.addEventListener('pointercancel',function(e){if(DRAG&&DRAG.mouse)dragStop()});
 /* a scroll while waiting for the hold (momentum, or the finger moved) is not a hold; leaving the app drops nothing */
 main.addEventListener('scroll',function(){if(DRAG&&!DRAG.on)dragStop()},{passive:true});
 window.addEventListener('scroll',function(){if(DRAG&&!DRAG.on)dragStop()},{passive:true});
 document.addEventListener('visibilitychange',function(){if(document.hidden&&DRAG)dragStop()});
})();
document.addEventListener('visibilitychange',function(){
 if(document.hidden)return;
 if(UPD.wait&&!SH){reloadForUpdate();return}
 checkUpdate();
 var t=todayIn();
 /* a new day: rebuild at once so "chats today" starts again from 0, even before the Sheet answers (or with no connection) */
 if(t!==TODAY){rebuild();render()}
 if(t!==TODAY||Date.now()-D.at>5*60000){if(connected())refresh(true);else onData()}});
window.addEventListener('error',function(e){toast('Something went wrong: '+String(e.message||'').slice(0,120))});

/* ---------- deep link: #p=<person id> opens that person's sheet ----------
   from the copy on this device at once, else after the next read of the Sheet. Waits while not connected. */
var LINK='',LINKREADS=0;
function clearHash(){
 /* a demo opened with #demo keeps it */
 var demo=typeof DEMO_DB!=='undefined'&&!/[?&]demo\b/.test(location.search);
 history.replaceState(history.state,'',location.pathname+location.search+(demo?'#demo':''))}
function readLink(){
 var m=/^#p=(.*)$/.exec(location.hash);if(!m)return false;
 try{LINK=decodeURIComponent(m[1])}catch(e){LINK='';clearHash();toast('That link is not complete, so no one was opened.');return false}
 LINKREADS=D.reads;return !!LINK}
function openLink(){
 if(!LINK||!M||!connected())return;
 var p=person(LINK);
 if(!p&&D.reads===LINKREADS)return;
 LINK='';clearHash();
 if(p)ACT.person({getAttribute:function(){return String(p.id)}});
 else toast('That person is not in the Sheet any more.')}
window.addEventListener('hashchange',function(){
 if(!readLink())return;
 openLink();
 /* not in the copy here: read the Sheet again before saying so */
 if(LINK&&connected())refresh(true)});

/* ---------- app updates ----------
   sw.js loads the page from the network first. Here: look for a new sw.js on every open and every return to the app,
   and when a new version takes over, reload once so its files are used (not while a sheet is open: then wait). */
var UPD={reg:null,had:false,done:false,wait:false,told:false};
function updWhy(e){
 /* offline is normal (the app works from its copy); anything else is said once */
 if(navigator.onLine===false||UPD.told||(e&&e.name==='InvalidStateError'))return;UPD.told=true;
 toast('Could not check for a new version of the app: '+String(e&&e.message||e).slice(0,100))}
function checkUpdate(){if(!UPD.reg)return;try{UPD.reg.update().catch(function(e){console.warn('sw update',e);updWhy(e)})}catch(e){console.warn('sw update',e);updWhy(e)}}
function reloadForUpdate(){
 UPD.done=true;UPD.wait=false;
 /* a change on its way to the Sheet finishes first, so a reload can't send it twice */
 function go(){location.reload()}
 if(typeof FL!=='undefined'&&FL)FL.then(go,go);else go()}
function startUpdates(){
 if(!('serviceWorker' in navigator)||!(location.protocol==='https:'||location.hostname==='localhost'))return;
 var sw=navigator.serviceWorker;UPD.had=!!sw.controller;
 sw.addEventListener('controllerchange',function(){
  var a=updateAction(UPD.had,UPD.done||UPD.wait,!!SH);
  UPD.had=true;
  if(a==='reload')reloadForUpdate();
  else if(a==='wait'){UPD.wait=true;toast('A new version is ready. Close this and reopen the app to load it.')}});
 sw.register('sw.js').then(function(reg){UPD.reg=reg;checkUpdate()},function(e){console.warn('sw register',e);
  if(navigator.onLine!==false)toast('The app could not set up its offline copy and updates: '+String(e&&e.message||e).slice(0,100))})}

/* ---------- start ---------- */
Object.assign(ACT,DAYACT);Object.assign(SHEETS,DAYSHEETS);
cfgLoad();rebuild();render();
readLink();
if(!connected())openSheet('settings',settingsState());else{openLink();refresh(true)}
startUpdates();
