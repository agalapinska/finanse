#!/usr/bin/env node
/* Szybki test przed wypchnięciem na produkcję: stary zapis danych musi się wczytać bez strat i bez błędów w konsoli.
   node tools/smoke.mjs   (wymaga Playwrighta i Chrome; dane w teście są zmyślone) */
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,dirname,join,extname} from 'node:path';
import {fileURLToPath} from 'node:url';
const ROOT=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const {chromium}=await import('playwright').catch(()=>import('/opt/npm-tools/node_modules/playwright/index.mjs'));
const TYPES={'.html':'text/html; charset=utf-8','.json':'application/json','.png':'image/png','.webmanifest':'application/manifest+json'};
const srv=createServer(async(q,r)=>{try{const f=join(ROOT,decodeURIComponent(q.url.split('?')[0]).replace(/^\/$/,'/index.html'));if(!f.startsWith(ROOT))throw 0;r.writeHead(200,{'content-type':TYPES[extname(f)]||'text/plain'});r.end(await readFile(f))}catch(e){r.writeHead(404);r.end()}});
await new Promise(ok=>srv.listen(0,'127.0.0.1',ok));const URL=`http://localhost:${srv.address().port}/`;
/* zapis w formacie sprzed karty i synchronizacji */
const OLD={v:2,updatedAt:1700000000000,createdYM:'2026-01',settings:{theme:'light',phase:1,incomes:[{id:'a',name:'Pensja',amount:5000,day:10,from:''}],surplusSources:['Inne'],monthCost:4000,avgSurplus:500,simRoll:true,simFuture:false,lastExport:null,lastCat:'zycie'},
  debts:[{id:'d1',name:'Karta',sub:'',balance:1000,original:2000,rate:10,payment:200,fees:0,day:5,end:'',phase:1,mode:'lawina',mortgage:false,confirm:[],note:''}],
  categories:[{id:'zycie',name:'Życie'},{id:'dom',name:'Dom'}],
  items:[{id:'i1',cat:'zycie',name:'Jedzenie',amount:1500,type:'var',day:null,note:''},{id:'i2',cat:'dom',name:'Czynsz',amount:900,type:'fix',day:10,note:''},{id:'i3',cat:'dom',name:'Woda',amount:50,type:'res',day:null,note:'',period:12,bill:600,nextDue:'2027-01',startBalance:0,startYM:'2026-01'}],
  expenses:[{id:'e1',ts:1,date:'2026-01-05',amount:12.5,cat:'zycie',note:'test'}],months:{'2026-01':{extras:[{id:'x1',amount:100,src:'Inne',date:'2026-01-03',note:''}],fixed:{},paid:{},inc:{}}},
  debtEvents:[],goalEvents:[],reservePays:[],history:{},goals:{cushion:{cash:100,account:200},jar:{name:'Cel',target:1000,balance:10,monthly:50,day:null},assets:[{id:'as1',name:'Złoto',qty:1,unit:'g',value:null}]}};
const b=await chromium.launch(process.env.CHROME?{executablePath:process.env.CHROME}:{channel:'chrome'}).catch(()=>chromium.launch());
const page=await b.newPage({viewport:{width:390,height:844}});const errs=[];let fail=0;
/* zakładki spoza pierwszej piątki są pod „Więcej” (arkusz na telefonie) */
const goTab=async t=>{const s=`#nav>[data-tab=${t}],#hdr [data-tab=${t}]`;if(await page.locator(s).count())await page.click(s);else{await page.click('#nav .navmore');await page.click(`#sheet .morelist [data-tab=${t}]`)}};
page.on('pageerror',e=>errs.push(e.message));page.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
const ok=(c,m)=>{if(!c)fail++;console.log((c?'ok    ':'BŁĄD  ')+m)},S=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('finanse-domowe-v1')));
await page.goto(URL);await page.evaluate(d=>localStorage.setItem('finanse-domowe-v1',d),JSON.stringify(OLD));await page.reload();
let s=await S();
ok(s.debts.length===1&&s.items.length===3&&s.expenses.length===1&&s.months['2026-01'].extras.length===1&&s.goals.assets.length===0&&s.inv.pos.some(p=>p.id==='as-as1'&&p.name==='Złoto'),'stary zapis wczytany bez strat (rezerwa 2. rzędu przeniesiona do portfela)');
ok(s.updatedAt===OLD.updatedAt,'samo otwarcie nie zmienia znacznika danych');
ok(s.card&&s.card.on===false&&Array.isArray(s.cardPays)&&s.sync&&s.sync.last==='','nowe pola dodane z wartościami domyślnymi');
ok(Array.isArray(s.rules)&&s.rules.length>0&&s.learn&&s.dismissed&&s.settings.split.length===3&&s.categories.every(c=>c.b),'transakcje: reguły, koszyki i plan podziału dodane do starego zapisu');
for(const t of['platnosci','historia','budzet','potrzeby','dlugi','cele','ustawienia','start']){await goTab(t);await page.waitForTimeout(60)}
await page.click('#hdr [data-tab=ustawienia]');await page.click('[data-act=setCard]');await page.check('#f_on');await page.fill('#f_target','3000');await page.fill('#f_due','14');await page.click('#sheet button[type=submit]');
await page.click('nav [data-tab=start]');await page.fill('#qAmt','20');await page.click('.chip[data-cat=zycie]');
s=await S();ok(s.card.on&&s.expenses.length===2&&s.expenses[1].card===true,'tryb karty: wydatek oznaczony „kartą”');
await page.click('nav [data-tab=dlugi]');ok((await page.innerText('#view')).includes('Do odłożenia na spłatę'),'widget karty widoczny w Długach');
for(const t of['platnosci','historia','budzet','potrzeby','dlugi','cele','ustawienia','start']){await goTab(t);await page.waitForTimeout(60)}
await page.click('nav [data-tab=budzet]');const [dl]=await Promise.all([page.waitForEvent('download'),page.click('[data-act=exportMonth]')]);
const csv=await readFile(await dl.path(),'utf8');
ok(csv.startsWith('\ufeffData;Typ;Kategoria;Opis;Kwota;')&&/;Zakup;Życie;;20;karta kredytowa;zapłacone;/.test(csv)&&/;Koszt stały;Dom;Czynsz;900;/.test(csv)&&/;Wpływ;Dochód stały;Pensja;5000;/.test(csv),'tabela miesiąca: zakupy, koszty stałe i wpływy w CSV');
/* import wyciągu CSV (dane zmyślone): nowe transakcje, duplikaty, przelew własny, inna waluta, potem przegląd */
const CSV='Type,Product,Started Date,Completed Date,Description,Amount,Fee,Currency,State,Balance\n'+
  'CARD_PAYMENT,Current,2026-01-07 10:00:00,2026-01-08 10:00:00,Lidl,-50.25,0.00,PLN,COMPLETED,949.75\n'+
  'CARD_PAYMENT,Current,2026-01-08 10:00:00,2026-01-09 10:00:00,"Sklep, Testowy",-20.00,0.00,PLN,COMPLETED,929.75\n'+
  'TRANSFER,Current,2026-01-09 10:00:00,2026-01-09 10:00:01,To PLN Oszczędności,-100.00,0.00,PLN,COMPLETED,829.75\n'+
  'TOPUP,Current,2026-01-09 11:00:00,2026-01-09 11:00:01,Wpłata od kogoś,300.00,0.00,PLN,COMPLETED,1129.75\n'+
  'CARD_PAYMENT,Current,2026-01-10 10:00:00,2026-01-10 10:00:01,Hotel,-80.00,0.00,EUR,COMPLETED,10.00\n'+
  'CARD_PAYMENT,Current,2026-01-10 10:00:00,,Allegro,-30.00,0.00,PLN,PENDING,\n';
