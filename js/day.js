/* The day view ("Distance"): one person at a time, who needs him now in front and big, everyone else further back.
   Screens: front, not now, everyone, one band's list, the month. Rendering and taps only; who is picked and every
   number come from logic.js. Loads before app.js, which starts it and owns the sheets, the queue and the Sheet. */
'use strict';
var DK={n:'crm-day-n',day:'crm-day',cal:'crm-day-cal',who:'crm-day-who',seen:'crm-day-seen'};
/* the demo keeps its own copies, like the other keys */
if(typeof DEMO_DB!=='undefined')Object.keys(DK).forEach(function(k){DK[k]=DK[k].replace('crm-','crm-demo-')});
var DY={screen:'front',state:null,view:null,who:'',depth:2,reason:'',hold:'',holdT:0,key:'',listN:50,from:'front',cur:'',bands:[],cal:null,calErr:false,drag:false,y0:null,html:''};
var DEPTHS=[{label:'3 months',m:3},{label:'2 months',m:2},{label:'1 month',m:1},{label:'Next week',d:7},{label:'Tomorrow',d:1}];
var CLAUDE_URL='https://claude.ai/new?q=';

function dayOn(){return UI.front!==false}
function dayN(){var n=+lsGet(DK.n,DAY_DEF);return DAY_STEPS.indexOf(n)>-1?n:DAY_DEF}
function el(){return document.getElementById('day')}

/* ---------- calendar: read on load and on refresh, kept on the device for the day, never part of the main read ---------- */
function calRows(){
 var c=DY.cal||lsGet(DK.cal,null);
 return c&&c.date===TODAY&&Array.isArray(c.rows)?c.rows:null}
var CALP=null;
function dayCal(){
 if(!connected()||CALP)return CALP;
 var t=todayIn();
 CALP=fetch(CFG.url+'?token='+encodeURIComponent(CFG.token)+'&name=events&from='+t+'&to='+addD(t,1),{cache:'no-store'}).then(function(r){return r.json()}).then(function(j){
  if(!j||j.error||!Array.isArray(j.rows))throw new Error(j&&j.error?String(j.error):'norows');
  DY.cal={date:t,rows:j.rows};DY.calErr=false;lsSet(DK.cal,DY.cal)}).catch(function(e){DY.calErr=true;console.warn('calendar',e)}).then(function(){CALP=null;if(M)render()});
 return CALP}
function answers(){var a=lsGet(DK.who,null);return a&&a.who&&a.never?a:{who:{},never:{}}}
function answer(key,v){var a=answers();a.who[key]=v;
 /* yesterday's answers are of no more use */
 Object.keys(a.who).forEach(function(k){if(k.slice(0,10)<TODAY)delete a.who[k]});
 lsSet(DK.who,a);render()}

/* ---------- the day shared with HQ and his other devices (tab crmday); the rule is dayShare in logic.js ---------- */
var SHT=0,SHBUSY=false;
function daySeen(){return lsGet(DK.seen,null)||{json:'',at:0}}
function dayShared(){return D.dayRead&&D.base?dayRow(D.base.crmday):null}
/* take over the shared state, with its People per day */
function dayAdopt(shared){
 DY.state=shared.state;lsSet(DK.day,shared.state);if(DAY_STEPS.indexOf(shared.state.n)>-1)lsSet(DK.n,shared.state.n);
 lsSet(DK.seen,{json:JSON.stringify(shared.state),at:shared.at})}
function dayPublishSoon(){
 clearTimeout(SHT);
 if(typeof DEMO_DB!=='undefined'||!connected()||!D.dayRead||!DY.state||JSON.stringify(DY.state)===daySeen().json)return;
 SHT=setTimeout(dayPublish,1500)}
/* read the row once more just before writing, so a newer one from another device is taken over, never written over.
   A failure says nothing on screen: the next change or read tries again */
