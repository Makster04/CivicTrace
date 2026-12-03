// The Ethics Record's legal record, checked automatically (since Dec. 3, 2026, the owner's call): for everyone graded
// without a reviewed one (each senator, House member and member-elect without a full profile), the official records
// are searched for their name, and when none of them names them the legal record counts as reviewed, with no case
// ("Reviewed automatically, no case found"). Anything found waits for a person, listed in data/legal-review-queue.json.
// The records searched, all free and public:
//   House Ethics Committee   its statements and reports (ethics.house.gov), every page, each one's text
//   Office of Congressional  its referrals and reports to the House Ethics Committee, every Congress since the 111th
//     Conduct                (conduct.house.gov, the Office of Congressional Ethics until 2025)
//   Senate Ethics Committee  its letters to members and press releases (ethics.senate.gov)
//   FEC enforcement          cases naming them or their campaign as a respondent: Matters Under Review, alternative
//                            dispute resolutions and administrative fines (the FEC's legal search; needs FEC_API_KEY)
// A name counts as found when the record names someone with their last name and either their first name (or a form of
// it: Nick for Nicholas, Bill for William) or no first name at all; a different first name is someone else. A search
// that can't finish (a site down, an FEC search with more cases than it returns) finds nothing for no one: those people
// wait for the next run. Court records and news coverage aren't searched (a person's review covers them), and the note
// on each profile says so.
// Writes public/legal-checks.json (who was checked and nothing found) and data/legal-review-queue.json (what was found).
//   npm run legal:check                     everyone (about 40 minutes: the FEC allows 1,000 searches an hour)
//   npm run legal:check -- --only a,b       only these people
//   npm run legal:check -- --dry-run        print, write nothing
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {fileURLToPath,pathToFileURL} from 'node:url';

const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const read=f=>JSON.parse(fs.readFileSync(path.join(ROOT,f),'utf8')),readIf=f=>{try{return read(f);}catch{return null;}};
export const OUT='public/legal-checks.json',QUEUE='data/legal-review-queue.json',CACHE='.local/legal';
const UA='public-ledger-research';
export const SOURCES=[
  {key:'house-ethics',t:'House Ethics Committee statements and reports',u:'https://ethics.house.gov/press-releases/'},
  {key:'conduct',t:'Office of Congressional Conduct (formerly Congressional Ethics) referrals and reports',u:'https://conduct.house.gov/reports/investigations'},
  {key:'senate-ethics',t:'Senate Ethics Committee letters and press releases',u:'https://www.ethics.senate.gov/'},
  {key:'fec',t:'FEC enforcement cases (Matters Under Review, alternative dispute resolutions, administrative fines)',u:'https://www.fec.gov/data/legal/search/enforcement/'},
];
export const SEARCHED='the House Ethics Committee\'s statements and reports, the Office of Congressional Conduct\'s referrals, the Senate Ethics Committee\'s letters and press releases, and the FEC\'s enforcement cases';

// ---------- Names ----------
const SUFFIX=/^(?:jr|sr|ii|iii|iv|v)\.?$/i;
// Common short forms whose first letter differs from the name's (the rest match by prefix: Nick, Mike, Greg …).
const NICK={bill:['william'],billy:['william'],will:['william'],bob:['robert'],bobby:['robert'],rob:['robert'],dick:['richard'],rick:['richard'],
  chuck:['charles'],chip:['charles'],ted:['edward','theodore'],ned:['edward'],tony:['anthony'],hank:['henry'],jack:['john'],peggy:['margaret'],
  maggie:['margaret'],betsy:['elizabeth'],liz:['elizabeth'],beth:['elizabeth'],sandy:['sandra','alexander'],sasha:['alexandra'],buddy:['earl'],
  chris:['christopher','christine'],kate:['katherine','kathryn'],katie:['katherine','kathryn'],jim:['james'],jimmy:['james'],
  andy:['andrew'],tom:['thomas'],tim:['timothy'],dan:['daniel'],dave:['david'],don:['donald'],ron:['ronald'],ronny:['ronald'],steve:['steven','stephen'],
  pat:['patrick','patricia'],joe:['joseph'],larry:['lawrence'],harry:['harold','henry'],hal:['harold','henry'],jerry:['gerald','jerome'],
  lou:['louis'],mike:['michael'],matt:['matthew'],nick:['nicholas'],greg:['gregory'],ben:['benjamin'],sam:['samuel'],vicky:['victoria'],
  debbie:['deborah'],deb:['deborah'],sue:['susan'],jen:['jennifer'],jenny:['jennifer'],becca:['rebecca'],abby:['abigail'],ali:['alison','alexandra']};