const before=(await S()).expenses.length;
let r=await page.evaluate(c=>{const r=importRevolut(c);save();render();return{added:r.added,dup:r.dup,internal:r.internal,income:r.income,other:r.other}},CSV);
ok(r.added===2&&r.internal===1&&r.income===1&&r.other===1,'import CSV: 2 nowe, przelew własny, wpływ i obca waluta pominięte');
r=await page.evaluate(c=>{const r=importRevolut(c);return{added:r.added,dup:r.dup}},CSV);
ok(r.added===0&&r.dup===4,'import CSV: ponowny import niczego nie dubluje');
s=await S();ok(s.ledger.length===4&&s.ledger.filter(l=>l.exp).length===2&&s.ledger.some(l=>l.type==='wewn')&&s.ledger.some(l=>l.type==='wplyw'),'historia: każda operacja z wyciągu, wydatki powiązane z budżetem');
await page.evaluate(()=>{for(const e of S.expenses)if(!e.src)e.sw=true});
await page.evaluate(()=>ACT.txSeg({s:'lista'}));await page.click('.txbar [data-act=review]');
await page.keyboard.press('ArrowRight');await page.waitForTimeout(350);await page.keyboard.press('ArrowLeft');await page.waitForTimeout(350);await page.click('[data-act=revClose]');
s=await S();const imp=s.expenses.slice(before);
ok(imp.length===2&&imp.every(e=>e.rev&&e.src==='rev')&&imp.filter(e=>e.b==='n').length===1&&imp.filter(e=>e.b==='w').length===1&&Object.keys(s.learn).length===2,'przegląd: koszyki przypisane i zapamiętane');
/* czwarty kierunek: w górę = „inne” (klawisz, przeciągnięcie, cofnięcie) */
{const rr=await page.evaluate(async()=>{const wait=ms=>new Promise(r=>setTimeout(r,ms)),ym=ymNow(),c0=S.categories[0].id;
  const mk=id=>{const e={id,ts:Date.now(),date:today(),amount:33,cat:c0,note:'Test inne '+id};S.expenses.push(e);return e};const a=mk('rvo1'),b2=mk('rvo2');
  const o0=monthStats(ym).o,s0=monthStats(ym).s;ACT.review();const qi=id=>RV.q.findIndex(e=>e.id===id);
  RV.i=qi('rvo1');renderRev();document.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowUp',bubbles:true}));await wait(320);
  const key=a.b==='o'&&a.cat===c0&&a.sw&&S.learn[mkey(a.note)]?.b==='o';
  RV.i=qi('rvo2');renderRev();const c=document.querySelector('.rv-card.p0'),r=c.getBoundingClientRect(),x=r.left+40,y=r.top+30,ev=(t,yy)=>c.dispatchEvent(new PointerEvent(t,{bubbles:true,pointerId:1,clientX:x,clientY:yy}));
  c.setPointerCapture=()=>{};ev('pointerdown',y);ev('pointermove',y-120);const lit=document.querySelector('#rvb_o').classList.contains('on');ev('pointerup',y-120);await wait(320);
  const drag=b2.b==='o',st=monthStats(ym),stat=Math.abs(st.o-o0-66)<0.01&&Math.abs(st.s-s0)<0.01;
  ACT.revUndo();const undo=b2.b!=='o';ACT.revClose();
  U.tab='historia';U.h.seg='kafle';U.tx.b='o';render();const tiles=[...document.querySelectorAll('#txGrid .tile.b-o')].length;U.tx.b='';U.h.seg='wnioski';render();const row=/bez celu/.test(document.querySelector('#view').innerHTML);
  S.expenses=S.expenses.filter(e=>e!==a&&e!==b2);delete S.learn[mkey(a.note)];delete S.learn[mkey(b2.note)];U.h.seg='kafle';save();render();
  return{key,lit,drag,stat,undo,tiles:tiles===1,row}});
ok(Object.values(rr).every(Boolean),'przegląd: w górę = „inne” (klawisz i przeciągnięcie, cofnięcie, osobno od oszczędności)'+(Object.values(rr).every(Boolean)?'':': '+JSON.stringify(rr)))}
await page.click('#nav [data-tab=historia]');
r=await page.evaluate(()=>{const l=S.ledger.find(x=>x.exp),n=S.expenses.length;CHG.ledCat({id:l.id},{value:''});const off=S.expenses.length===n-1&&!l.inB;CHG.ledCat({id:l.id},{value:S.categories[1].id});return off&&S.expenses.length===n&&l.inB&&S.expenses.find(e=>e.lid===l.id).cat===S.categories[1].id});
ok(r,'historia: zmiana kategorii zdejmuje wydatek z budżetu i przywraca go');
await page.click('#nav [data-tab=historia]');await page.click('[data-act=hSeg][data-s=wnioski]');await page.click('[data-act=hSeg][data-s=ubezp]');await page.click('[data-act=hSeg][data-s=ops]');
r=await page.evaluate(()=>{
  S.plans.push({id:'pt',name:'Test',budget:100,from:'2026-01-01',to:'2026-01-31',note:''});const l=S.ledger.find(x=>x.amount<0&&x.type==='zakup'),n=S.ledger.length;l.plan='pt';ledSyncAll(S);
  const sumOk=planSum('pt')===-l.amount&&S.expenses.find(e=>e.lid===l.id).plan==='pt';
  ACT.planOpen({id:'pt'});ACT.planOpen({id:''});
  composer(null);const f=document.querySelector('#sheet form');f.amount.value='12,50';f.bank.value='Revolut';f.who.value='Sklep X';f.note.value='prezent';f.cat.value=S.categories[0].id;f.planOn.checked=true;f.plan.value='pt';f.requestSubmit();
  const add=S.ledger.length===n+1&&S.ledger.at(-1).amount===-12.5&&S.ledger.at(-1).plan==='pt'&&planSum('pt')===-l.amount+12.5;
  S.settings.edit=true;for(const t of Object.keys(VIEWS)){U.tab=t;render()}
  ACT.edAmt({path:'goals.cushion.cash',label:'x'});document.querySelector('#f_v').value='123';document.querySelector('#f_ok').checked=true;document.querySelector('#sheet form').requestSubmit();
  U.tab='dlugi';render();
  return sumOk&&add&&S.goals.cushion.cash===123&&!!S.checked['goals.cushion.cash']&&edPaths().length>5&&!!document.querySelector('.editbar')&&!!document.querySelector('.ed')});
