/* node tests/logic.test.js : the CRM's pure logic (js/logic.js) and the pure and Sheet parts of apps-script/crm.gs.
   No dependencies. Made-up names only. Today is fixed at 2026-12-18 (Jakarta). */
'use strict';
var assert=require('assert'),fs=require('fs'),vm=require('vm'),path=require('path');
var L=require('../js/logic.js');
var pass=0,fail=0;
function t(name,fn){try{fn();pass++}catch(e){fail++;console.log('FAIL '+name+'\n  '+(e&&e.message||e).split('\n').join('\n  '))}}
var eq=assert.deepStrictEqual,ok=assert.ok;
var TD='2026-12-18';
function P(o){return Object.assign({id:'',name:'',stage:'Namelist',phone:'',ig:'',lastContact:'',lastOrder:'',nextDate:'',nextAction:'',hot:'',waiting:'',nick:'',added:'',noReason:'',source:''},o)}
function mk(tabs,today){return L.model(Object.assign({people:[],purchases:[],touchlog:[],stagelog:[],crmcfg:[]},tabs),today||TD)}
function ids(a){return a.map(function(x){return x.id||String(x.p?x.p.id:x)})}

/* ---------- dates ---------- */
t('pd reads yyyy-mm-dd, short parts and the long Sheet form',function(){
 eq(L.pd('2026-12-05'),'2026-12-05');eq(L.pd('2026-1-5'),'2026-01-05');
 eq(L.pd('Thu Nov 26 2026 00:00:00 GMT+0700 (Western Indonesia Time)'),'2026-11-26');
 eq(L.pd('Tue Oct 13 2026 00:00:00 GMT+0700'),'2026-10-13');eq(L.pd('Dec 3, 2026'),'2026-12-03');
 eq(L.pd(''),'');eq(L.pd(null),'');eq(L.pd('soon'),'');eq(L.pd('2026-12-05T10:00:00Z'),'2026-12-05')});
t('todayIn uses Jakarta time, not the device',function(){
 eq(L.todayIn(new Date('2026-12-17T16:59:00Z')),'2026-12-17');eq(L.todayIn(new Date('2026-12-17T17:00:00Z')),'2026-12-18')});
t('addD, addM (clamps to the month end), monthShift, fmtD',function(){
 eq(L.addD('2026-12-30',3),'2027-01-02');eq(L.addM('2026-11-30',3),'2027-02-28');eq(L.addM('2027-11-30',3),'2028-02-29');
 eq(L.monthShift('2026-01',-1),'2025-12');eq(L.monthShift('2026-12',1),'2027-01');eq(L.monthName('2026-12'),'December 2026');
 eq(L.fmtD('2026-12-20',TD),'Dec 20');eq(L.fmtD('2027-01-02',TD),'Jan 2, 2027');eq(L.fmtD('',TD),'')});
t('phone and Instagram links follow the crm.gs rules',function(){
 eq(L.phoneN('0812-3456-789'),'628123456789');eq(L.phoneN('9123 4567'),'6591234567');eq(L.phoneN('+62 0812 111'),'62812111');eq(L.phoneN('812 333'),'62812333');eq(L.phoneN(''),'');
 eq(L.igN('https://www.instagram.com/some.one/?hl=en'),'some.one');eq(L.igN('@@ab_c '),'ab_c');
 eq(L.waUrl({phone:'0812 1'}),'https://wa.me/628121');eq(L.igUrl({ig:'@x.y'}),'https://instagram.com/x.y');eq(L.waUrl({phone:''}),'')});
t('num reads amounts in any form, fmtRp writes Rp id-ID without decimals',function(){
 eq(L.num('1500000'),1500000);eq(L.num('1.500.000'),1500000);eq(L.num('Rp 1,500,000'),1500000);eq(L.num('1500000.0'),1500000);eq(L.num(''),0);
 var s=L.fmtRp(1500000);ok(/^Rp\s?1\.500\.000$/.test(s),s);ok(!/,\d/.test(L.fmtRp(2500.4)))});
t('cfgFrom: defaults, overrides, bad values ignored, source list',function(){
 var c=L.cfgFrom([{key:'closeTarget',value:'12'},{key:'powerHour',value:'abc'},{key:'sources',value:'A, B ,,C'},{key:'other',value:'1'}]);
 eq(c.closeTarget,12);eq(c.powerHour,15);eq(c.vipAmount,5000000);eq(c.sourceList,['A','B','C']);eq(c.lapsedDays,60);eq(c.gsvTarget,10000);
 var rows=L.cfgRows(c);eq(rows.filter(function(r){return r.key==='sources'})[0].value,'A,B,C');eq(rows.length,13);
 eq(rows.filter(function(r){return r.key==='gsvTarget'})[0].value,'10000');eq(L.cfgFrom([{key:'gsvTarget',value:'12000'}]).gsvTarget,12000)});

/* ---------- power hour ---------- */
var PH=[
 P({id:'n-old',name:'New Old',stage:'Namelist',added:'2026-11-02'}),
 P({id:'n-new',name:'New Fresh',stage:'Namelist',added:'2026-12-15'}),
 P({id:'n-none',name:'New Undated',stage:'Namelist'}),
 P({id:'retry',name:'Retry',stage:'Not Now',nextDate:'2026-12-10',noReason:'money'}),
 P({id:'retry-later',name:'Retry Later',stage:'Not Now',nextDate:'2027-02-01'}),
 P({id:'cust',name:'Cust',stage:'Customer'}),
 P({id:'stall-c',name:'Stall C',stage:'Closing',lastContact:'2026-12-01'}),
 P({id:'stall-r',name:'Stall R',stage:'Relationship',lastContact:'2026-09-01'}),
 P({id:'fine-r',name:'Fine R',stage:'Relationship',lastContact:'2026-12-01'}),
 P({id:'today',name:'Today',stage:'Prospect',nextDate:'2026-12-18',nextAction:'Call'}),
 P({id:'over',name:'Over',stage:'Relationship',nextDate:'2026-12-15',nextAction:'Send TRME video'}),
 P({id:'over2',name:'Over Two',stage:'Prospect',nextDate:'Mon Dec 14 2026 00:00:00 GMT+0700 (Western Indonesia Time)'}),
 P({id:'hot',name:'Hot',stage:'Closing',nextDate:'2026-12-16',nextAction:'Ask for the order'}),
 P({id:'hotflag',name:'Hot Flag',stage:'Prospect',hot:'1',nextDate:'2026-12-18'}),
 P({id:'wait',name:'Wait',stage:'Closing',waiting:'1',nextDate:'2026-12-25',lastContact:'2026-11-01'}),
 P({id:'wait-due',name:'Wait Due',stage:'Prospect',waiting:'1',nextDate:'2026-12-17'}),
 P({id:'future',name:'Future',stage:'Closing',nextDate:'2026-12-30'}),
 P({id:'closed-over',name:'Closed Over',stage:'Customer',nextDate:'2026-12-01'}),
 P({id:'gone',name:'Gone',stage:'Merged',nextDate:'2026-12-01'}),
 P({id:'n-contacted',name:'Contacted',stage:'Namelist',lastContact:'2026-12-10',added:'2026-12-16'})];
var PHP=[{id:'o1',pid:'cust',date:'2026-11-20',product:'R2',src:''},{id:'o2',pid:'closed-over',date:'2026-06-01',product:'R2',src:''}];
t('power hour: hot, overdue, due today, stalled, reorder, try again, new names, in that order',function(){
 var L1=L.powerHour(mk({people:PH,purchases:PHP}));
 eq(ids(L1),['hot','hotflag','over2','over','wait-due','today','stall-c','stall-r','cust','retry','n-new','n-old','n-none']);
 eq(L1.map(function(x){return x.cat}),['hot','hot','overdue','overdue','overdue','today','stalled','stalled','reorder','retry','new','new','new'])});
t('power hour: reasons in plain words',function(){
 var by={};L.powerHour(mk({people:PH,purchases:PHP})).forEach(function(x){by[x.id]=x});
 eq(by.over.why,'3 days overdue: Send TRME video');eq(by.over.tone,'crit');
 eq(by.hot.why,'Hot. 2 days overdue: Ask for the order');eq(by.hotflag.why,'Hot. Due today');eq(by.hotflag.tone,'warn');
 eq(by.today.why,'Due today: Call');eq(by['stall-c'].why,'Stalled 17 days in Closing');
 eq(by.cust.why,'Reorder due Dec 20');eq(by.retry.why,'Try again. Said no: Money');eq(by['n-new'].why,'New name, not contacted yet')});
t('power hour: skips waiting with a future date, Merged, future dates, closed people with an old next date',function(){
 var got=ids(L.powerHour(mk({people:PH,purchases:PHP})));
 ['wait','gone','future','retry-later','fine-r','closed-over','n-contacted'].forEach(function(id){ok(got.indexOf(id)<0,id+' should not show')});
});
t('power hour: waiting with a past date does show',function(){
 var got=ids(L.powerHour(mk({people:[P({id:'w',name:'W',stage:'Prospect',waiting:'1',nextDate:'2026-12-17'})]})));eq(got,['w'])});
t('power hour: each person once, cap from crmcfg and Show all',function(){
 var many=[];for(var i=0;i<30;i++)many.push(P({id:'p'+i,name:'P'+i,stage:'Namelist',added:'2026-12-01'}));
 many.push(P({id:'hot',name:'H',stage:'Closing',nextDate:'2026-12-01',hot:'1'}));
 var M=mk({people:many,crmcfg:[{key:'powerHour',value:'5'}]}),list=L.powerHour(M);
 eq(list.length,31);eq(list[0].id,'hot');
 var c=L.phShown(list,M.cfg,false);eq(c.shown.length,5);eq(c.more,26);eq(c.cap,5);
 eq(L.phShown(list,M.cfg,true).shown.length,31);
 eq(L.phShown(list,L.cfgFrom([]),false).shown.length,15)});
t('power hour: reorder window edges (dueWindow 7, lapsedDays 60)',function(){
 /* R2 = 30 days. last order date = due - 30 */
 function cust(id,due){return {p:P({id:id,name:id,stage:'Customer'}),o:{id:'o'+id,pid:id,date:L.addD(due,-30),product:'R2',src:''}}}
 var C=[cust('in7',L.addD(TD,7)),cust('in8',L.addD(TD,8)),cust('late60',L.addD(TD,-60)),cust('late61',L.addD(TD,-61))];
 var got=ids(L.powerHour(mk({people:C.map(function(x){return x.p}),purchases:C.map(function(x){return x.o})})));
 eq(got,['late60','in7'])});
t('power hour: a customer with a planned next date is not nagged about the reorder',function(){
 var got=L.powerHour(mk({people:[P({id:'c',name:'C',stage:'Customer',nextDate:'2026-12-22'})],purchases:[{id:'o',pid:'c',date:'2026-11-20',product:'',src:''}]}));eq(got.length,0)});