function dayPublish(){
 if(SHBUSY||D.loading){SHT=setTimeout(dayPublish,1500);return}
 SHBUSY=true;
 getTab('crmday').then(function(rows){
  var s=DY.state,what=dayShare(dayRow(rows),s,daySeen(),todayIn());
  D.base.crmday=rows;
  if(what==='adopt'){SHBUSY=false;render();return}
  if(what!=='publish'||!s||s.date!==todayIn()){SHBUSY=false;return}
  var json=JSON.stringify(s),row={date:s.date,state:json,at:String(Date.now())};
  return postJSON({name:'crmday',rows:[row]}).then(function(){
   lsSet(DK.seen,{json:json,at:+row.at});D.base.crmday=[row];lsSet(K.cache,{at:D.at,tabs:D.base});SHBUSY=false;
   /* changed again while this one was on its way */
   dayPublishSoon()})
 }).catch(function(e){SHBUSY=false;console.warn('crmday not saved',e)})}

/* ---------- today's state ---------- */
function dayCompute(){
 var rows=calRows(),match=rows?matchEvents(rows,M,answers()):null;
 var stored=DY.state||lsGet(DK.day,null),shared=dayShared();
 if(dayShare(shared,stored,daySeen(),TODAY)==='adopt'){dayAdopt(shared);stored=shared.state}
 var s=syncDay(M,stored,{n:dayN(),meetings:match?match.meetings:null});
 /* a day is fixed once it is made from today's read of the Sheet (or the read failed): never from an old copy that is about to be replaced */
 var settled=D.reads>0||!!D.err||(D.at&&todayIn(new Date(D.at))===TODAY)||(stored&&stored.date===TODAY);
 if(s&&settled){DY.state=s;lsSet(DK.day,s);dayPublishSoon()}else DY.state=null;
 DY.shown=s;DY.view=dayView(M,s);DY.ask=match&&match.ask.length?match.ask[0]:null}

/* ---------- pieces ---------- */
function dName(p){return '<span translate="no">'+h(bigName(p))+'</span>'}
function gsvNow(){return gsvFor(M.teamdata,TODAY.slice(0,7))}
function sunStyle(){var g=gsvNow().gsv,t=M.cfg.gsvTarget;return '--r:'+(g!=null&&t>0?Math.max(0,Math.min(1,g/t)).toFixed(4):0)}
function gsvLine(){
 var g=gsvNow().gsv,t=M.cfg.gsvTarget;
 if(g!=null)return fmtN(g)+(t>0?' of '+fmtN(t):' GSV')+' this month';
 return D.teamErr?'GSV could not be read':D.teamWait&&D.loading?'Reading GSV…':'No GSV yet this month'}
function savingLine(){var n=Q.length;return n?plural(n,'change')+(n===1?' is':' are')+(Q.some(function(x){return x.block})?' not saved yet':' still being saved'):''}
/* everything that went wrong, in plain words with its button */
function dayNotes(){
 var o='';
 function note(text,btns){o+='<div class="dnote" role="alert"><p>'+h(text)+'</p>'+(btns?'<div>'+btns+'</div>':'')+'</div>'}
 function b(act,label){return '<button data-act="'+act+'">'+label+'</button>'}
 var bl=Q.filter(function(x){return x.block});
 /* with nothing loaded the front says it in large type, with the same button */
 if(!connected()){if(D.base)note('Not connected to your Google Sheet yet.',b('settings','Open Settings'))}
 else if(D.err)note(D.err,b('refresh','Try again'));
 if(D.warn)note(D.warn);
 if(bl.length)note(plural(Q.length,'change')+' not saved to the Sheet. '+bl[0].block,b('qretry','Try again')+b('qdiscard','Discard'));
 else if(Q.length&&D.offline)note(plural(Q.length,'change')+' waiting to go to the Sheet (offline).',b('qretry','Send now'));
 if(DY.calErr&&connected())note('Calendar not loaded',b('dcal','Retry'));
 return o}
function reportLink(cls,day){
 var past=day!==TODAY,words='report my day'+(past?' for '+longDate(day):''),wd=longDate(day).split(',')[0],main=cls==='dmain';
 return '<a class="'+cls+'" href="'+CLAUDE_URL+encodeURIComponent(words)+'" target="_blank" rel="noopener" data-report="'+h(words)+'"><span>'+(past?'Report '+wd:main?'Report my day':'Report')+'</span></a>'}
function skyTop(){
 var rep=reportDay(M,TODAY),done=DY.view.total&&!DY.view.open.length;
 return '<div class="dtop"><div class="dtopl"><button class="dtext" data-act="devery">Everyone</button>'+(rep&&!done?reportLink('dtext',rep):'')+'</div>'+
  '<button class="dmenu" data-act="dmenu" aria-label="Menu"><svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true"><path d="M3 6h16M3 11h16M3 16h16" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg></button></div>'+
  (rep&&!done?'<p class="dsaving" data-saving></p>':'')}