ok(r,'formularz „skąd–dokąd–po co”, plan wydatku z sumą i tryb edycji kwot');
r=await page.evaluate(()=>{
  S.settings.periodDay=10;const a=perOf('2026-12-05')==='2026-11'&&perOf('2026-12-10')==='2026-12'&&perStart('2026-11')==='2026-11-10'&&perEnd('2026-11')==='2026-12-09'&&perDays('2026-11')===30&&perDate('2026-11',5)==='2026-12-05'&&perDate('2026-11',20)==='2026-11-20';
  S.expenses.push({id:'pe1',ts:1,date:'2026-12-05',amount:7,cat:S.categories[0].id,note:'okres',rev:true,b:'n'});
  const b=budget('2026-11').cats[0].manual>=7&&!monthExpenses('2026-12').some(e=>e.id==='pe1');
  const ps=payments('2026-11'),c=ps.every((p,i)=>!i||!p.date||!ps[i-1].date||ps[i-1].date<=p.date);
  for(const t of Object.keys(VIEWS)){U.tab=t;U.ym='2026-11';render()}
  const lab=perLabel('2026-11')==='10 lis – 9 gru';S.settings.periodDay=1;U.ym=ymNow();render();
  return a&&b&&c&&lab&&perOf('2026-12-05')==='2026-12'});
ok(r,'okres rozliczeniowy od 10.: daty trafiają do właściwego okresu, płatności po kolei');
await page.evaluate(()=>{S.expenses.push({id:'big1',ts:1,date:today(),amount:431111111,cat:S.categories[0].id,note:'pomyłka',rev:true,b:'n'},{id:'str1',ts:2,date:today(),amount:'13,5',cat:S.categories[0].id,note:'tekst',rev:true,b:'n'});save()});await page.reload();
s=await S();ok(!s.expenses.some(e=>e.id==='big1')&&s.quarantine.some(e=>e.id==='big1')&&s.expenses.find(e=>e.id==='str1').amount===13.5,'kwota-pomyłka odłożona na bok, kwota tekstowa zamieniona na liczbę');
r=await page.evaluate(()=>{U.tab='start';render();const shown=!!document.querySelector('[data-act=quarDel]');ACT.quarDel({id:'big1'});return shown&&!S.quarantine.length&&insights().every(x=>!/431/.test(x.title))});
ok(r,'odłożony wpis widać na Starcie i da się go usunąć');
r=await page.evaluate(()=>{
  const it=S.items.find(i=>i.type==='fix'),l=S.ledger.find(x=>x.amount<0&&x.type==='zakup');const res={};
  l.fx=it.id;l.inB=true;if(!l.cat)l.cat=it.cat;ledSyncAll(S);res.fix=M(perOf(l.date)).fixed[it.id]===-l.amount&&fixStat(it.id).n===1&&!!S.expenses.find(e=>e.lid===l.id&&e.fx===it.id);
  delete l.fx;ledSyncAll(S);res.unfix=M(perOf(l.date)).fixed[it.id]===undefined;
  l.ins={done:false,back:0};ledSyncAll(S);res.pend=!S.expenses.some(e=>e.lid===l.id);
  l.ins={done:true,back:10};ledSyncAll(S);res.done=S.expenses.find(e=>e.lid===l.id).amount===r2(-l.amount-10);delete l.ins;
  const d=S.debts[0],b0=d.balance;S.accounts.push({id:'a-test',name:'Karta testowa',kind:'karta kredytowa',debt:d.id,rules:[{id:'r',name:'transakcje',value:3}]});
  composer(null,{kind:'prz',amount:'50',bank:'Revolut',who:'Karta testowa',note:'spłata',cat:'',fx:'',plan:'',inc:'',date:today()});document.querySelector('#sheet form').requestSubmit();
  res.debt=S.ledger.at(-1).type==='dlug'&&d.balance===r2(b0-50);
  const hl={id:'histD',date:today(),bank:'Revolut',amount:-40,title:'Dawna spłata',note:'',type:'dlug',cat:'',other:'Karta testowa',inB:false},b1=d.balance,ne=S.debtEvents.length;S.ledger.push(hl);
  composer(hl);document.querySelector('#sheet form').requestSubmit();res.hist=hl.type==='dlug'&&hl.title==='Dawna spłata'&&hl.debt===d.id&&!hl.dev&&d.balance===b1&&S.debtEvents.length===ne;
  composer(null,{kind:'wpl',amount:'70',bank:'Revolut',who:'Ktoś',note:'',cat:'',fx:'',plan:'',inc:'',incNew:'Najem',date:today()});document.querySelector('#sheet form').requestSubmit();
  res.inc=S.incomeCats.includes('Najem')&&S.ledger.at(-1).incCat==='Najem';
  S.needs.push({id:'n1',group:'Chemia',name:'Płyn',unit:'ml',lead:5,buys:[{id:'b1',date:'2026-01-01',qty:1000,price:20,end:'2026-01-31'},{id:'b2',date:iso(new Date(Date.now()-28*864e5)),qty:1000,price:20,end:''}]});
  const ns=needStat(S.needs[0]);res.need=Math.round(ns.costM)===20&&ns.left!=null&&ns.left<=5&&notifs().some(x=>/Płyn/.test(x.t));
  {const nn={id:'n2',group:'Chemia',name:'Mydło',unit:'ml',lead:5,buys:[]};S.needs.push(nn);ACT.needBuy({id:'n2'});let f2=document.querySelector('#sheet form');f2.elements.date.value='2026-10-01';f2.requestSubmit();ACT.needBuy({id:'n2'});f2=document.querySelector('#sheet form');f2.elements.date.value='2026-10-21';f2.requestSubmit();const s2=needStat(nn);res.open=nn.buys.length===2&&nn.buys[0].end==='2026-10-21'&&s2.avgDays===20&&s2.endEst==='2026-11-10'&&!('price' in nn.buys[1]);U.tab='potrzeby';render();res.openUi=/Otworzyłam/.test(document.querySelector('#view').innerHTML)&&!/Kupiłam/.test(document.querySelector('#view').innerHTML)}
  for(const t of Object.keys(VIEWS)){U.tab=t;for(const sg of['ops','wnioski','plany','ubezp','kafle']){U.h.seg=sg;render()}U.h.seg='ops';}
  res.foot=estimateNext().total>0;return res});
