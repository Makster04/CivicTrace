import test from 'node:test';
import assert from 'node:assert/strict';
import {governorWff,governorStances,sideTaken,G1,buildGovernors,billTitles} from '../scripts/build-governors.mjs';
import {listHTML,profileHTML,scoreTile,topGap} from '../public/governors.js';

const bill=(side,score=100)=>({side,score,title:'T',worker:[],business:[]});
test('rule G1: a signature takes the bill side at 1, a veto the other side at 1.5, unsigned counts nothing',()=>{
  assert.deepEqual([G1.signed,G1.vetoed,G1.pocket,G1.unsigned],[1,1.5,1.5,0]);
  assert.equal(sideTaken('signed','people',['people','profit']),'people');
  assert.equal(sideTaken('vetoed','people',['people','profit']),'profit');
  assert.equal(sideTaken('pocket','profit',['people','profit']),'people');
  assert.equal(sideTaken('unsigned','people',['people','profit']),null);
});
test('Working Families First: weights by |score| ÷ 100 and the veto weight',()=>{
  const pvp={'MD-A-2024':bill('people',100),'MD-B-2024':bill('people',50)};
  const r=governorWff([{bill:'MD-A-2024',action:'signed'},{bill:'MD-B-2024',action:'vetoed'},{bill:'MD-X-2024',action:'signed'}],pvp);
  assert.equal(r.n,2,'a bill not scored is left out');
  assert.deepEqual(r.rows.map(x=>[x.side,x.points]),[['people',1],['profit',0.8]]);
  assert.equal(r.pct,null);assert.equal(r.mark,null,'below the minimum: no letter');
  assert.equal(r.provisional,null,'below 3 actions: not even provisional');
});
test('Working Families First: provisional below 10 actions on 5 bills, a letter at it (Moore: 10 of 12 = 83.3%, B)',()=>{
  const pvp={},acts=[];
  for(let i=0;i<12;i++){pvp[`MD-H${i}-2024`]=bill(i<10?'people':'profit');acts.push({bill:`MD-H${i}-2024`,action:'signed'});}
  const r=governorWff(acts,pvp);assert.equal(r.pct,83.3);assert.equal(r.mark,'B');assert.equal(r.provisional,null);
  const p=governorWff(acts.slice(0,5),pvp);assert.equal(p.pct,null);assert.equal(p.provisional,100);assert.match(p.why,/Provisional: 5 scored actions on 5 bills/);
});
test('Ideology stances: two vetoes (3 points) make a stance, one signature does not',()=>{
  const tags=new Map([['CO-A-2025',[['union-rights',0]]],['CO-B-2026',[['union-rights',0]]],['CO-C-2024',[['climate',0]]]]);
  const qs=new Map([['union-rights',{label:'Unions',cat:'labor'}],['climate',{label:'Climate',cat:'env'}]]);
  const r=governorStances([{bill:'CO-A-2025',action:'vetoed'},{bill:'CO-B-2026',action:'vetoed'},{bill:'CO-C-2024',action:'signed'}],tags,qs);
  const u=r.questions.find(q=>q.id==='union-rights');assert.deepEqual(u.pts,[0,3]);assert.equal(u.stance,1);
  assert.equal(r.questions.find(q=>q.id==='climate').stance,null);assert.equal(r.withStance,1);
});
test('bill titles come from the evidence lines',()=>{
  const t=billTitles({people:{x:{q:[[0,'c','2024-05-28','CO HB1121 (2024): Consumer Right to Repair','u']]}}});
  assert.equal(t.get('CO-HB1121-2024'),'Consumer Right to Repair');
});
test('the real file: 50 governors, Moore graded B, Reynolds provisional, no other score graded',()=>{
  const out=buildGovernors({today:'2026-12-08'}),G=out.governors;
  assert.equal(G.length,50);
  const md=G.find(g=>g.state==='MD'),ia=G.find(g=>g.state==='IA'),co=G.find(g=>g.state==='CO');
  assert.equal(md.scores.peoplefirst.status,'graded');assert.equal(md.scores.peoplefirst.mark,'B');
  assert.equal(ia.scores.peoplefirst.status,'provisional');
  assert.equal(co.scores.peoplefirst.status,'waiting','no Colorado bills are scored');
  for(const g of G)for(const k of ['ideology','word','showsup','unbought','aboveboard'])assert.ok(['waiting','norule'].includes(g.scores[k].status),`${g.state} ${k} must wait`);
  for(const g of G)for(const k of Object.keys(g.scores))assert.ok(g.scores[k].why||g.scores[k].status==='graded',`${g.state} ${k} says why`);
});
test('the pages: waiting tiles say so, never a clean record; a governor with no statements says Pulse has none',()=>{
  const out=buildGovernors({today:'2026-12-08'}),Q={categories:[{id:'economic',name:'Economic'}]};
  const html=listHTML(out,Q);assert.equal((html.match(/class="gv-row"/g)||[]).length,50);
  assert.equal((listHTML(out,Q,'R').match(/class="gv-row"/g)||[]).length,out.governors.filter(g=>g.party==='R').length);
  assert.match(scoreTile('word','Trustworthy',{status:'waiting',why:'x'},'#'),/Waiting/);
  assert.match(scoreTile('peoplefirst','WFF',{status:'graded',pct:83.3},'#'),/>B</);
  const il=out.governors.find(g=>g.state==='IL');assert.match(topGap(il),/no statements/);
  const md=profileHTML(out.governors.find(g=>g.state==='MD'),out,Q);
  assert.match(md,/Wes Moore/);assert.match(md,/83\.3%/);assert.match(md,/press releases and statements/);assert.ok(!md.includes('floor speech'));
});