/* ---------- front ---------- */
/* the three bands: the next people of today, then tomorrow's first, nearest at the bottom */
function bandPeople(cur){
 var out=DY.view.open.filter(function(x){return !cur||x.id!==cur.id}).slice(0,3).map(function(x){return {p:x.p}});
 if(out.length<3){var t=addD(TODAY,1);
  planAhead(M,DY.shown,dayN()).some(function(d){if(d.date!==t)return false;d.ids.forEach(function(id){if(out.length<3&&M.byId[id])out.push({p:M.byId[id],tom:1})});return true})}
 return out}
function frontHtml(){
 var v=DY.view,cur=v.open[0]||null,ask=DY.ask,near=bandPeople(cur);
 var o='<div class="dsky">'+skyTop()+'<div class="dsun" style="'+sunStyle()+'" aria-hidden="true"></div><button class="dgsv" data-act="dmonth">'+h(gsvLine())+'</button></div>';
 for(var k=2;k>-1;k--){var x=near[k];
  o+='<button class="dband b'+(k+1)+'" data-act="devery"'+(x?'':' aria-label="Everyone"')+'>'+(x?'<span class="dbn" data-who="'+h(x.p.id)+'">'+dName(x.p)+'</span>'+(x.tom?'<small>Tomorrow</small>':''):'')+'</button>'}
 o+='<div class="dnear">'+dayNotes()+'<div class="dcols">';
 var dots=v.total?'<div class="ddots"><span class="ddr" aria-hidden="true">'+v.list.slice().sort(function(a,b){return (b.status==='done')-(a.status==='done')}).map(function(x){return '<i'+(x.status==='done'?' class="off"':'')+'></i>'}).join('')+'</span><span>'+v.done+' of '+v.total+'</span></div>':'';
 if(!D.base&&!ask){
  o+='<div class="dleft"><h1 class="dhead">'+(!connected()?'Connect your Sheet':D.loading?'Loading your people…':'Nothing loaded yet')+'</h1></div><div class="dright"><div class="dacts">'+
   (!connected()?'<button class="dmain" data-act="settings">Open Settings</button>':D.loading?'':'<button class="dmain" data-act="refresh">Refresh</button>')+'</div></div>';
 }else if(ask){
  o+='<div class="dleft">'+dots+'<h1 class="dhead">Who is <span translate="no">'+h(ask.word)+'</span> in ‘<span translate="no">'+h(ask.title)+'</span>’?</h1></div><div class="dright"><div class="dask">'+
   ask.ids.map(function(id){var p=M.byId[id];return '<button data-act="dis" data-v="'+h(id)+'" translate="no">'+h(String(p.name||'').trim()||nameOf(p))+'</button>'}).join('')+
   '<button data-act="delse">Someone else</button><button data-act="dnot">Not a person from my list</button></div></div>';
 }else if(cur){
  var p=cur.p,id=h(p.id),nm=bigName(p),full=String(p.name||'').trim(),st=storyOf(M,p),wa=waUrl(p),ig=igUrl(p),meet=cur.g==='meet';
  o+='<div class="dleft">'+dots+(meet?'<p class="dwhen">'+h((cur.time||'Today')+(cur.loc?' at '+cur.loc:''))+'</p>':'')+
   '<h1><button class="dname" data-act="person" data-id="'+id+'" data-who="'+id+'">'+dName(p)+'</button></h1>'+(full&&full!==nm?'<p class="dfull" translate="no">'+h(full)+'</p>':'')+'</div>'+
   '<div class="dright"><button class="dstory" data-act="person" data-id="'+id+'"><span class="dtext3">'+h(st.text)+'</span><span class="dlast">'+h(st.talked)+'</span></button><div class="dacts">';
  if(wa||ig){
   o+='<div class="dmainrow"><a class="dmain" href="'+h(wa||ig)+'" target="_blank" rel="noopener" data-m="'+(wa?'whatsapp':'instagram')+'" data-id="'+id+'"><span>'+(wa?'Message '+h(nm):'Message on Instagram')+'</span></a>'+
    (wa&&ig?'<a class="dig" href="'+h(ig)+'" target="_blank" rel="noopener" data-m="instagram" data-id="'+id+'" aria-label="Message '+h(nm)+' on Instagram">'+ic('insta',26)+'</a>':'')+'</div>';
  }else o+='<div class="dmainrow"><button class="dmain" data-act="contact" data-id="'+id+'"><span>Add phone or Instagram</span></button></div>';
  o+='<div class="dsub"><button data-act="dlater" data-id="'+id+'">Not now</button><button data-act="dtalked" data-id="'+id+'">'+(meet?'We met':'We already talked')+'</button></div></div></div>';
 }else{
  var rep=reportDay(M,TODAY),what=peopleWord(v.done)+(v.meetingsDone?', '+plural(v.meetingsDone,'meeting'):''),
   more=planAhead(M,DY.shown,dayN()).reduce(function(a,d){return a+d.ids.length},0),none=M.people.filter(function(p){return !reachable(p)}).length;
  o+='<div class="dleft">'+dots+'<h1 class="dhead">'+(v.total?'That’s everyone for today':'No one is waiting today')+'</h1></div><div class="dright">'+
   '<p class="ddid">'+h(v.done?what:none?peopleWord(none)+' have no number or Instagram yet.':'Nothing to do here.')+'</p><div class="dacts">'+
   (rep?reportLink('dmain',rep)+'<p class="dhint">If the text is not there, paste it. <span data-saving></span></p>':'')+
   (more?'<div class="dsub center"><button data-act="dmore">Bring '+Math.min(5,more)+' more forward</button></div>':'')+'</div></div>';
 }
 DY.curId=cur&&!ask?cur.id:'';
 return o+'</div></div>'}