/* ---------- customers ---------- */
t('reorderOf: product cycles, qty, days, same-day rows, lastOrder newer than every order',function(){
 function O(a){return a.map(function(x,i){return Object.assign({date:'',product:'',qty:'',days:'',src:''},x,{i:i})})}
 eq(L.reorderOf(O([{date:'2026-12-01',product:'ageLOC TRME kit'}])).due,'2027-03-01');
 eq(L.reorderOf(O([{date:'2026-12-01',product:'Duo'}])).due,L.addD('2026-12-01',180));
 eq(L.reorderOf(O([{date:'2026-12-01',product:'R2',qty:'2'}])).due,'2027-01-30');
 eq(L.reorderOf(O([{date:'2026-12-01',product:'R2',qty:'0'}])).due,'2026-12-31');
 eq(L.reorderOf(O([{date:'2026-12-01',product:'TRME',days:'10'}])).due,'2026-12-11');
 eq(L.reorderOf(O([{date:'2026-12-01',product:'',src:'seed'},{date:'2026-12-01',product:'TRME'}])).due,'2027-03-01');
 eq(L.reorderOf(O([{date:'2026-10-01',product:'TRME'}]),'2026-12-05'),{last:'2026-12-05',due:'2027-01-04'});
 eq(L.reorderOf([],''),null);eq(L.cycle('Reset kit'),180);eq(L.cycle(''),30)});
t('customer groups at the edges and No order date',function(){
 var people=[],pur=[];
 [['due+7',7],['act+8',8],['due-7',-7],['slip-8',-8],['slip-60',-60],['lapsed-61',-61],['due0',0]].forEach(function(x){
  people.push(P({id:x[0],name:x[0],stage:'Customer'}));pur.push({id:'o'+x[0],pid:x[0],date:L.addD(TD,x[1]-30),product:'R2',src:''})});
 people.push(P({id:'none',name:'none',stage:'TRME Active'}));
 people.push(P({id:'prospect-buyer',name:'pb',stage:'Prospect'}));pur.push({id:'opb',pid:'prospect-buyer',date:'2026-12-10',product:'R2',src:''});
 people.push(P({id:'nobuy',name:'nb',stage:'Prospect'}));
 people.push(P({id:'gone',name:'g',stage:'Merged'}));pur.push({id:'og',pid:'gone',date:'2026-12-10',product:'R2',src:''});
 var list=L.customers(mk({people:people,purchases:pur})),G=L.customerGroups(list),g={};list.forEach(function(x){g[x.id]=x.group});
 eq(g,{'due+7':'due','act+8':'active','due-7':'due','slip-8':'slipping','slip-60':'slipping','lapsed-61':'lapsed','due0':'due','none':'none','prospect-buyer':'active'});
 eq(ids(G.due),['due-7','due0','due+7']);eq(ids(G.none),['none'])});
t('VIP: 3 orders in 365 days, or 5,000,000 spent; older orders do not count; sorted by value',function(){
 var people=[P({id:'a',name:'A',stage:'Customer'}),P({id:'b',name:'B',stage:'Customer'}),P({id:'c',name:'C',stage:'Customer'}),P({id:'d',name:'D',stage:'Customer'})],pur=[];
 ['2026-12-01','2026-09-01','2026-03-01'].forEach(function(d,i){pur.push({id:'a'+i,pid:'a',date:d,product:'R2',amount:'100000',src:''})});
 pur.push({id:'b1',pid:'b',date:'2026-11-01',product:'TRME',amount:'Rp 5.000.000',src:''});
 ['2026-12-01','2025-12-18','2025-06-01'].forEach(function(d,i){pur.push({id:'c'+i,pid:'c',date:d,product:'R2',amount:'100000',src:''})});
 pur.push({id:'d1',pid:'d',date:'2026-12-01',product:'R2',amount:'4999999',src:''});pur.push({id:'d2',pid:'d',date:'2026-11-01',product:'R2',amount:'',src:'seed'});
 var list=L.customers(mk({people:people,purchases:pur})),v={};list.forEach(function(x){v[x.id]=x.vip});
 eq(v,{a:true,b:true,c:false,d:false});
 var G=L.customerGroups(list);eq(ids(G.vip),['b','a']);
 var a=list.filter(function(x){return x.id==='a'})[0];eq(a.count,3);eq(a.total,300000);eq(a.n365,3)});

/* ---------- pipeline ---------- */
function pipeData(){return {people:[
 P({id:'n1',name:'N1',stage:'Namelist',added:'2026-12-03'}),P({id:'n2',name:'N2',stage:'Namelist',added:'Wed Dec 16 2026 00:00:00 GMT+0700'}),P({id:'n3',name:'N3',stage:'Namelist',added:'2026-11-30'}),P({id:'n4',name:'N4',stage:'Namelist'}),
 P({id:'r1',name:'R1',stage:'Relationship'}),P({id:'p1',name:'P1',stage:'Prospect'}),P({id:'c1',name:'C1',stage:'Closing'}),
 P({id:'cs1',name:'CS1',stage:'Customer'}),P({id:'cs2',name:'CS2',stage:'Customer'}),P({id:'cs3',name:'CS3',stage:'Customer'}),P({id:'cs4',name:'CS4',stage:'TRME Active'}),P({id:'cs5',name:'CS5',stage:'Customer'}),
 P({id:'wp',name:'WP',stage:'Warming Partner'}),P({id:'pt',name:'PT',stage:'Partner'}),
 P({id:'m1',name:'N1',stage:'Merged',added:'2026-12-04'}),P({id:'m2',name:'M2',stage:'Merged'})],
 purchases:[
  {id:'x1',pid:'cs1',date:'2026-12-05',product:'TRME',src:''},                                   /* first order this month: a close */
  {id:'x2',pid:'cs2',date:'2026-12-02',product:'',src:'seed'},                                   /* seed only: never a close */
  {id:'x3',pid:'cs3',date:'2026-12-10',product:'R2',src:'crm'},{id:'x4',pid:'cs3',date:'2026-08-01',product:'',src:'seed'}, /* reorder, not a close */
  {id:'x5',pid:'cs4',date:'2026-12-12',product:'TRME',src:'crm'},                                /* also has a stagelog line */
  {id:'x6',pid:'m2',date:'2026-12-12',product:'TRME',src:'crm'},                                 /* Merged: ignored */
  {id:'x7',pid:'cs5',date:'2026-11-20',product:'R2',src:''}],                                   /* last month */
 touchlog:[{id:'t1',pid:'r1',date:'2026-12-18'},{id:'t2',pid:'p1',date:'2026-12-01'},{id:'t3',pid:'m1',date:'2026-12-02'},{id:'t4',pid:'p1',date:'2026-11-30'}],
 stagelog:[
  {date:'2026-12-17',personId:'cs4',name:'CS4',from:'Closing',to:'TRME Active',via:'hq'},
  {date:'2026-12-17',personId:'cs5',name:'CS5',from:'Closing',to:'Customer',via:'hq'},
  {date:'2026-12-17',personId:'m2',name:'M2',from:'Closing',to:'Customer',via:'hq'},
  {date:'2026-12-18',personId:'pt',name:'PT',from:'Warming Partner',to:'Partner',via:'hq'},
  {date:'2026-12-18',personId:'wp',name:'WP',from:'Customer',to:'Warming Partner',via:'crm'},
  {date:'2026-12-17',personId:'r1',name:'R1',from:'Namelist',to:'Relationship',via:'hq'},
  {date:'2026-12-17',personId:'p1',name:'P1',from:'Relationship',to:'Prospect',via:'hq'},
  {date:'2026-12-18',personId:'c1',name:'C1',from:'Prospect',to:'Closing',via:'hq'},
  {date:'2026-12-18',personId:'n4',name:'N4',from:'Prospect',to:'Not Now',reason:'money',via:'hq'},
  {date:'2026-12-18',personId:'n4',name:'N4',from:'Not Now',to:'Namelist',via:'hq'},
  {date:'2026-11-28',personId:'p1',name:'P1',from:'Namelist',to:'Prospect',via:'hq'}],
 crmcfg:[]}}
t('pipeline: this month only, Merged ignored, closes from stagelog or a first real order',function(){
 var Pp=L.pipeline(mk(pipeData()));
 eq(ids(Pp.cust.newNames).sort(),['n1','n2']);eq(ids(Pp.cust.older).sort(),['n3','n4']);
 eq(ids(Pp.cust.talking),['r1']);eq(ids(Pp.cust.presented).sort(),['c1','p1']);
 eq(ids(Pp.cust.closed).sort(),['cs1','cs4','cs5','pt'],'Partner counts as a close (spec)');
 var cs4=Pp.cust.closed.filter(function(x){return x.id==='cs4'})[0];eq(cs4.via,'order');eq(cs4.date,'2026-12-12');
 eq(ids(Pp.build.warming),['wp']);eq(ids(Pp.build.partners),['pt']);eq(Pp.incomplete,true)});
t('pipeline: next month has no closes yet and history is complete',function(){
 var Pp=L.pipeline(mk(pipeData(),'2027-01-05'));eq(Pp.cust.closed.length,0);eq(Pp.cust.newNames.length,0);eq(Pp.incomplete,false)});
t('tone and next step line',function(){
 eq(L.tone(P({stage:'Prospect',nextDate:'2026-12-17'}),TD),'crit');eq(L.tone(P({stage:'Prospect',nextDate:TD}),TD),'warn');
 eq(L.tone(P({stage:'Closing'}),TD),'crit');eq(L.tone(P({stage:'Relationship',lastContact:'2026-12-01'}),TD),'');
 eq(L.nextLine(P({stage:'Prospect',nextDate:'2026-12-20',nextAction:'Call'}),TD),'Call · Dec 20');
 eq(L.nextLine(P({stage:'Prospect',nextDate:'2026-12-15'}),TD),'Follow up · 3 days overdue');
 eq(L.nextLine(P({stage:'Closing',lastContact:'2026-12-17'}),TD),'No next step, last contact yesterday')});

/* ---------- scoreboard ---------- */
t('scoreboard: chats, presentations, new names, builders, orders without seed rows, stage moves, sources',function(){
 var d=pipeData();d.purchases[0].amount='1.000.000';d.purchases[0].gv='100';d.purchases[2].amount='500000';d.purchases[2].gv='25.5';
 d.people[7].source='Instagram';d.people[10].source='Instagram';
 var s=L.scoreboard(mk(d),'2026-12');
 eq(s.closeCount,4);eq(s.closeTarget,10);
 eq(s.chats,3);eq(s.presentations,2);eq(s.newNames,2);eq(s.builders,2);
 eq(s.orders,3);eq(s.revenue,1500000);eq(s.gv,125.5);
 eq(s.conv,{newTalk:1,talkPres:1,presClosed:2,saidNo:1});
 eq(s.bySource.map(function(g){return g.source+':'+g.list.length}),['Instagram:2','Not set:2']);
 var n=L.scoreboard(mk(d),'2026-11');eq(n.presentations,1);eq(n.chats,1);eq(n.closeCount,1);
 eq(L.todayStats(mk(d)),{chatsToday:1,presentations:2,closes:4,closeTarget:10,gsv:null,gsvTarget:10000,settle:L.settleInfo(TD,14)})});

