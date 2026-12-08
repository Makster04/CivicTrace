// Governors page scoping (Dec. 8, 2026): what America's Political Pulse holds for each governor, read only. Nothing on
// the site uses it yet and no score reads it. For each governor Pulse lists (/v1/officials?level=governor), it reads
// one page (up to 100) of their statements since Jan. 1, 2025 from each governor source (statements_governors, the
// press releases and statements; tweets_governors, X posts, which come as IDs and links, not text) and records how many
// came back, whether there are more, the date range, how many have text, and a sample link. It also records the
// account's rate limits (/v1/usage and the X-RateLimit headers).
//   npm run pulse:governors                 needs PULSE_KEY in .dev.vars (free key from americaspoliticalpulse.com)
//   npm run pulse:governors -- --state MD   one state only
// Writes data/pulse-governors-check.json (no key in it). About 105 requests, one a second.
//   npm run pulse:governors -- --top3       instead: each governor's Top 3 Issues from their Pulse statements (press
//                                           releases and statements since Jan. 1, 2025, up to 500 each), by the same rules
//                                           as Congress (scripts/top-issues.mjs). Rows dated after today are left out.
//                                           Writes data/pulse-governors-top3.json: counts, the top 3, and up to 3 titles
//                                           and links an issue (no text). About 250 requests, 5 minutes.
//   npm run pulse:governors -- --federal    instead: everyone whose Top 3 Issues card says "Not enough to tell yet"
//                                           (public/top-issues.json, enough false), matched to Pulse, with how many of
//                                           Pulse's statements since the Top 3 start date are new to the site (not the
//                                           same link or the same words as one the site already read) and name an
//                                           issue by the Top 3 rules, and whether that brings them to 15. Members of
//                                           Congress are matched by bioguide ID only; anyone else (members-elect,
//                                           candidates) by name and state, with the legal check's name guards (same
//                                           last name, a first name or a form of it), and only when exactly one Pulse
//                                           official passes. Up to 500 statements a person. Writes
//                                           data/pulse-federal-check.json (counts only, no text). About 15-25 minutes.
//                                           --only adams,aharris checks just those people.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {mainIssues,sentences,statementsOf,topIssues,SINCE as TOP_SINCE,MIN_STATEMENTS} from './top-issues.mjs';
import {namesOf,givenMatch} from './legal-check.mjs';

const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
export const API='https://api.americaspoliticalpulse.com/v1';
export const OUT='data/pulse-governors-check.json';
export const TOP3_OUT='data/pulse-governors-top3.json';
export const FED_OUT='data/pulse-federal-check.json';
export const SOURCES=['statements_governors','tweets_governors'];
export const SINCE='2025-01-01',GOV_SINCE=SINCE;

// The API's exact response shape isn't documented on its public pages, so these read the usual places.
export const rowsOf=j=>Array.isArray(j)?j:Array.isArray(j?.data)?j.data:Array.isArray(j?.results)?j.results:Array.isArray(j?.items)?j.items:[];
export const nextOf=j=>j?.next_cursor??j?.meta?.next_cursor??j?.pagination?.next_cursor??j?.cursor?.next??(typeof j?.next==='string'?j.next:null)??null;
export const totalOf=j=>{for(const v of [j?.total,j?.count,j?.meta?.total,j?.meta?.count,j?.pagination?.total])if(Number.isFinite(v))return v;return null;};
const pick=(o,...ks)=>{for(const k of ks)if(o?.[k]!=null&&o[k]!=='')return o[k];return null;};
export const dateOf=r=>{const d=pick(r,'date','published','created_at','timestamp');return d?String(d).slice(0,10):null;};
export const textOf=r=>String(pick(r,'text','body','content')||'');
// One governor's page of statements from one source, summed up.
export function summarize(rows,json){
  const dates=rows.map(dateOf).filter(Boolean).sort(),withText=rows.filter(r=>textOf(r).trim().length>=40);
  return {n:rows.length,more:!!nextOf(json),total:totalOf(json),oldest:dates[0]||null,newest:dates.at(-1)||null,withText:withText.length,
    avgChars:withText.length?Math.round(withText.reduce((t,r)=>t+textOf(r).length,0)/withText.length):0,
    sample:rows[0]?pick(rows[0],'url','link','source_url'):null};
}
export const officialOf=o=>({id:pick(o,'id','person_id','openstates_id','bioguide_id'),bioguide:pick(o,'bioguide_id','bioguide')??(/^[A-Z]\d{6}$/.test(String(o?.id||''))?String(o.id):null),name:pick(o,'name','full_name')||[o?.first_name,o?.last_name].filter(Boolean).join(' ')||null,
  state:String(pick(o,'state','state_abbr')||'').toUpperCase()||null,party:pick(o,'party'),level:pick(o,'level'),chamber:pick(o,'chamber')});