/* ---------- not now: how far back ---------- */
function backOn(k){var d=DEPTHS[k];return d.m?addM(TODAY,d.m):addD(TODAY,d.d)}
function backLabel(k){return 'Come back '+(DEPTHS[k].d===1?'tomorrow':longDay(backOn(k),TODAY))}
function laterHtml(){
 var p=person(DY.who),nm=h(bigName(p));
 return '<div class="dlsky"></div><div class="ddepths" role="group" aria-label="How far back">'+DEPTHS.map(function(d,k){
   return '<button class="z'+k+'" data-act="ddepth" data-v="'+k+'" aria-pressed="'+(DY.depth===k)+'"><span>'+d.label+'</span><b translate="no">'+(DY.depth===k?nm:'')+'</b></button>'}).join('')+'</div>'+
  '<div class="dnear dlnear"><h1 class="dhead">How far back should <span translate="no">'+nm+'</span> stand?</h1>'+
  '<div class="dwhy" role="group" aria-label="Why (optional)"'+(DEPTHS[DY.depth].m&&!keepsStage(p)?'':' style="visibility:hidden"')+'>'+REASONS.map(function(r){return '<button data-act="dreason" data-v="'+h(r)+'" aria-pressed="'+(DY.reason===r)+'">'+h(r==='other'?'Other':reasonLabel(r))+'</button>'}).join('')+'</div>'+
  '<div class="dacts"><button class="dmain" data-act="dgo"><span>'+h(backLabel(DY.depth))+'</span></button><div class="dsub center"><button data-act="dback">Keep <span translate="no">'+nm+'</span> here</button></div></div></div>'}
/* change the chosen band in place (a redraw would take the element out from under a dragging finger) */
function setDepth(k){
 if(k===DY.depth||!DEPTHS[k])return;
 var B=el().querySelectorAll('.ddepths button'),from=B[DY.depth].querySelector('b'),a=from.getBoundingClientRect(),name=from.textContent;
 B[DY.depth].setAttribute('aria-pressed','false');from.textContent='';DY.depth=k;
 DY.html='';
 var to=B[k].querySelector('b');B[k].setAttribute('aria-pressed','true');to.textContent=name;
 moveFrom(to,a);
 el().querySelector('.dmain span').textContent=backLabel(k);
 el().querySelector('.dwhy').style.visibility=DEPTHS[k].m&&!keepsStage(person(DY.who)||{})?'':'hidden'}
