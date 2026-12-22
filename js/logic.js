/* CRM pure logic: dates, the power hour list, the pipeline, customer groups and the scoreboard.
   No page or Sheet access here, so the same file runs in Safari and in node (tests/logic.test.js).
   The stage rules mirror crm.gs (CRM_UP, CRM_CAD, crmApply_) so the app and the Apps Script agree. */
'use strict';
var STAGES=['Namelist','Relationship','Prospect','Closing','TRME Active','Customer','Warming Partner','Partner','Not Now'];
var UP={'Namelist':['Relationship'],'Relationship':['Prospect'],'Prospect':['Closing'],'Closing':['TRME Active','Customer','Warming Partner'],'TRME Active':['Customer','Warming Partner'],'Customer':['Warming Partner'],'Warming Partner':['Partner'],'Partner':[],'Not Now':['Relationship']};
var CAD={'Closing':7,'Prospect':14,'Warming Partner':14,'TRME Active':14,'Partner':21,'Customer':30,'Relationship':60,'Namelist':14,'Not Now':60};
var CLOSED=['Customer','TRME Active','Partner'];
var HOT_ST=['Closing','Warming Partner'];
var STALL_ST=['Prospect','Closing','Warming Partner'];
var CAD_ST=['Relationship','TRME Active'];
var REASONS=['not interested','money','timing','other'];
var REASON_LABEL={'not interested':'Not interested',money:'Money',timing:'Timing',other:'Not a fit / other'};
function reasonLabel(r){r=String(r||'').trim();return REASON_LABEL[r.toLowerCase()]||r}
var GROUP={'Namelist':'new','Relationship':'talking','Prospect':'presented','Closing':'presented','Customer':'closed','TRME Active':'closed','Partner':'closed'};
var HISTORY_START='2026-12-17';
var CFG_DEF={gsvTarget:10000,settleDay:14,closeTarget:10,builderTarget:2,chatsGoal:100,presentationsGoal:20,newNamesGoal:40,powerHour:15,vipOrders:3,vipAmount:5000000,
 sources:'Instagram,WhatsApp,Referral,Quiz,Event,Tennis,Church,Other',dueWindow:7,lapsedDays:60};
var CFG_KEYS=['gsvTarget','settleDay','closeTarget','builderTarget','chatsGoal','presentationsGoal','newNamesGoal','powerHour','vipOrders','vipAmount','dueWindow','lapsedDays','sources'];
var MON3=['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'];
var MONS=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
var MONL=['January','February','March','April','May','June','July','August','September','October','November','December'];

/* ---------- dates (text yyyy-mm-dd; a Sheet date cell can come back as "Thu Nov 26 2026 00:00:00 GMT+0700 (...)") ---------- */
function pd(v){
 var s=String(v==null?'':v).trim(),m=/^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s);
 if(m)return m[1]+'-'+('0'+m[2]).slice(-2)+'-'+('0'+m[3]).slice(-2);
 m=/^(?:[A-Za-z]{3},? )?([A-Za-z]{3}) (\d{1,2}),? (\d{4})/.exec(s);
 if(m){var i=MON3.indexOf(m[1].toLowerCase());if(i>-1)return m[3]+'-'+('0'+(i+1)).slice(-2)+'-'+('0'+m[2]).slice(-2)}
 return ''}
function dnum(iso){if(!iso)return null;var p=iso.split('-');return Math.floor(Date.UTC(+p[0],+p[1]-1,+p[2])/864e5)}
function diso(n){return new Date(n*864e5).toISOString().slice(0,10)}
function addD(iso,n){return diso(dnum(iso)+n)}
function addM(iso,n){
 var p=iso.split('-'),y=+p[0],mo=+p[1]-1+n,d=+p[2],ty=y+Math.floor(mo/12),tm=((mo%12)+12)%12,dim=new Date(Date.UTC(ty,tm+1,0)).getUTCDate();
 return diso(Math.floor(Date.UTC(ty,tm,Math.min(d,dim))/864e5))}
/* today's date in Jakarta, whatever the device's own time zone is */
function todayIn(now){
 var f=new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Jakarta',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now||new Date()),o={};
 f.forEach(function(x){o[x.type]=x.value});return o.year+'-'+o.month+'-'+o.day}
function monthShift(ym,n){var y=+ym.slice(0,4),m=+ym.slice(5,7)-1+n;y+=Math.floor(m/12);m=((m%12)+12)%12;return y+'-'+('0'+(m+1)).slice(-2)}
function monthName(ym){return MONL[+ym.slice(5,7)-1]+' '+ym.slice(0,4)}
function fmtD(iso,today){if(!iso)return '';var s=MONS[+iso.slice(5,7)-1]+' '+(+iso.slice(8,10));if(today&&iso.slice(0,4)!==today.slice(0,4))s+=', '+iso.slice(0,4);return s}
function ago(n){return n===0?'today':n===1?'yesterday':n+' days ago'}
function plural(n,w){return n+' '+w+(n===1?'':'s')}

/* ---------- people fields ---------- */
function phoneN(v){
 var d=String(v==null?'':v).replace(/\D/g,'');
 if(d.length===8)return '65'+d;
 if(d.indexOf('620')===0)return '62'+d.slice(3);
 if(d.charAt(0)==='0')return '62'+d.slice(1);
 if(d.charAt(0)==='8')return '62'+d;
 return d}