ok(Object.values(r).every(Boolean),'opłaty stałe, ubezpieczenia, spłata karty, rodzaje dochodu, potrzeby i powiadomienia'+(Object.values(r).every(Boolean)?'':': '+JSON.stringify(r)));
r=await page.evaluate(()=>{
  const res={},ym=ymNow(),it=S.items.find(i=>i.type==='fix'),c0=budget(ym).cats.find(c=>c.id===it.cat),d0=c0.done;
  M(ym).paid[it.id]=true;const c1=budget(ym).cats.find(c=>c.id===it.cat);res.paid=r2(c1.done-d0)===itemAmt(it,ym)&&c1.est>=c1.done;M(ym).paid[it.id]=false;
  ACT.fixInfo({id:it.id});let f=document.querySelector('#sheet form');f.newAmt.value=String(Math.round(it.amount*1.1));f.from.value=perStart(ymAdd(ym,2));f.dispatchEvent(new Event('input',{bubbles:true}));
  res.pct=/10,0% więcej/.test(document.querySelector('#fxPct').textContent);f.requestSubmit();res.next=it.nextFrom===ymAdd(ym,2)&&it.nextAmount===Math.round(it.amount*1.1);
  const n=S.expenses.length;ACT.offEdit({kind:'out'});f=document.querySelector('#sheet form');f.amount.value='40';f.cat.value=S.categories[0].id;f.note.value='targ';f.requestSubmit();
  res.off=S.off.length===1&&S.expenses.length===n+1&&S.expenses.some(e=>e.off&&e.amount===40);
  ACT.offEdit({kind:'in'});f=document.querySelector('#sheet form');f.amount.value='10000';f.note.value='projekt';f.requestSubmit();res.offIn=S.off.length===2&&S.expenses.length===n+1;
  for(const t of['budzet','start','historia']){U.tab=t;U.h.seg='wnioski';render()}res.tip=document.querySelector('#view').innerHTML.includes('Wskazówka na następny okres');U.tab='historia';render();
  U.tab='budzet';render();res.card=document.querySelector('#view').innerHTML.includes('Gotówka i vouchery');return res});
