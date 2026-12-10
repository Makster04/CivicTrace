// A president's official acts, read every week (since Dec. 10, 2026; npm run exec:actions, through scripts/autopilot.mjs):
// the bills they signed into law or vetoed, and their executive orders, proclamations and memoranda.
//
// Where it reads:
//   - Laws and vetoes: the bill index (.local/bills/<congress>-<type>.jsonl, scripts/build-bill-index.mjs, from GovInfo's
//     BILLSTATUS files, no key), which the weekly bills job reads again first. A bill whose "Became Public Law" step falls
//     in one of the president's terms is signed (or became law without a signature, when the record says so); a
//     "Vetoed by President" step in a term is a veto, even when Congress overrode it.
//   - Orders: the Federal Register's API (no key), presidential documents signed by them.
//
// What counts, and what doesn't yet:
//   - Working Families First (an approved rule, Scores/06): signing a scored bill counts for its side, a veto for the
//     other side. Those go in public/exec-actions.json "scored", and the profile adds them to the record it already scores
//     (public/boot.js). A scored executive order counts the same way once a reviewer scores it as a bill on file.
//   - Ideology: the signed and vetoed bills already coded to a question are saved under "coded", with the side the bill
//     takes. They are NOT counted: how a president's signature counts toward Ideology is waiting for the owner's approval.
//   - Every order goes in data/exec-actions.json, and each one not yet coded waits in data/exec-order-queue.json for the
//     executive-order coding skill (a reviewer approves each code; nothing is coded on its own).
//
//   npm run exec:actions               read everything and write the files
//   npm run exec:actions -- --no-fetch the laws and vetoes only (no Federal Register call), from the index on this computer
//   npm run exec:actions -- --list     the orders waiting to be coded
//   npm run exec:actions -- --code eo-14251 --question union-rights --side 1 --why "Removes bargaining rights…"
//                                      saves a reviewer-approved code in data/exec-order-codes.json (repeat --question/--side
//                                      for more questions; --wff people|profit --why-wff "…" for Working Families First;
//                                      --none "why" when the order is about none of the questions). Codes are saved only:
//                                      a president's orders count for Ideology once the owner approves that rule, and for
//                                      Working Families First once the order is scored as a bill on file.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {billScore} from '../public/grades.js';

const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
export const OUT='public/exec-actions.json',ALL='data/exec-actions.json',QUEUE='data/exec-order-queue.json',CODES='data/exec-order-codes.json';
// Each president's terms, from inauguration to the end of the term (the day the next one is sworn in, at noon: a bill
// signed on that day before noon is rare enough that the day goes to the incoming president).
export const TERMS={trump:{name:'Donald J. Trump',federalRegister:'donald-trump',terms:[['2017-01-20','2021-01-20'],['2025-01-20','2029-01-20']]}};
export const DOC_TYPES=['executive_order','proclamation','memorandum'];
const read=f=>JSON.parse(fs.readFileSync(path.join(ROOT,f),'utf8')),readIf=f=>{try{return read(f);}catch{return null;}};
const writeJSON=(f,v)=>{const p=path.join(ROOT,f);fs.mkdirSync(path.dirname(p),{recursive:true});fs.writeFileSync(p,JSON.stringify(v,null,1)+'\n');};