/* ---------- GSV from teamdata ---------- */
t('gsvNum reads numbers and decimal-comma text',function(){
 eq(L.gsvNum(66),66);eq(L.gsvNum('3002,90'),3002.9);eq(L.gsvNum('82416,47'),82416.47);eq(L.gsvNum(' 66,00 '),66);
 eq(L.gsvNum('3004.8'),3004.8);eq(L.gsvNum('82.416,47'),82416.47);eq(L.gsvNum('1,234.5'),1234.5);eq(L.gsvNum('0,00'),0);
 eq(L.gsvNum(''),null);eq(L.gsvNum('n/a'),null);eq(L.gsvNum(null),null)});
var TDR=[
 {type:'tov',period:'2026-11',scope:'org',value:'47647,10',note:'per 26 Nov 23:31'},
 {type:'tov',period:'2026-11',scope:'personal',value:'891,90',note:''},
 {type:'snap',period:'2026-11-27',scope:'PT. ALVACY HANA UTAMA',value:'891,90',note:'{}'},
 {type:'snap',period:'2026-11-28',scope:'BUDI CONTOH',value:'7070,10',note:'{}'},
 {type:'tov',period:'2026-11',scope:'personal',value:'894,90',note:'per 28 Nov 08:00'},
 {type:'tov',period:'2026-11',scope:'personal',value:'3002,90',note:''},
 {type:'tov',period:'2026-11',scope:'leg:Citra Contoh',value:'79,00',note:''},
 {type:'pdl',period:'2026-12-14',scope:'personal',value:'10000,00',note:'hard deadline'},
 {type:'tov',period:'Tue Dec 01 2026 00:00:00 GMT+0700 (Western Indonesia Time)',scope:'personal',value:'66,00',note:''},
 {type:'snap',period:'2026-12-13',scope:'PT. ALVACY HANA UTAMA',value:'66,00',note:'{}'},
 {type:'snap',period:'2026-12-09',scope:'PT. ALVACY HANA UTAMA',value:'20,00',note:'{}'},
 {type:'snap',period:'2026-12-16',scope:'Someone Else',value:'5,00',note:'{}'}];
t('gsvFor: last personal tov row of the month wins, comma decimals, other scopes ignored',function(){
 eq(L.gsvFor(TDR,'2026-11').gsv,3002.9);eq(L.gsvFor(TDR,'2026-12').gsv,66);
 eq(L.gsvFor(TDR.slice(0,5),'2026-11').gsv,894.9,'without the later rows the earlier one is the last')});
t('gsvFor: as-of = latest snap of his own account in that month, or a date in the tov note',function(){
 eq(L.gsvFor(TDR,'2026-12').asOf,'2026-12-13','not the other account\'s Dec 16 snap');
 eq(L.gsvFor(TDR,'2026-11').asOf,'2026-11-27','only the winning tov row\'s note counts, and it has none');
 eq(L.gsvFor(TDR.slice(0,5),'2026-11').asOf,'2026-11-28','the winning row\'s note "per 28 Nov" is later than the Nov 27 snap');
 eq(L.gsvFor([{type:'tov',period:'2026-10',scope:'personal',value:'3004,80',note:'per 31 Okt'}],'2026-10').asOf,'2026-10-31');
 eq(L.gsvFor([{type:'tov',period:'2026-09',scope:'personal',value:'3000,00',note:'PDF final'}],'2026-09'),{gsv:3000,asOf:''});
 eq(L.gsvFor([{type:'tov',period:'2026-11',scope:'personal',value:'3002,90',note:''},{type:'pv',period:'2026-11',scope:'PT. ALVACY HANA UTAMA',value:'3002,90',note:'ltsv:3002.9|asof:2026-11-30'}],'2026-11').asOf,'2026-11-30')});
t('todayStats carries this month\'s GSV and target for the Today readout',function(){
 var s=L.todayStats(mk({teamdata:TDR}));eq([s.gsv,s.gsvTarget],[66,10000])});
t('gsvCell: Today\'s GSV cell matches the Scoreboard number, bar capped at 100%',function(){
 eq(L.gsvCell(66,10000,'',0),{big:'66',of:'10,000',label:'of 10,000 GSV',pct:1,win:false});
 eq(L.gsvCell(6412.4,10000,'',0),{big:'6,412',of:'10,000',label:'of 10,000 GSV',pct:64,win:false});
 eq(L.gsvCell(12500,10000,'',0),{big:'12,500',of:'10,000',label:'of 10,000 GSV',pct:100,win:true});
 eq(L.gsvCell(null,10000,'',0),{big:'0',of:'10,000',label:'of 10,000 GSV',pct:0,win:false},'no GSV row yet this month');
 eq(L.gsvCell(null,10000,'token',0),{big:'–',of:'',label:'GSV unavailable',pct:0,win:false},'team volume read failed');
 eq(L.gsvCell(null,10000,'',1),{big:'–',of:'',label:'Reading GSV…',pct:0,win:false},'first read still on its way');
 eq(L.gsvCell(3000,10000,'token',0).big,'3,000','a copy on this device still shows when the read fails');
 eq(L.gsvCell(50,0,'',0),{big:'50',of:'0',label:'GSV this month',pct:0,win:false})});
t('scriptUpToDate: Check Apps Script needs crm:3',function(){
 eq(L.scriptUpToDate({ok:true,crm:3}),true);eq(L.scriptUpToDate({ok:true,crm:4}),true);eq(L.scriptUpToDate({ok:true,crm:'3'}),true);
 eq(L.scriptUpToDate({ok:true,crm:2}),false);eq(L.scriptUpToDate({ok:true}),false);eq(L.scriptUpToDate(null),false)});
t('contactSaved: only a reply that echoes this person\'s phone and ig counts as saved',function(){
 eq(L.contactSaved({ok:true,person:{id:'a',phone:'0812',ig:''}},'a'),true);
 eq(L.contactSaved({ok:true,person:{id:'a'}},'a'),false,'older script that dropped the fields');
 eq(L.contactSaved({ok:true,person:{id:'b',phone:'',ig:'x'}},'a'),false);
 eq(L.contactSaved({ok:true},'a'),false);eq(L.contactSaved({ok:true,person:{id:'a',from:'Prospect',to:'Closing'}},'a'),false);eq(L.contactSaved(null,'a'),false)});
t('gsvFor: missing month gives no GSV and no as-of date; bad values are skipped',function(){
 eq(L.gsvFor(TDR,'2026-08'),{gsv:null,asOf:''});eq(L.gsvFor([],'2026-12'),{gsv:null,asOf:''});eq(L.gsvFor(undefined,'2026-12'),{gsv:null,asOf:''});
 eq(L.gsvFor([{type:'snap',period:'2026-12-13',scope:'PT. ALVACY HANA UTAMA',value:'66'}],'2026-12'),{gsv:null,asOf:''});
 eq(L.gsvFor([{type:'tov',period:'2026-12',scope:'personal',value:'66,00'},{type:'tov',period:'2026-12',scope:'personal',value:'oops'}],'2026-12').gsv,66)});
t('scoreboard carries GSV, its as-of date and the GSV target (crmcfg gsvTarget, default 10000)',function(){
 var s=L.scoreboard(mk({teamdata:TDR}),'2026-12');eq([s.gsv,s.gsvAsOf,s.gsvTarget],[66,'2026-12-13',10000]);
 s=L.scoreboard(mk({teamdata:TDR,crmcfg:[{key:'gsvTarget',value:'12000'}]}),'2026-11');eq([s.gsv,s.gsvTarget],[3002.9,12000]);
 s=L.scoreboard(mk({}),'2026-12');eq([s.gsv,s.gsvAsOf],[null,''])});
t('fmtN: thousands separators, rounded to whole numbers',function(){
 eq(L.fmtN(9934),'9,934');eq(L.fmtN(10000),'10,000');eq(L.fmtN(66),'66');eq(L.fmtN(3002.9),'3,003');eq(L.fmtN(6412.4),'6,412');eq(L.fmtN(0),'0');eq(L.fmtN(null),'0')});

/* ---------- search ---------- */
t('search: name, nickname, Instagram and phone; Merged never in the list given',function(){
 var people=[P({id:'a',name:'Rina Test',nick:'Ri',phone:'0812-1111-2222',ig:'@rina.t'}),P({id:'b',name:'Arina Mock',phone:'8888 1234'}),P({id:'c',name:'Zed',ig:'zed.ig'})];
 eq(ids(L.search(people,'rina')),['a','b']);eq(ids(L.search(people,'ri')),['a','b']);eq(ids(L.search(people,'@zed')),['c']);
 eq(ids(L.search(people,'1111 2222')),['a']);eq(ids(L.search(people,'+62812111122')),['a']);eq(L.search(people,'  '),[])});

/* ---------- local copy of changes ---------- */
function tabs(){return {people:[P({id:'a',name:'Ana',stage:'Prospect',nextDate:'2026-12-10'}),P({id:'a',name:'Ana old',stage:'Merged'}),P({id:'w',name:'Wanda',stage:'Warming Partner'})],purchases:[],touchlog:[],stagelog:[]}}
t('applyOp set: whitelisted fields, dates normalised, touch line, rows copied',function(){
 var T=tabs(),before=T.people[0],r=L.applyOp(T,{action:'move',op:'set',personId:'a',set:{nextDate:'Mon Dec 21 2026 00:00:00 GMT+0700',nextAction:'Call',stage:'Partner'},touch:{type:'chat',result:'Replied',note:'',method:'whatsapp'}},TD);
 ok(r.ok);eq(T.people[0].nextDate,'2026-12-21');eq(T.people[0].stage,'Prospect');ok(before!==T.people[0]);eq(before.nextAction,'');
 eq(T.touchlog.length,1);eq(T.touchlog[0].date,TD);eq(T.touchlog[0].method,'whatsapp')});
t('applyOp move, no and order mirror crm.gs',function(){
 var T=tabs();
 ok(L.applyOp(T,{action:'move',personId:'a',from:'Prospect'},TD).ok);eq(T.people[0].stage,'Closing');eq(T.people[0].nextDate,'2026-12-25');
 eq(L.applyOp(T,{action:'move',personId:'a',from:'Prospect'},TD).error,'changed');
 ok(L.applyOp(T,{action:'no',personId:'a',from:'Closing',reason:'timing'},TD).ok);eq(T.people[0].stage,'Not Now');eq(T.people[0].nextDate,'2027-03-18');
 eq(T.stagelog.map(function(x){return x.to}),['Closing','Not Now']);
 ok(L.applyOp(T,{action:'move',op:'order',personId:'a',oid:'o1',date:'2026-12-17',product:'R2',qty:'1',markCustomer:true},TD).ok);
 eq(T.people[0].stage,'Customer');eq(T.people[0].lastOrder,'2026-12-17');eq(T.purchases[0].src,'crm');eq(T.stagelog[2].via,'crm');
 eq(L.applyOp(T,{action:'move',op:'order',personId:'a',oid:'o1',date:'2026-12-17',markCustomer:true},TD).dup,true);eq(T.purchases.length,1);
 L.applyOp(T,{action:'move',op:'order',personId:'w',oid:'o2',markCustomer:true},TD);eq(T.people[2].stage,'Warming Partner');eq(T.purchases[1].date,TD);
 eq(L.applyOp(T,{action:'move',op:'set',personId:'nobody',set:{nextAction:'x'}},TD).error,'not-found')});