ok(Object.values(r).every(Boolean),'budżet: założone/wydano/szacowane, zmiana ceny opłaty stałej, poza obiegiem'+(Object.values(r).every(Boolean)?'':': '+JSON.stringify(r)));
r=await page.evaluate(()=>{
  const res={},I=S.inv,t0=invTotal();
  ACT.invPos({});let f=document.querySelector('#sheet form');f.elements.name.value='Konto maklerskie';f.elements.value.value='1000';f.requestSubmit();
  const p=I.pos.find(x=>x.name==='Konto maklerskie');res.pos=!!p&&invStat(p).value===1000&&r2(invTotal()-t0)===1000;
  ACT.invAdd();f=document.querySelector('#sheet form');f.elements.amount.value='500';f.requestSubmit();
  res.pool=invPool().left===500&&S.ledger.some(l=>l.type==='inwest'&&l.amount===-500)&&r2(invTotal()-t0)===1500;
  ACT.invAlloc();f=document.querySelector('#sheet form');f.elements['a_'+p.id].value='300';f.dispatchEvent(new Event('input',{bubbles:true}));f.requestSubmit();
  res.alloc=invPool().left===200&&invStat(p).value===1300&&r2(invTotal()-t0)===1500;
  ACT.invUpdate();f=document.querySelector('#sheet form');f.elements['v_'+p.id].value='1400';f.requestSubmit();res.upd=invStat(p).value===1400&&invStat(p).gain===null&&!invStale();
  U.tab='inwestycje';render();res.view=document.querySelector('#view').innerHTML.includes('Do rozdzielenia')&&!!document.querySelector('#nav [data-tab=inwestycje][aria-current=page]');
  U.tab='cele';render();const cv=document.querySelector('#view').innerHTML;res.widget=cv.includes('razem we wszystkich portfelach')&&!cv.includes('Rezerwa 2. rzędu');
  const c=S.categories[0].id;S.ledger.push({id:'dupL',date:today(),bank:'Revolut',amount:-77.7,title:'Sklep',note:'',type:'zakup',cat:c,other:'',inB:true});ledSyncAll(S);
  S.expenses.push({id:'dupE',ts:1,date:today(),amount:77.7,cat:c,note:'sklep',rev:true});const n=S.expenses.length;
  res.dup=dupPairs().some(x=>x.e.id==='dupE'&&x.l.id==='dupL');ACT.dupMerge({e:'dupE',l:'dupL'});res.merge=S.expenses.length===n-1&&!dupPairs().some(x=>x.l.id==='dupL');
  S.ledger.push({id:'dupL2',date:today(),bank:'Revolut',amount:-61.37,title:'Apteka Zdrowie',note:'',type:'zakup',cat:c,other:'',inB:true},{id:'dupL3',date:today(),bank:'Revolut',amount:-50,title:'Kwiaciarnia',note:'',type:'zakup',cat:S.categories[1].id,other:'',inB:true});ledSyncAll(S);
  S.expenses.push({id:'dupE2',ts:2,date:today(),amount:61.37,cat:c,note:'leki',rev:true},{id:'dupE3',ts:3,date:iso(new Date(Date.now()-2*864e5)),amount:50,cat:c,note:'obiad',rev:true});
  const pp=dupPairs(),au=dupAuto();res.auto=pp.find(x=>x.e.id==='dupE2').sure===true&&pp.find(x=>x.e.id==='dupE3').sure===false&&!!au&&au.n===1&&!S.expenses.some(e=>e.id==='dupE2')&&S.expenses.some(e=>e.id==='dupE3')&&S.dupLog.length===1;
  ACT.dupRestore({id:S.dupLog[0].id});res.restore=S.expenses.some(e=>e.id==='dupE2')&&!S.dupLog.length&&!dupPairs().some(x=>x.e.id==='dupE2');S.expenses=S.expenses.filter(e=>!['dupE2','dupE3'].includes(e.id));
  const ol=S.ledger.find(l=>l.id==='dupL3'),m0=budget(ymNow()).cats.find(k=>k.id===ol.cat).manual;ol.once=true;ledSyncAll(S);const b2=budget(ymNow());res.once=r2(m0-b2.cats.find(k=>k.id===ol.cat).manual)===50&&b2.once>=50&&/Jednorazowe/.test(calcCard(b2,ymNow()));
  const d=S.debts.find(x=>x.payment>0&&x.balance>300),ym=ymNow();
  if(d){const e0=rataEv(d.id,ym);if(e0)delDebtEvent(e0.id);const nad=()=>S.debtEvents.filter(e=>e.debt===d.id&&e.kind==='nadplata').length,n0=nad();
    togglePay('d:'+d.id,ym);const l={id:'rataL',date:today(),bank:'Revolut',amount:-d.payment,title:'Rata',note:'',type:'przelew',cat:'',other:'',inB:false};S.ledger.push(l);ledSetDebt(l,d.id,'rata');
    const rs=S.debtEvents.filter(e=>e.debt===d.id&&e.kind==='rata'&&e.ym===ym);res.rata=rs.length===1&&rs[0].id===l.dev&&nad()===n0&&togglePay('d:'+d.id,ym)===false&&!!rataEv(d.id,ym)}
  const ie={id:'impE',ts:Date.now(),date:today(),amount:33,cat:c,note:'kaprys',rev:true};S.expenses.push(ie);res.queue=revQueue().some(e=>e.id==='impE');
  ACT.review();while(RV&&RV.q[RV.i]&&RV.q[RV.i].id!=='impE')ACT.revSkip();ACT.revImp();res.imp=ie.imp===true&&impOf(ymNow()).some(e=>e.id==='impE');ACT.revClose();
  composer(null,{kind:'wyd',amount:'21',bank:'Revolut',who:'Kiosk',note:'',cat:c,fx:'',plan:'',inc:'',imp:true,date:today()});document.querySelector('#sheet form').requestSubmit();
  const il=S.ledger.at(-1);res.impLed=il.imp===true&&S.expenses.some(e=>e.lid===il.id&&e.imp);ledForm(il);res.foot=!!document.querySelector('#sheet [data-back]')&&document.querySelectorAll('#sheet footer .btn').length===3&&!!document.querySelector('#sheet .delrow [data-del]');document.querySelector('#sheet').close();
  S.ledger.push({id:'bigL',date:today(),bank:'Revolut',amount:-9000,title:'Duży zakup',note:'',type:'zakup',cat:c,other:'',inB:true});ledSyncAll(S);const bb=budget(ymNow());const cc=calcCard(bb,ymNow());res.why=bb.left<0&&/Wpływy i wydatki okresu/.test(cc)&&/z wyciągów/.test(cc)&&S.items.every(i=>cc.includes(esc(i.name)))&&S.categories.every(k=>cc.includes(esc(k.name)));S.ledger=S.ledger.filter(l=>l.id!=='bigL');ledSyncAll(S);
  {const ym=ymNow(),fi=S.items.find(i=>i.type==='fix'),mm=M(ym);delete mm.fixed[fi.id];mm.paid[fi.id]=false;const p0=periodCalc(budget(ym),ym);mm.paid[fi.id]=true;const p1=periodCalc(budget(ym),ym);
    res.paidOnly=r2(p0.free-p1.free)===itemAmt(fi,ym)&&r2(p0.pending-p1.pending)===itemAmt(fi,ym)&&r2(p0.after-p1.after)===0&&/opłata stała · do zapłaty/.test((mm.paid[fi.id]=false,calcCard(budget(ym),ym)))}
  {const doc=chatDoc(),js=doc.slice(doc.indexOf('```json')+7,doc.indexOf('```',doc.indexOf('```json')+7));let okj=false;try{okj=Array.isArray(JSON.parse(js).ops)}catch(e){}U.tab='ustawienia';render();res.chat=/Wynik bieżącego okresu/.test(doc)&&S.items.every(i=>doc.includes(i.id))&&S.debts.every(x=>doc.includes(x.id))&&okj&&/Pobierz plik dla czatu/.test(document.querySelector('#view').innerHTML)}
  {const ym=ymNow(),d0=addDays(perStart(ym),-20);S.ledger.push({id:'recL',date:d0,bank:'Revolut',amount:-45.5,title:'Siłownia Fit',note:'',type:'zakup',cat:c,other:'',inB:true,rec:{days:30}});ledSyncAll(S);
    const p1=payments(ym).find(p=>p.key.startsWith('rec:'));res.rec=!!p1&&p1.amount===45.5&&p1.date===addDays(d0,30)&&!p1.paid;togglePay(p1.key,ym);res.recTick=payments(ym).find(p=>p.key===p1.key).paid===true;togglePay(p1.key,ym);
    S.ledger.push({id:'recL2',date:today(),bank:'Revolut',amount:-47,title:'Siłownia Fit',note:'',type:'zakup',cat:c,other:'',inB:true});ledSyncAll(S);const p2=payments(ym).find(p=>p.key===p1.key);res.recAuto=p2.paid&&p2.auto&&p2.amount===47&&togglePay(p1.key,ym)===false&&/Płatności w bieżącym okresie/.test(chatDoc())&&/regularna:30dni/.test(chatDoc())}
  {const c2=S.categories[1].id,ym=ymNow(),b0=budget(ym),m0=k=>b0.cats.find(x=>x.id===k).manual;S.ledger.push({id:'spL',date:today(),bank:'Revolut',amount:-100,title:'Koszyk',note:'',type:'zakup',cat:c,other:'',inB:true,split:[{cat:c,amount:60,note:'jedzenie'},{cat:c2,amount:40,note:'chemia'}]});ledSyncAll(S);
    const b1=budget(ym),m1=k=>b1.cats.find(x=>x.id===k).manual,pe=S.expenses.filter(e=>e.lid==='spL');res.split=pe.length===2&&r2(m1(c)-m0(c))===60&&r2(m1(c2)-m0(c2))===40&&pe.every(e=>e.part!=null);
    ACT.splitClear({id:'spL'});const b2=budget(ym);res.splitOff=S.expenses.filter(e=>e.lid==='spL').length===1&&r2(b2.cats.find(x=>x.id===c).manual-m0(c))===100}
  {const ym=ymNow(),ac={id:'a-bal',name:'Konto testowe',kind:'konto',rules:[]};S.accounts.push(ac);ac.bal={date:addDays(today(),-1),amount:500};S.settings.mainAcc=ac.name;S.ledger.push({id:'balL',date:today(),bank:ac.name,amount:-20,title:'Po kotwicy',note:'',type:'zakup',cat:c,other:'',inB:true});ledSyncAll(S);
    const hb=budget(ym),hh=heroCard(hb,ym),pcc=periodCalc(hb,ym),rem=r2(sum(hb.cats,k=>Math.max(0,k.varLimit-k.manual)));res.bal=accBal(ac)===480&&/Do wydania|Brakuje/.test(hh)&&hh.includes('480')&&/Na koncie do wydatków/.test(hh)&&/Do zapłacenia/.test(hh)&&/Limity kategorii/.test(hh)&&/limity razem/.test(hh)&&hh.includes('class="gauge cats"')&&(rem<=0.5||/zostało <b>/.test(hh))&&catAvg(c)===null}
  {const pp=phaseProg(),g=[1,2,3,4].map(phaseGuide);U.tab='cele';render();const cv=document.querySelector('#view').innerHTML;res.phase=pp.total>=0&&pp.total<=1&&g.every(x=>Array.isArray(x)&&x.length>0)&&/Postęp planu/.test(cv)&&/class="pg"/.test(cv)}
  {const ins=insights();if(ins.length){const x=ins[0],n0=ins.length;ACT.insGo({id:x.id});const sh=document.querySelector('#sheet');if(sh.open)sh.close();res.insRead=S.insRead[x.id]===1&&insights().length===n0&&/class="ins [a-z]+ read"/.test(insCard(0))}else res.insRead=true}
  {const ym=ymNow(),ii=S.settings.incomes[0],mm=M(ym),pl=ii.amount,t0=income(ym).total,r0=income(ym).rows.find(r=>r.id===ii.id).amount;ii.fv={tax:10,zus:100};mm.fv={[ii.id]:pl+3000};
    const n1=r2((pl+3000)*0.9-100),i1=income(ym);res.fv=i1.rows.find(r=>r.id===ii.id).amount===Math.min(n1,pl)&&r2(i1.total-t0)===r2(n1-r0)&&(n1>pl?i1.auto.length===1&&r2(i1.auto[0].amount)===r2(n1-pl):true)&&r2(surplusInfo(ym).extra)===r2(i1.extra);
    mm.fv[ii.id]=pl/2;const i2=income(ym);res.fvLow=i2.auto.length===0&&i2.rows.find(r=>r.id===ii.id).amount===r2(pl/2*0.9-100);delete mm.fv;delete ii.fv}
  {const ac=S.accounts.find(x=>x.name==='Konto testowe');ac.bal={date:today(),amount:300,at:Date.now()-1000};S.settings.mainAcc=ac.name;U.tab='start';U.ym=ymNow();render();const hasBtn=!!document.querySelector('.gauge .g-add');
    ACT.heroAdd();const f=document.querySelector('#sheet form');f.elements.amount.value='41,37';f.elements.note.value='Piekarnia';f.requestSubmit();const mr=S.ledger.at(-1);
    res.quick=hasBtn&&mr.man===true&&mr.bank===ac.name&&accBal(ac)===258.63&&S.expenses.some(e=>e.lid===mr.id);
    S.ledger.push({id:'stmtQ',date:today(),bank:ac.name,amount:-41.37,title:'PIEKARNIA SP',note:'',type:'zakup',cat:'',other:'',inB:false});const du=dupAuto();
    res.quickMerge=!!du&&!S.ledger.includes(mr)&&S.ledger.find(l=>l.id==='stmtQ').cat===mr.cat&&S.ledger.find(l=>l.id==='stmtQ').inB===true&&S.dupLog.some(x=>x.row&&x.row.id===mr.id)}
  {const cn=cashNow(),ym=ymNow();res.cash=!!cn&&r2(cn.period)===r2(cn.bal+cn.incLeft-cn.pending)&&r2(cn.after)===r2(cn.period-cn.remain)&&cn.total>=cn.bal-0.01;
    U.tab='budzet';render();res.chip=/do wydania w okresie/.test(document.querySelector('#hdr').innerHTML);U.tab='start';render();res.chipStart=!/do wydania w okresie/.test(document.querySelector('#hdr').innerHTML)&&/Razem na kontach/.test(document.querySelector('#view').innerHTML)&&!/class="flow"/.test(document.querySelector('#view').innerHTML)&&/class="flow"/.test(vBudzet());
    const nc={id:'limC',name:'Bez limitu test',b:'w'};S.categories.push(nc);U.tab='budzet';render();const hasBtn=!!document.querySelector('[data-act=limitAdd][data-cat=limC]');ACT.limitAdd({cat:'limC'});const f=document.querySelector('#sheet form');f.elements.amount.value='250';f.requestSubmit();
    res.limit=hasBtn&&budget(ym).cats.find(k=>k.id==='limC').varLimit===250}
  U.tab='historia';U.h.seg='wnioski';render();res.impCard=document.querySelector('#view').innerHTML.includes('data-chart="imp"');
  U.tab='start';render();return res});
