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