const norm=s=>String(s||'').normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[’]/g,"'").trim();
const lc=s=>norm(s).toLowerCase();
// A person's names: last (as the site writes it, e.g. "Van Orden", "Cherfilus-McCormick") and the given names (every
// other part of their full name, initials included).
export function namesOf(p){
  const last=norm(p.short||String(p.name||'').split(/\s+/).filter(t=>!SUFFIX.test(t)).pop()||'');
  const lastWords=new Set(lc(last).split(/[\s-]+/));
  const given=norm(p.name).replace(/["“”(][^"“”)]*["“”)]/g,' ').split(/[\s,]+/).map(t=>t.replace(/\.$/,'')).filter(t=>t&&!SUFFIX.test(t)&&!lastWords.has(lc(t)));
  const nick=(String(p.name||'').match(/["“(]([^"”)]+)["”)]/)||[])[1];
  return {last,given:[...given,...(nick?[norm(nick)]:[])].map(lc)};
}
// Whether a word in front of their last name is one of their given names, or a form of one.
export function givenMatch(word,given){
  const w=lc(word).replace(/\.$/,'');if(!w)return false;
  return given.some(g=>{
    if(g===w)return true;
    // an initial in the record matches a name's first letter; their own middle initial matches only an initial
    if(w.length===1)return w===g[0];
    if(g.length===1)return false;
    if(w.length>=3&&g.length>=3&&(g.startsWith(w)||w.startsWith(g)))return true;
    return (NICK[w]||[]).includes(g)||(NICK[g]||[]).includes(w);
  });
}
const esc=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
// Words around a name that aren't a first name (committee names: "Friends of Jason Smith", "Smith for Congress").
const NOT_GIVEN=/^(?:of|for|the|and|friends|committee|congress|senate|campaign|victory|fund|pac|inc|llc|people|citizens|elect|re-elect|reelect|team|representative|rep|congressman|congresswoman|senator|sen|delegate|commissioner|resident|regarding|matter|honorable|hon|mr|mrs|ms|dr|former|statement|treasurer|in|his|her|official|capacity|as)$/i;
// Whether a text names this person. Their last name, as written (capitalized: "Capitol Hill" and "the Department of
// Justice" name no one), counts when the word in front is one of their first names (or a form of one, or its initial),
// or, with no first name in front, when a title is ("Representative Collins", "Mr. Collins") or the text is a short
// name of its own (loose: an FEC respondent, "Collins for Senate"). "Smith, Jason" counts by the names after the comma.
// A different first name is someone else, and so is a committee's chair or ranking member signing ("Chairman Guest").
const SIGNER=/^(?:chairman|chairwoman|chair|vice|ranking|member)$/i;
const TITLE=/^(?:rep|representative|congressman|congresswoman|senator|sen|delegate|commissioner|mr|mrs|ms|dr|hon|honorable)\.?$/i;
const caps=t=>{const L=t.replace(/[^A-Za-z]/g,'');return L.length>3&&L.replace(/[^A-Z]/g,'').length/L.length>0.6;};
const titleCase=t=>t.toLowerCase().replace(/\b([a-z])/g,c=>c.toUpperCase());
export function names(text,p,ns=namesOf(p),{loose=false}={}){
  let t=norm(text);if(!ns.last)return false;if(caps(t))t=titleCase(t);
  const re=new RegExp(`(^|[^A-Za-z'-])${esc(ns.last).replace(/[\s-]+/g,'[\\s-]+')}(?![A-Za-z'])`,'g');
  const word=w=>(w||'').replace(/[,.;:]$/,'');
  let m;while((m=re.exec(t))){
    const before=t.slice(0,m.index+m[1].length).trim().split(/\s+/).filter(Boolean),prev=word(before.pop()),prev2=word(before.pop()),prev3=word(before.pop());
    if([prev,prev2,prev3].some(w=>SIGNER.test(w))&&!TITLE.test(prev2)&&!TITLE.test(prev))continue;
    const comma=/^,\s*((?:[A-Z][A-Za-z.'-]*\s*){1,3})/.exec(t.slice(m.index+m[0].length));
    if(comma){const ws=comma[1].trim().split(/\s+/).filter(w=>!NOT_GIVEN.test(w.replace(/\.$/,'')));if(ws.length){if(ws.some(w=>givenMatch(w,ns.given)))return true;continue;}}
    const isName=w=>/^[A-Z][A-Za-z.'-]*$/.test(w)&&!NOT_GIVEN.test(w.replace(/\.$/,''))&&!TITLE.test(w);
    // "Rep. Mike Collins", "Jason Smith for Congress", "Nicholas J. Begich": the word (or two) in front
    if(isName(prev)){if([prev,prev2].filter(isName).some(w=>givenMatch(w,ns.given)))return true;continue;}
    if(loose||TITLE.test(prev))return true;
  }
  return false;
}

// ---------- Fetching ----------
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function get(url,{json=false,tries=3,wait=800}={}){
  for(let i=0;i<tries;i++){
    try{const r=await fetch(url,{headers:{'User-Agent':UA,'Accept':json?'application/json':'text/html'},redirect:'follow'});
      if(r.status===404)return null;
      if(r.status===429){await sleep(60000);continue;}
      if(!r.ok)throw new Error(`HTTP ${r.status}`);
      const body=json?await r.json():await r.text();await sleep(wait);return body;}
    catch(e){if(i===tries-1)throw new Error(`${url}: ${e.message}`);await sleep(3000*(i+1));}
  }
  throw new Error(`${url}: rate limited`);
}
const cacheFile=k=>path.join(ROOT,CACHE,k);
function cached(k){try{return JSON.parse(fs.readFileSync(cacheFile(k),'utf8'));}catch{return null;}}
function keep(k,v){fs.mkdirSync(path.dirname(cacheFile(k)),{recursive:true});fs.writeFileSync(cacheFile(k),JSON.stringify(v));return v;}
const hash=s=>crypto.createHash('sha1').update(s).digest('hex').slice(0,16);
const text=html=>String(html||'').replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi,' ').replace(/<[^>]+>/g,' ').replace(/&#8211;|&ndash;/g,'–').replace(/&#8217;|&rsquo;/g,'’').replace(/&amp;/g,'&').replace(/&nbsp;|&#160;/g,' ').replace(/&#\d+;|&\w+;/g,' ').replace(/\s+/g,' ').trim();

// The House Ethics Committee: each listing page's items ({title, url, date}).
export function houseEthicsList(html,base='https://ethics.house.gov'){
  const out=[],re=/<h2 class="grid-section__list-title">\s*<a href="([^"]+)"[^>]*>([\s\S]*?)<\/a>\s*<\/h2>\s*(?:<div[^>]*>\s*<time datetime="([^"]*)")?/g;let m;
  const iso=d=>{const t=Date.parse(`${d} 12:00 UTC`);return d&&Number.isFinite(t)?new Date(t).toISOString().slice(0,10):d||null;};
  while((m=re.exec(html)))out.push({title:text(m[2]),url:new URL(m[1],base).href,date:iso(m[3])});
  return out;
}
async function houseEthics(){
  const items=[];
  for(const list of ['https://ethics.house.gov/press-releases/','https://ethics.house.gov/category/committee-reports/']){
    for(let n=1;n<400;n++){
      const html=await get(n===1?list:`${list}page/${n}/`);if(!html)break;
      const page=houseEthicsList(html);if(!page.length)break;
      items.push(...page);
    }
  }
  // each item's own text, once (kept in .local/legal/pages)
  for(const it of items){const k=`pages/${hash(it.url)}.json`;let c=cached(k);if(!c){const h=await get(it.url);c=keep(k,{text:text(h).slice(0,20000)});}it.text=c.text;}
  return items;
}
// The Office of Congressional Conduct: the referrals and reports linked from each Congress's page.
export function conductList(html,base='https://conduct.house.gov'){
  const out=[],re=/<a href="(\/reports\/investigations\/[^"]+)"[^>]*>([\s\S]*?)<\/a>/g;let m;
  while((m=re.exec(html))){const t=text(m[2]);if(t)out.push({title:t,url:new URL(m[1],base).href,date:null});}
  return out;
}
async function conduct(){
  const pages=['https://conduct.house.gov/reports/investigations',...Array.from({length:8},(_,i)=>`https://conduct.house.gov/reports/${111+i}th-congress-investigations`)];
  const items=[];for(const u of pages){const h=await get(u);if(h)items.push(...conductList(h));}
  // the link's own words name them too ("occ-referral-regarding-rep-lance-gooden"), written as a name would be
  const slug=u=>u.split('/').pop().split('-').filter(w=>!/^\d+$/.test(w)).map(w=>w[0].toUpperCase()+w.slice(1)).join(' ');
  const seen=new Set();return items.filter(x=>!seen.has(x.url)&&seen.add(x.url)).map(x=>({...x,text:slug(x.url)}));
}
// The Senate Ethics Committee: every post (letters to members, press releases), with its text.
async function senateEthics(){
  const items=[];
  for(let n=1;n<50;n++){
    const page=await get(`https://www.ethics.senate.gov/wp-json/wp/v2/posts?per_page=100&page=${n}&_fields=date,link,title,content`,{json:true}).catch(e=>{if(n>1&&/HTTP 400/.test(e.message))return null;throw e;});
    if(!Array.isArray(page)||!page.length)break;
    items.push(...page.map(p=>({title:text(p.title?.rendered),url:p.link,date:String(p.date||'').slice(0,10)||null,text:text(p.content?.rendered).slice(0,20000)})));
    if(page.length<100)break;
  }
  return items;
}
// FEC enforcement: the cases with a respondent of their last name (one search each), and whether every case came back.
export function fecCases(res){
  const out=[];let complete=true;
  for(const [kind,label,path] of [['murs','Matter Under Review','matter-under-review'],['adrs','Alternative dispute resolution','alternative-dispute-resolution'],['admin_fines','Administrative fine','administrative-fine']]){
    const hits=res?.[kind]||[];if((res?.[`total_${kind}`]||0)>hits.length)complete=false;
    for(const h of hits)out.push({kind:label,no:h.no||h.case_serial,title:`${label} ${h.no||h.case_serial}: ${h.name||''}`.trim(),url:h.url?`https://www.fec.gov${h.url}`:`https://www.fec.gov/data/legal/${path}/${h.no}/`,
      date:String(h.close_date||h.open_date||h.final_determination_date||'').slice(0,10)||null,respondents:[...(h.respondents||[]),...(h.non_monetary_terms_respondents||[]),h.name].filter(Boolean)});
  }
  return {cases:out,complete:!!res&&complete};
}
// One search for their last name (shared by everyone with it), each kind of case paged to 600 hits.
async function fec(p,ns,key){
  const k=`fec/${hash(lc(ns.last))}.json`,c=cached(k);
  if(c&&Date.now()-c.at<25*864e5)return c.res;
  const url=from=>`https://api.open.fec.gov/v1/legal/search/?api_key=${encodeURIComponent(key)}&case_respondents=${encodeURIComponent(ns.last)}&hits_returned=200&from_hit=${from}`;
  const res=await get(url(0),{json:true,wait:3700,tries:6});
  for(let from=200;from<600;from+=200){
    if(!['murs','adrs','admin_fines'].some(t=>(res[`total_${t}`]||0)>from))break;
    const more=await get(url(from),{json:true,wait:3700,tries:6});
    for(const t of ['murs','adrs','admin_fines'])res[t]=[...(res[t]||[]),...(more?.[t]||[])];
  }
  keep(k,{at:Date.now(),res});return res;
}

// What names a person, from every source read: [{source, title, url, date}].
export function found(p,{items={},fecRes=null}={}){
  const ns=namesOf(p),out=[];
  for(const [source,list] of Object.entries(items))for(const it of list||[])if(names(`${it.title} ${it.text||''}`,p,ns))out.push({source,title:it.title,url:it.url,date:it.date||null});
  if(fecRes)for(const c of fecCases(fecRes).cases)if(c.respondents.some(r=>names(r,p,ns,{loose:true})))out.push({source:'fec',title:c.title,url:c.url,date:c.date});
  return out;
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const args=process.argv.slice(2),dry=args.includes('--dry-run'),only=(args[args.indexOf('--only')+1]||'').split(',').filter(Boolean),onlyOn=args.includes('--only');
  const key=process.env.FEC_API_KEY||'';
  if(!key&&!dry){console.log('The FEC search needs FEC_API_KEY (in .dev.vars, as for the other FEC jobs). Nothing written.');process.exit(1);}
  const research=read('public/research.json'),reviewed=new Set([...(research.members||[]),...(research.cands||[]),...(research.featured||[])].filter(p=>p.ethicsSearched).map(p=>p.id));
  const people=[...read('public/senate.json').senators.map(x=>({...x,chamber:'S'})),...read('public/house.json').members.map(x=>({...x,chamber:'H'})),...(readIf('public/members-elect.json')?.members||[])]
    .filter((p,i,a)=>!reviewed.has(p.id)&&a.findIndex(q=>q.id===p.id)===i&&(!onlyOn||only.includes(p.id)));
  const today=new Date().toISOString().slice(0,10);
  console.log(`Reading the House Ethics Committee, the Office of Congressional Conduct and the Senate Ethics Committee…`);
  const items={},failed=[];
  for(const [k,fn] of [['house-ethics',houseEthics],['conduct',conduct],['senate-ethics',senateEthics]]){
    try{items[k]=await fn();console.log(`  ${k}: ${items[k].length} records`);}catch(e){failed.push(k);console.log(`  ${k}: couldn't be read (${e.message}); no one is marked as checked this run`);}
  }
  const prev=readIf(OUT)||{people:{}},queue=readIf(QUEUE)||{people:{}};
  const out={...prev.people},q={...queue.people};let none=0,waits=0,fecFail=0;
  for(const [i,p] of people.entries()){
    const ns=namesOf(p);let fecRes=null,fecOk=false;
    if(key){try{fecRes=await fec(p,ns,key);fecOk=fecCases(fecRes).complete;}catch(e){fecFail++;}}
    const hits=found(p,{items,fecRes});
    if(hits.length){delete out[p.id];q[p.id]={name:p.name,checked:today,found:hits};waits++;}
    else if(!failed.length&&fecOk){out[p.id]=today;delete q[p.id];none++;}
    if(dry&&hits.length)console.log(`  ${p.id}: ${hits.map(h=>`${h.source}: ${h.title.slice(0,90)}`).join(' | ')}`);
    if((i+1)%50===0)console.log(`  ${i+1} of ${people.length}…`);
  }
  console.log(`${people.length} people: ${none} reviewed automatically with no case found, ${waits} with a record naming them (waiting for a person)${fecFail?`, ${fecFail} whose FEC search failed (next run)`:''}.`);
  if(dry){console.log('Dry run: nothing written.');process.exit(0);}
  fs.writeFileSync(path.join(ROOT,OUT),JSON.stringify({about:`Senators, House members and members-elect whose legal record was checked automatically and found no case, with the day (scripts/legal-check.mjs, since Dec. 3, 2026). Searched: ${SEARCHED}. Court records and news coverage aren't searched.`,
    built:today,searched:SEARCHED,sources:SOURCES.map(({t,u})=>({t,u})),people:Object.fromEntries(Object.entries(out).sort())},null,1)+'\n');
  fs.writeFileSync(path.join(ROOT,QUEUE),JSON.stringify({about:'Records that name someone whose legal record is checked automatically (scripts/legal-check.mjs): each waits for a person to review it, as for a full profile. A name match can be someone else with the same name.',
    built:today,people:Object.fromEntries(Object.entries(q).sort())},null,1)+'\n');
  console.log(`Wrote ${OUT} and ${QUEUE}.`);
}
