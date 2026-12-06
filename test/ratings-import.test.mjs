import {withRemovedConfig,withRemovedResearch} from './fixtures/with-removed.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {checkPulled,addPulled} from '../scripts/ratings-import.mjs';
import {stateCode,districtOf} from '../scripts/collect-ratings.mjs';

const research=withRemovedResearch(JSON.parse(fs.readFileSync(new URL('../public/research.json',import.meta.url),'utf8')));
const config=withRemovedConfig(JSON.parse(fs.readFileSync(new URL('../data/config.json',import.meta.url),'utf8')));
const full=[...research.members,...research.cands],have=new Set(full.map(p=>p.id));
const people=[...full,...config.people.filter(p=>p.basic&&!have.has(p.id))].map(p=>({id:p.id,name:p.name,short:p.short,state:stateCode(p.state)||stateCode(p.stateName),chamber:p.chamber,district:p.chamber==='H'?districtOf(p.district):null,bioguide:p.bioguide||null,cand:!!p.cand}));
const ntu=JSON.parse(fs.readFileSync(new URL('../data/ratings-samples/ntu-pulled-senate.json',import.meta.url),'utf8'));
const fresh=()=>({groups:{},people:{}});

test('NTU pulled through a browser: Ernst 76% and Grassley 71% for 2025, matched on the name its link uses',()=>{
  const out=fresh(),r=addPulled(out,ntu,people,{today:new Date('2026-12-06')});
  assert.equal(r.rated,ntu.rows.length);
  const ern=Object.values(out.people).flat().find(x=>x.name==='Joni Ernst'),gra=Object.values(out.people).flat().find(x=>x.name==='Charles Grassley');
  assert.equal(ern.score,76);assert.equal(gra.score,71);
  assert.equal(out.groups.ntu.year,'2025');assert.equal(out.groups.ntu.read,'2026-12-06');assert.match(out.groups.ntu.source,/browser/);
  // A name that matches no profile is listed, not guessed.
  assert.ok(r.unmatched.includes('C Young'));
});
test('an older year\'s row on the same page is left out, not taken as this year\'s',()=>{
  const f={...ntu,rows:[...ntu.rows,{name:'Tom Harkin',state:'IA',chamber:'S',score:4,year:'2014'}]};
  const {rows,dropped}=checkPulled(f);
  assert.equal(rows.length,ntu.rows.length);assert.deepEqual(dropped.map(d=>d.why),['from 2014, not 2025']);
});
test('refused: a group waiting on permission, one with its own reader, an unconfirmed picture, too few rows, a bad score',()=>{
  assert.throws(()=>checkPulled({...ntu,group:'hrc'}),/waiting on their permission/);
  assert.throws(()=>checkPulled({...ntu,group:'lcv'}),/already has a reader/);
  assert.throws(()=>checkPulled({...ntu,group:'nssf',source:'image'}),/not yet confirmed/);
  assert.throws(()=>checkPulled({...ntu,rows:ntu.rows.slice(0,5)}),/only 5 usable rows/);
  assert.throws(()=>checkPulled({...ntu,pageTitle:'Just a moment...'}),/bot check/);
  const bad=checkPulled({...ntu,rows:[...ntu.rows,{name:'X Y',state:'IA',chamber:'S',score:250}]});
  assert.ok(bad.dropped.some(d=>/outside 0-100/.test(d.why)));
});
test('an unknown group is refused; NaN or missing scores are left out (unknown is not none)',()=>{
  assert.throws(()=>checkPulled({...ntu,group:'nope'}),/not on the list/);
  const {dropped}=checkPulled({...ntu,rows:[...ntu.rows,{name:'John Thune',state:'SD',chamber:'S',score:null}]});
  assert.ok(dropped.some(d=>/no score or grade/.test(d.why)));
});