function igN(v){
 return String(v==null?'':v).trim().replace(/^https?:\/\//i,'').replace(/^www\./i,'').replace(/^instagram\.com\//i,'')
  .replace(/[?#].*$/,'').replace(/^@+/,'').replace(/\/+$/,'').replace(/[^A-Za-z0-9._]/g,'')}
function waUrl(p){var n=phoneN(p.phone);return n?'https://wa.me/'+n:''}
function igUrl(p){var n=igN(p.ig);return n?'https://instagram.com/'+n:''}
function nameOf(p){return String(p.nick||'').trim()||String(p.name||'').trim()||'No name'}
/* amounts can come back as "1500000", "1.500.000", "Rp 1,500,000" or "1500000.0" */
function num(v){var s=String(v==null?'':v).trim();if(!s)return 0;if(/^-?\d+(\.\d+)?$/.test(s))return parseFloat(s);var d=s.replace(/[^\d]/g,'');return d?+d:0}
var RPF=null;
function fmtRp(n){try{RPF=RPF||new Intl.NumberFormat('id-ID',{style:'currency',currency:'IDR',maximumFractionDigits:0,minimumFractionDigits:0});return RPF.format(Math.round(n||0)).replace(/\u00a0/g,' ')}catch(e){return 'Rp '+Math.round(n||0)}}
function cycle(product){var s=String(product||'').toLowerCase();return /trme/.test(s)?90:/duo|reset/.test(s)?180:30}

/* ---------- settings (crmcfg tab: key,value rows) ---------- */
function cfgFrom(rows){
 var o={};Object.keys(CFG_DEF).forEach(function(k){o[k]=CFG_DEF[k]});
 (rows||[]).forEach(function(r){var k=String(r.key||'').trim(),v=String(r.value==null?'':r.value).trim();if(!(k in CFG_DEF)||v==='')return;
  if(k==='sources')o[k]=v;else{var n=num(v);if(n>0||(n===0&&/^0+$/.test(v)))o[k]=n}});
 o.sourceList=String(o.sources).split(',').map(function(s){return s.trim()}).filter(Boolean);
 return o}
function cfgRows(c){return CFG_KEYS.map(function(k){return {key:k,value:String(k==='sources'?(c.sourceList?c.sourceList.join(','):c.sources):c[k])}})}

/* ---------- the model: live people (Merged rows dropped everywhere) plus the logs ---------- */
function isLive(r){return !!r&&String(r.stage||'')!=='Merged'&&!!String(r.id||'').trim()}
function model(tabs,today){
 tabs=tabs||{};
 var people=(tabs.people||[]).filter(isLive),byId={};
 people.forEach(function(p){byId[String(p.id)]=p});
 var orders={};
 (tabs.purchases||[]).forEach(function(r,i){var pid=String(r.pid||'');if(!pid)return;
  (orders[pid]=orders[pid]||[]).push({id:String(r.id||''),pid:pid,date:pd(r.date),product:String(r.product||''),qty:String(r.qty||''),days:String(r.days||''),gv:num(r.gv),amount:num(r.amount),note:String(r.note||''),src:String(r.src||''),i:i})});
 Object.keys(orders).forEach(function(k){orders[k].sort(function(a,b){return a.date<b.date?1:a.date>b.date?-1:b.i-a.i})});
 var touch=(tabs.touchlog||[]).map(function(r,i){return {id:String(r.id||''),pid:String(r.pid||''),date:pd(r.date),type:String(r.type||''),result:String(r.result||''),note:String(r.note||''),method:String(r.method||''),i:i}});
 var log=(tabs.stagelog||[]).map(function(r,i){return {date:pd(r.date),pid:String(r.personId||''),name:String(r.name||''),from:String(r.from||''),to:String(r.to||''),reason:String(r.reason||''),via:String(r.via||''),i:i}}).filter(function(x){return x.date&&x.pid});
 return {today:today,people:people,byId:byId,orders:orders,touch:touch,log:log,cfg:cfgFrom(tabs.crmcfg),purchasesAll:tabs.purchases||[],teamdata:Array.isArray(tabs.teamdata)?tabs.teamdata:[]}}

/* ---------- one person's timing ---------- */
function isClosed(st){return CLOSED.indexOf(st)>-1}
function isOpen(st){return !!st&&!isClosed(st)&&st!=='Not Now'}
function lastContactAge(p,T){var d=dnum(pd(p.lastContact));return d==null?null:T-d}
function stalledDays(p,today){
 var st=String(p.stage||''),T=dnum(today);
 if(pd(p.nextDate))return null;
 var age=lastContactAge(p,T);
 if(STALL_ST.indexOf(st)>-1)return age==null?-1:age;
 if(CAD_ST.indexOf(st)>-1&&age!=null&&age>CAD[st])return age;
 return null}
function isWaiting(p,today){var nd=pd(p.nextDate);return String(p.waiting)==='1'&&!!nd&&nd>today}
function tone(p,today){var nd=pd(p.nextDate);if(nd&&nd<today)return 'crit';if(stalledDays(p,today)!=null)return 'crit';if(nd&&nd===today)return 'warn';return ''}
function nextLine(p,today){
 var nd=pd(p.nextDate),a=String(p.nextAction||'').trim();
 if(!nd&&!a){var s=stalledDays(p,today);return s!=null?(s>=0?'No next step, last contact '+ago(s):'No next step yet'):'No next step'}
 var when=!nd?'no date':nd===today?'today':nd<today?plural(dnum(today)-dnum(nd),'day')+' overdue':fmtD(nd,today);
 return (a||'Follow up')+' · '+when}

/* newest order and the reorder date. People.lastOrder counts as an order when it is newer than every logged one. */
function reorderOf(orders,lastOrder){
 var L=(orders||[]).filter(function(o){return o.date}),lo=pd(lastOrder);
 var top=L.length?L[0].date:'';
 if(lo&&(!top||lo>top)){L=[{date:lo,product:'',qty:'',days:'',src:'people'}];top=lo}
 if(!top)return null;
 var due='';L.filter(function(o){return o.date===top}).forEach(function(o){
  var n=(Number(o.days)||0)>0?Number(o.days):cycle(o.product)*Math.max(Number(o.qty)||1,1),d=addD(top,n);if(!due||d>due)due=d});
 return {last:top,due:due}}

/* ---------- Customers: everyone closed or with any order ---------- */
function customers(M){
 var today=M.today,T=dnum(today),c=M.cfg,W=c.dueWindow,LP=c.lapsedDays,from=addD(today,-365),out=[];
 M.people.forEach(function(p){
  var id=String(p.id),O=M.orders[id]||[],st=String(p.stage||'');
  if(!isClosed(st)&&!O.length)return;
  var total=0,n365=0,amt365=0,gv=0;
  O.forEach(function(o){total+=o.amount;gv+=o.gv;if(o.date&&o.date>from&&o.date<=today){n365++;amt365+=o.amount}});
  var r=O.length?reorderOf(O,p.lastOrder):null,rel=null,g='none';
  if(r){rel=dnum(r.due)-T;g=rel>W?'active':rel>=-W?'due':rel>=-LP?'slipping':'lapsed'}
  out.push({p:p,id:id,orders:O,count:O.length,total:total,gv:gv,n365:n365,amt365:amt365,last:r?r.last:'',due:r?r.due:'',rel:rel,group:g,
   vip:n365>=c.vipOrders||amt365>=c.vipAmount})});
 return out}
function customerGroups(list){
 var G={vip:[],due:[],slipping:[],lapsed:[],active:[],none:[]};
 list.forEach(function(x){G[x.group].push(x);if(x.vip)G.vip.push(x)});
 var byRel=function(a,b){return a.rel-b.rel},byRelDesc=function(a,b){return b.rel-a.rel};
 G.vip.sort(function(a,b){return b.amt365-a.amt365||b.n365-a.n365||b.total-a.total});
 G.due.sort(byRel);G.slipping.sort(byRelDesc);G.lapsed.sort(byRelDesc);G.active.sort(byRel);
 G.none.sort(function(a,b){return nameOf(a.p).localeCompare(nameOf(b.p))});
 return G}

/* ---------- Today: the power hour list ---------- */
function powerHour(M){
 var today=M.today,T=dnum(today),c=M.cfg,seen={},out=[];
 var P=M.people.filter(function(p){return !isWaiting(p,today)});
 function nd(p){return pd(p.nextDate)}
 function act(p){var a=String(p.nextAction||'').trim();return a?': '+a:''}
 function dueTxt(p){var d=nd(p);return d===today?'Due today':plural(T-dnum(d),'day')+' overdue'}
 function byNd(a,b){var x=nd(a),y=nd(b);return x<y?-1:x>y?1:0}
 function add(list,cat,why,tn){list.forEach(function(p){var id=String(p.id);if(seen[id])return;seen[id]=1;out.push({id:id,p:p,cat:cat,why:why(p),tone:typeof tn==='function'?tn(p):tn})})}
 /* a) hot deals */
 add(P.filter(function(p){var d=nd(p);return d&&d<=today&&(HOT_ST.indexOf(String(p.stage))>-1||String(p.hot)==='1')}).sort(byNd),'hot',
  function(p){return 'Hot. '+dueTxt(p)+act(p)},function(p){return nd(p)<today?'crit':'warn'});
 /* b) overdue and c) due today, open stages only (customers come back through reorder) */
 var open=P.filter(function(p){return isOpen(String(p.stage||''))});
 add(open.filter(function(p){var d=nd(p);return d&&d<today}).sort(byNd),'overdue',function(p){return dueTxt(p)+act(p)},'crit');
 add(open.filter(function(p){return nd(p)===today}),'today',function(p){return 'Due today'+act(p)},'warn');
 /* d) stalled: closest to money first (Closing, Warming Partner, Prospect, TRME Active, Relationship), then the longest silence */
 var SR={'Closing':0,'Warming Partner':1,'Prospect':2,'TRME Active':3,'Relationship':4};
 add(P.map(function(p){return {p:p,s:stalledDays(p,today)}}).filter(function(x){return x.s!=null}).sort(function(a,b){return SR[a.p.stage]-SR[b.p.stage]||(b.s<0?1e9:b.s)-(a.s<0?1e9:a.s)}).map(function(x){return x.p}),'stalled',
  function(p){var s=stalledDays(p,today);return s>=0?'Stalled '+plural(s,'day')+' in '+p.stage:'No next step in '+p.stage},'crit');
 /* e) reorder due */
 var W=c.dueWindow,LP=c.lapsedDays;
 add(customers(M).filter(function(x){var d=nd(x.p);return x.rel!=null&&x.rel<=W&&x.rel>=-LP&&!(d&&d>today)}).sort(function(a,b){return a.rel-b.rel}).map(function(x){x.p._due=x.due;return x.p}),'reorder',
  function(p){var d=p._due,r=dnum(d)-T;return r>0?'Reorder due '+fmtD(d,today):r===0?'Reorder due today':'Reorder was due '+fmtD(d,today)+' ('+ago(-r)+')'},
  function(p){var r=dnum(p._due)-T;return r<0?'crit':r===0?'warn':''});
 /* f) Not Now, time to try again */
 add(P.filter(function(p){var d=nd(p);return String(p.stage)==='Not Now'&&d&&d<=today}).sort(byNd),'retry',
  function(p){var r=String(p.noReason||'').trim();return 'Try again'+(r?'. Said no: '+reasonLabel(r):'')},'');
 /* g) new names never contacted, newest added first */
 add(P.filter(function(p){var d=nd(p);return String(p.stage)==='Namelist'&&!pd(p.lastContact)&&!(d&&d>today)})
  .sort(function(a,b){var x=pd(a.added),y=pd(b.added);return x===y?0:!x?1:!y?-1:x<y?1:-1}),'new',function(){return 'New name, not contacted yet'},'');
 out.forEach(function(x){delete x.p._due});
 /* messaged today by a WhatsApp or Instagram tap and not logged with Done yet: stays on Today, on top, so Done is easy to find
    (the tap sets lastContact, which takes new names and quiet Relationship people off the other lists) */
 var last={};M.touch.forEach(function(t){if(t.date===today&&(!last[t.pid]||t.i>last[t.pid].i))last[t.pid]=t});
 var msg=P.filter(function(p){var x=last[String(p.id)];return x&&x.result===TAP_RESULT&&!seen[String(p.id)]&&!(String(p.stage)==='Not Now'&&nd(p)>today)}).map(function(p){
  var x=last[String(p.id)];return {id:String(p.id),p:p,cat:'msg',why:'Messaged'+(x.method==='instagram'?' on Instagram':x.method==='whatsapp'?' on WhatsApp':'')+' today. Tap Done when you know how it went.',tone:''}});
 return msg.concat(out)}

/* the list Today shows: capped at crmcfg.powerHour unless "Show all" is on */
function phShown(list,cfg,all){var cap=Math.max(1,Math.round(+cfg.powerHour||CFG_DEF.powerHour));return {shown:all?list:list.slice(0,cap),cap:cap,total:list.length,more:Math.max(0,list.length-cap)}}

/* ---------- closes in a month: a stagelog line to a closed stage, or a first-ever order (not a backfilled one) ---------- */
/* each person's last stagelog move in a month (by date, then log order): an undone move is not counted */
function lastMoves(M,ym){var s={};M.log.forEach(function(x){var y=s[x.pid];if(x.date.slice(0,7)===ym&&(!y||x.date>y.date||(x.date===y.date&&x.i>y.i)))s[x.pid]=x});return s}
/* a stage close also needs the month's last move to still be closed, or on to Warming Partner */
function closesIn(M,ym){
 var at={},last=lastMoves(M,ym);
 M.log.forEach(function(x){if(x.date.slice(0,7)===ym&&isClosed(x.to)&&M.byId[x.pid]&&(isClosed(last[x.pid].to)||last[x.pid].to==='Warming Partner')){if(!at[x.pid]||x.date<at[x.pid].date)at[x.pid]={date:x.date,via:'stage',to:x.to}}});
 var start=ym+'-01';
 Object.keys(M.orders).forEach(function(pid){
  if(!M.byId[pid])return;
  var O=M.orders[pid].filter(function(o){return o.date});
  if(O.some(function(o){return o.date<start}))return; /* bought before this month: a reorder, not a close */
  var first=O.filter(function(o){return o.src!=='seed'&&o.date.slice(0,7)===ym}).sort(function(a,b){return a.date<b.date?-1:1})[0];
  if(first&&(!at[pid]||first.date<at[pid].date))at[pid]={date:first.date,via:'order',to:''}});
 return Object.keys(at).map(function(id){return {id:id,p:M.byId[id],date:at[id].date,via:at[id].via,to:at[id].to}}).sort(function(a,b){return a.date<b.date?1:a.date>b.date?-1:0})}
/* people whose last move in the month lands in one of the stages */
function movesIn(M,ym,to){var s=lastMoves(M,ym);
 return Object.keys(s).filter(function(id){return to.indexOf(s[id].to)>-1&&M.byId[id]}).map(function(id){return {id:id,p:M.byId[id],date:s[id].date}}).sort(function(a,b){return a.date<b.date?1:-1})}

/* ---------- Pipeline, this month ---------- */
function pipeline(M){
 var today=M.today,ym=today.slice(0,7);
 function st(s){return M.people.filter(function(p){return s.indexOf(String(p.stage))>-1})}
 function byNext(a,b){var x=pd(a.nextDate)||'9999',y=pd(b.nextDate)||'9999';return x<y?-1:x>y?1:nameOf(a).localeCompare(nameOf(b))}
 var names=st(['Namelist']),fresh=names.filter(function(p){return pd(p.added).slice(0,7)===ym}).sort(function(a,b){return pd(a.added)<pd(b.added)?1:-1});
 var older=names.filter(function(p){return pd(p.added).slice(0,7)!==ym}).sort(byNext);
 var later=st(['Not Now']).filter(function(p){return pd(p.nextDate)>today}).sort(byNext);
 return {ym:ym,newToday:M.people.filter(function(p){return pd(p.added)===today}).length,
  cust:{newNames:fresh,older:older,later:later,talking:st(['Relationship']).sort(byNext),presented:st(['Prospect','Closing']).sort(byNext),closed:closesIn(M,ym)},
  build:{warming:st(['Warming Partner']).sort(byNext),partners:movesIn(M,ym,['Partner'])},
  incomplete:ym<=HISTORY_START.slice(0,7)}}

/* ---------- GSV from HQ's teamdata tab (type, period, scope, value, note), written by the team volume update ----------
   GSV for a month = the last 'tov' row (sheet order) for that month with scope 'personal'; rows are appended, so the last wins.
   Values are often text with a decimal comma ("3002,90"). */
function gsvNum(v){
 if(typeof v==='number')return isFinite(v)?v:null;
 var s=String(v==null?'':v).replace(/[\s\u00a0]/g,'');if(!s)return null;
 var c=s.lastIndexOf(','),d=s.lastIndexOf('.');
 if(c>-1&&d>-1){if(c>d)s=s.replace(/\./g,'').replace(',','.');else s=s.replace(/,/g,'')}
 else if(c>-1)s=(s.split(',').length>2)?s.replace(/,/g,''):s.replace(',','.');
 else if(s.split('.').length>2)s=s.replace(/\./g,'');
 if(!/^-?\d+(\.\d+)?$/.test(s))return null;
 return parseFloat(s)}
var GSV_ME='pt. alvacy hana utama';
var MON_ID={jan:1,feb:2,mar:3,apr:4,may:5,mei:5,jun:6,jul:7,aug:8,agu:8,ags:8,agt:8,sep:9,oct:10,okt:10,nov:11,dec:12,des:12};
function lc(v){return String(v==null?'':v).trim().toLowerCase()}
/* a Sheet can turn "2026-12" into a date cell: read either back as yyyy-mm */
function ymOf(v){var s=String(v==null?'':v).trim(),m=/^(\d{4})-(\d{1,2})$/.exec(s);if(m)return m[1]+'-'+('0'+m[2]).slice(-2);return pd(s).slice(0,7)}
/* "per 27 Nov 08:33" or "per 31 Okt" in a tov note: that day in month ym */
function noteDate(note,ym){
 var m=/(\d{1,2})\s+([A-Za-z]{3})/.exec(String(note||''));if(!m)return '';
 var mo=MON_ID[m[2].toLowerCase()],d=+m[1];if(!mo||d<1||d>31)return '';
 var iso=ym.slice(0,4)+'-'+('0'+mo).slice(-2)+'-'+('0'+d).slice(-2);
 return iso.slice(0,7)===ym?iso:''}
function gsvFor(rows,ym){
 var gsv=null,last=null,asOf='';
 (rows||[]).forEach(function(r){
  if(!r)return;var ty=lc(r.type),sc=lc(r.scope);
  if(ty==='tov'&&sc==='personal'&&ymOf(r.period)===ym){var n=gsvNum(r.value);if(n!=null){gsv=n;last=r}}
  else if(ty==='snap'&&sc===GSV_ME){var d=pd(r.period);if(d.slice(0,7)===ym&&d>asOf)asOf=d}
  else if(ty==='pv'&&sc===GSV_ME&&ymOf(r.period)===ym){var a=/asof:(\d{4}-\d{2}-\d{2})/.exec(String(r.note||''));if(a&&a[1].slice(0,7)===ym&&a[1]>asOf)asOf=a[1]}});
 if(last){var nd=noteDate(last.note,ym);if(nd>asOf)asOf=nd}
 if(gsv==null)asOf='';
 return {gsv:gsv,asOf:asOf}}
/* GSV for display: rounded to a whole number, with thousands separators (3002.9 -> "3,003") */
function fmtN(n){n=Math.round(+n||0);try{return n.toLocaleString('en-US',{maximumFractionDigits:0})}catch(e){return String(n)}}

/* ---------- Scoreboard for any month ---------- */
function scoreboard(M,ym){
 var c=M.cfg,inM=function(d){return !!d&&d.slice(0,7)===ym};
 var closes=closesIn(M,ym),G=gsvFor(M.teamdata,ym);
 var chats=M.touch.filter(function(t){return inM(t.date)}).length;
 var L=M.log.filter(function(x){return inM(x.date)&&M.byId[x.pid]});
 var pres=L.filter(function(x){return x.to==='Prospect'||x.to==='Closing'}).length;
 var builders=movesIn(M,ym,['Warming Partner','Partner']).length;
 var newNames=M.people.filter(function(p){return inM(pd(p.added))}).length;
 var orders=0,revenue=0,gv=0;
 Object.keys(M.orders).forEach(function(pid){if(!M.byId[pid])return;M.orders[pid].forEach(function(o){if(o.src!=='seed'&&inM(o.date)){orders++;revenue+=o.amount;gv+=o.gv}})});
 var R={'new':0,talking:1,presented:2,closed:3},g=function(s){return GROUP[s]};
 var conv={newTalk:0,talkPres:0,presClosed:0,saidNo:0};
 L.forEach(function(x){var a=g(x.from),b=g(x.to);
  if(x.to==='Not Now'){conv.saidNo++;return}
  if(!a||!b||R[b]<=R[a])return;
  if(a==='new')conv.newTalk++;else if(a==='talking')conv.talkPres++;else if(a==='presented')conv.presClosed++});
 var src={};closes.forEach(function(x){var s=String(x.p.source||'').trim()||'Not set';(src[s]=src[s]||[]).push(x)});
 var bySource=Object.keys(src).map(function(k){return {source:k,list:src[k]}}).sort(function(a,b){return (a.source==='Not set')-(b.source==='Not set')||b.list.length-a.list.length});
 return {ym:ym,gsv:G.gsv,gsvAsOf:G.asOf,gsvTarget:c.gsvTarget,closes:closes,closeCount:closes.length,closeTarget:c.closeTarget,chats:chats,chatsGoal:c.chatsGoal,presentations:pres,presentationsGoal:c.presentationsGoal,
  newNames:newNames,newNamesGoal:c.newNamesGoal,builders:builders,builderTarget:c.builderTarget,orders:orders,revenue:revenue,gv:gv,conv:conv,bySource:bySource,
  incomplete:ym<=HISTORY_START.slice(0,7)}}
function todayStats(M){
 var t=M.today,ym=t.slice(0,7),s=scoreboard(M,ym);
 return {chatsToday:chatsOn(M,t),presentations:s.presentations,closes:s.closeCount,closeTarget:s.closeTarget,gsv:s.gsv,gsvTarget:s.gsvTarget,settle:settleInfo(t,M.cfg.settleDay)}}
/* Today's GSV cell: big "6,412", label "of 10,000 GSV", and a bar of gsv/target (max 100%). No GSV row yet this month reads 0.
   The target sits in the label, not next to the number, so three cells side by side never wrap on an iPhone.
   No target (0 or missing): "GSV this month". of is still returned (the target as text) but Today no longer shows it.
   The team volume read failed (and no copy on this device), or it is still on its first read: a dash, never a broken cell.
   si (optional, from settleInfo): up to and on the settle day the label reads "of 10,000 GSV · settle by Dec 14"
   ("GSV · settle by Dec 14" with no target); after it, the days left in the month: "of 10,000 GSV · 9 days left",
   "· 1 day left", "· last day" ("GSV this month · 9 days left" with no target). Without si: "of 10,000 GSV" / "GSV this month". */
function gsvCell(gsv,target,err,reading,si){
 var tg=+target||0,has=gsv!=null&&isFinite(+gsv);
 if(!has&&err)return {big:'–',of:'',label:'GSV unavailable',pct:0,win:false};
 if(!has&&reading)return {big:'–',of:'',label:'Reading GSV…',pct:0,win:false};
 var n=has?+gsv:0;
 return {big:fmtN(n),of:fmtN(tg),label:(tg>0?'of '+fmtN(tg)+' GSV':si&&!si.passed?'GSV':'GSV this month')+(!si?'':si.passed?' · '+(si.daysLeftMonth>0?plural(si.daysLeftMonth,'day')+' left':'last day'):' · settle by '+fmtD(si.settleDate)),pct:tg>0?Math.min(100,Math.max(0,Math.round(n/tg*100))):0,win:tg>0&&n>=tg}}
/* ---------- settle points by a day of the month (GSV month still ends on the last day) ----------
   settleDay is kept to 1..28 (a bad or missing value reads as 14). daysLeftMonth counts to the month's last day,
   the same as the Scoreboard always has (Dec 18 -> 13). On the settle day itself daysToSettle is 0. */
function settleInfo(today,settleDay){
 var d=Math.round(+settleDay);if(!(d>=1&&d<=28))d=CFG_DEF.settleDay;
 var y=+today.slice(0,4),m=+today.slice(5,7),day=+today.slice(8,10),dim=new Date(Date.UTC(y,m,0)).getUTCDate();
 return {settleDay:d,settleDate:today.slice(0,8)+('0'+d).slice(-2),daysToSettle:Math.max(0,d-day),passed:day>d,daysLeftMonth:dim-day,daysInMonth:dim}}
/* the Scoreboard's line after "As of … · from your team volume update." for the current month */
function settleLine(si){
 var sd=fmtD(si.settleDate),left=si.daysLeftMonth>0?plural(si.daysLeftMonth,'day')+' left this month.':'Last day of the month.';
 var first=si.passed?'Settle-by date '+sd+' passed':si.daysToSettle===0?'Settle by today ('+sd+')':plural(si.daysToSettle,'day')+' to settle by '+sd;
 return first+' · '+left}
/* Check Apps Script: the CRM app needs crm:3 (Add phone or IG); crm:2 or no number is an older script */
function scriptUpToDate(j){return !!j&&+j.crm>=3}
/* the version a ping answered (0 when it has none) and the version drag and drop on the Pipeline needs */
var DRAG_VER=4;
function scriptVer(j){var v=j?+j.crm:0;return v>0?Math.floor(v):0}

/* ---------- drag and drop on the Pipeline ---------- */
/* the stages each column takes: one (move at once) or several (ask which). Presented's Warming Partner shows under Builders. */
var DROP={'new':['Namelist'],talk:['Relationship'],pres:['Prospect','Closing','Warming Partner'],closed:['Customer','TRME Active','Partner'],wp:['Warming Partner'],partner:['Partner']};
var DROP_NAME={'new':'New',talk:'Talking',pres:'Presented',closed:'Closed',wp:'Warming Partner',partner:'Partner'};
/* a free move (drag and drop): any stage except Not Now (that needs a reason), Merged and the stage they are in. Same rule as crmFreeOk_ in crm.gs. */
function freeOk(from,to){to=String(to==null?'':to);return STAGES.indexOf(to)>-1&&to!=='Not Now'&&to!=='Merged'&&to!==String(from||'')}
/* the stages to offer when a card with this stage is dropped on column col: the column's stages minus the one they are in */
function dropTargets(col,stage){return (DROP[col]||[]).filter(function(s){return freeOk(stage,s)})}
/* does dropping on col ask which stage (more than one stage in that column)? */
function dropAsks(col){return (DROP[col]||[]).length>1}
/* Add phone or IG: the save counts only when Apps Script echoes this person with both phone and ig back */
function contactSaved(j,pid){var p=j&&j.ok&&j.person;return !!p&&typeof p==='object'&&String(p.id)===String(pid)&&('phone' in p)&&('ig' in p)}
/* chats on a day = how many different people have a touchlog line that day (local, not yet saved lines included) */
function chatsOn(M,day){var s={},n=0;M.touch.forEach(function(x){if(x.date===day&&x.pid&&!s[x.pid]){s[x.pid]=1;n++}});return n}
function touchedOn(M,pid,day){pid=String(pid);return M.touch.some(function(x){return x.pid===pid&&x.date===day})}

/* ---------- counting a chat and the Done sheet's save ---------- */
var TAP_RESULT='Messaged',WAIT_CHOICE='Messaged, waiting for reply',WAIT_RESULT='Waiting for reply',WAIT_DAYS=2;
/* tapping WhatsApp or Instagram counts as a chat, once per person per day: the op to send, or null when already counted */
function tapOp(M,pid,method,today){
 pid=String(pid||'');if(!pid||!M.byId[pid]||touchedOn(M,pid,today))return null;
 return {action:'move',op:'set',from:'__op__',personId:pid,set:{lastContact:today},touch:{type:'chat',result:TAP_RESULT,note:'',method:method==='instagram'?'instagram':'whatsapp'}}}
/* the fields the Done sheet saves. o: {result, next, nd (yyyy-mm-dd)}. Waiting keeps their next step and hides them for 2 days;
   any other result clears Waiting. 'Not now' only stamps the contact (the move to Not now sets the rest). */
function doneSet(p,o,today){
 if(o.result===WAIT_CHOICE)return {lastContact:today,waiting:'1',nextDate:addD(today,WAIT_DAYS)};
 var s={lastContact:today};
 if(o.result!=='Not now'){s.nextDate=o.nd;s.nextAction=String(o.next||'').trim()}
 if(String(p.waiting)==='1')s.waiting='';
 return s}

/* ---------- contact again later ---------- */
/* put someone back in the pool for 1, 2 or 3 months: the ops to send, in order. 'no' (the live Apps Script) always means 3 months
   and is refused for someone already in Not Now, so other months add an op set, and Not Now people get only the op set. */
function restOps(p,months,reason,today){
 var pid=String(p.id),nd=addM(today,months);
 function set(s){return {action:'move',op:'set',from:'__op__',personId:pid,set:s}}
 if(String(p.stage)==='Not Now')return [set({nextDate:nd,nextAction:'Try again',noReason:reason||(REASONS.indexOf(String(p.noReason||'').trim().toLowerCase())>-1?String(p.noReason).trim().toLowerCase():'other'),waiting:''})];
 var out=[{action:'no',personId:pid,from:String(p.stage||''),reason:reason||'other'}];
 if(months!==3)out.push(set({nextDate:nd}));
 return out}
/* queue items with dep=<id of another item> only make sense if that one is saved: drop them with it */
function dropDeps(q,id){return q.filter(function(x){return x.dep!==id})}
/* the waiting changes on top of a copy of the tabs; a change whose parent no longer applies is left out too */
function applyQueue(tabs,q,today){var bad={};q.forEach(function(it){if(bad[it.dep]||applyOp(tabs,it.b,today).error)bad[it.id]=1});return tabs}

/* ---------- app updates ---------- */
/* a new service worker took over: what to do. hadCtl: the page already had one when it opened (false on the very first
   install, which is not a new version); done: already reloaded or asked once; busy: a sheet is open (typing could be lost).
   'none', 'reload' now, or 'wait' (tell them, and reload once the sheet is closed and the app opens again). */
function updateAction(hadCtl,done,busy){if(!hadCtl||done)return 'none';return busy?'wait':'reload'}

/* ---------- search ---------- */
function search(people,q,max){
 q=String(q||'').trim().toLowerCase();if(!q)return [];
 var dq=q.replace(/\D/g,''),out=[];
 people.forEach(function(p){
  var n=String(p.name||'').toLowerCase(),k=String(p.nick||'').toLowerCase(),ig=igN(p.ig).toLowerCase(),ph=String(p.phone||'').replace(/\D/g,''),s=-1;
  if(n.indexOf(q)===0||k.indexOf(q)===0)s=0;else if(n.indexOf(q)>-1||k.indexOf(q)>-1)s=1;else if(ig&&ig.indexOf(q.replace(/^@/,''))>-1)s=2;
  else if(dq.length>=4&&ph&&(ph.indexOf(dq)>-1||phoneN(ph).indexOf(phoneN(dq))>-1))s=3;
  if(s>-1)out.push({p:p,s:s})});
 return out.sort(function(a,b){return a.s-b.s||nameOf(a.p).localeCompare(nameOf(b.p))}).slice(0,max||40).map(function(x){return x.p})}

/* ---------- applying a change to a local copy (pending changes show at once; the Sheet stays the truth) ---------- */
/* same rules as crmApply_ in crm.gs */
function applyMove(row,b,today){
 var from=String(row.stage||''),name=String(row.name||'').trim()||'This person',set={},to,reason='';
 if(b.from!=null&&b.from!==''&&String(b.from)!==from)return {error:'changed',stage:from,message:name+' is in '+(from||'no stage')+' now, not '+b.from+'. Refresh and try again.'};
 if(b.action==='move'){
  var ups=(UP[from]||[]).slice();
  if(b.free===true){to=String(b.toStage==null?'':b.toStage);if(!freeOk(from,to))return {error:'bad-stage',message:name+' cannot be moved from '+(from||'no stage')+' to '+(to||'no stage')+'.'}}
  else if(b.toStage!=null&&b.toStage!==''){to=String(b.toStage);if(STAGES.indexOf(to)<0||ups.indexOf(to)<0)return {error:'bad-stage',message:name+' cannot move from '+(from||'no stage')+' to '+to+'.'}}
  else{if(!ups.length)return {error:'no-next',message:name+' is already a '+from+'. There is no next stage.'};to=ups[0]}
  set.stage=to;set.lastContact=today;set.noReason='';
  var nd=pd(row.nextDate);if(!nd||nd<=today)set.nextDate=addD(today,CAD[to]||14);
 }else if(b.action==='no'){
  reason=String(b.reason||'').toLowerCase();
  if(REASONS.indexOf(reason)<0)return {error:'bad-reason',message:'Pick a reason: not interested, money, timing or other.'};
  if(from==='Not Now')return {error:'bad-stage',message:name+' is already in Not Now.'};
  to='Not Now';set.stage=to;set.noReason=reason;set.nextDate=addM(today,3);set.nextAction='Try again';set.waiting='';
 }else return {error:'bad-request',message:'Unknown action.'};
 return {set:set,line:{date:today,personId:String(row.id||''),name:String(row.name||''),from:from,to:to,reason:reason,via:b.via||'hq'}}}
var SET_KEYS=['nextDate','nextAction','lastContact','source','hot','waiting','noReason','phone','ig'];
/* Add phone or IG: the same rules as crmSetFields_ in crm.gs. Phone is kept as typed (trimmed) but needs 8 to 15 digits once spaces,
   dashes, dots, brackets and a leading + are taken out. Instagram is kept as the bare username. '' means "clear it". */
function phoneCheck(v){var t=String(v==null?'':v).trim();if(!t)return {v:''};var d=t.replace(/[\s\-.()\[\]]/g,'').replace(/^\+/,'');
 return /^\d{8,15}$/.test(d)?{v:t}:{error:'bad-phone',message:'The phone number should have 8 to 15 digits, like 0812 3456 7890.'}}
function igClean(v){return String(v==null?'':v).trim().replace(/^https?:\/\//i,'').replace(/^www\./i,'').replace(/^instagram\.com\//i,'').replace(/[?#].*$/,'').replace(/\/+$/,'').replace(/^@+/,'')}
function igCheck(v){var g=igClean(v);if(!g)return {v:''};
 return /^[A-Za-z0-9._]{1,30}$/.test(g)?{v:g}:{error:'bad-ig',message:'The Instagram username can only have letters, numbers, dots and underscores (up to 30).'}}
/* the Add phone or IG form: {set:{phone,ig}} or {error,message}; at least one of the two */
function contactCheck(phone,ig){
 if(!String(phone==null?'':phone).trim()&&!igClean(ig))return {error:'empty',message:'Fill in a phone number or an Instagram username.'};
 var a=phoneCheck(phone);if(a.error)return a;var b=igCheck(ig);if(b.error)return b;
 return {set:{phone:a.v,ig:b.v}}}
/* tabs: {people,purchases,touchlog,stagelog} arrays of row objects; changed rows are copied, never edited in place */
function applyOp(tabs,b,today){
 var P=tabs.people,ix=-1,pid=String(b.personId||'');
 for(var i=0;i<P.length;i++)if(String(P[i].id)===pid&&String(P[i].stage)!=='Merged'){ix=i;break}
 if(b.op==='ping')return {ok:true};
 if(ix<0)return {error:'not-found',message:'This person is not in the people tab any more.'};
 var row=Object.assign({},P[ix]);
 if(b.action==='move'&&!b.op||b.action==='no'){
  var r=applyMove(row,b,today);if(r.error)return r;
  Object.keys(r.set).forEach(function(k){row[k]=r.set[k]});P[ix]=row;tabs.stagelog.push(r.line);return {ok:true,person:row}}
 if(b.op==='set'){
  var s=b.set||{};Object.keys(s).forEach(function(k){if(SET_KEYS.indexOf(k)<0)return;row[k]=(k==='nextDate'||k==='lastContact')?pd(s[k]):String(s[k]==null?'':s[k])});
  P[ix]=row;
  if(b.touch)tabs.touchlog.push({id:b.tid||'local',pid:pid,date:today,type:String(b.touch.type||''),result:String(b.touch.result||''),note:String(b.touch.note||''),method:String(b.touch.method||''),interest:''});
  return {ok:true,person:row}}
 if(b.op==='order'){
  if(tabs.purchases.some(function(x){return String(x.id)===String(b.oid)}))return {ok:true,dup:true};
  var d=pd(b.date)||today;
  tabs.purchases.push({id:String(b.oid),pid:pid,date:d,product:String(b.product||''),qty:String(b.qty||''),days:String(b.days||''),gv:String(b.gv||''),amount:String(b.amount||''),note:String(b.note||''),src:'crm'});
  var lo=pd(row.lastOrder);if(!lo||d>lo)row.lastOrder=d;
  var st=String(row.stage||'');
  if(b.markCustomer&&['Customer','TRME Active','Partner','Warming Partner'].indexOf(st)<0){row.stage='Customer';row.lastContact=today;tabs.stagelog.push({date:today,personId:pid,name:String(row.name||''),from:st,to:'Customer',reason:'',via:'crm'})}
  P[ix]=row;return {ok:true,person:row}}
 return {error:'bad-request',message:'Unknown CRM op.'}}

if(typeof module!=='undefined')module.exports={STAGES:STAGES,UP:UP,CAD:CAD,CLOSED:CLOSED,REASONS:REASONS,CFG_DEF:CFG_DEF,HISTORY_START:HISTORY_START,
 pd:pd,dnum:dnum,diso:diso,addD:addD,addM:addM,todayIn:todayIn,monthShift:monthShift,monthName:monthName,fmtD:fmtD,ago:ago,
 phoneN:phoneN,igN:igN,waUrl:waUrl,igUrl:igUrl,nameOf:nameOf,num:num,fmtRp:fmtRp,cycle:cycle,cfgFrom:cfgFrom,cfgRows:cfgRows,gsvNum:gsvNum,gsvFor:gsvFor,fmtN:fmtN,isLive:isLive,model:model,
 isOpen:isOpen,isClosed:isClosed,stalledDays:stalledDays,isWaiting:isWaiting,tone:tone,nextLine:nextLine,reorderOf:reorderOf,customers:customers,customerGroups:customerGroups,
 powerHour:powerHour,chatsOn:chatsOn,touchedOn:touchedOn,tapOp:tapOp,doneSet:doneSet,TAP_RESULT:TAP_RESULT,WAIT_CHOICE:WAIT_CHOICE,WAIT_RESULT:WAIT_RESULT,phShown:phShown,closesIn:closesIn,movesIn:movesIn,pipeline:pipeline,scoreboard:scoreboard,todayStats:todayStats,search:search,applyMove:applyMove,applyOp:applyOp,SET_KEYS:SET_KEYS,
 phoneCheck:phoneCheck,igClean:igClean,igCheck:igCheck,contactCheck:contactCheck,gsvCell:gsvCell,settleInfo:settleInfo,settleLine:settleLine,scriptUpToDate:scriptUpToDate,contactSaved:contactSaved,updateAction:updateAction,
 DRAG_VER:DRAG_VER,scriptVer:scriptVer,DROP:DROP,DROP_NAME:DROP_NAME,freeOk:freeOk,dropTargets:dropTargets,dropAsks:dropAsks,reasonLabel:reasonLabel,restOps:restOps,dropDeps:dropDeps,applyQueue:applyQueue};