function goLater(){
 var p=person(DY.who),k=DY.depth,d=DEPTHS[k],reason=DY.reason;
 DY.screen='front';
 if(!p){render();toast('That person is not in your list any more. Refresh to update.');return}
 var label=nameOf(p)+' comes back '+(d.d===1?'tomorrow':longDay(backOn(k),TODAY));
 if(d.m)enqueueChain(restOps(p,d.m,reason,TODAY),label);
 else enqueue({action:'move',op:'set',from:'__op__',personId:String(p.id),set:{nextDate:backOn(k)}},label)}

/* ---------- everyone ---------- */
function peopleWord(n){return n+(n===1?' person':' people')}
function everyoneHtml(){
 DY.bands=dayBands(M,DY.shown,dayN());
 var n=DY.bands.length,open=DY.view.open,names=open.slice(0,3).reverse();
 var o='<div class="debands">'+DY.bands.map(function(b,i){var z=n-1-i,cls=b.key==='none'?'far':'e'+Math.min(z,3);
  return '<button class="deband '+cls+'" data-act="dlist" data-v="'+h(b.key)+'"><span class="derow"><span class="delab">'+h(b.label)+'</span><span>'+b.items.length+'</span></span><span class="defield" data-n="'+b.items.length+'" data-max="'+Math.max(5,12-z*2)+'" aria-hidden="true"></span></button>'}).join('')+'</div>';
 o+='<button class="dtext dbackb" data-act="dback">Back</button>';
 o+='<div class="dnear devnear">'+dayNotes()+'<button class="detoday" data-act="dlist" data-v="today"><span class="derow"><span>Today</span><span>'+peopleWord(open.length)+' to go</span></span>'+
  '<span class="denames">'+names.map(function(x){return '<span>'+dName(x.p)+'</span>'}).join('')+'</span></button>'+
  '<button class="dfind" data-act="search">Find someone</button></div>';
 return o}
/* one dot per person, as large as the band allows and never larger than its distance does; what cannot fit is left out */
function drawDots(){
 [].forEach.call(el().querySelectorAll('.defield'),function(f){
  var w=f.clientWidth,H=f.clientHeight,n=+f.getAttribute('data-n'),d=+f.getAttribute('data-max'),g,c,r;
  for(;;d-=.5){g=Math.max(1,d*.6);c=Math.floor((w+g)/(d+g));r=Math.floor((H+g)/(d+g));if(c*r>=n||d<=2)break}
  var m=Math.min(n,Math.max(0,c*r)),p='',a=d/2;
  for(var i=0;i<m;i++)p+='M'+((i%c)*(d+g)).toFixed(1)+' '+(Math.floor(i/c)*(d+g)+a).toFixed(1)+'a'+a+' '+a+' 0 1 0 '+d+' 0a'+a+' '+a+' 0 1 0 -'+d+' 0';
  f.innerHTML='<svg width="'+w+'" height="'+H+'" data-shown="'+m+'"><path d="'+p+'"/></svg>'})}

/* ---------- one band's list ---------- */
function listData(key){
 var cat={};powerHour(M).forEach(function(x){cat[x.id]=x.cat});
 function row(id,date){var p=M.byId[id];return p?{p:p,why:dayWhy(M,p,cat[id],date)}:null}
 if(key==='today')return {title:'Today',rows:DY.view.open.map(function(x){return row(x.id)})};
 if(key==='due')return {title:'Due to reorder',rows:customerGroups(customers(M)).due.map(function(x){return {p:x.p,why:'Reorder around '+longDay(x.due,TODAY)}})};
 if(key==='yes')return {title:'Close to a yes',rows:closeToYes(M).map(function(p){return {p:p,why:dayWhy(M,p,'hot')}})};
 var b=dayBands(M,DY.shown,dayN()).filter(function(x){return x.key===key})[0];
 return b?{title:b.label,rows:b.items.map(function(it){return row(it.id,it.date)}).filter(Boolean)}:{title:'No one here now',rows:[]}}
function listHtml(){
 var L=listData(DY.key),sh=L.rows.slice(0,DY.listN);
 return '<div class="dlhead"><button class="dtext" data-act="dback">Back</button><h1>'+h(L.title)+'</h1><p>'+peopleWord(L.rows.length)+'</p></div><div class="dlist">'+
  (sh.length?sh.map(function(x){return '<button class="drow" data-act="person" data-id="'+h(x.p.id)+'"><b translate="no">'+h(String(x.p.nick||'').trim()||String(x.p.name||'').trim()||'No name')+'</b><span>'+h(x.why)+'</span></button>'}).join(''):'<p class="dempty">No one here right now.</p>')+
  (L.rows.length>sh.length?'<button class="dshow" data-act="dshow">Show more ('+(L.rows.length-sh.length)+')</button>':'')+'</div>'}