ok(Object.values(r).every(Boolean),'inwestycje (pozycja, pula, rozdzielenie, wycena, widget w Celach), duplikaty, rata z Historii zamiast odhaczenia'+(Object.values(r).every(Boolean)?'':': '+JSON.stringify(r)));
/* Płatności: wszystkie koszty stałe na liście, stuknięcie = edycja (nazwa, kwota, termin), kratka = zapłacone */
r=await page.evaluate(async()=>{
  const res={},ym=ymNow(),nx=ymAdd(ym,1),wait=ms=>new Promise(r=>setTimeout(r,ms)),q=s=>document.querySelector(s),c0=S.categories[0].id,pay=k=>payments(ym).find(x=>x.key===k);
  S.items.push({id:'pt1',cat:c0,name:'Internet test',amount:60,type:'fix',day:null,note:''});U.tab='platnosci';U.ym=ym;render();
  res.listed=!!pay('i:pt1')&&!pay('i:pt1').date&&!!q('.payb[data-key="i:pt1"]');
  {const pc0=payCal(ym),cn0=cashNow();res.cal=!!q('#kalendarz')&&!!q('#bezterminu')&&(!cn0||Math.abs(pc0.end-cn0.period)<0.01)&&payHist('i:pt1',ym).length===0;ACT.payDays();const fl=[...q('#sheet form').elements].find(e=>e.name&&/^p\d+$/.test(e.name)&&q(`label[for="${e.id}"]`).textContent.includes('Internet test'));fl.value='12';q('#sheet form').requestSubmit();res.days=S.items.find(i=>i.id==='pt1').day===12&&pay('i:pt1').date===perDate(ym,12);S.items.find(i=>i.id==='pt1').day=null;render()}
  q('.payb[data-key="i:pt1"]').click();let f=q('#sheet form');res.sheet=q('#sheet').open&&f.name.value==='Internet test'&&!pay('i:pt1').paid;
  f.name.value='Internet dom';f.amount.value='75';f.date.value=perDate(ym,15);f.requestSubmit();
  const it=item('pt1');res.perm=it.name==='Internet dom'&&it.amount===75&&it.day===15&&budget(ym).cats.find(c=>c.id===c0).rows.some(x=>x.it.id==='pt1'&&x.plan===75);
  ACT.payEdit({key:'i:pt1',ym});f=q('#sheet form');f.amount.value='90';f.scope.value='one';f.date.value=perDate(ym,20);f.requestSubmit();
  res.one=it.amount===75&&it.day===15&&pay('i:pt1').amount===90&&pay('i:pt1').date===perDate(ym,20)&&itemAmt(it,ym)===90&&itemAmt(it,nx)===75&&payments(nx).find(x=>x.key==='i:pt1').date===perDate(nx,15);
  q('.pay input[data-key="i:pt1"]').click();await wait(30);res.check=!!M(ym).paid.pt1&&pay('i:pt1').paid&&!q('#sheet').open;
  q('.pay input[data-key="i:pt1"]').click();await wait(30);res.uncheck=!pay('i:pt1').paid;
  S.debts.push({id:'pd1',name:'Pożyczka test',sub:'',balance:5000,original:6000,rate:0,payment:300,fees:0,day:12,end:'',phase:1,mode:'lawina',mortgage:false,confirm:['payment'],note:''});render();
  q('.payb[data-key="d:pd1"]').click();f=q('#sheet form');f.name.value='Pożyczka X';f.amount.value='320';f.requestSubmit();const d=debt('pd1');
  res.debt=d.name==='Pożyczka X'&&d.payment===320&&!d.confirm.includes('payment')&&pay('d:pd1').name==='Rata: Pożyczka X'&&pay('d:pd1').amount===320;
  togglePay('d:pd1',ym);ACT.payEdit({key:'d:pd1',ym});f=q('#sheet form');f.amount.value='350';f.scope.value='one';f.requestSubmit();
  res.debtPaid=d.payment===320&&d.balance===4650&&rataEv('pd1',ym).amount===350&&pay('d:pd1').paid;
  S.ledger.push({id:'rc1',date:addDays(perStart(ym),-25),bank:'Revolut',amount:-45,title:'Silownia Test',type:'zakup',cat:c0,inB:false,rec:{days:30}});render();
  const rk=payments(ym).find(x=>x.rec&&x.name==='Silownia Test');res.rec=!!rk&&rk.date===addDays(perStart(ym),5);
  if(rk){ACT.payEdit({key:rk.key,ym});f=q('#sheet form');f.name.value='Karnet';f.amount.value='50';f.days.value='28';f.requestSubmit();
    const r2k=pay(rk.key);res.recEdit=r2k.name==='Karnet'&&r2k.amount===50&&S.ledger.find(l=>l.id==='rc1').rec.days===28&&S.recNames[rk.key.slice(4)]==='Karnet'}
  res.noErr=!q('#sheet').open;return res});
