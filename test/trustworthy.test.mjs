// Trustworthy (approved Dec. 2, 2026; Keeps Their Word before): 70% Campaign Promises Kept + 30% Truthful Statements, a
// part without enough dropping out; implied promises counted like stated ones; checked claims from cleared fact-checkers
// and reviewed own-record checks.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {TRUSTWORTHY,TRUTH_POINTS,claimPoints,truthfulStatements,trustworthy,keepsTheirWord,SIX} from '../public/six-scores.js';
import {promiseScore} from '../public/grades.js';
import {normalizeRating,publisherOf,personClaims,buildTruth} from '../scripts/build-truth.mjs';
import {claimantIs,exportClaims} from '../scripts/export-truth.mjs';
import {impliedPromise,buildPromises,IMPLIED_PARTS} from '../scripts/build-promises.mjs';
import {recordClaimIn,recordClaims} from '../scripts/find-record-claims.mjs';
import {RANK_BY} from '../public/rankings.js';
import {JOBS} from '../scripts/autopilot.mjs';

const read=f=>fs.readFileSync(new URL(f,import.meta.url),'utf8');
const st=a=>({assessment:a});
const fc=rating=>({kind:'factcheck',claim:'x',rating,url:'https://example.org/'+Math.random()});

test('the formula: 70% promises and 30% truthful statements; a part without enough drops out',()=>{
  assert.deepEqual(TRUSTWORTHY,{promises:0.70,truth:0.30,minClaims:5});
  assert.deepEqual(TRUTH_POINTS,{'true':1,'mostly-true':0.75,'half-true':0.5,'mostly-false':0.25,'false':0});
  assert.equal(SIX.find(s=>s.key==='word').name,'Trustworthy');
  assert.equal(keepsTheirWord,trustworthy,'the old name still works');
  // 4 kept, 2 partly, 1 broken: 71.4. Claims: true, mostly true, half true, false, a record check that matches: 3.25 ÷ 5 = 65.
  const promises={statements:[st('consistent'),st('consistent'),st('consistent'),st('consistent'),st('partial'),st('compromise'),st('contradiction')]};
  const truth={claims:[fc('true'),fc('mostly-true'),fc('half-true'),fc('false'),{kind:'record',claim:'I voted for it',matches:true}]};
  const both=trustworthy(promises,{truth});
  assert.deepEqual([both.score.pct,both.truth.pct,both.pct,both.letter],[71.4,65,69.5,'D']);
  assert.deepEqual(both.weights,{promises:0.7,truth:0.3});
  assert.equal(trustworthy(promises,{truth:{claims:truth.claims.slice(0,4)}}).pct,71.4,'4 claims: Truthful Statements drops out, promises count in full');
  const onlyTruth=trustworthy({statements:[st('consistent')]},{truth});
  assert.deepEqual([onlyTruth.pct,onlyTruth.weights.truth],[65,1],'1 promise: Truthful Statements counts in full');
  const none=trustworthy({},{});
  assert.equal(none.pct,null);assert.match(none.why,/3 counted promises \(0 so far\) or 5 checked claims \(0 so far\)/);
  assert.deepEqual(none.needs.map(n=>n[1]),[false,false]);
  assert.equal(claimPoints({kind:'factcheck',rating:'misleading'}),null,'off the scale: not counted');
  assert.equal(claimPoints({kind:'record',matches:false}),0);
  assert.deepEqual(truthfulStatements(truth).by,{'true':1,'mostly-true':1,'half-true':1,'mostly-false':0,'false':1});
});

test('fact-check ratings: the scale, Pinocchios, and nothing off it',()=>{
  const r=['True','Mostly True','Half True','Mostly False','False','Pants on Fire!','Four Pinocchios','One Pinocchio','Mixture','Misleading','Needs Context','Lacks context.','False.'];
  assert.deepEqual(r.map(normalizeRating),['true','mostly-true','half-true','mostly-false','false','false','false','mostly-true','half-true',null,null,null,'false']);
  const pubs={politifact:{name:'PolitiFact',match:'politifact',status:'allowed'},snopes:{name:'Snopes',match:'snopes',status:'pending'}};
  assert.equal(publisherOf('PolitiFact',pubs).key,'politifact');assert.equal(publisherOf('Someone',pubs),null);
  const x=personClaims({claims:[{claim:'A',publisher:'PolitiFact',rating:'Mostly True',url:'https://p/1',date:'2025-01-02'},{claim:'B',publisher:'Snopes',rating:'False',url:'https://s/1'},
    {claim:'C',publisher:'PolitiFact',rating:'Misleading',url:'https://p/2'},{claim:'A again',publisher:'PolitiFact',rating:'True',url:'https://p/1'}]},
    [{claim:'I cosponsored it',date:'2025-03-01',url:'https://c/1',record:{text:'Cosponsored S. 46'},matches:true,reviewed:'2026-12-02'},{claim:'Not reviewed',date:'2025-03-01',url:'https://c/2',record:{text:'x'},matches:true}],pubs);
  assert.deepEqual(x.claims.map(c=>[c.kind,c.rating||c.matches]),[['record',true],['factcheck','mostly-true']],'newest first; the pending fact-checker, the off-scale rating, the repeat and the unreviewed check left out');
  assert.deepEqual(x.left,{publisher:1,rating:1});
  const {file}=buildTruth({exports:{ossoff:{claims:[]}},records:{},publishers:pubs,built:'2026-12-02'});
  assert.deepEqual([file.publishers,file.people],[['PolitiFact'],{}],'no claims, no entry');
  const fcs=JSON.parse(read('../data/fact-checkers.json')).publishers;
  assert.ok(Object.values(fcs).length>=10&&Object.values(fcs).every(p=>p.checked&&p.terms),'each fact-checker\'s terms are noted');
  assert.deepEqual(Object.entries(fcs).filter(([,p])=>p.status==='allowed').map(([k])=>k),['factcheck-org'],'only FactCheck.org allows it (Dec. 2, 2026); PolitiFact and Check Your Fact need written permission, the others couldn\'t be read');
});