/* ---------- chats today, a WhatsApp or Instagram tap, the Done sheet's fields ---------- */
t('chats today counts different people, not lines, and includes lines added on this device',function(){
 var T={people:[P({id:'a',name:'A',stage:'Prospect'}),P({id:'b',name:'B',stage:'Namelist'}),P({id:'c',name:'C',stage:'Relationship'})],purchases:[],stagelog:[],crmcfg:[],
  touchlog:[{id:'t1',pid:'a',date:TD,result:'Messaged'},{id:'t2',pid:'a',date:TD,result:'Replied'},{id:'t3',pid:'b',date:'2026-12-17'}]};
 eq(L.todayStats(mk(T)).chatsToday,1);
 L.applyOp(T,{action:'move',op:'set',personId:'b',set:{lastContact:TD},touch:{type:'chat',result:'Messaged',method:'whatsapp'}},TD);
 L.applyOp(T,{action:'move',op:'set',personId:'a',set:{lastContact:TD},touch:{type:'chat',result:'Replied'}},TD);
 eq(L.todayStats(mk(T)).chatsToday,2);eq(L.chatsOn(mk(T),'2026-12-17'),1)});
t('tapOp: once per person per day, the same set write Done uses, method kept',function(){
 var T={people:[P({id:'a',name:'A',stage:'Namelist'}),P({id:'b',name:'B',stage:'Prospect'})],purchases:[],stagelog:[],crmcfg:[],touchlog:[{id:'t1',pid:'b',date:TD}]};
 var b=L.tapOp(mk(T),'a','instagram',TD);
 eq(b,{action:'move',op:'set',from:'__op__',personId:'a',set:{lastContact:TD},touch:{type:'chat',result:'Messaged',note:'',method:'instagram'}});
 eq(L.tapOp(mk(T),'b','whatsapp',TD),null,'already a touch today');eq(L.tapOp(mk(T),'nobody','whatsapp',TD),null);
 ok(L.applyOp(T,b,TD).ok);eq(L.tapOp(mk(T),'a','whatsapp',TD),null,'second tap the same day');
 eq(L.tapOp(mk(T,'2026-12-19'),'a','whatsapp','2026-12-19').touch.method,'whatsapp','a new day counts again')});
t('a tapped person stays on Today under Messaged until Done logs it',function(){
 var T={people:[P({id:'n',name:'N',stage:'Namelist',added:'2026-12-15'}),P({id:'o',name:'O',stage:'Prospect',nextDate:'2026-12-10'})],purchases:[],stagelog:[],crmcfg:[],touchlog:[]};
 L.applyOp(T,L.tapOp(mk(T),'n','whatsapp',TD),TD);L.applyOp(T,L.tapOp(mk(T),'o','instagram',TD),TD);
 var l=L.powerHour(mk(T));eq(ids(l),['n','o']);eq(l.map(function(x){return x.cat}),['msg','overdue']);
 eq(l[0].why,'Messaged on WhatsApp today. Tap Done when you know how it went.');
 L.applyOp(T,{action:'move',op:'set',personId:'n',set:L.doneSet(T.people[0],{result:L.WAIT_CHOICE},TD),touch:{type:'chat',result:L.WAIT_RESULT}},TD);
 eq(ids(L.powerHour(mk(T))),['o'],'waiting for 2 days after Done')});
t('doneSet: waiting keeps the next step, hides for 2 days; a real result clears Waiting',function(){
 var p=P({id:'a',stage:'Prospect',nextAction:'Send the video',nextDate:'2026-12-25'}),w=P({id:'w',stage:'Prospect',waiting:'1',nextDate:'2026-12-20'});
 eq(L.doneSet(p,{result:'Messaged, waiting for reply'},TD),{lastContact:TD,waiting:'1',nextDate:'2026-12-20'});
 eq(L.doneSet(p,{result:'Replied',next:' Call ',nd:'2026-12-21'},TD),{lastContact:TD,nextDate:'2026-12-21',nextAction:'Call'});
 eq(L.doneSet(w,{result:'Replied',next:'Call',nd:'2026-12-21'},TD),{lastContact:TD,nextDate:'2026-12-21',nextAction:'Call',waiting:''});
 eq(L.doneSet(w,{result:'Not now'},TD),{lastContact:TD,waiting:''});eq(L.doneSet(p,{result:'Not now'},TD),{lastContact:TD});
 var T={people:[p],purchases:[],stagelog:[],touchlog:[]};
 L.applyOp(T,{action:'move',op:'set',personId:'a',set:L.doneSet(p,{result:L.WAIT_CHOICE},TD)},TD);
 eq(T.people[0].nextAction,'Send the video');ok(L.isWaiting(T.people[0],TD));ok(!L.isWaiting(T.people[0],'2026-12-20'))});

/* ---------- drag and drop on the Pipeline ---------- */
t('dropTargets: each column\'s stages minus the one they are in; Presented and Closed ask which',function(){
 eq(L.dropTargets('new','Relationship'),['Namelist']);eq(L.dropTargets('new','Namelist'),[]);
 eq(L.dropTargets('talk','Prospect'),['Relationship']);
 eq(L.dropTargets('pres','Relationship'),['Prospect','Closing','Warming Partner']);eq(L.dropTargets('pres','Closing'),['Prospect','Warming Partner']);
 eq(L.dropTargets('closed','Closing'),['Customer','TRME Active','Partner']);eq(L.dropTargets('closed','Customer'),['TRME Active','Partner']);
 eq(L.dropTargets('wp','Customer'),['Warming Partner']);eq(L.dropTargets('wp','Warming Partner'),[]);eq(L.dropTargets('partner','Warming Partner'),['Partner']);
 eq(L.dropTargets('nope','Namelist'),[]);
 eq(L.dropAsks('pres'),true);eq(L.dropAsks('closed'),true);eq(L.dropAsks('new'),false);eq(L.dropAsks('talk'),false);eq(L.dropAsks('wp'),false);eq(L.dropAsks('partner'),false)});
t('freeOk: any stage but Not Now, Merged and the current one',function(){
 ok(L.freeOk('Customer','Namelist'));ok(L.freeOk('Partner','Relationship'));ok(L.freeOk('','Prospect'));
 ok(!L.freeOk('Prospect','Not Now'));ok(!L.freeOk('Prospect','Merged'));ok(!L.freeOk('Prospect','Prospect'));ok(!L.freeOk('Prospect','Boss'));ok(!L.freeOk('Prospect',''))});
t('scriptVer and DRAG_VER: drag and drop needs crm:4',function(){
 eq(L.DRAG_VER,4);eq(L.scriptVer({ok:true,crm:4}),4);eq(L.scriptVer({ok:true,crm:'3'}),3);eq(L.scriptVer({ok:true}),0);eq(L.scriptVer(null),0);eq(L.scriptVer({crm:'x'}),0)});
t('applyOp free move (drag and drop): any stage back or forward, dates and stagelog like a move up',function(){
 var T=tabs();
 var r=L.applyOp(T,{action:'move',personId:'a',from:'Prospect',toStage:'Namelist',free:true,via:'hq'},TD);
 ok(r.ok);eq(T.people[0].stage,'Namelist');eq(T.people[0].lastContact,TD);eq(T.people[0].nextDate,'2027-01-01');
 eq(T.stagelog[0],{date:TD,personId:'a',name:'Ana',from:'Prospect',to:'Namelist',reason:'',via:'hq'});
 ok(L.applyOp(T,{action:'move',personId:'a',from:'Namelist',toStage:'Partner',free:true},TD).ok);eq(T.people[0].stage,'Partner');
 eq(L.applyOp(T,{action:'move',personId:'a',from:'Partner',toStage:'Not Now',free:true},TD).error,'bad-stage');
 eq(L.applyOp(T,{action:'move',personId:'a',from:'Partner',toStage:'Partner',free:true},TD).error,'bad-stage');
 eq(L.applyOp(T,{action:'move',personId:'a',from:'Closing',toStage:'Customer',free:true},TD).error,'changed','same from check');
 eq(L.applyOp(T,{action:'move',personId:'a',from:'Partner',toStage:'Namelist'},TD).error,'bad-stage','without free only the next stages');
 eq(T.stagelog.length,2)});
/* ---------- crm.gs: pure helpers and the Sheet side on a fake Sheet ---------- */
var src=fs.readFileSync(path.join(__dirname,'..','apps-script','crm.gs'),'utf8');
t('crm-paste.txt is identical to crm.gs and keeps the Sheet ID',function(){
 eq(fs.readFileSync(path.join(__dirname,'..','apps-script','crm-paste.txt'),'utf8'),src);ok(src.indexOf("CRM_SHEET_ID = '1KgBUiaKvBqOBEz-QFHaAoFfofdjNrH4XthGyaU2dVK0'")>-1)});
