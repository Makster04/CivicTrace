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
    {id:7,name:'Wes Moore',state:'MD',party:'Democrat',level:'governor',chamber:null});
});
