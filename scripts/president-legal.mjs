// A president's court cases and yearly OGE financial report, looked for every day (since Dec. 10, 2026; npm run
// legal:president, through scripts/autopilot.mjs). CourtListener adds dockets daily; this takes at most 5 of its requests.
//
// Court cases: CourtListener's federal dockets (needs COURTLISTENER_API_TOKEN in .dev.vars; about 125 requests a day)
//   filed since the last run with the president's surname in the case name. A president is named in hundreds of suits
//   in their official capacity, and relatives and companies share the name, so nothing here is decided on its own: each
//   docket is saved as a lead in data/president-legal-leads.json, marked "named" when the case name has their full
//   name (for example "Donald J. Trump") and "other" when it doesn't (Eric Trump, the Trump Organization). Legal Trouble
//   only counts a case once a reviewer adds it to the profile's legal record (Scores/05), as before.
// OGE Form 278e: the president files one each May (due May 15). Every day in May and June, and monthly otherwise, the job looks on the Office of Government
//   Ethics' public search for report links with their name and saves new ones in data/oge-reports.json, for the
//   Outside Income & Conflicts and Gifts & Travel parts. Those parts aren't scored for a president yet (waiting for the
//   owner's sign-off), so this only saves the links. When OGE's page can't be read, the job says so and keeps going.
//
//   npm run legal:president             look for both and save what's new
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {TERMS} from './exec-actions.mjs';

const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
export const LEADS='data/president-legal-leads.json',OGE='data/oge-reports.json';
const readIf=f=>{try{return JSON.parse(fs.readFileSync(path.join(ROOT,f),'utf8'));}catch{return null;}};
const writeJSON=(f,v)=>{fs.mkdirSync(path.dirname(path.join(ROOT,f)),{recursive:true});fs.writeFileSync(path.join(ROOT,f),JSON.stringify(v,null,1)+'\n');};
const fold=s=>String(s||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();

// Is this case name about the person themself? Their full name ("Donald J. Trump", "Donald Trump", "Donald John Trump"),
// without a suffix they don't carry ("Donald Trump Jr." is someone else).
export function namesPresident(caseName,name){
  const c=` ${fold(caseName)} `,parts=fold(name).split(' '),first=parts[0],last=parts.at(-1);
  if(!new RegExp(` ${first} (\\w+ )?${last} `).test(c))return false;
  return !new RegExp(` ${first} (\\w+ )?${last} (jr|sr|ii|iii)\\b`).test(c);
}
export const leadRows=(results,name)=>(results||[]).map(r=>({docket:r.docketNumber||null,caseName:r.caseName||'',court:r.court||r.court_id||null,filed:r.dateFiled||null,
  nature:r.suitNature||r.cause||null,url:r.docket_absolute_url?`https://www.courtlistener.com${r.docket_absolute_url}`:null,named:namesPresident(r.caseName,name)?'named':'other'})).filter(r=>r.url);
// Report links on OGE's search results page: [{url, title}] for PDFs whose link text has the surname.
export function ogeLinks(html,surname){
  const out=[];
  for(const m of String(html||'').matchAll(/<a[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi)){
    const t=m[2].replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').trim(),u=m[1];
    if(new RegExp(surname,'i').test(t)&&/\.pdf|\$FILE|OpenDocument/i.test(u))out.push({url:u.startsWith('http')?u:new URL(u,'https://extapps2.oge.gov').href,title:t});
  }
  return out;
}

export async function run({fetchImpl=fetch,env=process.env,log=console.log,today=new Date().toISOString().slice(0,10)}={}){
  const problems=[];
  const leads=readIf(LEADS)||{about:'Court dockets naming a president, from CourtListener, for review. Nothing here counts until a reviewer adds a case to the legal record (scripts/president-legal.mjs).',people:{}};
  const oge=readIf(OGE)||{about:'Links to a president\'s OGE Form 278e reports, found on the Office of Government Ethics\' search. Saved only (scripts/president-legal.mjs).',people:{}};
  for(const [id,p] of Object.entries(TERMS)){
    const surname=p.name.split(' ').at(-1),mine=leads.people[id]||={checked:null,leads:[]};
    if(!env.COURTLISTENER_API_TOKEN)problems.push('CourtListener: no COURTLISTENER_API_TOKEN in .dev.vars');
    else{
      const since=mine.checked||p.terms.at(-1)[0];
      const u=new URL('https://www.courtlistener.com/api/rest/v4/search/');
      u.searchParams.set('type','r');u.searchParams.set('case_name',surname);u.searchParams.set('filed_after',since);u.searchParams.set('order_by','dateFiled desc');
      let next=u.href,pages=0,found=[];
      while(next&&pages<5){
        const r=await fetchImpl(next,{headers:{Authorization:`Token ${env.COURTLISTENER_API_TOKEN}`}});
        if(!r.ok){problems.push(`CourtListener answered ${r.status}`);break;}
        const d=await r.json();found.push(...leadRows(d.results,p.name));next=d.next||null;pages++;
      }
      const have=new Set(mine.leads.map(l=>l.url)),fresh=found.filter(l=>!have.has(l.url));
      mine.leads=[...fresh,...mine.leads];if(!problems.some(x=>x.startsWith('CourtListener answered')))mine.checked=today;
      log(`${p.name}: ${fresh.length} new dockets (${fresh.filter(l=>l.named==='named').length} with the full name), ${mine.leads.length} leads saved for review`);
    }
    const o=oge.people[id]||={checked:null,reports:[]};
    // The 278e is filed once a year, due May 15: looked for every day in May and June, and once a month otherwise.
    const m=Number(today.slice(5,7)),ogeDue=m===5||m===6||!o.checked||Date.parse(today)-Date.parse(o.checked)>=30*864e5;
    if(ogeDue)try{
      const r=await fetchImpl(`https://extapps2.oge.gov/web/OGE.nsf/Officials%20Individual%20Disclosures%20Search%20Collection?SearchView&Query=${encodeURIComponent(surname)}`);
      if(!r.ok)throw new Error(`OGE answered ${r.status}`);
      const links=ogeLinks(await r.text(),surname),have=new Set(o.reports.map(x=>x.url)),fresh=links.filter(l=>!have.has(l.url)).map(l=>({...l,found:today}));
      o.reports=[...fresh,...o.reports];o.checked=today;
      log(`${p.name}: ${fresh.length} new OGE report links (${o.reports.length} saved)${links.length?'':'; none found on the page, so its layout may have changed'}`);
      if(!links.length)problems.push('OGE: no report links found on its search page; download the 278e from https://www.oge.gov by hand and tell Claude in a session');
    }catch(e){problems.push(`OGE: ${e.message}`);}
  }
  writeJSON(LEADS,leads);writeJSON(OGE,oge);
  if(problems.length)throw new Error(problems.join(' · '));
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)await run();