// The same statement the site already read: the same link, or the same first 400 characters of words (top-issues.mjs).
export const wordsKey=t=>String(t||'').replace(/\s+/g,' ').trim().toLowerCase().slice(0,400);
export function newStatements(rows,site){
  const urls=new Set(site.map(s=>s.url).filter(Boolean)),words=new Set(site.map(s=>wordsKey(s.text)).filter(w=>w.length>40)),seen=new Set();
  const out=[];
  for(const r of rows){const url=pick(r,'url','link','source_url'),text=textOf(r),w=wordsKey(text);
    if(url&&urls.has(url))continue;if(w.length>40&&words.has(w))continue;
    const k=url||w;if(k&&seen.has(k))continue;if(k)seen.add(k);out.push({url,text,date:dateOf(r),source:pick(r,'source','type')||'?'});}
  return out;
}
// A Pulse official that is this person by name: same last name and a first name (or a form of it), same state.
export function sameName(p,o){
  const ns=namesOf(p),parts=String(o.name||'').replace(/,.*$/,'').split(/\s+/).filter(Boolean);
  if(!parts.length||!ns.last)return false;
  const last=parts.slice(-ns.last.split(/[\s-]+/).length).join(' ').toLowerCase().replace(/[^a-z' -]/g,'');
  if(last!==ns.last.toLowerCase().replace(/[^a-z' -]/g,''))return false;
  if(p.state&&o.state&&p.state!==o.state)return false;
  return givenMatch(parts[0],ns.given);
}

const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const LIMIT_HEADERS=['x-ratelimit-limit-minute','x-ratelimit-remaining-minute','x-ratelimit-limit-day','x-ratelimit-remaining-day'];
async function get(pathq,key,log){
  for(let tries=0;tries<4;tries++){
    const res=await fetch(API+pathq,{headers:{Authorization:`Bearer ${key}`,Accept:'application/json'}});
    for(const h of LIMIT_HEADERS){const v=res.headers.get(h);if(v!=null)log.limits[h]=v;}
    if(res.status===429){const wait=Number(res.headers.get('retry-after'))||30;console.log(`  rate limited, waiting ${wait}s`);await sleep(wait*1000);continue;}
    const body=await res.text();let json=null;try{json=JSON.parse(body);}catch{}
    await sleep(1000);
    return {status:res.status,json,error:res.ok?null:body.slice(0,300)};
  }
  return {status:429,json:null,error:'still rate limited after 4 tries'};
}

// A governor's Top 3 from Pulse rows, by the Congress rules: each statement once (link or words), none dated after today.
export function governorTop3(rows,today=new Date().toISOString().slice(0,10)){
  const st=newStatements(rows.filter(r=>{const d=dateOf(r);return d&&d>=GOV_SINCE&&d<=today;}),[])
    .filter(x=>x.text.trim().length>=40).map(x=>({...x,source:'press',title:null}));
  const titles=new Map(rows.map(r=>[pick(r,'url','link'),pick(r,'title')]));
  // Left out before counting (governors only, Dec. 8, 2026): appointment notices, whose appointees' biographies
  // ("graduated from the University of…") read as Education, and pages Pulse saved as a robot check instead of the release.
  const APPOINT=/\b(?:appoint|reappoint|nominat|names? .{0,40}\bto (?:the )?(?:board|commission|council|court|bench|cabinet)|judicial vacanc|staff leadership|cabinet (?:leadership )?transitions?)/i;
  const CAPTCHA=/solve this captcha|validate your request|are you a robot/i;
  const skipped={appointments:0,robotCheck:0};
  const keep=x=>{const t=titles.get(x.url)||'';if(CAPTCHA.test(x.text)){skipped.robotCheck++;return false;}if(APPOINT.test(t)){skipped.appointments++;return false;}return true;};
  // Boilerplate: a sentence that repeats in at least 3 of a governor's releases and a fifth of them (a newsroom footer,
  // "About the Office of the Governor…") is left out before counting; how many and which are recorded.
  for(let i=st.length-1;i>=0;i--)if(!keep(st[i]))st.splice(i,1);
  const freq=new Map();for(const x of st)for(const z of new Set(sentences(x.text).map(y=>y.toLowerCase())))freq.set(z,(freq.get(z)||0)+1);
  const boiler=[...freq].filter(([,k])=>k>=3&&k>=st.length/5).sort((a,b)=>b[1]-a[1]);const B=new Set(boiler.map(([z])=>z));
  const raw=topIssues(st);
  for(const x of st)x.text=sentences(x.text).filter(z=>!B.has(z.toLowerCase())).join(' ');
  const t=topIssues(st),examples={};
  for(const [c] of t.top)examples[c]=st.filter(x=>mainIssues(x.text).some(m=>m[0]===c)).sort((a,b)=>String(b.date).localeCompare(String(a.date)))
    .slice(0,3).map(x=>({date:x.date,title:titles.get(x.url)||null,url:x.url}));
  return {read:st.length,truncated:rows.filter(r=>r.truncated).length,future:rows.filter(r=>(dateOf(r)||'')>today).length,
    skipped,withBoilerplate:{n:raw.n,top:raw.top},boilerplate:boiler.slice(0,5).map(([z,k])=>[z.slice(0,120),k]),oldest:st.map(x=>x.date).sort()[0]||null,newest:st.map(x=>x.date).sort().at(-1)||null,...t,examples};
}
async function top3(key){
  const log={about:'Each governor\'s Top 3 Issues from their America\'s Political Pulse statements, by the Congress rules (scripts/top-issues.mjs). Counts, titles and links only. Written by npm run pulse:governors -- --top3. Not shown on the site yet.',
    checked:new Date().toISOString().slice(0,10),since:GOV_SINCE,min:MIN_STATEMENTS,limits:{},governors:[]};
  const u=await get('/usage',key,log);
  if(u.status===401||u.status===403){console.log(`The key was refused (HTTP ${u.status}). Nothing was written.`);process.exit(1);}
  const r=await get('/officials?level=governor&limit=100',key,log);const govs=rowsOf(r.json).map(officialOf);
  for(const g of govs){
    const rows=[];let cursor=null;
    for(let page=0;page<5;page++){
      const q=new URLSearchParams({level:'governor',source:'statements_governors',state:g.state,date_from:GOV_SINCE,limit:'100'});if(cursor)q.set('cursor',cursor);
      const x=await get(`/statements?${q}`,key,log);if(x.error)break;rows.push(...rowsOf(x.json));cursor=nextOf(x.json);if(!cursor)break;
    }
    const res={...g,more:!!cursor,...governorTop3(rows)};log.governors.push(res);
    console.log(`${String(g.state).padEnd(3)}${String(g.name).padEnd(28)} ${String(res.n).padStart(3)} with an issue of ${res.read}: ${res.enough?res.top.map(([c,k])=>`${c} ${k}`).join(', '):'not enough yet'}`);
  }
  fs.writeFileSync(path.join(ROOT,TOP3_OUT),JSON.stringify(log,null,1)+'\n');
  const n=log.governors.filter(g=>g.enough).length;
  console.log(`\n${n} of ${log.governors.length} governors have a Top 3. Wrote ${TOP3_OUT}`);
}

// Everyone whose Top 3 card says not enough yet, with what the site knows about them.
export function waitingPeople(){
  const R=f=>{try{return JSON.parse(fs.readFileSync(path.join(ROOT,f),'utf8'));}catch{return null;}};
  const info=new Map(),put=(x,kind)=>{if(x?.id&&!info.has(x.id))info.set(x.id,{id:x.id,name:x.name,short:x.short,state:x.state,bioguide:x.bioguide||null,kind});};
  for(const x of R('data/config.json')?.people||[])put(x,'profile');
  for(const x of R('public/senate.json')?.senators||[])put(x,'senator');
  for(const x of R('public/house.json')?.members||[])put(x,'house');
  for(const x of R('public/members-elect.json')?.members||[])put(x,'member-elect');
  const top=R('public/top-issues.json')?.people||{};
  // Ids left in top-issues.json for people no longer on the site (data/removed.json) are skipped.
  return Object.entries(top).filter(([id,v])=>!v.enough&&info.has(id)).map(([id,v])=>({...info.get(id),siteN:v.n}));
}
async function federal(key){
  const log={about:'For everyone whose Top 3 Issues card says not enough yet: what America\'s Political Pulse would add (read only; counts, no text). Written by npm run pulse:governors -- --federal.',
    checked:new Date().toISOString().slice(0,10),since:TOP_SINCE,min:MIN_STATEMENTS,limits:{},officials:{federal:0,fields:[]},people:[]};
  const u=await get('/usage',key,log);
  if(u.status===401||u.status===403){console.log(`The key was refused (HTTP ${u.status}). Nothing was written.`);process.exit(1);}
  const byBio=new Map();let cursor=null;
  for(let page=0;page<10;page++){
    const r=await get(`/officials?level=federal&limit=100${cursor?`&cursor=${encodeURIComponent(cursor)}`:''}`,key,log);if(r.error)break;
    const rows=rowsOf(r.json);if(!log.officials.fields.length&&rows[0])log.officials.fields=Object.keys(rows[0]);
    for(const o of rows.map(officialOf))if(o.bioguide)byBio.set(o.bioguide,o);
    log.officials.federal+=rows.length;cursor=nextOf(r.json);if(!cursor)break;
  }
  const onlyIx=process.argv.indexOf('--only'),only=onlyIx>0?new Set(String(process.argv[onlyIx+1]||'').split(',')):null;
  const people=waitingPeople().filter(p=>!only||only.has(p.id));
  console.log(`${people.length} people say not enough yet; Pulse lists ${log.officials.federal} federal officials (${byBio.size} with a bioguide ID).`);
  for(const p of people){
    const row={id:p.id,name:p.name,kind:p.kind,siteN:p.siteN,match:null};
    let o=p.bioguide?byBio.get(p.bioguide):null;
    if(o)row.match='bioguide';
    else if(p.name&&p.state){
      const last=namesOf(p).last;const r=await get(`/officials?${new URLSearchParams({q:last,state:p.state,limit:'25'})}`,key,log);
      const hits=rowsOf(r.json).map(officialOf).filter(x=>sameName(p,x));
      const fedHits=hits.filter(x=>/federal/i.test(String(x.level||'')));
      if(hits.length===1){o=hits[0];row.match='name';}else if(fedHits.length===1&&p.kind!=='member-elect'){o=fedHits[0];row.match='name (federal)';}else if(hits.length>1){row.match='ambiguous';row.candidates=hits.map(h=>`${h.name} (${h.level||h.chamber||'?'})`);}
    }
    if(!o){row.match??='none';log.people.push(row);console.log(`${p.id.padEnd(18)} not in Pulse (${row.match})`);continue;}
    row.pulse={id:o.id,name:o.name,level:o.level||o.chamber};
    const rows=[];cursor=null;
    for(let page=0;page<5;page++){
      const q=new URLSearchParams({person:String(o.id),date_from:TOP_SINCE,limit:'100'});if(cursor)q.set('cursor',cursor);
      const r=await get(`/statements?${q}`,key,log);if(r.error){row.error=`${r.status} ${r.error}`.slice(0,200);break;}
      rows.push(...rowsOf(r.json));cursor=nextOf(r.json);if(!cursor)break;
    }
    // Rows that name another person are a sign the person filter didn't work: counted, and left out.
    const personOf=r=>{const n=pick(r,'person','bioguide_id','name','person_name','speaker');return n&&typeof n==='object'?(n.id??n.bioguide_id??n.name??JSON.stringify(n)):n;};
    const other=rows.filter(r=>{const n=personOf(r);if(n==null)return false;if(String(n)===String(o.id))return false;
      const clean=String(n).replace(/^(?:rep|representative|sen|senator|del|delegate|gov|governor|hon)\.?\s+/i,'').replace(/\s*\([^)]*\)\s*$/,'');
      return !(/[A-Za-z]\s+[A-Za-z]/.test(clean)&&sameName({...p,state:null},{name:clean}));});
    row.personValues=[...new Set(rows.map(r=>String(personOf(r))))].length;row.personSample=[...new Set(rows.slice(0,50).map(r=>String(personOf(r))))].slice(0,3);
    const today=new Date().toISOString().slice(0,10),future=rows.filter(r=>(dateOf(r)||'')>today);
    const mine=rows.filter(r=>!other.includes(r)&&!future.includes(r));
    // Pulse's floor speeches are left out: the site reads every member's floor speeches from the Congressional Record
    // itself, under other links, so the same speech could count twice.
    const fresh=newStatements(mine.filter(r=>!/floor/.test(String(pick(r,'source')||''))),statementsOf(p.id)),withIssue=fresh.filter(x=>x.text&&mainIssues(x.text).length);
    const bySource={};for(const x of withIssue)bySource[x.source]=(bySource[x.source]||0)+1;
    Object.assign(row,{pulseRows:rows.length,more:!!cursor,otherNames:other.length,futureDated:future.length,alreadyRead:mine.length-fresh.length,newWithText:fresh.filter(x=>x.text.trim().length>=40).length,
      newWithIssue:withIssue.length,truncated:mine.filter(r=>r.truncated).length,bySource,newN:p.siteN+withIssue.length,reaches:p.siteN+withIssue.length>=MIN_STATEMENTS});
    log.people.push(row);
    console.log(`${p.id.padEnd(18)} ${String(p.siteN).padStart(3)} now + ${String(withIssue.length).padStart(3)} from Pulse = ${String(row.newN).padStart(3)} ${row.reaches?'reaches 15':''}${other.length?` (${other.length} rows named someone else, left out)`:''}`);
  }
  const P=log.people,c=f=>P.filter(f).length;
  log.summary={waiting:P.length,matchedByBioguide:c(x=>x.match==='bioguide'),matchedByName:c(x=>x.match==='name'),ambiguous:c(x=>x.match==='ambiguous'),notInPulse:c(x=>x.match==='none'),
    withNewStatements:c(x=>x.newWithIssue>0),wouldReach15:c(x=>x.reaches),otherNameRows:P.reduce((t,x)=>t+(x.otherNames||0),0)};
  fs.writeFileSync(path.join(ROOT,FED_OUT),JSON.stringify(log,null,1)+'\n');
  console.log(`\n${log.summary.wouldReach15} of ${P.length} would reach 15 with Pulse added. Matched: ${log.summary.matchedByBioguide} by bioguide, ${log.summary.matchedByName} by name; ${log.summary.ambiguous} ambiguous, ${log.summary.notInPulse} not found.`);
  console.log(`Rate limits: ${JSON.stringify(log.limits)}`);
  console.log(`Wrote ${FED_OUT}`);
}

async function main(){
  const key=String(process.env.PULSE_KEY||'').trim().replace(/^['"]|['"]$/g,'');
  if(!key){console.log('No PULSE_KEY. Add it to .dev.vars (PULSE_KEY=...) and run again.');process.exit(1);}
  if(process.argv.includes('--federal'))return federal(key);
  if(process.argv.includes('--top3'))return top3(key);
  const only=(()=>{const i=process.argv.indexOf('--state');return i>0?String(process.argv[i+1]||'').toUpperCase():null;})();
  const log={about:'What America\'s Political Pulse holds for each governor (read only; not used by any score). Written by npm run pulse:governors.',
    checked:new Date().toISOString().slice(0,10),since:SINCE,limits:{},usage:null,officials:{status:null,count:0,fields:[],error:null},governors:[]};
  const u=await get('/usage',key,log);log.usage=u.json??{status:u.status,error:u.error};
  if(u.status===401||u.status===403){console.log(`The key was refused (HTTP ${u.status}${u.status===401?': missing, mistyped or replaced by a newer key':': account suspended'}). It ${key.startsWith('pulse_')?'starts':'does not start'} with pulse_ and is ${key.length} characters. Nothing was written.`);process.exit(1);}
  // Every governor Pulse lists (pages of 100).
  let govs=[],cursor=null;
  for(let page=0;page<3;page++){
    const r=await get(`/officials?level=governor&limit=100${cursor?`&cursor=${encodeURIComponent(cursor)}`:''}`,key,log);
    log.officials.status=r.status;if(r.error){log.officials.error=r.error;break;}
    const rows=rowsOf(r.json);if(!log.officials.fields.length&&rows[0])log.officials.fields=Object.keys(rows[0]);
    govs.push(...rows.map(officialOf));cursor=nextOf(r.json);if(!cursor)break;
  }
  log.officials.count=govs.length;
  if(only)govs=govs.filter(g=>g.state===only);
  console.log(`Pulse lists ${log.officials.count} governors${only?` (checking ${govs.length} in ${only})`:''}.`);
  for(const g of govs){
    const row={...g,sources:{}};
    for(const s of SOURCES){
      const q=new URLSearchParams({level:'governor',source:s,date_from:SINCE,limit:'100'});
      if(g.state)q.set('state',g.state);
      const r=await get(`/statements?${q}`,key,log);
      row.sources[s]=r.error?{status:r.status,error:r.error}:{...summarize(rowsOf(r.json),r.json),fields:rowsOf(r.json)[0]?Object.keys(rowsOf(r.json)[0]):[]};
    }
    log.governors.push(row);
    const f=x=>x.error?`error ${x.status}`:`${x.n}${x.more?'+':''} (${x.withText} with text, ${x.oldest||'-'} to ${x.newest||'-'})`;
    console.log(`${String(g.state).padEnd(3)}${String(g.name).padEnd(28)} statements ${f(row.sources.statements_governors)} · X posts ${f(row.sources.tweets_governors)}`);
  }
  const has=s=>log.governors.filter(g=>g.sources[s]?.n>0).length,full=log.governors.filter(g=>(g.sources.statements_governors?.withText||0)>=15).length;
  log.summary={governors:log.governors.length,withStatements:has('statements_governors'),withPosts:has('tweets_governors'),withAtLeast15Texts:full};
  fs.writeFileSync(path.join(ROOT,OUT),JSON.stringify(log,null,1)+'\n');
  console.log(`\n${log.summary.withStatements} of ${log.summary.governors} have statements since ${SINCE}; ${full} have at least 15 with text (the Top 3 minimum); ${log.summary.withPosts} have X posts.`);
  console.log(`Rate limits: ${JSON.stringify(log.limits)}`);
  console.log(`Wrote ${OUT}`);
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)main().catch(e=>{console.error(e.message);process.exit(1);});
