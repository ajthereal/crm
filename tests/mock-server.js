/* Test server for the CRM app, no dependencies.
   node tests/mock-server.js [--old] [--v3] [--nobatch] [--port=8787]
   - http://localhost:8787/crm/  serves this repo (the app)
   - http://localhost:8787/exec  acts like the Apps Script web app, with made-up people in memory (secret code: demo)
   --old      acts like the Apps Script before the CRM update: op set/order/ping answer the old "not __op__" error
   --v3       acts like the crm script before drag and drop (ping says crm:3, free moves are refused)
   --nobatch  acts like an older Apps Script without names= (the app then reads the tabs one by one)
   Switch at runtime: GET /__mock?old=1 or ?old=0, ?v3=1 or ?v3=0, GET /__mock?reset=1 for fresh data, GET /__mock?fail=1 to make the next request fail.
   The op rules come from apps-script/crm.gs itself (loaded with vm), so the mock and the real script agree. Made-up names only. */
'use strict';
var http=require('http'),fs=require('fs'),path=require('path'),vm=require('vm'),url=require('url');
var ROOT=path.join(__dirname,'..');
var ARGS=process.argv.slice(2);
var OPT={old:ARGS.indexOf('--old')>-1,nobatch:ARGS.indexOf('--nobatch')>-1,v3:ARGS.indexOf('--v3')>-1,port:+((ARGS.filter(function(a){return a.indexOf('--port=')===0})[0]||'').slice(7))||+process.env.PORT||8787,fail:0};
var TOKEN='demo';

/* ---- crm.gs pure helpers ---- */
var ctx={console:console,Date:Date,JSON:JSON,Math:Math,Object:Object,Array:Array,String:String,Number:Number};
vm.createContext(ctx);vm.runInContext(fs.readFileSync(path.join(ROOT,'apps-script','crm.gs'),'utf8'),ctx);
var G=function(n){return vm.runInContext(n,ctx)};
var crmApply_=G('crmApply_'),crmSetFields_=G('crmSetFields_'),crmTouchRow_=G('crmTouchRow_'),crmOrderRow_=G('crmOrderRow_'),crmOrderPlan_=G('crmOrderPlan_'),crmDate_=G('crmDate_');