test('the export keeps only claims the person made',()=>{
  const p={name:'Jon Ossoff',short:'Jon'};
  assert.ok(claimantIs('Jon Ossoff',p));assert.ok(claimantIs('Sen. Jon Ossoff',p));
  assert.ok(!claimantIs('Ossoff',p),'a surname alone could be anyone');assert.ok(!claimantIs('Viral image',p));assert.ok(!claimantIs('Jon Smith',p));
  const out=exportClaims([{subject:'ossoff',payload:JSON.stringify({claim:'X',claimant:'Jon Ossoff',url:'https://p/1',date:'2024-05-01',rating:'True',publisher:'PolitiFact'})},
    {subject:'ossoff',payload:{claim:'Y',claimant:'Facebook posts',url:'https://p/2'}}],new Map([['ossoff',p]]));
  assert.deepEqual(out.ossoff.map(c=>c.claim),['X']);
});

test('implied promises: all three parts with sources, a verdict and a review, then they count like stated ones',()=>{
  assert.deepEqual(IMPLIED_PARTS,['signal','break','reaction']);
  const part=t=>({text:t,sources:[{t:'Source',u:'https://example.org/'+t}]});
  const e={question:'abortion',side:1,date:'2018-10-06',signal:part('backed'),break:part('confirmed'),reaction:part('turned away'),status:'broken',why:'Went against it.',reviewed:'2026-12-02'};
  const p=impliedPromise(e);
  assert.deepEqual([p.key,p.kind,p.status,p.qs],['implied:abortion@2018-10-06','implied','broken',[['abortion',1]]]);
  assert.match(impliedPromise({...e,reaction:{text:'x',sources:[]}}).error,/the reaction needs its text and a source/);
  assert.match(impliedPromise({...e,reviewed:null}).error,/not reviewed/);
  const {people,skipped}=buildPromises({statements:{},people:[{id:'collins',name:'Susan Collins'}],evidence:()=>null,campaign:()=>null,dirs:new Map(),elect:()=>false,today:'2026-12-02',
    implied:{collins:[e,{...e,date:'2020-01-01',status:'nope'}]}});
  assert.equal(people.collins.length,1);assert.equal(skipped.length,1);
  assert.deepEqual([promiseScore([],[],people.collins,'2026-12-02').broken],[1],'counted as a broken promise');
  assert.deepEqual(JSON.parse(read('../data/implied-promises.json')).people,{},'none approved yet');
});

test('own-record candidates: what they say they did in office',()=>{
  assert.ok(recordClaimIn('I voted for the Inflation Reduction Act.',[]));assert.ok(recordClaimIn('Jon cosponsored the bill to ban stock trading.',['Ossoff','Jon']));
  assert.ok(!recordClaimIn('I will vote for it.',[]));assert.ok(!recordClaimIn('Republicans voted against it.',[]));
  const c=recordClaims([{text:'In 2025 I cosponsored S. 46 to protect patients. We must act.',date:'2025-07-01',url:'https://x',where:'Campaign website, 2026'}],[]);
  assert.deepEqual(c.map(x=>[x.text,x.bills]),[['In 2025 I cosponsored S. 46 to protect patients.',['119-s-46']]]);
});

test('the tab, Rankings and the monthly job',()=>{
  const app=read('../public/app.js'),css=read('../public/remake.css');
  assert.ok(app.includes("formula:'Trustworthy = 70% × Campaign Promises Kept + 30% × Truthful Statements'"));
  assert.ok(app.includes("['word','Trustworthy']"),'the tab');
  assert.ok(app.includes('<h4 class="st-sub">Implied promises</h4>')&&app.includes('<h4 class="st-sub" id="w-stated">Stated promises</h4>')&&app.includes('<h4 class="st-sub">Truthful statements</h4>'));
  assert.ok(app.includes("An example: Susan Collins, who isn\\'t on the site."),'the approved example when someone has none');
  assert.ok(app.includes("{label:'Campaign Promises Kept',tip:TM.promises,")&&app.includes("{label:'Truthful Statements',tip:TM.truth,"));
  assert.ok(!/Mockup|tw-mock/.test(app+css),'no mockup leftovers');
  assert.deepEqual([RANK_BY.word.name,RANK_BY.word.left,RANK_BY.word.right],['Trustworthy','Top 10 Most Trustworthy','Top 10 Least Trustworthy']);
  const job=JOBS.find(j=>j.key==='truth');assert.deepEqual(job.steps.map(s=>s[0]),['scripts/export-truth.mjs','scripts/build-truth.mjs']);
  assert.ok(fs.existsSync(new URL('../public/truth.json',import.meta.url)));
});
