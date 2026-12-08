import test from 'node:test';
import assert from 'node:assert/strict';
import {rowsOf,nextOf,totalOf,summarize,officialOf} from '../scripts/pulse-governors.mjs';

test('reads rows and the next page from the usual response shapes',()=>{
  assert.equal(rowsOf({data:[1,2]}).length,2);
  assert.equal(rowsOf([1]).length,1);
  assert.equal(rowsOf({results:[1,2,3]}).length,3);
  assert.deepEqual(rowsOf({}),[]);
  assert.equal(nextOf({next_cursor:'abc'}),'abc');
  assert.equal(nextOf({meta:{next_cursor:'x'}}),'x');
  assert.equal(nextOf({data:[]}),null);
  assert.equal(totalOf({meta:{total:12}}),12);
  assert.equal(totalOf({}),null);
});

test('sums up one governor\'s page: dates, text, more pages',()=>{
  const rows=[{date:'2026-03-01T10:00:00Z',text:'Governor Moore announces $60 million for victim service providers across Maryland.',url:'https://governor.maryland.gov/a'},
    {date:'2025-02-10',text:''},{published:'2025-11-05',text:'short'}];
  const s=summarize(rows,{data:rows,next_cursor:'n2'});
  assert.equal(s.n,3);assert.equal(s.more,true);assert.equal(s.withText,1);
  assert.equal(s.oldest,'2025-02-10');assert.equal(s.newest,'2026-03-01');
  assert.equal(s.sample,'https://governor.maryland.gov/a');
  const none=summarize([],{data:[]});
  assert.equal(none.n,0);assert.equal(none.more,false);assert.equal(none.oldest,null);
});

test('reads a governor from an officials row',()=>{
  assert.deepEqual(officialOf({id:7,first_name:'Wes',last_name:'Moore',state:'md',party:'Democrat',level:'governor'}),
    {id:7,bioguide:null,name:'Wes Moore',state:'MD',party:'Democrat',level:'governor',chamber:null});
});

test('federal check: a statement the site already read is not new; a namesake is not them',async()=>{
  const {newStatements,sameName}=await import('../scripts/pulse-governors.mjs');
  const site=[{url:'https://x.house.gov/a',text:'Old release about border security and the southern border today.'}];
  const rows=[{url:'https://x.house.gov/a',text:'anything'},{url:'https://x.house.gov/b',text:'Old release about border security and the southern border today.'},
    {url:'https://x.house.gov/c',text:'A new release on prescription drug prices and Medicaid for seniors.'},{url:'https://x.house.gov/c',text:'dup'}];
  const n=newStatements(rows,site);assert.equal(n.length,1);assert.equal(n[0].url,'https://x.house.gov/c');
  const p={name:'Jason Smith',state:'MO'};
  assert.equal(sameName(p,{name:'Jason Smith',state:'MO'}),true);
  assert.equal(sameName(p,{name:'Adrian Smith',state:'NE'}),false);
  assert.equal(sameName(p,{name:'Jason Smith',state:'NE'}),false);
  assert.equal(sameName({name:'Mike Collins',state:'GA'},{name:'Michael Collins',state:'GA'}),true);
  assert.equal(sameName({name:'Mike Collins',state:'GA'},{name:'Susan Collins',state:'GA'}),false);
});

test('a governor\'s Top 3 from Pulse rows: Congress rules, no future dates, each release once',async()=>{
  const {governorTop3}=await import('../scripts/pulse-governors.mjs');
  const mk=(i,t,d='2026-05-01')=>({url:`https://gov.example/${i}`,date:d,title:`T${i}`,text:t});
  const rows=[];
  for(let i=0;i<8;i++)rows.push(mk(i,`The governor announced new funding for public schools and teachers across the state, number ${i}.`));
  for(let i=8;i<14;i++)rows.push(mk(i,`The governor signed a bill to cut taxes and grow jobs for small business owners, number ${i}.`));
  for(let i=14;i<17;i++)rows.push(mk(i,`The governor announced new affordable housing and help for renters across the state, number ${i}.`));
  rows.push(mk(99,'The governor announced new funding for public schools and teachers in the future.','2027-07-30'));
  rows.push(mk(0,'duplicate link'));
  const t=governorTop3(rows,'2026-12-08');
  assert.equal(t.future,1);assert.equal(t.read,17);assert.equal(t.n,17);assert.equal(t.enough,true);
  assert.deepEqual(t.top.map(x=>x[0]),['education','economic','housing']);
  assert.equal(t.examples.education.length,3);
});

test('governor Top 3 leaves out a newsroom footer repeated across releases',async()=>{
  const {governorTop3}=await import('../scripts/pulse-governors.mjs');
  const foot=' The Governor has made public schools and students the top priority of this administration.';
  const rows=[];
  for(let i=0;i<16;i++)rows.push({url:`https://gov.example/${i}`,date:'2026-05-01',text:`The governor signed a bill to cut taxes and grow jobs for small business owners, number ${i}.`+foot});
  const t=governorTop3(rows,'2026-12-08');
  assert.equal(t.boilerplate.length,1);
  assert.deepEqual(t.top.map(x=>x[0]),['economic']);
  assert.ok(t.withBoilerplate.top.some(x=>x[0]==='education'));
});

test('officials: a Pulse id that is a bioguide ID is read as one',async()=>{
  const {officialOf}=await import('../scripts/pulse-governors.mjs');
  assert.equal(officialOf({id:'A000370',name:'Alma Adams',level:'federal'}).bioguide,'A000370');
  assert.equal(officialOf({id:52,name:'Wes Moore',level:'governor'}).bioguide,null);
});

test('governor Top 3 leaves out appointment notices and robot-check pages',async()=>{
  const {governorTop3}=await import('../scripts/pulse-governors.mjs');
  const rows=[];
  for(let i=0;i<15;i++)rows.push({url:`https://gov.example/j${i}`,date:'2026-05-01',title:`Governor Announces Jobs ${i}`,text:`The governor signed a bill to cut taxes and grow jobs for small business owners, number ${i}.`});
  for(let i=0;i<20;i++)rows.push({url:`https://gov.example/a${i}`,date:'2026-05-01',title:`Governor Announces Cabinet Appointments ${i}`,text:`She graduated from the University of Maryland and taught at a public school for students, number ${i}.`});
  rows.push({url:'https://gov.example/t',date:'2026-05-01',title:'Governor Moore Announces Additional Cabinet Leadership Transitions',text:'She graduated from the University of Maryland and taught at a public school for many students.'});
  rows.push({url:'https://gov.example/c',date:'2026-05-01',title:'x',text:'Please solve this captcha to proceed to the website and continue reading.'});
  const t=governorTop3(rows,'2026-12-08');
  assert.deepEqual(t.skipped,{appointments:21,robotCheck:1},'cabinet transitions count as appointment notices');
  assert.deepEqual(t.top.map(x=>x[0]),['economic']);
});