ok(Object.values(r).every(Boolean),'płatności: koszt stały bez dnia na liście, edycja nazwy/kwoty/terminu (na stałe i tylko okres), kratka, rata, regularna'+(Object.values(r).every(Boolean)?'':': '+JSON.stringify(r)));
/* Podział kwoty na części: Historia, lista transakcji, przegląd (z cofaniem) */
r=await page.evaluate(async()=>{
  const res={},wait=ms=>new Promise(r=>setTimeout(r,ms)),q=s=>document.querySelector(s),qq=s=>[...document.querySelectorAll(s)],c0=S.categories[0].id,c1=S.categories[1].id;
  const set=(el,k,v)=>{const i=el.querySelector(`[data-sp=${k}]`);i.value=v;i.dispatchEvent(new Event('input',{bubbles:true}))},amt=el=>el.querySelector('[data-sp=amount]');
  S.ledger.push({id:'sp1',date:today(),bank:'Revolut',amount:-100,title:'Allegro test',type:'zakup',cat:c0,inB:true});ledSyncAll(S);
  composer(S.ledger.find(x=>x.id==='sp1'));res.link=!!q('#sheet [data-act=splitOpen][data-lid=sp1]');q('#sheet').close();
  ACT.expEdit({id:'xsp1'});q('#sheet [data-act=splitOpen]').click();let rows=qq('#spl .spr');res.open=rows.length===2&&amt(rows[1]).readOnly;
  set(rows[0],'amount','30');set(rows[0],'note','kabel');set(rows[0],'cat',c1);set(rows[0],'b','w');res.rest=amt(rows[1]).value==='70';
  q('#splAdd').click();rows=qq('#spl .spr');set(rows[1],'amount','20');set(rows[1],'b','n');res.rest2=rows.length===3&&amt(rows[2]).value==='50'&&amt(rows[0]).value==='30';
  q('#sheet form').requestSubmit();
  const l=S.ledger.find(x=>x.id==='sp1'),parts=()=>S.expenses.filter(e=>e.lid==='sp1').sort((a,b)=>a.part-b.part);let pp=parts();
  res.split=l.split.length===3&&pp.length===3&&r2(sum(pp,e=>e.amount))===100&&pp[0].b==='w'&&pp[0].cat===c1&&pp[0].sw===true&&pp[0].note==='Allegro test — kabel'&&pp[1].b==='n'&&!pp[2].sw&&!S.expenses.some(e=>e.id==='xsp1')&&!q('#sheet').open;
  ledSyncAll(S);pp=parts();res.keep=pp[0].b==='w'&&pp[1].b==='n'&&pp[0].sw===true;
  q('#toast button').click();res.undo=!l.split&&S.expenses.some(e=>e.id==='xsp1')&&parts().length===1;
  splitOpen({lid:'sp1'});rows=qq('#spl .spr');set(rows[0],'amount','130');q('#sheet form').requestSubmit();res.over=q('#sheet').open&&!q('#splErr').hidden&&!l.split;
  set(rows[0],'amount','');q('#sheet form').requestSubmit();res.none=q('#sheet').open&&!l.split;q('#sheet').close();
  for(const e of S.expenses)e.sw=true;
  S.ledger.push({id:'sp2',date:today(),bank:'Revolut',amount:-80,title:'Koszyk test',type:'zakup',cat:c0,inB:true});ledSyncAll(S);
  ACT.review();res.rq=!!RV&&RV.q.length===1&&RV.q[0].id==='xsp2';
  q('#rev [data-act=revSplit]').click();rows=qq('#spl .spr');set(rows[0],'amount','25');q('#sheet form').requestSubmit();
  res.rvq=RV.q.length===2&&RV.i===0&&RV.q.every(e=>e.lid==='sp2'&&e.part!=null&&!e.sw)&&!q('#rev [data-act=revSplit]');
  revAssign('w');await wait(280);revAssign('s');await wait(280);ledSyncAll(S);
  const p2=()=>S.expenses.filter(e=>e.lid==='sp2').sort((a,b)=>a.part-b.part),l2=S.ledger.find(x=>x.id==='sp2');
  res.rvB=p2()[0].b==='w'&&p2()[1].b==='s'&&p2()[1].cat===c0&&l2.split[0].b==='w'&&l2.split[1].b==='s'&&RV.i===2&&RV.sum.w===25&&RV.sum.s===55&&!Object.keys(S.learn).some(k=>k.startsWith('koszyk test'));
  ACT.revUndo();ACT.revUndo();ACT.revUndo();res.rvUndo=!l2.split&&RV.q.length===1&&RV.q[0].id==='xsp2'&&RV.i===0&&RV.sum.w===0&&RV.sum.s===0&&p2().length===1;
  ACT.revClose();
  S.expenses.push({id:'me1',ts:Date.now(),date:today(),amount:60,cat:c0,note:'Targ',b:'n',sw:true,rev:true});
  splitOpen({id:'me1'});rows=qq('#spl .spr');set(rows[0],'amount','15');set(rows[0],'note','kwiaty');set(rows[0],'b','w');q('#sheet form').requestSubmit();
  const mp=S.expenses.filter(e=>e.sp).sort((a,b)=>a.amount-b.amount);
  res.man=mp.length===2&&!S.expenses.some(e=>e.id==='me1')&&mp[0].amount===15&&mp[0].b==='w'&&mp[0].note==='Targ — kwiaty'&&mp[1].amount===45&&mp[1].b==='n'&&mp[1].sw===true;
  const st=monthStats(ymNow());res.stats=st.w>=15;
  U.tab='historia';U.h.seg='kafle';render();U.h.seg='ops';render();U.tab='start';render();return res});