export const inTerm=(date,terms)=>!!date&&terms.some(([a,b])=>date>=a&&date<b);
// The president's action on one bill from the index, or null: {bill, kind: 'signed'|'vetoed'|'unsigned', date, law, title}.
export function billAction(b,terms){
  const steps=b?.steps||[],veto=steps.find(s=>s.what==='vetoed'&&inTerm(s.date,terms));
  if(veto)return {bill:b.id,kind:'vetoed',date:veto.date,law:steps.find(s=>s.what==='law')?.law||null,title:b.short?.[0]||b.title||b.id};
  const law=steps.find(s=>s.what==='law'&&inTerm(s.date,terms));
  if(!law)return null;
  return {bill:b.id,kind:/without (his |the President's )?signature/i.test(law.text||'')?'unsigned':'signed',date:law.date,law:law.law||null,title:b.short?.[0]||b.title||b.id};
}
// Congress.gov's page for a bill id ("119-hr-1").
const CG={hr:'house-bill',s:'senate-bill',hjres:'house-joint-resolution',sjres:'senate-joint-resolution',hconres:'house-concurrent-resolution',sconres:'senate-concurrent-resolution',hres:'house-resolution',sres:'senate-resolution'};
const ord=n=>{const s=['th','st','nd','rd'],v=n%100;return n+(s[(v-20)%10]||s[v]||s[0]);};
export const billUrl=id=>{const [c,t,n]=String(id).split('-');return CG[t]?`https://www.congress.gov/bill/${ord(Number(c))}-congress/${CG[t]}/${n}`:null;};

// Every law and veto in the terms, from the index rows given (any iterable of bills), with the matches:
// marks: Map bill key -> scored Working Families First bill (its id, side, weight); coded: {question: {bill: [side, why]}}.
export function lawActions(bills,terms,{marks=new Map(),coded={}}={}){
  const byBill=new Map();
  for(const [q,list] of Object.entries(coded||{}))if(q!=='about'&&list&&typeof list==='object')for(const [bill,v] of Object.entries(list))
    (byBill.get(bill)||byBill.set(bill,[]).get(bill)).push({question:q,side:Array.isArray(v)?v[0]:null});
  const acts=[],scored=[],codedOut=[];
  for(const b of bills){
    const a=billAction(b,terms);if(!a)continue;acts.push(a);
    const m=marks.get(a.bill);
    // A bill that became law without a signature is the president's choice not to act: not counted either way.
    if(m&&a.kind!=='unsigned')scored.push({bill:a.bill,credit:m.id,kind:a.kind,date:a.date,law:a.law,title:a.title,side:m.side});
    for(const c of byBill.get(a.bill)||[])codedOut.push({...c,bill:a.bill,kind:a.kind,date:a.date,title:a.title});
  }
  const by=(x,y)=>String(y.date).localeCompare(String(x.date))||String(x.bill).localeCompare(String(y.bill));
  return {acts:acts.sort(by),scored:scored.sort(by),coded:codedOut.sort(by)};
}
// The Federal Register's rows as orders: {id: "eo-14251" | "proc-10887" | "memo-<document number>", type, number, title,
// signed, published, url}.
export function orderRows(results){
  const out=[];
  for(const r of results||[]){
    const t=r.presidential_document_type||r.subtype||'',kind=/executive.order/i.test(t)?'executive_order':/proclamation/i.test(t)?'proclamation':/memorandum/i.test(t)?'memorandum':null;
    if(!kind||!r.html_url)continue;
    const num=kind==='executive_order'?r.executive_order_number:kind==='proclamation'?r.proclamation_number:null;
    const id=kind==='executive_order'&&num?`eo-${num}`:kind==='proclamation'&&num?`proc-${num}`:`memo-${r.document_number}`;
    out.push({id,type:kind,number:num?String(num):null,title:String(r.title||'').trim(),signed:r.signing_date||null,published:r.publication_date||null,url:r.html_url,doc:r.document_number||null});
  }
  return out;
}
// Orders not coded yet (codes: {id: {...}} from data/exec-order-codes.json), oldest first, for the coding skill.
export const waiting=(orders,codes)=>orders.filter(o=>!codes?.[o.id]).sort((a,b)=>String(a.signed||a.published).localeCompare(String(b.signed||b.published)));

export async function fetchOrders(slug,terms,{fetchImpl=fetch,log=console.log}={}){
  const rows=[];
  for(const [from,to] of terms){
    const u=new URL('https://www.federalregister.gov/api/v1/documents.json');
    u.searchParams.set('per_page','1000');u.searchParams.set('order','oldest');
    u.searchParams.append('conditions[president][]',slug);u.searchParams.append('conditions[type][]','PRESDOCU');
    for(const t of DOC_TYPES)u.searchParams.append('conditions[presidential_document_type][]',t);
    u.searchParams.set('conditions[signing_date][gte]',from);u.searchParams.set('conditions[signing_date][lte]',to);
    // presidential_document_type is a search condition, not a field it returns: asking for it answered 400 (Dec. 10,
    // 2026). The kind comes back as subtype ("Executive Order", "Proclamation", "Memorandum").
    for(const f of ['document_number','title','type','subtype','executive_order_number','proclamation_number','signing_date','publication_date','html_url'])u.searchParams.append('fields[]',f);
    let next=u.href,pages=0;
    while(next&&pages<20){
      const r=await fetchImpl(next,{headers:{accept:'application/json'}});
      if(!r.ok)throw new Error(`Federal Register answered ${r.status} for ${slug} (${from} to ${to})`);
      const d=await r.json();if(!Array.isArray(d.results))throw new Error('Federal Register results missing');
      rows.push(...d.results);next=d.next_page_url||null;pages++;
    }
    log(`Federal Register: ${rows.length} presidential documents so far (${from} to ${to})`);
  }
  return orderRows(rows);
}
function* indexBills(dir){
  if(!fs.existsSync(dir))return;
  for(const f of fs.readdirSync(dir).filter(f=>/^\d+-[a-z]+\.jsonl$/.test(f)&&Number(f.split('-')[0])>=115)){
    for(const line of fs.readFileSync(path.join(dir,f),'utf8').split('\n'))if(line.trim()){try{yield JSON.parse(line);}catch{}}
  }
}

export async function run({root=ROOT,fetchOrdersImpl=fetchOrders,noFetch=false,log=console.log,today=new Date().toISOString().slice(0,10)}={}){
  const R=readIf('public/research.json')||{},bills=(R.bills||[]).map(b=>({...b,...billScore(b)}));
  const marks=new Map(bills.filter(b=>b.status==='scored').flatMap(b=>[b.id,...(b.versions||[])].map(k=>[k,b])));
  const coded=readIf('data/question-bills.json')||{},codes=readIf(CODES)?.codes||{},old=readIf(ALL)||{people:{}};
  const index=path.join(root,'.local','bills');
  if(!fs.existsSync(index))throw new Error('No bill index on this computer yet (.local/bills). Run npm run bills:index first; the weekly bills job keeps it current.');
  const pub={about:'A president\'s signed and vetoed bills that Working Families First scores (an approved rule: signing counts for the bill\'s side, a veto for the other), from the bill index (GovInfo, no key). The profile adds them to the record it scores. Written by scripts/exec-actions.mjs every week.',built:today,people:{}};
  const all={about:'Every law signed, bill vetoed and order issued in each president\'s terms (scripts/exec-actions.mjs). "coded" lists the signed or vetoed bills already coded to an Ideology question: saved, not counted, until the owner approves how a president\'s signature counts for Ideology.',built:today,people:{}};
  const queue={about:'Executive orders, proclamations and memoranda not coded yet, oldest first, for the executive-order coding skill. A code is saved in data/exec-order-codes.json only after a reviewer approves it.',built:today,people:{}};
  for(const [id,p] of Object.entries(TERMS)){
    const {acts,scored,coded:codedActs}=lawActions(indexBills(index),p.terms,{marks,coded});
    let orders=old.people?.[id]?.orders||[];
    if(!noFetch)orders=await fetchOrdersImpl(p.federalRegister,p.terms,{log});
    const n=k=>acts.filter(a=>a.kind===k).length;
    log(`${p.name}: ${n('signed')} bills signed, ${n('vetoed')} vetoed, ${n('unsigned')} became law unsigned; ${scored.length} on Working Families First's scored list; ${codedActs.length} coded to Ideology questions (saved, not counted); ${orders.length} orders`);
    pub.people[id]={scored:scored.map(s=>({...s,src:{t:`Congress.gov: ${s.title}${s.law?` (Public Law ${s.law})`:''}`,u:billUrl(s.bill)}}))};
    all.people[id]={name:p.name,terms:p.terms,counts:{signed:n('signed'),vetoed:n('vetoed'),unsigned:n('unsigned'),orders:orders.length},laws:acts,coded:codedActs,orders};
    queue.people[id]=waiting(orders,codes).map(o=>({id:o.id,type:o.type,title:o.title,signed:o.signed,url:o.url}));
  }
  writeJSON(OUT,pub);writeJSON(ALL,all);writeJSON(QUEUE,queue);
  return {pub,all,queue};
}

// A reviewer-approved code for one order, from the command line's arguments. questions: the alignment question ids
// (public/questions.json) and the side index (0 or 1) the order takes on each.
export function addCode(codes,id,{questions=[],wff=null,none=null,today}){
  if(!/^(eo|proc|memo)-[\w-]+$/.test(id))throw new Error(`Not an order id: ${id} (eo-14251, proc-10887 or memo-<document number>)`);
  for(const q of questions)if(![0,1].includes(q.side)||!q.question||!q.why)throw new Error('Each --question needs --side 0 or 1 and a --why');
  if(wff&&!['people','profit'].includes(wff.side))throw new Error('--wff is people or profit');
  if(!questions.length&&!wff&&!none)throw new Error('Give at least one --question, a --wff or --none "why"');
  return {...codes,[id]:{questions,wff,none,coded:today}};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const argv=process.argv,all=k=>argv.flatMap((a,i)=>a===k?[argv[i+1]]:[]),one=k=>all(k)[0]??null;
  if(one('--code')){
    const qs=all('--question'),sides=all('--side').map(Number),whys=all('--why');
    const file=readIf(CODES)||{about:'Reviewer-approved codes for a president\'s orders: the alignment questions each takes a side on, and its Working Families First side. Saved only, not counted yet (scripts/exec-actions.mjs --code).',codes:{}};
    file.codes=addCode(file.codes,one('--code'),{questions:qs.map((q,i)=>({question:q,side:sides[i],why:whys[i]})),wff:one('--wff')?{side:one('--wff'),why:one('--why-wff')}:null,none:one('--none'),today:new Date().toISOString().slice(0,10)});
    writeJSON(CODES,file);console.log(`Saved the code for ${one('--code')} in ${CODES}.`);
  }else if(process.argv.includes('--list')){
    const q=readIf(QUEUE)?.people||{};
    for(const [id,list] of Object.entries(q)){console.log(`${id}: ${list.length} orders waiting to be coded`);for(const o of list.slice(0,40))console.log(`  ${o.id}  ${o.signed||''}  ${o.title}`);}
  }else await run({noFetch:process.argv.includes('--no-fetch')});
}