/* ---------- the month ---------- */
function monthHtml(){
 var G=gsvNow(),t=M.cfg.gsvTarget,due=customerGroups(customers(M)).due.length,yes=closeToYes(M).length;
 var old=G.gsv!=null&&G.asOf&&dnum(TODAY)-dnum(G.asOf)>2;
 return '<div class="dmsky">'+(t>0?'<div class="dline"><span>'+fmtN(t)+'</span><i aria-hidden="true"></i></div>':'')+
   '<div class="dsun" style="'+sunStyle()+'" role="img" aria-label="'+h(G.gsv!=null?'The sun: '+fmtN(G.gsv)+' of '+fmtN(t)+' GSV':'No GSV for this month yet')+'"></div></div>'+
  '<button class="dtext dbackb" data-act="dback">Back</button>'+
  '<div class="dnear dmnear">'+dayNotes()+'<h1 class="dbig">'+(G.gsv!=null?fmtN(G.gsv):'–')+'</h1><p class="dsent">'+h(G.gsv==null&&D.teamErr?'GSV could not be read. Press Refresh in the menu to try again.':monthSentence(TODAY,G.gsv,t))+'</p>'+
  (old?'<p class="dhint left">GSV as of '+h(longDay(G.asOf,TODAY))+'.</p>':'')+
  '<div class="dmrows"><button data-act="dlist" data-v="due"><span>Due to reorder</span><span>'+peopleWord(due)+'</span></button><button data-act="dlist" data-v="yes"><span>Close to a yes</span><span>'+peopleWord(yes)+'</span></button></div></div>'}

/* ---------- drawing ---------- */
function still(){return !!(window.matchMedia&&matchMedia('(prefers-reduced-motion:reduce)').matches)}
/* grow and travel from where it stood (a rect) to where it is now */
function moveFrom(node,a){
 if(still()||!node.animate||!a||!a.height)return;
 var b=node.getBoundingClientRect();if(!b.height)return;
 node.animate([{transformOrigin:'0 0',transform:'translate('+(a.left-b.left)+'px,'+(a.top-b.top)+'px) scale('+(a.height/b.height)+')'},{transformOrigin:'0 0',transform:'none'}],{duration:350,easing:'cubic-bezier(.2,.8,.2,1)'})}
function whoRects(){var o={};[].forEach.call(el().querySelectorAll('[data-who]'),function(n){o[n.getAttribute('data-who')]=(n.firstElementChild||n).getBoundingClientRect()});return o}
/* the large name: shrink to one line, down to 44px, then two lines */
function fitName(){
 var n=el()&&el().querySelector('.dname');if(!n)return;
 n.style.fontSize='';n.classList.remove('two');
 var s=parseFloat(getComputedStyle(n).fontSize);
 while(n.scrollWidth>n.clientWidth&&s>44){s=Math.max(44,s-4);n.style.fontSize=s+'px'}
 if(n.scrollWidth>n.clientWidth){n.classList.add('two')}}
