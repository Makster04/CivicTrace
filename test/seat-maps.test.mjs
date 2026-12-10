// The home page's Map view of who takes the money (public/seats.js senateMap, houseMap): every seat on the map once,
// colored like the seating charts, each state's two senators on its two halves.
import test from 'node:test';
import assert from 'node:assert/strict';
import {senateMap,houseMap,shapeStats,SMALL_STATES,METROS,STATE_NAMES,SEAT_COLORS} from '../public/seats.js';
import geo from '../public/us-states.json' with {type:'json'};
import dist from '../public/us-districts.json' with {type:'json'};
import houseSeats from '../public/house-seats.json' with {type:'json'};

const fills=svg=>[...svg.matchAll(/<a href="#([^"]+)">[^<]*<(?:path|rect)[^>]*fill="([^"]+)"/g)].map(m=>[m[1],m[2]]);

test('seat maps: a square path\'s box and centroid',()=>{
  const s=shapeStats('M0,0L10,0L10,10L0,10Z');
  assert.deepEqual([s.x0,s.y0,s.x1,s.y1,s.cx,s.cy],[0,0,10,10,5,5]);
  const two=shapeStats('M0,0L10,0L10,10L0,10ZM20,0L22,0L22,2L20,2Z');assert.ok(two.cx>5&&two.cx<6,'weighted by area');
});

test('seat maps: Senate, each state split into its two seats, Democrats on the left half',()=>{
  const list=[{id:'a',name:'Ann A',party:'R',state:'MI'},{id:'b',name:'Bo B',party:'D',state:'MI'},{id:'c',name:'Cy C',party:'I',state:'VT'},{id:'d',name:'Di D',party:'D',state:'VT'}];
  const statusOf=m=>({a:'took',b:'none',c:'waiting',d:'took'})[m.id];
  const svg=senateMap(geo,list,{statusOf});
  assert.match(svg,/<a href="#b"><path d="[^"]+" clip-path="url\(#sl-MI\)" fill="#f2e3a9"/,'the Democrat on the left half');
  assert.match(svg,/<a href="#a"><path d="[^"]+" clip-path="url\(#sr-MI\)" fill="#C04000"/,'the Republican on the right half');
  assert.match(svg,/<a href="#d"><path d="[^"]+" clip-path="url\(#sl-VT\)"/,'a Democrat left of an independent');
  assert.match(svg,/<title>Cy C \(I-VT\): not read yet<\/title>/,'not read is not none');
  // VT is small, so it has its boxes too; a state with no senators in the list shows two vacant halves.
  assert.equal(fills(svg).filter(([id])=>id==='c').length,2,'on the map and in the box');
  assert.match(svg,/OH: vacant seat/);
  assert.ok(SMALL_STATES.every(st=>svg.includes(`>${st}</text>`)));
  assert.match(svg,/District of Columbia: no senators/);
});

test('seat maps: House, every district once, with its member, the not-called ones striped',()=>{
  const seats=houseSeats.seats,list=Object.entries(seats).filter(([,x])=>x.id).map(([k,x])=>({id:x.id,name:x.name,party:x.party,state:k.split('-')[0]}));
  const svg=houseMap(dist,geo,list,seats,{statusOf:m=>m.party==='D'?'took':'none'});
  const f=fills(svg),pend=Object.values(seats).filter(x=>x.pending).length;
  assert.equal(f.length+pend,435);
  assert.equal((svg.match(/url\(#seat-pend\)"/g)||[]).length,pend);
  assert.ok(f.every(([id,c])=>c===(list.find(m=>m.id===id).party==='D'?SEAT_COLORS.took:SEAT_COLORS.none)));
  assert.match(svg,/viewBox="0 0 975 610"/);
});

test('seat maps: zoom to a state or a city, the rest faded',()=>{
  const svg=houseMap(dist,geo,[],houseSeats.seats,{statusOf:()=>'none',zoom:'nyc'});
  assert.doesNotMatch(svg,/viewBox="0 0 975 610"/);
  const [,,w]=/viewBox="([\d.]+) ([\d.]+) ([\d.]+)/.exec(svg).slice(1).map(Number);assert.ok(w<40,'a few pixels of the US map');
  assert.ok(Object.values(METROS).every(([,ks])=>ks.every(k=>dist.districts[k])),'every city district exists');
  assert.match(houseMap(dist,geo,[],houseSeats.seats,{statusOf:()=>'none',zoom:'IL'}),/class="seat-dim"/);
  assert.equal(Object.keys(STATE_NAMES).length,50);
});
