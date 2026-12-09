import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {congressModel,withDistricts,counts,senatePanel,housePanel,stateFill,seatFill,summary,congressHTML,seatLabel} from '../public/race-2028-congress.js';
import {project,toPath,seatKey,buildDistricts,readLayer,REDRAWN,FIPS} from '../scripts/build-house-districts.mjs';
const J=f=>JSON.parse(fs.readFileSync(f,'utf8'));
const senate=J('public/senate.json'),seats=J('public/house-seats.json'),cur=J('public/race-2028-congress.json'),geo=J('public/us-states.json');
const m=congressModel(senate,seats,cur);
const allIds=new Set([...senate.senators.map(s=>s.id),...J('public/house.json').members.map(x=>x.id),...J('public/members-elect.json').members.map(x=>x.id)]);

test('Senate: every class 3 seat is up, with the 2026 special-election winners in Florida and Ohio', () => {
  assert.equal(Object.keys(m.sen).length,34,'class 3 has 34 seats');
  assert.equal(m.sen.FL.name,'Ashley Moody');assert.equal(m.sen.OH.name,'Sherrod Brown');
  assert.equal(m.sen.NY.name,senate.senators.find(s=>s.state==='NY'&&s.class===3).name);
  for(const st of ['TX','ME','MA','MI'])assert.ok(!m.sen[st],`${st} has no Senate race in 2028`);
  for(const s of Object.values(cur.senate))assert.match(s.url,/^https:\/\//,'each hand-added seat links its source');
});

test('announcements: every seat entry has a dated source, and the map files them by state or district', () => {
  for(const a of cur.seats){
    assert.match(a.date,/^\d{4}-\d{2}-\d{2}$/);assert.match(a.url,/^https:\/\//);assert.ok(a.source&&a.name);
    assert.ok(['challenger','running','retiring'].includes(a.kind));assert.ok(['senate','house'].includes(a.chamber));
    if(a.id)assert.ok(allIds.has(a.id),`${a.name}: id ${a.id} is a real profile`);
  }
  assert.equal(m.challengers.senate.NY[0].name,'Alexandria Ocasio-Cortez');
  const t=congressModel(senate,seats,{seats:[{chamber:'house',state:'CA',district:7,kind:'retiring',name:'Doris O. Matsui',date:'2027-01-05',source:'X',url:'https://x.test/'},{chamber:'senate',state:'AZ',district:null,kind:'running',name:'Mark Kelly',date:'2027-02-01',source:'Y',url:'https://y.test/'}]});
  assert.equal(t.running.house['CA-7'].status,'no');assert.equal(t.running.senate.AZ.status,'yes');
  assert.match(housePanel(t,'CA',allIds),/Running again: <b>no, not running<\/b>/);
  assert.match(senatePanel(t,'AZ',allIds),/Running again: <b>yes<\/b>/);
});

test('unknown is not none: with no statement a seat holder reads "not announced yet", and no profile reads Waiting', () => {
  const az=senatePanel(m,'AZ',allIds);
  assert.match(az,/Running again: <b>not announced yet<\/b>/);assert.match(az,/None announced yet/);
  assert.match(az,/href="#kelly"/,'Mark Kelly links to kelly, not mkelly or tkelly');
  const oh=senatePanel(m,'OH',allIds);assert.match(oh,/Sherrod Brown/);assert.match(oh,/Waiting/);assert.doesNotMatch(oh,/href="#brown/);
  assert.match(senatePanel(m,'TX',allIds),/No Senate race here in 2028/);
  assert.match(senatePanel(m,'NY',allIds),/Ocasio-Cortez[\s\S]*Dec\. 8, 2026[\s\S]*France 24/);
});

test('House: all 435 seats by state, with pending seats said plainly', () => {
  const all=Object.values(m.house).flat();const c=counts(all);
  assert.equal(c.total,435);assert.equal(c.D+c.R+c.I+c.pending,435);
  assert.deepEqual(m.house.CA.slice(0,3).map(x=>x.seat),['CA-1','CA-2','CA-3'],'districts in number order');
  assert.equal(seatLabel('AK-0'),'AK at large');
  const ak=housePanel(m,'AK',allIds);assert.match(ak,/AK at large/);
  if(seats.seats['AK-0'].pending)assert.match(ak,/Not called yet from 2026/);
  const ca=housePanel(m,'CA',allIds,'CA-7');assert.match(ca,/<li data-seat="CA-7" class="on">/);
  for(const x of all.filter(y=>y.id&&!y.pending))if(allIds.has(x.id))assert.ok(housePanel(m,x.seat.split('-')[0],allIds).includes(`href="#${x.id}"`));
  assert.match(summary(m,'house'),/All 435 House seats/);
});

test('map colors: Senate by the party holding the seat; House districts by who won them', () => {
  assert.equal(stateFill(m,'senate','AZ'),'var(--cg-D)');assert.equal(stateFill(m,'senate','TX'),'var(--cg-none)');
  assert.match(stateFill(m,'house','CA'),/cg-D/);
  const pend=Object.keys(seats.seats).find(k=>seats.seats[k].pending);if(pend)assert.equal(seatFill(m,pend),'var(--cg-pending)');
  assert.equal(seatFill(m,'NOPE-1'),'var(--cg-pending)','a district with no seat record is grey, never a party');
});

test('page: switch, both chambers, escaping, and districts only when the shapes are there', () => {
  const h=congressHTML(withDistricts(m,null),geo,'senate',allIds);
  assert.match(h,/href="#race-2028"[^>]*>Presidential races/);assert.match(h,/class="on" aria-current="page">Congressional races/);
  assert.equal((h.match(/<path data-st=/g)||[]).length,51);assert.doesNotMatch(h,/cg-dists/);
  const dist={districts:{'AZ-1':{d:'M1,1L2,2L1,2Z'}},redrawn:{FL:'Florida enacted a new map on May 4, 2026'},redrawnSource:'https://ballotpedia.org/x'};
  const md=withDistricts(m,dist);const hd=congressHTML(md,geo,'house',allIds,dist);
  assert.match(hd,/<path data-seat="AZ-1" data-st="AZ"/);assert.match(hd,/has-dists/);assert.match(hd,/Each shape is one House district/);
  assert.match(housePanel(md,'FL',allIds),/District lines may be out of date: Florida enacted/);
  const evil=congressModel({senators:[{class:3,nextElection:2028,state:'AZ',name:'<img src=x onerror=1>',party:'D',id:'x"y',since:'2020'}]},{seats:{}},{});
  const p=senatePanel(evil,'AZ',new Set(['x"y']));assert.doesNotMatch(p,/<img/);assert.doesNotMatch(p,/href="#x"y"/);
  assert.match(congressHTML(null,geo),/Waiting: the seat data or the map didn't load/);
});

test('district shapes: the projection matches the state map, and seats key the way house-seats.json does', () => {
  const first=geo.states.CO.d.match(/^M([\d.]+),([\d.]+)/);assert.ok(first);
  const [x,y]=project('CO',-105.5,39);assert.ok(x>300&&x<480&&y>200&&y<330,'Colorado lands where the state map draws it');
  const [ax,ay]=project('AK',-150,64);assert.ok(ax<300&&ay>450,'Alaska is moved under the West');
  assert.equal(seatKey('06','07'),'CA-7');assert.equal(seatKey('02','00'),'AK-0');assert.equal(seatKey('11','98'),null,'DC delegate left out');assert.equal(seatKey('09','ZZ'),null,'water areas left out');
  assert.equal(Object.keys(FIPS).length,50);
  const sq=(lon,lat,s)=>({type:'Polygon',coordinates:[[[lon,lat],[lon+s,lat],[lon+s,lat+s],[lon,lat+s],[lon,lat]]]});
  const {districts,skipped}=buildDistricts([{properties:{STATE:'08',CD120:'01'},geometry:sq(-105,39.6,.2)},{properties:{STATE:'36',CD120:'12'},geometry:sq(-73.99,40.75,.004)},{properties:{STATE:'11',CD120:'98'},geometry:sq(-77,38.9,.1)}]);
  assert.deepEqual(Object.keys(districts),['CO-1','NY-12']);assert.deepEqual(skipped,['11-98']);
  assert.ok(districts['NY-12'].d.startsWith('M'),'a district too small for the simplifier is still drawn');
  assert.equal(toPath('CO',sq(-105,39,.00001)),'','a speck is dropped');
  for(const st of Object.keys(REDRAWN))assert.ok(Object.values(FIPS).includes(st));
});

test('readLayer pages through TIGERweb and stops on an error', async () => {
  const pages=[Array.from({length:100},()=>({})),[{}]];let n=0;
  const got=await readLayer({fetchImpl:async u=>{assert.match(u,/outSR=4326/);return {ok:true,json:async()=>({features:pages[n++]})};}});
  assert.equal(got.length,101);
  await assert.rejects(readLayer({fetchImpl:async()=>({ok:false,status:403})}),/403/);
  await assert.rejects(readLayer({fetchImpl:async()=>({ok:true,json:async()=>({error:{code:400}})})}),/TIGERweb/);
});