function todayJkt(){var f=new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Jakarta',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date()),o={};f.forEach(function(x){o[x.type]=x.value});return o.year+'-'+o.month+'-'+o.day}
function add(iso,n){var p=iso.split('-');return new Date(Date.UTC(+p[0],+p[1]-1,+p[2])+n*864e5).toISOString().slice(0,10)}
var DN=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'],MN=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
function longFmt(iso){var d=new Date(iso+'T00:00:00Z');return DN[d.getUTCDay()]+' '+MN[d.getUTCMonth()]+' '+('0'+d.getUTCDate()).slice(-2)+' '+d.getUTCFullYear()+' 00:00:00 GMT+0700 (Western Indonesia Time)'}

/* ---- made-up data, dated around today ---- */
var DB;
function seed(){
 var T=todayJkt(),M1=T.slice(0,8)+'01',r=12345;
 function rnd(){r=(r*16807)%2147483647;return r/2147483647}
 function pick(a){return a[Math.floor(rnd()*a.length)]}
 var FN=['Ayu','Budi','Citra','Dewi','Eko','Fajar','Gita','Hana','Indra','Joko','Kartika','Lina','Made','Nadia','Oka','Putri','Rangga','Sari','Tono','Umi','Vina','Wahyu','Yuni','Zaki','Agus','Bella','Cahya','Dimas','Elsa','Feri'];
 var LN=['Test','Contoh','Sample','Demo','Mock','Dummy'];
 var plan=[['Namelist',16],['Relationship',8],['Prospect',7],['Closing',5],['Warming Partner',3],['Partner',2],['TRME Active',3],['Customer',11],['Not Now',5],['Merged',3]];
 var people=[],n=0;
 plan.forEach(function(pl){for(var i=0;i<pl[1];i++){
  n++;var st=pl[0],nm=FN[(n*7)%FN.length]+' '+LN[n%LN.length]+(n>30?' '+n:''),id=nm.toLowerCase().replace(/[^a-z0-9]+/g,'-');
  var p={id:id,name:nm,stage:st,tags:'',market:pick(['Jakarta','Bandung','Singapore','Surabaya']),phone:'',lastContact:'',lastOrder:'',nextDate:'',nextAction:'',hot:'',notes:'',verify:'',trmeStart:'',
   sponsor:'',birthday:'',email:'',sentDate:'',waiting:'',exposures:'',nick:'',ig:'',added:'',noReason:''};
  var k=rnd();
  if(k<.55)p.phone=pick(['0812','0813','0857','+62 811'])+'-'+Math.floor(1000+rnd()*8999)+'-'+Math.floor(1000+rnd()*8999);else if(k<.65)p.phone=String(Math.floor(81000000+rnd()*8999999));
  if(rnd()<.45)p.ig='@'+nm.split(' ')[0].toLowerCase()+'.'+Math.floor(rnd()*99);
  if(n%9===0)p.nick=nm.split(' ')[0]+'y';
  p.added=rnd()<.4?add(T,-Math.floor(rnd()*(+T.slice(8,10)-1))):add(T,-30-Math.floor(rnd()*200));
  if(n%11===0)p.added='';
  if(st==='Namelist'){if(i%3)p.lastContact='';else{p.lastContact=add(T,-Math.floor(rnd()*30));p.nextDate=add(T,Math.floor(rnd()*10)-5);p.nextAction='Say hi'}}
  else if(st==='Relationship'){p.lastContact=add(T,-Math.floor(rnd()*90));p.nextDate=i%3===0?'':add(T,Math.floor(rnd()*14)-6);p.nextAction=p.nextDate?'Check in':''}
  else if(st==='Prospect'||st==='Closing'||st==='Warming Partner'){p.lastContact=add(T,-Math.floor(rnd()*25));p.nextDate=i%4===3?'':add(T,Math.floor(rnd()*8)-4);p.nextAction=p.nextDate?pick(['Send TRME video','Follow up on price','Invite to Zoom','Show before/after']):'';if(i===0)p.hot='1'}
  else if(st==='Not Now'){p.lastContact=add(T,-100);p.nextDate=add(T,i<3?-Math.floor(rnd()*10):20);p.nextAction='Try again';p.noReason=pick(['money','timing','not interested'])}
  else if(st==='Merged'){p.notes='Merged into '+people[0].id+'.'}
  else{p.lastContact=add(T,-Math.floor(rnd()*40));if(i%5!==4)p.lastOrder=add(T,-Math.floor(rnd()*150));if(st==='TRME Active')p.trmeStart=add(T,-20*(i+1))}
  if(n%8===0&&p.lastContact)p.lastContact=longFmt(p.lastContact);   /* a Sheet date cell, long form */
  if(n%13===0&&p.nextDate)p.nextDate=longFmt(p.nextDate);
  if(n===5||n===20){p.waiting='1';p.nextDate=add(T,5)}
  if(rnd()<.3&&st!=='Namelist')p.source=pick(['Instagram','Referral','Tennis','Quiz']);
  people.push(p)}});
 /* a same-name pair where one row is Merged (must be ignored everywhere) */
 people[people.length-1].name=people[0].name;
 var purchases=[],pn=0;
 function pur(pid,date,product,qty,amount,gv,src){pn++;purchases.push({id:src==='seed'?'seed-'+pid:'p'+pn,pid:pid,date:date,product:product,qty:qty,days:'',gv:gv,amount:amount,note:'',src:src})}
 people.forEach(function(p,i){if(!p.lastOrder)return;var lo=crmDate_(p.lastOrder);pur(p.id,lo,'','','','','seed');
  if(i%2===0){pur(p.id,add(lo,-95),'ageLOC TRME kit','1','3500000','100','');pur(p.id,add(lo,-200),'R2','2','900000','30','')}
  if(i%3===0)pur(p.id,add(T,-Math.floor(rnd()*10)),'Duo','1','1200000','40','crm')});
 /* a brand-new customer this month: first order logged in HQ, no earlier orders */
 var nc=people.filter(function(p){return p.stage==='Customer'&&!p.lastOrder})[0];
 if(nc){pur(nc.id,M1<T?add(T,-1):T,'ageLOC TRME kit','1','3500000','100','');nc.lastOrder=M1<T?add(T,-1):T}
 /* VIP: many orders this year */
 var vip=people.filter(function(p){return p.stage==='Customer'})[1];
 for(var v=1;v<=4;v++)pur(vip.id,add(T,-v*40),'R2','1','2000000','60','');
 /* a merged person's purchase (ignored) */
 pur(people[people.length-1].id,add(T,-3),'R2','1','500000','10','crm');
 var touchlog=[],tn=0;
 people.forEach(function(p,i){if(p.stage==='Merged'||!p.lastContact)return;if(i%2===0){tn++;touchlog.push({id:'t'+tn,pid:p.id,date:crmDate_(p.lastContact),type:'Follow-up',result:pick(['Replied','No reply','Meeting set']),note:'',method:'whatsapp',interest:''})}});
 for(var t=0;t<3;t++){tn++;touchlog.push({id:'t'+tn,pid:people[20+t].id,date:T,type:'chat',result:'Replied',note:'',method:'instagram',interest:''})}
 var stagelog=[];
 function sl(d,p,from,to,reason){stagelog.push({date:d,personId:p.id,name:p.name,from:from,to:to,reason:reason||'',via:'hq'})}
 var y=M1<T?add(T,-1):T;
 people.forEach(function(p){
  if(p.stage==='Relationship'&&stagelog.length<3)sl(y,p,'Namelist','Relationship');
  if(p.stage==='Closing'&&stagelog.filter(function(x){return x.to==='Closing'}).length<2)sl(T,p,'Prospect','Closing');
  if(p.stage==='TRME Active'&&stagelog.filter(function(x){return x.to==='TRME Active'}).length<1)sl(y,p,'Closing','TRME Active');
  if(p.stage==='Partner'&&stagelog.filter(function(x){return x.to==='Partner'}).length<1)sl(T,p,'Warming Partner','Partner');
  if(p.stage==='Not Now'&&stagelog.filter(function(x){return x.to==='Not Now'}).length<1)sl(T,p,'Prospect','Not Now','money')});
 sl(T,people[people.length-1],'Closing','Customer');   /* a Merged person's close: ignored */
 var crmcfg=[{key:'closeTarget',value:'10'},{key:'powerHour',value:'15'},{key:'sources',value:'Instagram,WhatsApp,Referral,Quiz,Event,Tennis,Church,Other'}];
 var teamdata=[{type:'tov',period:'2026-12',scope:'personal',value:'66,00',note:''},{type:'snap',period:'2026-12-13',scope:'PT. ALVACY HANA UTAMA',value:'66,00',note:''}];
 DB={people:people,purchases:purchases,touchlog:touchlog,stagelog:stagelog,crmcfg:crmcfg,teamdata:teamdata};
}
seed();

/* ---- the fake Apps Script ---- */
function tab(n){return DB[n]||(DB[n]=[])}
function findRow(pid){var P=tab('people');for(var i=0;i<P.length;i++)if(String(P[i].id)===pid)return P[i];return null}
function doGet(q){
 if(q.token!==TOKEN)return {error:'token'};
 if(q.names&&!OPT.nobatch){var t={};String(q.names).split(',').forEach(function(n){n=n.trim();if(n)t[n]={rows:JSON.parse(JSON.stringify(tab(n)))}});return {ok:true,tabs:t}}
 return {rows:JSON.parse(JSON.stringify(tab(q.name)))}}
function action(b){
 var today=todayJkt(),pid=String(b.personId==null?'':b.personId);
 if(b.op&&!OPT.old)return op(b,today,pid);
 var row=findRow(pid);
 if(!row)return {error:'not-found',message:'This person is not in the people tab any more. Refresh the widget.'};
 var res=crmApply_(row,{action:b.action,toStage:b.toStage,from:b.from,reason:b.reason,via:'hq',free:b.free===true&&!OPT.v3},today);
 if(res.error)return JSON.parse(JSON.stringify(res));
 Object.keys(res.set).forEach(function(k){row[k]=String(res.set[k])});
 tab('stagelog').push(JSON.parse(JSON.stringify(res.line)));
 return {ok:true,person:{id:res.line.personId,name:res.line.name,from:res.line.from,to:res.line.to}}}
function op(b,today,pid){
 if(b.op==='ping')return {ok:true,crm:OPT.v3?3:4};
 if(b.op==='set'){
  var v=crmSetFields_(b.set);if(v.error)return JSON.parse(JSON.stringify(v));
  var row=findRow(pid);if(!row||row.stage==='Merged')return {error:'not-found',message:'This person is not in the people tab any more. Refresh and try again.'};
  Object.keys(v.set).forEach(function(k){row[k]=v.set[k]});
  var t=crmTouchRow_(b.touch,pid,today,'crm'+Date.now());if(t)tab('touchlog').push(JSON.parse(JSON.stringify(t)));
  var person={id:pid};Object.keys(v.set).forEach(function(k){person[k]=v.set[k]});return {ok:true,person:person}}
 if(b.op==='order'){
  var o=crmOrderRow_(b,today);if(o.error)return JSON.parse(JSON.stringify(o));
  if(tab('purchases').some(function(x){return String(x.id)===o.row.id}))return {ok:true,dup:true};
  var r=findRow(o.row.pid);if(!r||r.stage==='Merged')return {error:'not-found',message:'This person is not in the people tab any more. Refresh and try again.'};
  tab('purchases').push(JSON.parse(JSON.stringify(o.row)));
  var plan=crmOrderPlan_(r,o.row,b.markCustomer,today);
  Object.keys(plan.set).forEach(function(k){r[k]=plan.set[k]});
  if(plan.line)tab('stagelog').push(JSON.parse(JSON.stringify(plan.line)));
  return {ok:true,order:JSON.parse(JSON.stringify(o.row)),stage:plan.stage}}
 return {error:'bad-request',message:'Unknown CRM op.'}}
function doPost(b){
 if(!b||typeof b!=='object')return {error:'bad-request'};
 if((b.action==='move'||b.action==='no')&&b.token===TOKEN)return action(b);
 if(b.token!==TOKEN)return {error:'token'};
 if(typeof b.name!=='string'||!b.name||!Array.isArray(b.rows))return {error:'bad-request'};
 var had=tab(b.name).length;
 if(typeof b.base==='number'&&had!==b.base)return {error:'stale'};
 if(!b.rows.length&&had>=2&&!b.force)return {error:'empty-refused',had:had};
 var h=[];b.rows.forEach(function(r){Object.keys(r).forEach(function(k){if(h.indexOf(k)<0)h.push(k)})});
 DB[b.name]=b.rows.map(function(r){var o={};h.forEach(function(k){o[k]=r[k]==null?'':String(r[k])});return o});
 return {ok:true}}

/* ---- http ---- */
var MIME={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png','.woff2':'font/woff2','.webmanifest':'application/manifest+json','.json':'application/json','.txt':'text/plain; charset=utf-8','.md':'text/plain; charset=utf-8'};
function send(res,code,type,body){res.writeHead(code,{'Content-Type':type,'Cache-Control':'no-store'});res.end(body)}
function json(res,o){send(res,200,'application/json',JSON.stringify(o))}
var server=http.createServer(function(req,res){
 var u=url.parse(req.url,true),p=decodeURIComponent(u.pathname);
 if(p==='/exec'){
  if(OPT.fail>0){OPT.fail--;req.destroy();return}
  if(req.method==='GET')return setTimeout(function(){json(res,doGet(u.query))},120);
  if(req.method==='POST'){var body='';req.on('data',function(c){body+=c});req.on('end',function(){var b;try{b=JSON.parse(body)}catch(e){return json(res,{error:'bad-request'})}
   setTimeout(function(){try{json(res,doPost(b))}catch(e){json(res,{error:'server',message:String(e)})}},150)});return}
  return send(res,405,'text/plain','')}
 if(p==='/__mock'){if('old' in u.query)OPT.old=u.query.old==='1';if('nobatch' in u.query)OPT.nobatch=u.query.nobatch==='1';if('v3' in u.query)OPT.v3=u.query.v3==='1';if(u.query.reset)seed();if(u.query.fail)OPT.fail=+u.query.fail||1;
  return json(res,{old:OPT.old,nobatch:OPT.nobatch,v3:OPT.v3,people:DB.people.length,purchases:DB.purchases.length,touchlog:DB.touchlog.length,stagelog:DB.stagelog.length,crmcfg:DB.crmcfg})}
 if(p==='/'||p==='/crm'){res.writeHead(302,{Location:'/crm/'});return res.end()}
 if(p.indexOf('/crm/')!==0)return send(res,404,'text/plain','Not found');
 var rel=p.slice(5)||'index.html',file=path.normalize(path.join(ROOT,rel));
 if(file.indexOf(ROOT)!==0||rel.indexOf('..')>-1||/(^|\/)\.git(\/|$)/.test(rel))return send(res,403,'text/plain','No');
 fs.stat(file,function(err,st){
  if(!err&&st.isDirectory())file=path.join(file,'index.html');
  fs.readFile(file,function(e,data){if(e)return send(res,404,'text/plain','Not found');send(res,200,MIME[path.extname(file)]||'application/octet-stream',data)})})});
server.listen(OPT.port,function(){
 console.log('CRM test server: http://localhost:'+OPT.port+'/crm/');
 console.log('Fake Apps Script: http://localhost:'+OPT.port+'/exec  secret code: '+TOKEN+(OPT.old?'  (acting like the OLD script)':'')+(OPT.nobatch?'  (no batch read)':''));
 console.log(DB.people.length+' people, '+DB.purchases.length+' orders, '+DB.touchlog.length+' contacts, '+DB.stagelog.length+' stage lines. Today in Jakarta: '+todayJkt())});