t('crm.gs keeps every function of the HQ crm file',function(){
 var hq=path.join(__dirname,'..','..','ajthereal','hq','crm.gs');if(!fs.existsSync(hq))return;
 var old=fs.readFileSync(hq,'utf8'),names=old.match(/^function [A-Za-z_]+\(/gm);
 names.forEach(function(n){ok(src.indexOf(n)>-1,n)});
 /* every original line except the header comment is still there, in order. Changed on purpose: crmAction_ passes free
    (drag and drop, HQ secret code only) on to crmApply_. */
 var CHANGED=['    const res = crmApply_(row, { action: b.action, toStage: b.toStage, from: b.from, reason: b.reason, via: via }, today);'];
 var body=old.slice(old.indexOf('const CRM_SHEET_ID')).split('\n').filter(function(line){return CHANGED.indexOf(line)<0}),i=0,s2=src.split('\n');
 body.forEach(function(line){while(i<s2.length&&s2[i]!==line)i++;ok(i<s2.length,'missing or moved: '+line.slice(0,80));i++})});
function sheetCtx(today){
 var SHEETS={};
 function Sheet(rows){this.d=rows||[]}
 Sheet.prototype.getLastRow=function(){return this.d.length};
 Sheet.prototype.getLastColumn=function(){return this.d.reduce(function(m,r){return Math.max(m,r.length)},0)};
 Sheet.prototype.getDataRange=function(){return this.getRange(1,1,Math.max(1,this.getLastRow()),Math.max(1,this.getLastColumn()))};
 Sheet.prototype.getRange=function(r,c,nr,nc){var s=this;nr=nr||1;nc=nc||1;
  var R={setNumberFormat:function(){return R},
   getValues:function(){var o=[];for(var i=0;i<nr;i++){var row=[];for(var j=0;j<nc;j++){var x=(s.d[r-1+i]||[])[c-1+j];row.push(x==null?'':x)}o.push(row)}return o},
   getValue:function(){return R.getValues()[0][0]},
   setValues:function(v){for(var i=0;i<nr;i++){while(s.d.length<r+i)s.d.push([]);for(var j=0;j<nc;j++){var row=s.d[r-1+i];while(row.length<c-1+j)row.push('');row[c-1+j]=v[i][j]}}return R},
   setValue:function(v){return R.setValues([[v]])}};return R};
 var ctx={console:console,Date:Date,JSON:JSON,Math:Math,Object:Object,Array:Array,String:String,Number:Number,
  ss_:function(){return {getId:function(){return 'x'}}},sh_:function(n){return SHEETS[n]||(SHEETS[n]=new Sheet([]))},backup_:function(){ctx.backups++},backups:0,
  LockService:{getScriptLock:function(){return {waitLock:function(){},releaseLock:function(){ctx.unlocked++}}}},unlocked:0,
  SpreadsheetApp:{flush:function(){}},Utilities:{formatDate:function(){return today||TD}},
  PropertiesService:{getScriptProperties:function(){return {getProperty:function(){return 'wkey'}}}}};
 vm.createContext(ctx);vm.runInContext(src,ctx);
 return {ctx:ctx,G:function(n){return vm.runInContext(n,ctx)},S:SHEETS,Sheet:Sheet}}
var C=sheetCtx();
t('crmSetFields_: whitelist only, dates normalised, flags, reasons',function(){
 var f=C.G('crmSetFields_');
 eq(JSON.parse(JSON.stringify(f({nextDate:'Thu Dec 24 2026 00:00:00 GMT+0700',lastContact:'2026-12-18',nextAction:'  Call\nher ',source:'Tennis',hot:true,waiting:'0',noReason:'Money'}))),
  {set:{nextDate:'2026-12-24',lastContact:'2026-12-18',nextAction:'Call her',source:'Tennis',hot:'1',waiting:'',noReason:'money'}});
 eq(f({nextDate:''}).set.nextDate,'');
 eq(f({stage:'Partner'}).error,'bad-field');eq(f({name:'x'}).error,'bad-field');eq(f({nextDate:'soon'}).error,'bad-date');
 eq(f({}).error,'bad-request');eq(f(null).error,'bad-request');eq(f(['x']).error,'bad-request');eq(f({noReason:'busy'}).error,'bad-reason')});
t('crmSetFields_: phone and ig (Add phone or IG)',function(){
 var f=C.G('crmSetFields_');
 eq(JSON.parse(JSON.stringify(f({phone:' 0812-3456-789 ',ig:'@some.one'}))),{set:{phone:'0812-3456-789',ig:'some.one'}});
 eq(f({phone:'+65 (9123) 4567'}).set.phone,'+65 (9123) 4567');eq(f({ig:'https://www.instagram.com/a_b.c/?hl=en'}).set.ig,'a_b.c');
 eq(JSON.parse(JSON.stringify(f({phone:'',ig:''}))),{set:{phone:'',ig:''}},'empty clears');
 eq(f({phone:'1234567'}).error,'bad-phone');eq(f({phone:'1234567890123456'}).error,'bad-phone');eq(f({phone:'0812abc45678'}).error,'bad-phone');
 eq(f({ig:'two words'}).error,'bad-ig');eq(f({ig:'a'.repeat(31)}).error,'bad-ig');eq(f({ig:'a'.repeat(30)}).set.ig,'a'.repeat(30))});
t('contactCheck (app) follows the crm.gs phone and ig rules',function(){
 var f=C.G('crmSetFields_');
 [['0812-3456-789','@x.y'],['+65 9123 4567',''],['','https://instagram.com/q_q/'],['1234567',''],['','bad name'],['0812 3456 7890 12345','ok']].forEach(function(c){
  var a=L.contactCheck(c[0],c[1]),b=f({phone:c[0],ig:c[1]});
  if(b.error)eq(a.error,b.error,c.join('|'));else eq(JSON.parse(JSON.stringify(b.set)),a.set,c.join('|'))});
 eq(L.contactCheck('','').error,'empty');eq(L.contactCheck(' ','@').error,'empty')});
t('applyOp set takes phone and ig',function(){
 var T=tabs();ok(L.applyOp(T,{action:'move',op:'set',personId:'a',set:{phone:'0812 3456 789',ig:'ab'}},TD).ok);
 eq(T.people[0].phone,'0812 3456 789');eq(T.people[0].ig,'ab');eq(T.touchlog.length,0)});
t('crmTouchRow_, crmOrderRow_, crmOrderPlan_, crmRowValues_',function(){
 var tr=C.G('crmTouchRow_'),or=C.G('crmOrderRow_'),pl=C.G('crmOrderPlan_'),rv=C.G('crmRowValues_');
 eq(JSON.parse(JSON.stringify(tr({type:'chat',result:'Replied',note:'a\nb',method:'whatsapp'},'p1',TD,'crm1'))),{id:'crm1',pid:'p1',date:TD,type:'chat',result:'Replied',note:'a b',method:'whatsapp',interest:''});
 eq(tr(null,'p1',TD,'x'),null);
 eq(JSON.parse(JSON.stringify(or({oid:'crmA',personId:'p1',date:'',product:' R2 ',qty:'2',amount:'Rp 1.500.000',gv:'12.0',note:'x'},TD))).row,
  {id:'crmA',pid:'p1',date:TD,product:'R2',qty:'2',days:'',gv:'12',amount:'1500000',note:'x',src:'crm'});
 eq(or({personId:'p1'},TD).error,'bad-request');eq(or({oid:'a'},TD).error,'bad-request');eq(or({oid:'a',personId:'p',date:'nope'},TD).error,'bad-date');
 eq(or({oid:'a',personId:'p',date:'Tue Dec 15 2026 00:00:00 GMT+0700'},TD).row.date,'2026-12-15');
 var p=JSON.parse(JSON.stringify(pl({id:'p1',name:'Ana',stage:'Prospect',lastOrder:'2026-12-01'},{date:'2026-12-10'},true,TD)));
 eq(p,{set:{lastOrder:'2026-12-10',stage:'Customer',lastContact:TD},line:{date:TD,personId:'p1',name:'Ana',from:'Prospect',to:'Customer',reason:'',via:'crm'},stage:'Customer'});
 eq(JSON.parse(JSON.stringify(pl({id:'p1',stage:'Customer',lastOrder:'2026-12-20'},{date:'2026-12-10'},true,TD))),{set:{},line:null,stage:'Customer'});
 eq(pl({id:'p1',stage:'Warming Partner'},{date:TD},true,TD).set.stage,undefined);
 eq(pl({id:'p1',stage:'Prospect'},{date:TD},false,TD).set.stage,undefined);
 eq(pl({id:'p1',stage:'Prospect'},{date:TD},'yes',TD).set.stage,undefined,'only a real true marks a customer');
 eq(JSON.parse(JSON.stringify(rv(['b','a','z'],{a:1,b:'x'}))),['x','1',''])});
t('crmApply_ still behaves as before',function(){
 var r=C.G('crmApply_')({id:'a1',name:'Rina Test',stage:'Closing',nextDate:'2026-12-10'},{action:'move'},'2026-12-17');
 eq(JSON.parse(JSON.stringify(r.set)),{stage:'TRME Active',lastContact:'2026-12-17',noReason:'',nextDate:'2026-12-31'});
 eq(C.G('crmApply_')({id:'a',name:'X',stage:'Prospect'},{action:'move',from:'__op__'},TD).message,'X is in Prospect now, not __op__. Refresh and try again.')});
function seedSheet(x){
 x.S.people=new x.Sheet([['id','name','stage','lastContact','lastOrder','nextDate','nextAction','hot'],['a','Ana','Prospect','2026-12-01','','2026-12-10','',''],['m','Merged Ana','Merged','','','','',''],['w','Wanda','Warming Partner','','2026-12-20','','','']]);
 x.S.purchases=new x.Sheet([['id','pid','date','product','src'],['seed-w','w','2026-12-20','','seed']]);
 x.S.touchlog=new x.Sheet([['id','pid','date','type','result','note','method','interest']]);}
t('crmAction_ routes ops: widget key refused, unknown op, ping',function(){
 var x=sheetCtx();seedSheet(x);var A=x.G('crmAction_');
 eq(JSON.parse(JSON.stringify(A({action:'move',op:'set',personId:'a'},'widget'))),{error:'token',message:'The CRM app needs the HQ secret code.'});
 eq(JSON.parse(JSON.stringify(A({action:'move',op:'ping',from:'__op__'},'hq'))),{ok:true,crm:4});
 eq(A({action:'move',op:'zap'},'hq').error,'bad-request');eq(x.ctx.unlocked,2,'the lock is always released')});
t('crmOp_ set writes whitelisted cells as text, adds missing columns, appends one touchlog line',function(){
 var x=sheetCtx();seedSheet(x);var A=x.G('crmAction_');
 var r=JSON.parse(JSON.stringify(A({action:'move',op:'set',from:'__op__',personId:'a',set:{nextDate:'2026-12-24',nextAction:'Call',source:'Quiz'},touch:{type:'chat',result:'Replied',note:'ok',method:'instagram'}},'hq')));
 eq(r,{ok:true,person:{id:'a',nextDate:'2026-12-24',nextAction:'Call',source:'Quiz'}});
 var d=x.S.people.d;eq(d[0][8],'source');eq(d[1][5],'2026-12-24');eq(d[1][6],'Call');eq(d[1][8],'Quiz');eq(d[1][2],'Prospect');
 eq(x.S.touchlog.d.length,2);eq(x.S.touchlog.d[1].slice(1),['a',TD,'chat','Replied','ok','instagram','']);ok(/^crm\d+$/.test(x.S.touchlog.d[1][0]));
 eq(x.ctx.backups,1);
 eq(A({action:'move',op:'set',personId:'m',set:{nextAction:'x'}},'hq').error,'not-found','Merged rows are never written');
 eq(A({action:'move',op:'set',personId:'a',set:{stage:'Partner'}},'hq').error,'bad-field');eq(d[1][2],'Prospect')});
t('crmOp_ set phone and ig only: written by header as text, no touchlog line, lastContact untouched',function(){
 var x=sheetCtx();seedSheet(x);x.S.people.d[0].push('phone','ig');x.S.people.d.forEach(function(r,i){if(i)r.push('','')});var A=x.G('crmAction_');
 var r=JSON.parse(JSON.stringify(A({action:'move',op:'set',from:'__op__',personId:'a',set:{phone:'+62 812-3456-7890',ig:'@ana.test'}},'hq')));
 eq(r,{ok:true,person:{id:'a',phone:'+62 812-3456-7890',ig:'ana.test'}});
 var d=x.S.people.d;eq(d[1][8],'+62 812-3456-7890');eq(d[1][9],'ana.test');eq(d[1][3],'2026-12-01');eq(d[0].length,10,'no new columns');
 eq(x.S.touchlog.d.length,1,'no touchlog line');
 eq(A({action:'move',op:'set',personId:'a',set:{phone:'123'}},'hq').error,'bad-phone');eq(d[1][8],'+62 812-3456-7890')});
t('crmOp_ order appends once, sets lastOrder and Customer with a stagelog line',function(){
 var x=sheetCtx();seedSheet(x);var A=x.G('crmAction_');
 var r=JSON.parse(JSON.stringify(A({action:'move',op:'order',from:'__op__',personId:'a',oid:'crmX',date:'2026-12-17',product:'Duo',qty:'1',amount:'1.200.000',markCustomer:true},'hq')));
 eq(r.ok,true);eq(r.stage,'Customer');eq(r.order.amount,'1200000');
 var pu=x.S.purchases.d;eq(pu[0],['id','pid','date','product','src','qty','days','gv','amount','note']);eq(pu[2],['crmX','a','2026-12-17','Duo','crm','1','','','1200000','']);
 var d=x.S.people.d;eq(d[1][2],'Customer');eq(d[1][4],'2026-12-17');eq(d[1][3],TD);
 eq(x.S.stagelog.d[0],['date','personId','name','from','to','reason','via']);eq(x.S.stagelog.d[1],[TD,'a','Ana','Prospect','Customer','','crm']);
 eq(JSON.parse(JSON.stringify(A({action:'move',op:'order',personId:'a',oid:'crmX',markCustomer:true},'hq'))),{ok:true,dup:true});eq(pu.length,3);
 A({action:'move',op:'order',personId:'w',oid:'crmY',date:'2026-12-02',markCustomer:true},'hq');
 eq(x.S.people.d[3][2],'Warming Partner');eq(x.S.people.d[3][4],'2026-12-20','an older order does not move lastOrder back');
 eq(A({action:'move',op:'order',personId:'nobody',oid:'crmZ'},'hq').error,'not-found');eq(x.S.purchases.d.length,4)});
t('crmOp_ order on an empty purchases tab writes the header first',function(){
 var x=sheetCtx();seedSheet(x);delete x.S.purchases;var A=x.G('crmAction_');
 ok(A({action:'move',op:'order',personId:'a',oid:'crmQ'},'hq').ok);eq(x.S.purchases.d[0],['id','pid','date','product','qty','days','gv','amount','note','src']);eq(x.S.purchases.d[1][0],'crmQ')});

t('crmApply_ free move mirrors the app; only the HQ secret code may send free',function(){
 var A=C.G('crmApply_'),r=A({id:'a',name:'Ana',stage:'Customer',nextDate:'2026-12-30'},{action:'move',toStage:'Relationship',from:'Customer',free:true,via:'hq'},TD);
 eq(JSON.parse(JSON.stringify(r)),{set:{stage:'Relationship',lastContact:TD,noReason:''},line:{date:TD,personId:'a',name:'Ana',from:'Customer',to:'Relationship',reason:'',via:'hq'}});
 eq(A({id:'a',name:'Ana',stage:'Customer'},{action:'move',toStage:'Not Now',free:true},TD).error,'bad-stage');
 eq(A({id:'a',name:'Ana',stage:'Customer'},{action:'move',toStage:'Merged',free:true},TD).error,'bad-stage');
 eq(A({id:'a',name:'Ana',stage:'Customer'},{action:'move',toStage:'Customer',free:true},TD).error,'bad-stage');
 eq(A({id:'a',name:'Ana',stage:'Customer'},{action:'move',toStage:'Prospect',from:'Closing',free:true},TD).error,'changed');
 eq(A({id:'a',name:'Ana',stage:'Customer'},{action:'move',toStage:'Prospect',free:'true'},TD).error,'bad-stage','only a real true');
 /* the same cases give the same answer in the app */
 [['Customer','Relationship'],['Prospect','Namelist'],['Prospect','Not Now'],['Prospect','Prospect'],['Partner','Closing'],['Namelist','Merged']].forEach(function(c){
  var a=L.applyMove({id:'a',name:'Ana',stage:c[0]},{action:'move',toStage:c[1],free:true},TD),b=A({id:'a',name:'Ana',stage:c[0]},{action:'move',toStage:c[1],free:true},TD);
  eq(!!a.error,!!b.error,c.join('>'));if(!a.error)eq(JSON.parse(JSON.stringify(b.set)),a.set,c.join('>'))});
 var x=sheetCtx();seedSheet(x);x.ctx.read_=function(){return []};var AC=x.G('crmAction_');
 eq(AC({action:'move',personId:'a',from:'Prospect',toStage:'Namelist',free:true},'widget').error,'bad-stage','the widget key cannot move freely');
 var ok2=JSON.parse(JSON.stringify(AC({action:'move',personId:'a',from:'Prospect',toStage:'Namelist',free:true},'hq')));
 eq(ok2.ok,true);eq(ok2.person,{id:'a',name:'Ana',from:'Prospect',to:'Namelist'});eq(x.S.people.d[1][2],'Namelist');
 eq(x.S.stagelog.d[1],[TD,'a','Ana','Prospect','Namelist','','hq'])});

/* ---------- settle points by a day of the month ---------- */
t('settleInfo: before, on and after the settle day; days left match the Scoreboard',function(){
 eq(L.settleInfo('2026-12-10',14),{settleDay:14,settleDate:'2026-12-14',daysToSettle:4,passed:false,daysLeftMonth:21,daysInMonth:31});
 eq(L.settleInfo('2026-12-14',14),{settleDay:14,settleDate:'2026-12-14',daysToSettle:0,passed:false,daysLeftMonth:17,daysInMonth:31});
 eq(L.settleInfo('2026-12-18',14),{settleDay:14,settleDate:'2026-12-14',daysToSettle:0,passed:true,daysLeftMonth:13,daysInMonth:31});
 eq(L.settleInfo('2026-12-13',14).daysToSettle,1);
 eq(L.settleInfo('2026-12-31',14).daysLeftMonth,0);eq(L.settleInfo('2027-02-28',28),{settleDay:28,settleDate:'2027-02-28',daysToSettle:0,passed:false,daysLeftMonth:0,daysInMonth:28});
 eq(L.settleInfo('2026-12-05',5).settleDate,'2026-12-05');
 eq(L.settleInfo('2026-12-10',31).settleDay,14,'outside 1..28 reads as 14');eq(L.settleInfo('2026-12-10','').settleDay,14);eq(L.settleInfo('2026-12-10',0).settleDay,14)});
t('settleLine: the Scoreboard wording, singular day, last day of the month',function(){
 eq(L.settleLine(L.settleInfo('2026-12-10',14)),'4 days to settle by Dec 14 · 21 days left this month.');
 eq(L.settleLine(L.settleInfo('2026-12-13',14)),'1 day to settle by Dec 14 · 18 days left this month.');
 eq(L.settleLine(L.settleInfo('2026-12-14',14)),'Settle by today (Dec 14) · 17 days left this month.');
 eq(L.settleLine(L.settleInfo('2026-12-18',14)),'Settle-by date Dec 14 passed · 13 days left this month.');
 eq(L.settleLine(L.settleInfo('2026-12-30',14)),'Settle-by date Dec 14 passed · 1 day left this month.');
 eq(L.settleLine(L.settleInfo('2026-12-31',14)),'Settle-by date Dec 14 passed · Last day of the month.');
 eq(L.settleLine(L.settleInfo('2027-02-28',28)),'Settle by today (Feb 28) · Last day of the month.')});
t('Today GSV label: settle by up to and on the settle day, then days left in the month; error states unchanged',function(){
 eq(L.gsvCell(3000,10000,'',0,L.settleInfo('2026-12-10',14)).label,'of 10,000 GSV · settle by Dec 14');
 eq(L.gsvCell(3000,10000,'',0,L.settleInfo('2026-12-14',14)).label,'of 10,000 GSV · settle by Dec 14');
 eq(L.gsvCell(3000,10000,'',0,L.settleInfo('2026-12-18',14)).label,'of 10,000 GSV · 13 days left');
 eq(L.gsvCell(3000,10000,'',0,L.settleInfo('2026-12-15',14)).label,'of 10,000 GSV · 16 days left','the day after the settle day');
 eq(L.gsvCell(3000,10000,'',0,L.settleInfo('2026-12-30',14)).label,'of 10,000 GSV · 1 day left');
 eq(L.gsvCell(3000,10000,'',0,L.settleInfo('2026-12-31',14)).label,'of 10,000 GSV · last day');
 eq(L.gsvCell(null,10000,'',0,L.settleInfo('2026-12-10',14)).label,'of 10,000 GSV · settle by Dec 14','no GSV row yet still shows the settle day');
 eq(L.gsvCell(null,10000,'token',0,L.settleInfo('2026-12-10',14)).label,'GSV unavailable');
 eq(L.gsvCell(null,10000,'',1,L.settleInfo('2026-12-10',14)).label,'Reading GSV…');
 eq(L.gsvCell(50,0,'',0,L.settleInfo('2026-12-10',14)).label,'GSV · settle by Dec 14','no target, before the settle day');
 eq(L.gsvCell(50,'','',0,L.settleInfo('2026-12-18',14)).label,'GSV this month · 13 days left','missing target, after the settle day');
 eq(L.gsvCell(50,0,'',0,L.settleInfo('2027-02-20',5)).label,'GSV this month · 8 days left','another month and settle day')});
t('settleDay: default 14, saved with the targets, read back from crmcfg',function(){
 eq(L.CFG_DEF.settleDay,14);var M=mk({});eq(M.cfg.settleDay,14);eq(L.todayStats(M).settle.passed,true);
 eq(mk({},'2026-12-10').cfg.settleDay,14);eq(L.todayStats(mk({},'2026-12-10')).settle.daysToSettle,4);
 var M2=mk({crmcfg:[{key:'settleDay',value:'10'}]});eq(M2.cfg.settleDay,10);
 ok(L.cfgRows(M2.cfg).some(function(r){return r.key==='settleDay'&&r.value==='10'}))});

t('updateAction: first install no reload, a new version reloads once, waits while a sheet is open',function(){
 eq(L.updateAction(false,false,false),'none','first install is not an update');eq(L.updateAction(true,false,false),'reload');
 eq(L.updateAction(true,true,false),'none','only once');eq(L.updateAction(true,false,true),'wait');eq(L.updateAction(true,true,true),'none')});

/* ---------- undone moves do not count: the last move in the month decides ---------- */
function moved(tos,stage,extra){var from='Prospect';return Object.assign({people:[P({id:'u',name:'U',stage:stage||tos[tos.length-1]})],
 stagelog:tos.map(function(to){var x={date:'2026-12-18',personId:'u',from:from,to:to};from=to;return x})},extra)}
function counts(tabs,ym,today){var M=mk(tabs,today),s=L.scoreboard(M,ym||'2026-12');return [s.closeCount,L.movesIn(M,ym||'2026-12',['Partner']).length,s.builders]}
t('a move undone the same day is no close, no partner and no builder',function(){
 eq(counts(moved(['Customer','Warming Partner','Partner','Relationship'])),[0,0,0]);
 eq(L.pipeline(mk(moved(['Customer','Warming Partner','Partner','Relationship']))).cust.closed,[])});
t('a close that moves on to Warming Partner still counts; one person is one builder',function(){
 eq(counts(moved(['Closing','Customer','Warming Partner'])),[1,0,1]);
 eq(counts(moved(['Warming Partner','Partner'])),[1,1,1])});
t('last move: by date before log order, past months ignore the current stage, a first order still closes',function(){
 var d=moved(['Customer','Relationship']);d.stagelog[0].date='2026-12-18';d.stagelog[1].date='2026-12-17';eq(counts(d)[0],1,'the later date wins');
 d=moved(['Partner'],'Not Now');d.stagelog.push({date:'2027-01-03',personId:'u',from:'Partner',to:'Not Now'});eq(counts(d,'2026-12','2027-01-05'),[1,1,1]);
 eq(counts(moved(['Customer','Relationship'],'',{purchases:[{id:'o',pid:'u',date:'2026-12-10',product:'R2',src:'crm'}]}))[0],1)});
t('pipeline newToday: every live person added today, any stage',function(){
 var M=mk({people:[P({id:'a',added:TD}),P({id:'b',stage:'Prospect',added:'Fri Dec 18 2026 00:00:00 GMT+0700'}),P({id:'c',added:'2026-12-17'}),P({id:'d',stage:'Merged',added:TD})]});
 eq(L.pipeline(M).newToday,2)});


/* ---------- contact again later ---------- */
var SET=function(s){return {action:'move',op:'set',from:'__op__',personId:'r',set:s}};
var NO=function(r){return {action:'no',personId:'r',from:'Prospect',reason:r}};
t('restOps: 3 months is only the no, 1 and 2 add the date, no reason is stored as other',function(){
 var p=P({id:'r',name:'R',stage:'Prospect'});
 eq(L.restOps(p,3,'money',TD),[NO('money')]);
 eq(L.restOps(p,1,'',TD),[NO('other'),SET({nextDate:'2027-01-18'})]);
 eq(L.restOps(p,2,'timing',TD),[NO('timing'),SET({nextDate:'2027-02-18'})])});
t('restOps: customers and builders keep their stage, they only get the later date',function(){
 ['Customer','TRME Active','Warming Partner','Partner'].forEach(function(st){var o=L.restOps({id:'x',stage:st},1,'money','2026-12-22');
  eq(o.length,1);eq(o[0].op,'set');eq(o[0].set,{nextDate:'2027-01-22',waiting:''})})});
t('matchEvents: a person saved with one name does not win over others with that first name',function(){
 var M2=L.model({people:[{id:'a',name:'Danu',stage:'Prospect'},{id:'b',name:'Danu Contoh',stage:'Prospect'}],purchases:[],touchlog:[],stagelog:[],crmcfg:[],teamdata:[]},'2026-12-22');
 var r=L.matchEvents([{id:'1',t:'Coffee with Danu',a:'0',s:'2026-12-22 15:00',e:'2026-12-22 16:00',loc:''}],M2,null);eq(r.meetings.length,0);eq(r.ask[0].ids.length,2)});
t('restOps: month ends clamp',function(){
 var p=P({id:'r',stage:'Prospect'});
 eq(L.restOps(p,2,'','2026-12-31')[1].set.nextDate,'2027-02-28');eq(L.restOps(p,1,'','2027-01-31')[1].set.nextDate,'2027-02-28');
 eq(L.restOps(p,2,'','2027-12-31')[1].set.nextDate,'2028-02-29')});
t('restOps: already Not Now is only an op set, keeping the old reason unless a new one is picked',function(){
 var p=P({id:'r',stage:'Not Now',noReason:'money',waiting:'1'});
 eq(L.restOps(p,3,'',TD),[SET({nextDate:'2027-03-18',nextAction:'Try again',noReason:'money',waiting:''})]);
 eq(L.restOps(p,1,'timing',TD)[0].set.noReason,'timing');
 eq(L.restOps(P({id:'r',stage:'Not Now',noReason:'moved away'}),1,'',TD)[0].set.noReason,'other')});
t('a queued pair shows the chosen date at once, and keeps it when the queue is applied again later',function(){
 var q=L.restOps(P({id:'r',stage:'Prospect'}),1,'',TD).map(function(b,i){return {id:'q'+i,dep:i?'q0':undefined,b:b}});
 [TD,'2026-12-19'].forEach(function(day){var T={people:[P({id:'r',stage:'Prospect'})],stagelog:[],touchlog:[],purchases:[]};
  var p=L.applyQueue(T,q,day).people[0];eq([p.stage,p.nextDate,p.noReason,p.nextAction],['Not Now','2027-01-18','other','Try again'])})});
t('a refused no takes its dependent date change with it',function(){
 var q=[{id:'a',b:NO('other')},{id:'b',dep:'a',b:SET({nextDate:'2027-01-18'})},{id:'c',b:SET({hot:'1'})}];
 eq(ids(L.dropDeps(q,'a').slice(1)),['c']);
 /* locally too: the person moved on meanwhile, so neither applies */
 var T={people:[P({id:'r',stage:'Closing',nextDate:'2026-12-20'})],stagelog:[],touchlog:[],purchases:[]};
 var p=L.applyQueue(T,q,TD).people[0];eq([p.stage,p.nextDate,p.hot],['Closing','2026-12-20','1'])});
t('reason labels',function(){eq(L.REASONS.map(L.reasonLabel),['Not interested','Money','Timing','Not a fit / other']);eq(L.reasonLabel(''),'');eq(L.reasonLabel('moved'),'moved')});
t('pipeline later: Not Now people with a date after today, soonest first',function(){
 var M=mk({people:[P({id:'b',stage:'Not Now',nextDate:'2027-02-01'}),P({id:'a',stage:'Not Now',nextDate:'2027-01-01'}),P({id:'now',stage:'Not Now',nextDate:TD}),P({id:'none',stage:'Not Now'})]});
 eq(ids(L.pipeline(M).cust.later),['a','b'])});
t('someone messaged today and then put off until later leaves Today',function(){
 var tabs={people:[P({id:'r',name:'R',stage:'Not Now',nextDate:'2027-01-18',lastContact:TD})],touchlog:[{pid:'r',date:TD,result:'Messaged'}]};
 eq(L.powerHour(mk(tabs)),[])});


/* ---------- the day view ---------- */
var PH='0812000000';
function many(prefix,n,o){var a=[];for(var i=0;i<n;i++)a.push(P(Object.assign({id:prefix+i,name:prefix.toUpperCase()+i+' Test',phone:PH+i},o)));return a}
/* 6 promised, 8 new, 5 other overdue, 3 to try again, 2 with no number */
function crowd(){return [].concat(many('p',6,{stage:'Prospect',nextDate:'2026-12-17',lastContact:'2026-12-10'}),many('n',8,{added:'2026-12-01'}),
 many('o',5,{stage:'Prospect',nextDate:'2026-11-01',lastContact:'2026-10-01'}),many('r',3,{stage:'Not Now',nextDate:'2026-12-01',lastContact:'2026-09-01'}),many('x',2,{phone:''}))}
function day(people,cfg,state,extra){var M=mk(Object.assign({people:people||crowd()},extra||{}));var s=L.syncDay(M,state||null,Object.assign({n:10,meetings:[]},cfg||{}));return {M:M,s:s,v:L.dayView(M,s)}}
function count(picks,g){return picks.filter(function(x){return x.g===g}).length}
function pids(a){return a.map(function(x){return x.id})}
function touch(pid,i){return {id:'t'+pid,pid:pid,date:TD,type:'chat',result:'Messaged',method:'whatsapp'}}
t('planToday: 10 places are 4 promised, 3 new, 2 other, 1 try again, interleaved; no one unreachable',function(){
 var d=day();eq([d.s.picks.length,count(d.s.picks,'promised'),count(d.s.picks,'new'),count(d.s.picks,'other'),count(d.s.picks,'again')],[10,4,3,2,1]);
 ok(pids(d.s.picks).every(function(id){return id[0]!=='x'}));
 ok(d.s.picks.slice(0,6).some(function(x){return x.g==='new'}),'new names are not all last')});
t('planToday: hot counts as promised; an old contact does not; leftovers go to the lists in order',function(){
 eq(L.dayGroup({cat:'overdue',p:P({nextDate:'2026-12-01',lastContact:'2026-10-01'})},TD),'other');
 eq(L.dayGroup({cat:'overdue',p:P({nextDate:'2026-12-01',lastContact:'2026-12-04'})},TD),'promised');
 eq(L.dayGroup({cat:'stalled',p:P({hot:'1'})},TD),'promised');
 var d=day([].concat(many('n',2,{}),many('o',12,{stage:'Prospect',nextDate:'2026-11-01',lastContact:'2026-10-01'})));
 eq([d.s.picks.length,count(d.s.picks,'new'),count(d.s.picks,'other')],[10,2,8])});
t('planToday: a meeting goes first and takes 3 places, by time',function(){
 var d=day(null,{meetings:[{pid:'x1',time:'15:00'},{pid:'x0',time:'09:00'}]});
 eq(pids(d.s.picks).slice(0,2),['x0','x1']);eq(d.s.picks.length,2+4);
 var one=day(null,{meetings:[{pid:'x0',time:'09:00'}]});eq(one.s.picks.length,8);ok(count(one.s.picks,'new')>=3)});
t('picks stay the same after a contact and a reload; the contacted one counts as done',function(){
 var a=day(),first=pids(a.s.picks),b=day(null,{},a.s,{touchlog:[touch(first[0])]});
 eq(pids(b.s.picks),first);eq([b.v.done,b.v.total,b.v.open[0].id],[1,10,first[1]])});
t('moved to a later date today counts as done; a date set before the pick does not',function(){
 var a=day(),first=pids(a.s.picks),P2=crowd();P2.forEach(function(p){if(p.id===first[0])p.nextDate='2027-01-18'});
 var b=day(P2,{},a.s);eq([b.v.done,b.v.total],[1,10]);
 var m=day([P({id:'m',name:'M',phone:PH,nextDate:'2026-12-30'})],{meetings:[{pid:'m',time:'10:00'}]});eq([m.v.done,m.v.total],[0,1])});
t('someone who stops qualifying leaves without a replacement',function(){
 var a=day(),first=pids(a.s.picks),P2=crowd().filter(function(p){return p.id!==first[2]});
 var b=day(P2,{},a.s);eq([b.v.total,b.v.done],[9,0]);ok(pids(b.v.list).indexOf(first[2])<0)});
t('someone contacted who was not picked counts as done and the last open pick steps back to tomorrow',function(){
 var a=day(null,{meetings:[{pid:'x0',time:'09:00'}]}),first=pids(a.s.picks),out=crowd().filter(function(p){return first.indexOf(p.id)<0&&p.id[0]!=='x'})[0].id;
 var b=day(null,{meetings:[{pid:'x0',time:'09:00'}]},a.s,{touchlog:[touch(out)]});
 eq([b.v.total,b.v.done],[8,1]);eq(b.s.back,[first[first.length-1]]);ok(pids(b.s.picks).indexOf('x0')===0);
 eq(L.planAhead(b.M,b.s,10)[0].ids[0],first[first.length-1])});
t('changing N adds to or takes from the open end only',function(){
 var a=day(),first=pids(a.s.picks),done={touchlog:[touch(first[9])]};
 var up=day(null,{n:15},a.s,done);eq(up.s.picks.length,15);eq(pids(up.s.picks).slice(0,10),first);
 var down=day(null,{n:5},a.s,done);eq(pids(down.s.picks),first.slice(0,4).concat([first[9]]))});
t('a calendar that arrives later puts the meeting in front and trims the tail; a new day starts again',function(){
 var a=day(),first=pids(a.s.picks),b=day(null,{meetings:[{pid:'x0',time:'09:00'}]},a.s);
 eq(pids(b.s.picks),['x0'].concat(first.slice(0,7)));
 eq(pids(day(null,{meetings:null},b.s).s.picks),pids(b.s.picks),'calendar not read: nothing changes');
 var old=Object.assign({},b.s,{date:'2026-12-17'});eq(day(null,{},old).s.date,TD)});
t('bring 5 more forward takes the next of tomorrow and keeps them',function(){
 var a=day(),next=L.planAhead(a.M,a.s,10)[0].ids.slice(0,5),b=L.bringForward(a.M,a.s,5);
 eq(pids(b.picks).slice(10),next);var again=day(null,{},b);eq([again.v.total,again.s.more],[15,5])});
t('planAhead: N a day from tomorrow, dated people on their own date, everyone once',function(){
 var people=crowd().concat(P({id:'f',name:'F',phone:PH,stage:'Not Now',nextDate:'2027-03-05'}));
 var d=day(people),days=L.planAhead(d.M,d.s,10),all=[].concat.apply([],days.map(function(x){return x.ids}));
 eq(days[0].date,'2026-12-19');eq(days[0].ids.length,10);eq(days[days.length-1],{date:'2027-03-05',ids:['f']});
 eq(all.length,new Set(all).size);eq(all.length+d.s.picks.length,people.length-2)});
t('bands: far to near, everyone outside today exactly once',function(){
 eq(L.weekEnd(TD),'2026-12-20');eq(L.weekEnd('2026-12-20'),'2026-12-20');eq(L.weekEnd('2026-12-21'),'2026-12-27');
 var people=crowd().concat(P({id:'j',name:'J',phone:PH,nextDate:'2027-01-15'}),P({id:'q',name:'Q',phone:PH,stage:'Not Now'}),P({id:'m',name:'M',stage:'Merged',phone:PH}));
 var d=day(people),B=L.dayBands(d.M,d.s,10);
 eq(B.map(function(b){return b.label}),['No number or Instagram yet','No date','January','This week']);
 var far=L.dayBands(d.M,d.s,1);eq(far.map(function(b){return b.label}).slice(-3),['December','Next week','This week']);
 eq(B.reduce(function(a,b){return a+b.items.length},0)+d.s.picks.length,people.length-1);
 eq(B[1].items.map(function(x){return x.id}),['q'])});
t('large name: nickname or first name, honorific dropped only when something remains',function(){
 eq(L.bigName({name:'Ko Bayu (Demo Club)'}),'Bayu');eq(L.bigName({name:'dr. Sinta Z.'}),'Sinta');eq(L.bigName({name:'Bu Contoh'}),'Contoh');
 eq(L.bigName({name:'Kak'}),'Kak');eq(L.bigName({name:'Maya Sample',nick:'Ci May'}),'May');eq(L.bigName({name:'X',nick:'Mama Jo'}),'Mama Jo');eq(L.bigName({}),'No name');eq(L.bigName({name:'M. Contoh Sample'}),'M. Contoh')});
t('story: real data only, raw dates cleaned, bookkeeping dropped',function(){
 var raw='Said Tue Oct 13 2026 00:00:00 GMT+0700 (Waktu Indonesia Barat) she would try';
 eq(L.cleanText(raw,TD),'Said Oct 13 she would try');
 var p=P({id:'a',name:'Maya Sample',notes:'Old part | Maya Sample — Plays tennis · listed 2 Dec 2026',lastContact:'2026-12-06'});
 eq(L.storyOf(mk({people:[p]}),p),{text:'Plays tennis',talked:'Last talked 12 days ago'});
 var q=P({id:'b',name:'B',source:'Tennis',tags:'Miro; Dec',notes:'From Miro board'});
 eq(L.storyOf(mk({people:[q]}),q),{text:'Nothing noted yet. Source: Tennis. Tags: Miro, Dec.',talked:'You have not written to them yet'});
 var r=P({id:'c',name:'C',nextAction:'Send photos',notes:'n'});
 eq(L.storyOf(mk({people:[r],touchlog:[{pid:'c',date:'2026-12-01',note:'Sister gets married'}]}),r).text,'Sister gets married')});
t('list reasons never call anyone overdue',function(){
 var d=day(),M=d.M;L.powerHour(M).forEach(function(x){ok(!/overdue|late|stalled/i.test(L.dayWhy(M,x.p,x.cat)))})});
t('month sentences',function(){
 eq(L.monthSentence('2026-12-22',66,10000),'December has 9 days left. Reaching 10,000 GSV takes 1,104 a day from here.');
 eq(L.monthSentence('2026-12-30',66,10000),'December has 1 day left. Reaching 10,000 GSV takes 9,934 more.');
 eq(L.monthSentence('2026-12-31',66,10000),'Today is the last day of December. Reaching 10,000 GSV takes 9,934 more.');
 eq(L.monthSentence('2026-12-22',10000,10000),'You reached 10,000 GSV. December has 9 days left.');
 eq(L.monthSentence('2027-02-27',null,10000),'No GSV yet for this month. February has 1 day left.');
 eq(L.monthSentence('2026-12-22',5,0),'December has 9 days left.')});
function cal(t,o){return Object.assign({id:'e',t:t,a:'',loc:'',s:TD+' 15:00'},o)}
var FOLK=[P({id:'maya',name:'Maya Sample'}),P({id:'bu1',name:'Budi Contoh'}),P({id:'bu2',name:'Budi Dummy'}),P({id:'kd',name:'Ko Tobit'}),P({id:'dn',name:'Tobit Mock'}),
 P({id:'rani',name:'Rani Test',nick:'Ran Ran'}),P({id:'jas',name:'Jasmine Sample'}),P({id:'gr',name:'Grace Demo'}),P({id:'mg',name:'Merged One',stage:'Merged'})];
function met(title,o,answers){var r=L.matchEvents([cal(title,o)],mk({people:FOLK}),answers);return [r.meetings.map(function(m){return m.pid}),r.ask.map(function(a){return a.word+':'+a.ids.slice().sort()})]}
t('calendar: full name or nick wins; place and time come along',function(){
 eq(met('MAYA, sample!'),[['maya'],[]]);eq(met('Zoom ran-ran'),[['rani'],[]]);
 var r=L.matchEvents([cal('Coffee with Maya',{loc:'Senopati, Jakarta'})],mk({people:FOLK}));
 eq(r.meetings,[{pid:'maya',time:'15:00',loc:'Senopati',title:'Coffee with Maya'}])});
t('calendar: a first name needs a meeting word or a title that is only the name',function(){
 eq(met('Maya'),[['maya'],[]]);eq(met('AJ x Maya'),[['maya'],[]]);eq(met('Maya & me'),[['maya'],[]]);eq(met('Maya invoice'),[[],[]])});
t('calendar: ignores all day, other days, family, common words, merged people',function(){
 eq(met('Coffee with Maya',{a:'1'}),[[],[]]);eq(met('Coffee with Maya',{s:'2026-12-19 09:00'}),[[],[]]);
 eq(met('Lunch with Jasmine'),[[],[]]);eq(met('Team meeting'),[[],[]]);eq(met('Coffee with Merged'),[[],[]])});
t('calendar: a shared first name is asked once and the answer is remembered',function(){
 eq(met('Coffee with Budi'),[[],['Budi:bu1,bu2']]);
 eq(met('Coffee with Tobit'),[[],['Tobit:dn,kd']]);eq(met('Coffee with Ko Tobit'),[['kd'],[]]);
 var key=TD+'|coffee with budi|budi',who={};who[key]='bu2';
 eq(met('Coffee with Budi',{},{who:who,never:{}}),[['bu2'],[]]);who[key]='none';eq(met('Coffee with Budi',{},{who:who,never:{}}),[[],[]]);
 eq(met('Coffee with Budi',{},{who:{},never:{'coffee with budi':1}}),[[],[]])});
t('We already talked logs a chat with no method',function(){
 var M=mk({people:[P({id:'a',phone:PH})]});eq(L.tapOp(M,'a','',TD).touch,{type:'chat',result:'Messaged',note:'',method:''})});

t('report button: stays for an earlier day until its taps have an outcome',function(){
 function R(rows){return L.reportDay(mk({people:[P({id:'a'}),P({id:'b'})],touchlog:rows}),TD)}
 function r(p,d,x){return {id:p+d+x,pid:p,date:d,type:'chat',result:x}}
 eq(R([]),'');eq(R([r('a','2026-12-17','Messaged')]),'2026-12-17');eq(R([r('a','2026-12-17','Messaged'),r('a','2026-12-17','Replied')]),'');
 eq(R([r('a','2026-12-17','Messaged'),r('b',TD,'Messaged')]),TD);eq(R([r('a','2026-12-01','Messaged')]),'');eq(R([r('a','2026-12-15','Messaged'),r('b','2026-12-16','Messaged')]),'2026-12-16')});

/* ---------- the shared day (tab crmday) ---------- */
t('dayRow reads the one row, and nothing from a broken or missing one',function(){
 var st={date:TD,n:10,more:0,picks:[],back:[]};
 eq(L.dayRow([{date:'Fri Dec 18 2026 00:00:00 GMT+0700',state:JSON.stringify(st),at:'50'}]),{state:st,at:50});
 eq([L.dayRow([]),L.dayRow(undefined),L.dayRow([{state:'{'}]),L.dayRow([{state:'{"date":"2026-12-18"}'}])],[null,null,null,null])});
t('dayShare: adopt, publish or nothing',function(){
 var mine={date:TD,picks:[1]},json=JSON.stringify(mine),row={state:{date:TD,picks:[2]},at:100},old={state:{date:'2026-12-17',picks:[]},at:900};
 var f=function(sh,local,at,j){return L.dayShare(sh,local,{json:j===undefined?json:j,at:at},TD)};
 eq(f(row,null,500),'adopt','no state here today');
 eq(f(row,{date:'2026-12-17',picks:[]},500),'adopt','yesterday here');
 eq(f(row,mine,99),'adopt','newer than what this device saw');
 eq(f(row,mine,100),'','nothing changed');
 eq(f(row,mine,100,'other'),'publish','changed here since');
 eq(f(null,mine,0,''),'publish','nothing shared yet');
 eq(f(old,mine,100,''),'publish','a row from yesterday is not taken');
 eq(f(null,null,0),'');eq(f(old,null,0),'')});

console.log(pass+' passed, '+fail+' failed');
if(fail)process.exit(1);