ok(Object.values(r).every(Boolean),'podział kwoty: Historia i lista (reszta liczy się sama, koszyk części, cofnięcie, błędy), przegląd (części jako karty, cofanie), wydatek ręczny'+(Object.values(r).every(Boolean)?'':': '+JSON.stringify(r)));
await page.evaluate(()=>{localStorage.clear();location.hash='start'});await page.reload();
ok(/pierwsze kroki/i.test(await page.innerText('#view')),'pusta aplikacja startuje');
/* kolejne urządzenie: link z kodem zamiast przepisywania tokenu (repozytorium udawane w pamięci) */
{let TOK='github_pat_TESTOWY_0123456789abcdefghijABCDEFGHIJ0123456789abcdefghijABCDEFGHIJ0123456789abcdefghi';let file=null,puts=0;
  const dev=async()=>{const c=await b.newContext({viewport:{width:390,height:844}});
    await c.route('https://api.github.com/**',route=>{const q=route.request();
      if(q.headers().authorization!=='Bearer '+TOK)return route.fulfill({status:401,body:'{}'});
      if(q.method()==='GET')return file?route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({sha:'s'+puts,content:file})}):route.fulfill({status:404,body:'{}'});
      file=JSON.parse(q.postData()).content;puts++;return route.fulfill({status:200,contentType:'application/json',body:'{}'})});
    const p=await c.newPage();p.on('pageerror',e=>errs.push(e.message));return p};
  const A=await dev();await A.goto(URL);
  const lone=await A.evaluate(async()=>{await syncEnable();await syncCheck();const ix=await (await fetch('sync/index.json')).json();return S.sync.last===(ix.updates||[]).sort().at(-1)||!(ix.updates||[]).length});
  await A.evaluate(()=>{DEV=null;localStorage.removeItem(SYNC_KEY);S.sync.last='';S.expenses.push({id:'t1',ts:1,date:today(),amount:42.5,cat:S.categories[0].id,note:'test połączenia'});save();render()});
  await A.click('#hdr [data-tab=ustawienia]');await A.click('[data-act=cloudOn]');await A.fill('#f_repo','ktos/dane-testowe');await A.fill('#f_token',TOK);await A.fill('#f_pass','haslo-testowe-123');await A.click('#sheet button[type=submit]');
  await A.waitForFunction(()=>!!localStorage.getItem('finanse-domowe-v1-chmura'),null,{timeout:20000});
  await A.click('[data-act=cloudAdd]');await A.waitForSelector('#sheet .linkbox .pin');
  const pin=(await A.innerText('#sheet .pin')).trim(),link=await A.evaluate(()=>LINK_OUT.url),at=await A.evaluate(()=>S.updatedAt);
  const shown=(await A.innerText('#sheet .lnkv')).trim()===link;
  const B=await dev();await B.goto(link);await B.waitForSelector('#sheet[open] #f_pin');
  const clean=await B.evaluate(()=>!location.href.includes('polacz')&&!document.querySelector('#f_link'));
  await B.fill('#f_pin','AAAA BBBB');await B.click('#sheet button[type=submit]');await B.waitForSelector('#sheet .fld[data-k=pin] .e');
  const bad=await B.evaluate(()=>$('#sheet').open&&!localStorage.getItem('finanse-domowe-v1-chmura'));
  await B.fill('#f_pin',pin.toLowerCase());await B.click('#sheet button[type=submit]');
  await B.waitForFunction(()=>!!localStorage.getItem('finanse-domowe-v1-chmura')&&S.expenses.some(e=>e.id==='t1'),null,{timeout:20000});
  const got=await B.evaluate(()=>S.updatedAt);
  /* urządzenie z synchronizacją, ale bez klucza do paczki: czeka, nie przeskakuje jej */
  const wait=await B.evaluate(async()=>{const ix=await (await fetch('sync/index.json')).json();if(!(ix.updates||[]).length)return true;await syncEnable();await syncCheck();return S.sync.last===''&&SY.wait===ix.updates.slice().sort()[0]});
  ok(/^[A-HJ-NP-Z2-9]{4} [A-HJ-NP-Z2-9]{4}$/.test(pin)&&!link.includes('github_pat')&&!link.includes('ktos')&&shown&&clean&&bad&&got===at&&puts===1,'kolejne urządzenie: link + kod (bez jawnego tokenu, zły kod odrzucony, dane pobrane, nic nie nadpisane)');
  ok(lone&&wait,'paczki od Claude: urządzenie bez klucza czeka na inne, gdy dane są synchronizowane; samodzielne idzie dalej');
  /* token wygasł: wymiana samego tokenu, bez hasła i bez rozłączania */
  {const OLD=TOK,key=await A.evaluate(()=>CLOUD.key);TOK=OLD.replace('TESTOWY','NOWSZY_');await A.keyboard.press('Escape');
    await A.evaluate(async()=>{if($('#sheet').open)$('#sheet').close();S.expenses.push({id:'t2',ts:2,date:today(),amount:7,cat:S.categories[0].id,note:'po wygaśnięciu'});save();await cloudSync(true);U.tab='ustawienia';render()});
    await A.waitForFunction(()=>/token/.test(CL.err)&&!CL.busy,null,{timeout:20000});await A.evaluate(()=>{U.tab='ustawienia';render()});
    const hint=await A.evaluate(()=>[...document.querySelectorAll('#view .note.warn')].some(n=>/Zmień token/.test(n.textContent))&&!!$('#view .btn.primary[data-act=cloudToken]')),before=puts;
    await A.click('[data-act=cloudToken]');await A.fill('#f_token','github_pat_ZLY');await A.click('#sheet button[type=submit]');await A.waitForSelector('#sheet .fld[data-k=token] .e');
    const kept=await A.evaluate(o=>CLOUD.token===o&&$('#sheet').open&&JSON.parse(localStorage.getItem('finanse-domowe-v1-chmura')).token===o,OLD);
    await A.fill('#f_token',TOK);await A.click('#sheet button[type=submit]');
    await A.waitForFunction(()=>!$('#sheet').open&&!CL.err&&!cloudDirty(),null,{timeout:20000});
    const now=await A.evaluate(()=>JSON.parse(localStorage.getItem('finanse-domowe-v1-chmura')));
    ok(hint&&kept&&now.token===TOK&&now.key===key&&puts===before+1,'wygasły token: podpowiedź w Ustawieniach, zły token odrzucony, nowy zapisany bez hasła (klucz bez zmian), zaległe zmiany wysłane')}
  await A.context().close();await B.context().close()}
ok(!errs.length,'konsola bez błędów'+(errs.length?': '+errs.join(' | '):''));
await b.close();srv.close();process.exit(fail?1:0);
