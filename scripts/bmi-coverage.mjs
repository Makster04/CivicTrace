// Why sitting members don't have a Big Money Independence grade yet (since Dec. 3, 2026): for every senator and House
// member, what the grade still waits on, counted, from the running local server's records (/api/finance-overview, the
// same ones the Rankings page reads). A grade needs the cycle's FEC report, their PAC money sorted by type (from the
// FEC's bulk files, public/corporate-pacs.json), their latest annual disclosure read (holdings) and their stock trade
// reports read in full within TRADES_FRESH_DAYS (public/six-scores.js tradeCoverage; since Dec. 3, 2026 a report filed on
// paper doesn't hold it back, and a paper annual report leaves Stocks Owned out). Nothing is written.
//   npm run bmi:why               (with npm start running)
//   npm run bmi:why -- --names    also lists who waits on each
import fs from 'node:fs';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {tradeCoverage,stockHoldings,TRADES_FRESH_DAYS} from '../public/six-scores.js';

const read=f=>JSON.parse(fs.readFileSync(fileURLToPath(new URL(`../${f}`,import.meta.url)),'utf8'));
// What one member's grade waits on: a list of reasons (empty when nothing in the disclosures holds it back).
export function waitsOn(person,fin,{bulkKinds={},now=Date.now()}={}){
  const out=[],d=fin?.people?.[person.id]||null;
  // person.pac: the PAC money on their FEC report (the refresh's /api/cards), when known; none at all needs no sorting
  if(person.pac!==0&&!Object.values(bulkKinds[person.id]||{}).some(a=>a>0))out.push('PAC money not sorted by type (FEC bulk files)');
  const snap=d?.netWorth;
  if(person.holdings?.status!=='blind-trust'&&(!snap||(!snap.unreadable&&!Array.isArray(snap.assets))))out.push('annual disclosure not read yet');
  // A read report whose stocks can't be totaled (an open-ended "Over $1,000,000" value, or one that can't be read).
  else if(person.holdings?.status!=='blind-trust'&&Array.isArray(snap?.assets)&&!snap.unreadable){const h=stockHoldings(snap);if(h.value==null)out.push(/open-ended/.test(h.why)?'a stock value on their annual report is open-ended':'a stock value on their annual report can\'t be read');}
  const kind=person.chamber==='S'?'trades-senate':'trades-house',job=fin?.sourceCoverage?.[person.id]?.[kind];
  const t=tradeCoverage(job?.last_success?{more:!!d?.tradesMore}:null,job,d?.tradesUnread||[],now);
  if(!t.readable){
    const why=String(t.readWhy||'');
    out.push(/still being read/.test(why)?'older trade reports still being read':
      /haven't been read yet/.test(why)?'trade reports never read':new RegExp(`over ${TRADES_FRESH_DAYS} days ago`).test(why)?`trade reports last read over ${TRADES_FRESH_DAYS} days ago`:
      `trade report check failing: ${why.slice(0,80)}`);
  }
  return out;
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const base=process.env.LEDGER_URL||'http://127.0.0.1:8787';
  let fin;try{const r=await fetch(`${base}/api/finance-overview`,{cache:'no-store'});if(!r.ok)throw new Error(`HTTP ${r.status}`);fin=await r.json();}
  catch(e){console.log(`The local server isn't answering at ${base} (${e.message}). Start it with npm start, then run this again.`);process.exit(1);}
  let cards={};try{const r=await fetch(`${base}/api/cards`,{cache:'no-store'});if(r.ok)cards=(await r.json()).people||{};}catch{}
  const pacOf=id=>{const v=cards[id]?.campaign?.pac;return v==null?undefined:Number(v)||0;};
  const S=read('public/senate.json').senators.map(p=>({...p,chamber:'S'})),H=read('public/house.json').members.map(p=>({...p,chamber:'H'}));
  let bulkKinds={};try{bulkKinds=read('public/corporate-pacs.json').kinds||{};}catch{}
  const research=read('public/research.json'),holdings=new Map([...(research.members||[])].map(p=>[p.id,p.holdings]));
  const names=process.argv.includes('--names'),tally=new Map();let ready=0;
  for(const p of [...S,...H]){
    const why=waitsOn({...p,holdings:holdings.get(p.id),pac:pacOf(p.id)},fin,{bulkKinds});
    if(!why.length){ready++;continue;}
    for(const w of why){const e=tally.get(w)||{S:0,H:0,who:[]};e[p.chamber]++;e.who.push(p.name);tally.set(w,e);}
  }
  console.log(`Big Money Independence for the ${S.length+H.length} senators and House members: ${ready} have everything their disclosures need; the rest wait on (a member can wait on more than one):`);
  for(const [w,e] of [...tally].sort((a,b)=>(b[1].S+b[1].H)-(a[1].S+a[1].H))){
    console.log(`  ${String(e.S+e.H).padStart(4)}  ${w}  (${e.S} senators, ${e.H} House)`);
    if(names)console.log(`        ${e.who.slice(0,40).join(', ')}${e.who.length>40?` and ${e.who.length-40} more`:''}`);
  }
}