/* filled in place: it comes and goes with every save, and must not redraw the screen */
function showSaving(){[].forEach.call(el().querySelectorAll('[data-saving]'),function(n){var t=savingLine();n.textContent=t&&n.tagName==='SPAN'?t+'.':t})}
var DAYSCREENS={front:frontHtml,later:laterHtml,everyone:everyoneHtml,list:listHtml,month:monthHtml};
function renderDay(){
 /* after a Message tap the screen stays as it is until he is back; during a drag it must not be redrawn */
 if(DY.hold||DY.drag)return;
 var box=el(),a=document.activeElement,fk=a&&box.contains(a)?['data-act','data-id','data-v'].map(function(k){var v=a.getAttribute(k);return v==null?'':'['+k+'="'+String(v).replace(/"/g,'\\"')+'"]'}).join(''):'';
 var sc=box.querySelector('.dlist,.debands,.dnear'),top=sc?sc.scrollTop:0,same=box.getAttribute('data-screen')===DY.screen;
 var prev=DY.curId,rects=same&&DY.screen==='front'?whoRects():null;
 dayCompute();
 if(DY.screen==='later'&&!person(DY.who))DY.screen='front';
 box.setAttribute('data-screen',DY.screen);
 var html=DAYSCREENS[DY.screen]();
 /* nothing changed: leave the page alone, so a save coming back does not cut the step forward short */
 if(same&&html===DY.html){showSaving();return}
 DY.html=html;box.innerHTML=html;
 sc=box.querySelector('.dlist,.debands,.dnear');
 /* a new person starts at the top */
 if(sc&&same&&(DY.screen!=='front'||prev===DY.curId))sc.scrollTop=top;
 if(DY.screen==='front'){
  fitName();
  if(rects&&prev&&prev!==DY.curId)[].forEach.call(box.querySelectorAll('[data-who]'),function(n){var r=rects[n.getAttribute('data-who')],t=n.firstElementChild||n;
   if(r)moveFrom(t,r);else if(!still()&&t.animate)t.animate([{opacity:0},{opacity:1}],{duration:350})})}
 showSaving();
 if(DY.screen==='everyone')drawDots();
 if(fk){var f=box.querySelector(fk);if(f)try{f.focus({preventScroll:true})}catch(e){}}}
function goScreen(s){DY.screen=s;render()}
/* show or leave the day view: the tabs and their bar are hidden while it is up */
function dayShell(on){
 el().hidden=!on;document.getElementById('shell').style.display=on?'none':'';
 var sk=document.querySelector('.skip');if(sk)sk.hidden=on;
 document.getElementById('toast').classList.toggle('day',on);
 [].forEach.call(document.querySelectorAll('meta[name=theme-color]'),function(m){
  if(!m.hasAttribute('data-o'))m.setAttribute('data-o',m.content);
  m.content=on?(/dark/.test(m.media)?'#22385A':'#C9DBEC'):m.getAttribute('data-o')})}

/* ---------- Message tapped: the next person steps forward once he is back in the app ---------- */
function dayHold(){
 DY.hold='1';clearTimeout(DY.holdT);
 DY.holdT=setTimeout(function(){if(!document.hidden)dayRelease()},1200)}
function dayRelease(){if(!DY.hold)return;DY.hold='';clearTimeout(DY.holdT);if(M&&dayOn())render()}
document.addEventListener('visibilitychange',function(){if(!document.hidden)dayRelease()});
window.addEventListener('focus',dayRelease);
window.addEventListener('pageshow',dayRelease);

/* ---------- sheets and taps (app.js adds these to its own) ---------- */
function daySheet(kind,st){openSheet(kind,st);if(SH)SH.el.classList.add('day')}
var DAYSHEETS={
 daymenu:function(){
  var n=dayN(),i=DAY_STEPS.indexOf(n);
  return '<h2 id="shT">Menu</h2><div class="dmenulist"><button data-act="dfull">Full CRM</button><button data-act="drefresh">Refresh</button>'+
   '<div class="dstep" role="group" aria-label="People per day"><span>People per day</span><button data-act="dn" data-v="-1" aria-label="Fewer"'+(i<=0?' disabled':'')+'>−</button><b aria-live="polite">'+n+'</b><button data-act="dn" data-v="1" aria-label="More"'+(i>=DAY_STEPS.length-1?' disabled':'')+'>+</button></div>'+
   '<button data-act="settings">Settings</button></div>'},
 dwho:function(st){return '<h2 id="shT">Who is it?</h2>'+fld('Name, nickname, phone or Instagram','<input class="inp" data-k="wq" value="'+h(st.wq||'')+'" placeholder="Start typing…" autocomplete="off" autofocus>')+'<div id="wres" style="margin-top:8px">'+whoRes(st.wq)+'</div>'}};
function whoRes(q){if(!String(q||'').trim())return '';var L=search(M?M.people:[],q,40);if(!L.length)return '<p class="note">No one matches.</p>';
 return L.map(function(p){return '<button class="res" data-act="dis" data-v="'+h(p.id)+'"><b>'+h(nameOf(p))+'</b><small>'+h(p.stage||'')+'</small></button>'}).join('')}
document.addEventListener('input',function(e){
 if(!SH||SH.kind!=='dwho'||e.target.getAttribute('data-k')!=='wq')return;
 var r=document.getElementById('wres');if(r)r.innerHTML=whoRes(e.target.value)});
var DAYACT={
 dmenu:function(){daySheet('daymenu')},
 dfull:function(){closeSheet();UI.front=false;saveUI();render();scrollTop0()},
 dfront:function(){UI.front=true;saveUI();DY.screen='front';render()},
 drefresh:function(){closeSheet();refresh()},
 dn:function(a){var i=DAY_STEPS.indexOf(dayN())+(+a.getAttribute('data-v'));if(!DAY_STEPS[i])return;lsSet(DK.n,DAY_STEPS[i]);render();drawSheet()},
 dcal:function(){DY.calErr=false;render();dayCal()},
 devery:function(){goScreen('everyone')},
 dmonth:function(){goScreen('month')},
 dlist:function(a){DY.from=DY.screen;DY.key=a.getAttribute('data-v');DY.listN=50;goScreen('list');el().querySelector('.dlist').scrollTop=0},
 dshow:function(){DY.listN+=50;render()},
 dback:function(){goScreen(DY.screen==='list'?DY.from:'front')},
 dlater:function(a){DY.who=pid(a);DY.depth=2;DY.reason='';goScreen('later')},
 ddepth:function(a){setDepth(+a.getAttribute('data-v'))},
 dreason:function(a){var v=a.getAttribute('data-v');DY.reason=DY.reason===v?'':v;DY.html='';
  [].forEach.call(el().querySelectorAll('.dwhy button'),function(b){b.setAttribute('aria-pressed',String(b.getAttribute('data-v')===DY.reason))})},
 dgo:function(){goLater()},
 /* We already talked, We met: the same chat line as a Message tap, with no method, so the evening report asks about it */
 dtalked:function(a){var b=tapOp(M,pid(a),'',TODAY);if(b)enqueue(b,'Counted as a chat');else{toast('Already counted today.');render()}},
 dmore:function(){if(!DY.shown)return;DY.state=bringForward(M,DY.shown,5);lsSet(DK.day,DY.state);render()},
 dis:function(a){var q=DY.ask;closeSheet();if(q)answer(q.key,a.getAttribute('data-v'))},
 delse:function(){daySheet('dwho',{wq:''})},
 dnot:function(){var q=DY.ask;if(!q)return;var a=answers();a.never[normName(q.title)]=1;lsSet(DK.who,a);render()}};

/* Report my day: copy the words and open Claude in the same tap (the link itself opens it) */
document.addEventListener('click',function(e){
 var a=e.target.closest&&e.target.closest('a[data-report]');if(!a)return;var words=a.getAttribute('data-report');
 function no(){toast('Could not copy. Type “'+words+'” yourself.')}
 try{navigator.clipboard.writeText(words).then(function(){toast('Copied. If the text is not there, paste it.')},no)}catch(err){no()}});
/* drag the name up or down over the bands; swipe down from the sky to see everyone */
function depthAt(y){var B=el().querySelectorAll('.ddepths button');for(var i=0;i<B.length;i++){var r=B[i].getBoundingClientRect();if(y>=r.top&&y<r.bottom)return i}return -1}
document.addEventListener('pointerdown',function(e){
 if(!e.target.closest||!e.target.closest('.ddepths'))return;DY.drag=true});
document.addEventListener('pointermove',function(e){if(!DY.drag)return;var k=depthAt(e.clientY);if(k>-1)setDepth(k)});
['pointerup','pointercancel'].forEach(function(n){document.addEventListener(n,function(){DY.drag=false})});
document.addEventListener('touchstart',function(e){DY.y0=e.touches.length===1&&e.target.closest&&e.target.closest('.day .dsky')?e.touches[0].clientY:null},{passive:true});
document.addEventListener('touchend',function(e){if(DY.y0==null)return;var dy=e.changedTouches[0].clientY-DY.y0;DY.y0=null;if(dy>60)goScreen('everyone')},{passive:true});
document.addEventListener('keydown',function(e){if(e.key==='Escape'&&dayOn()&&!SH&&DY.screen!=='front')DAYACT.dback()});
var RZ=0;
window.addEventListener('resize',function(){clearTimeout(RZ);RZ=setTimeout(function(){if(M&&dayOn()){DY.html='';render()}},150)});
if(document.fonts&&document.fonts.ready)document.fonts.ready.then(function(){if(typeof M!=='undefined'&&M&&dayOn()){fitName()}});
