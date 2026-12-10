// The White House's formal positions on bills: Statements of Administration Policy (since Dec. 10, 2026; npm run
// exec:statements, weekly through scripts/autopilot.mjs). No key.
//
// Read from the American Presidency Project's collection (UC Santa Barbara), which keeps each statement as plain text
// with its date: https://www.presidency.ucsb.edu/documents/app-categories/presidential/statements-administration-policy
//
// Rule 1 (decides itself): the position comes from the statement's own words. "Recommend that he veto", "would veto" or
// "opposes" is oppose; "supports" (and no veto threat or "opposes") is support. A statement with both, or neither, is
// left for a reviewer (pos null).
//
// SAVED ONLY, NOT COUNTED: the owner wants these to count as the president's statements, but the exact weight is waiting
// for sign-off (proposal of Dec. 10, 2026). Until then they go in data/exec-statements.json and nothing reads them for a score.
//
//   npm run exec:statements            read the newest pages of the collection (3 the first time back to 2025, then 1)
//   npm run exec:statements -- --pages 40   read further back
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';

const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
export const OUT='data/exec-statements.json';
const BASE='https://www.presidency.ucsb.edu';
const LIST=`${BASE}/documents/app-categories/presidential/statements-administration-policy`;
// The president in office on a date, for the profile id (TERMS in scripts/exec-actions.mjs).
import {TERMS,inTerm} from './exec-actions.mjs';
const presidentOn=date=>Object.entries(TERMS).find(([,p])=>inTerm(date,p.terms))?.[0]||null;
const readIf=f=>{try{return JSON.parse(fs.readFileSync(path.join(ROOT,f),'utf8'));}catch{return null;}};
const text=html=>String(html||'').replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi,' ').replace(/<[^>]+>/g,' ').replace(/&nbsp;/g,' ').replace(/&amp;/g,'&').replace(/&#8217;|&rsquo;/g,'\'').replace(/&#8212;|&mdash;/g,'—').replace(/\s+/g,' ').trim();

// Bills named in a title or text: "H.R. 1", "S. 1582", "H.J. Res. 18", "S.J.Res. 28" -> "hr-1" (the congress is added from the date).
const TYPES=[[/H\.\s?J\.\s?Res\.?\s?(\d+)/gi,'hjres'],[/S\.\s?J\.\s?Res\.?\s?(\d+)/gi,'sjres'],[/H\.\s?Con\.\s?Res\.?\s?(\d+)/gi,'hconres'],[/S\.\s?Con\.\s?Res\.?\s?(\d+)/gi,'sconres'],[/H\.\s?Res\.?\s?(\d+)/gi,'hres'],[/S\.\s?Res\.?\s?(\d+)/gi,'sres'],[/H\.\s?R\.\s?(\d+)/gi,'hr'],[/\bS\.\s?(\d+)/g,'s']];
export function billsIn(s){
  let rest=String(s||'');const out=[];
  for(const [re,t] of TYPES){rest=rest.replace(re,(_,n)=>{out.push(`${t}-${Number(n)}`);return ' ';});}
  return [...new Set(out)];
}
export const congressOn=date=>{const y=Number(String(date).slice(0,4)),d=String(date).slice(5);const c=Math.floor((y-1789)/2)+1;return y%2===1&&d<'01-03'?c-1:c;};
// Rule 1: the position from the statement's words.
export function positionOf(body){
  const t=String(body||'').toLowerCase();
  const against=/recommend (that )?(he|the president) veto|would veto|strongly opposes|\bopposes\b/.test(t),forIt=/\b(strongly )?supports\b/.test(t);
  return against&&!forIt?'oppose':forIt&&!against?'support':null;
}
// The collection's list page: [{url, title, date}] from its rows.
export function listRows(html){
  const out=[];
  for(const m of String(html).matchAll(/<div class="views-row[\s\S]*?(?=<div class="views-row|<\/div>\s*<\/div>\s*<nav|$)/g)){
    const row=m[0],a=/<a href="(\/documents\/[^"]+)"[^>]*>([\s\S]*?)<\/a>/.exec(row),d=/content="(\d{4}-\d{2}-\d{2})/.exec(row)||/(\w+ \d{1,2}, \d{4})/.exec(text(row));
    if(!a)continue;
    const date=d?(/^\d{4}/.test(d[1])?d[1]:new Date(d[1]+' UTC').toISOString().slice(0,10)):null;
    out.push({url:BASE+a[1],title:text(a[2]),date});
  }
  return out;
}
// One statement page: its text, as plain words.
export const bodyOf=html=>{const m=/<div class="field-docs-content">([\s\S]*?)<\/div>/.exec(String(html));return text(m?m[1]:html);};

export async function run({pages=null,fetchImpl=fetch,log=console.log,today=new Date().toISOString().slice(0,10)}={}){
  const old=readIf(OUT)||{statements:[]},seen=new Set(old.statements.map(s=>s.url));
  const n=pages||(old.statements.length?1:3),found=[];
  for(let p=0;p<n;p++){
    const r=await fetchImpl(`${LIST}?page=${p}`);if(!r.ok)throw new Error(`American Presidency Project answered ${r.status}`);
    const rows=listRows(await r.text());if(!rows.length){if(p===0)throw new Error('No statements found on the collection page: its layout may have changed');break;}
    for(const row of rows){
      if(seen.has(row.url))continue;
      const who=row.date&&presidentOn(row.date);if(!who)continue;
      const d=await fetchImpl(row.url);if(!d.ok)continue;
      const body=bodyOf(await d.text()),c=congressOn(row.date);
      const bills=billsIn(row.title).concat(billsIn(body.slice(0,400))).filter((b,i,a)=>a.indexOf(b)===i).map(b=>`${c}-${b}`);
      found.push({person:who,date:row.date,title:row.title,bills,pos:positionOf(body),url:row.url,excerpt:body.slice(0,300)});seen.add(row.url);
    }
  }
  const statements=[...found,...old.statements].sort((a,b)=>String(b.date).localeCompare(String(a.date)));
  const out={about:'Statements of Administration Policy (the White House\'s formal positions on bills), from the American Presidency Project, with the position read from each statement\'s words (Rule 1: veto threat or "opposes" is oppose, "supports" is support, both or neither waits for a reviewer). Saved only: not counted toward any score until the owner signs off on how they count (scripts/exec-statements.mjs).',built:today,statements};
  fs.mkdirSync(path.join(ROOT,'data'),{recursive:true});fs.writeFileSync(path.join(ROOT,OUT),JSON.stringify(out,null,1)+'\n');
  log(`Statements of Administration Policy: ${found.length} new (${found.filter(s=>s.pos).length} with a position from their words), ${statements.length} saved`);
  return out;
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const i=process.argv.indexOf('--pages');await run({pages:i>0?Number(process.argv[i+1]):null});
}
