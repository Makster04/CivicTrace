// The 2028 Congressional races map (#race-2028-congress, since Dec. 9, 2026). Who holds each seat comes from
// public/senate.json (class 3 senators, whose terms end Jan. 3, 2029) and public/house-seats.json (who won each House
// seat on Nov. 3, 2026). public/race-2028-congress.json adds the hand-checked parts: Senate seats filled in a 2026
// special election (senate), and announcements (seats): a seat holder's own word on running again and announced
// challengers, each with a dated source.
// Unknown is not none: with no statement a seat holder reads "not announced yet". State shapes: public/us-states.json.
// congressModel, senatePanel, housePanel and congressHTML are pure so the tests can run them; renderCongress mounts it.
import {fmtDate,SWITCH} from './race-2028.js';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const ELECTION='2028-11-07';
export const STATES={AL:'Alabama',AK:'Alaska',AZ:'Arizona',AR:'Arkansas',CA:'California',CO:'Colorado',CT:'Connecticut',DE:'Delaware',DC:'District of Columbia',FL:'Florida',GA:'Georgia',HI:'Hawaii',ID:'Idaho',IL:'Illinois',IN:'Indiana',IA:'Iowa',KS:'Kansas',KY:'Kentucky',LA:'Louisiana',ME:'Maine',MD:'Maryland',MA:'Massachusetts',MI:'Michigan',MN:'Minnesota',MS:'Mississippi',MO:'Missouri',MT:'Montana',NE:'Nebraska',NV:'Nevada',NH:'New Hampshire',NJ:'New Jersey',NM:'New Mexico',NY:'New York',NC:'North Carolina',ND:'North Dakota',OH:'Ohio',OK:'Oklahoma',OR:'Oregon',PA:'Pennsylvania',RI:'Rhode Island',SC:'South Carolina',SD:'South Dakota',TN:'Tennessee',TX:'Texas',UT:'Utah',VT:'Vermont',VA:'Virginia',WA:'Washington',WV:'West Virginia',WI:'Wisconsin',WY:'Wyoming'};
const PARTY={D:'Democrat',R:'Republican',I:'Independent'};
const seatNo=k=>{const n=Number(String(k).split('-')[1]);return Number.isFinite(n)?n:0;};
export const seatLabel=k=>seatNo(k)===0?`${String(k).split('-')[0]} at large`:k;

// Senate: every class 3 senator up in 2028, then the hand-checked seats on top (a 2026 special-election winner
// replaces whoever senate.json still lists for that state). House: every seat in house-seats.json, by state.
export function congressModel(senate,houseSeats,cur){
  const sen={};
  for(const s of senate?.senators||[])if(s.class===3&&s.nextElection===2028)sen[s.state]={name:s.name,party:s.party,id:s.id,since:String(s.since||'').slice(0,4)};
  for(const [st,s] of Object.entries(cur?.senate||{}))sen[st]={...s};
  const house={};
  for(const [k,v] of Object.entries(houseSeats?.seats||{})){const st=k.split('-')[0];(house[st]=house[st]||[]).push({seat:k,...v});}
  for(const st in house)house[st].sort((a,b)=>seatNo(a.seat)-seatNo(b.seat));
  // Announcements (public/race-2028-congress.json seats): by state for the Senate, by seat (CA-7) for the House.
  const running={senate:{},house:{}},challengers={senate:{},house:{}};
  for(const a of cur?.seats||[]){
    if(!a?.state||!a.name)continue;
    const ch=a.chamber==='house'?'house':'senate',key=ch==='house'?`${a.state}-${Number(a.district)||0}`:a.state;
    if(a.kind==='challenger')(challengers[ch][key]=challengers[ch][key]||[]).push(a);
    else if(a.kind==='running'||a.kind==='retiring')running[ch][key]={...a,status:a.kind==='retiring'?'no':'yes'};
  }
  return {sen,house,running,challengers,checked:cur?.checked||''};
}
// Adds the district shapes' facts to the model: whether to draw districts, and which states redrew after the Census map.
export function withDistricts(m,dist){
  if(!m)return m;const ok=!!(dist?.districts&&Object.keys(dist.districts).length);
  return {...m,hasDistricts:ok,redrawn:ok?dist.redrawn||{}:{},redrawnSource:dist?.redrawnSource||''};
}
export function counts(list){const c={D:0,R:0,I:0,pending:0,total:list.length};for(const x of list){if(x.pending)c.pending++;else if(c[x.party]!=null)c[x.party]++;}return c;}

const src=x=>x?.url?`<a href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.source)}</a>`:esc(x?.source||'');
function who(p,ids){
  const linked=!!(p.id&&ids.has(p.id));
  return `<span class="cg-dot ${esc(p.party)}"></span>${linked?`<a href="#${esc(p.id)}">${esc(p.name)}</a>`:esc(p.name)} <span class="cg-m">${esc(p.party)}</span>${linked?'':` <span class="cg-wait" title="This person's records haven't been read yet. Unknown, not a clean record.">Waiting</span>`}`;
}
// Who is running for a seat in 2028: the seat holder once they say they're running again, then announced challengers.
// Only dated announcements count, so a seat with none has no candidates yet (unknown, not "nobody").
export function candidates(m,chamber,key){
  const holder=chamber==='senate'?m.sen[key]:(m.house[String(key).split('-')[0]]||[]).find(y=>y.seat===key);
  const r=m.running[chamber]?.[key],out=[];
  if(r&&r.status!=='no'&&holder&&!holder.pending)out.push({...holder,kind:'running',quote:r.quote,date:r.date,source:r.source,url:r.url});
  for(const c of m.challengers[chamber]?.[key]||[])out.push({...c,kind:'challenger'});
  return out;
}
// A seat's color: the party of its announced 2028 candidates, split when both parties have one, gray when none has.
export function partyFill(list){
  const ps=[...new Set(list.map(c=>c.party))];
  if(!ps.length)return 'var(--cg-none)';if(ps.length>1)return 'var(--cg-split)';
  return ps[0]==='D'?'var(--cg-D)':ps[0]==='R'?'var(--cg-R)':'var(--cg-I)';
}
const candHTML=(c,ids)=>`<div class="cg-ch">${who(c,ids)}<div class="cg-m">${c.kind==='running'?'Running for re-election':'Announced a run'}, ${fmtDate(c.date)} · ${src(c)}</div>${c.quote?`<blockquote>“${esc(c.quote)}”</blockquote>`:''}</div>`;
// One seat's panel: who is running there in 2028, then one quiet line on who holds it now.
function seatPanel(m,chamber,key,ids,title){
  const list=candidates(m,chamber,key);
  const holder=chamber==='senate'?m.sen[key]:(m.house[String(key).split('-')[0]]||[]).find(y=>y.seat===key);
  const r=m.running[chamber]?.[key];
  let now='';
  if(holder?.pending)now='The 2026 race for this seat isn\'t called yet.';
  else if(holder){const nm=holder.id&&ids.has(holder.id)?`<a href="#${esc(holder.id)}">${esc(holder.name)}</a>`:esc(holder.name);
    now=`Held now by ${nm} (${esc(holder.party)}). ${r?.status==='no'?`Not running again: ${fmtDate(r.date)} · ${src(r)}.`:r?'':'They haven\'t said whether they\'ll run again.'}`;}
  return `${title}
<div class="cg-row"><div class="cg-l">Running in 2028</div><div>${list.length?list.map(c=>candHTML(c,ids)).join(''):'<span class="cg-none-yet">No one has announced a run yet.</span>'}</div></div>
${now?`<p class="cg-m cg-now">${now}</p>`:''}`;
}
export function senatePanel(m,st,ids=new Set()){
  const name=STATES[st]||st;
  if(!m.sen[st])return `<h3>${esc(name)}</h3><p class="cg-m">No Senate race here in 2028. This state's senators are up in 2026 or 2030.</p>`;
  return seatPanel(m,'senate',st,ids,`<h3>${esc(name)} <span class="cg-tag">Senate · ${fmtDate(ELECTION)}</span></h3>`);
}
const redrawNote=(m,st)=>m.redrawn?.[st]&&m.hasDistricts?`<p class="cg-m cg-warn">District lines may be out of date: ${esc(m.redrawn[st])} (<a href="${esc(m.redrawnSource)}" target="_blank" rel="noopener">Ballotpedia</a>), after the Census map this one is drawn from.</p>`:'';
// A House district's panel, or (no district picked) the state's seats that have a 2028 candidate.
export function housePanel(m,st,ids=new Set(),seat=null){
  const name=STATES[st]||st,h=m.house[st]||[];
  if(!h.length)return `<h3>${esc(name)}</h3><p class="cg-m">No voting House seat.</p>`;
  if(seat)return seatPanel(m,'house',seat,ids,`<h3>${esc(seatLabel(seat))} <span class="cg-tag">${esc(name)} · House · ${fmtDate(ELECTION)}</span></h3>`)+redrawNote(m,st);
  const withC=h.filter(x=>candidates(m,'house',x.seat).length);
  return `<h3>${esc(name)} <span class="cg-tag">House · ${h.length} seat${h.length>1?'s':''}</span></h3>
<p class="cg-m">Every seat is up on ${fmtDate(ELECTION)}. ${withC.length?`A candidate has announced in ${withC.length} of ${h.length}.`:`No one has announced a run for any of them yet.`}</p>
${withC.length?`<ol class="cg-list">${withC.map(x=>`<li data-seat="${esc(x.seat)}"><span class="cg-seat">${esc(seatLabel(x.seat))}</span><span>${candidates(m,'house',x.seat).map(c=>candHTML(c,ids)).join('')}</span></li>`).join('')}</ol>`:''}${redrawNote(m,st)}`;
}
// Map colors. Senate: a state with a 2028 race takes the color of its announced candidates; no race or none
// announced stays gray. House: each district the same way (or, without district shapes, the state's candidates).
export function stateFill(m,view,st){
  if(view==='senate')return m.sen[st]?partyFill(candidates(m,'senate',st)):'var(--cg-none)';
  return partyFill((m.house[st]||[]).flatMap(x=>candidates(m,'house',x.seat)));
}
export function seatFill(m,key){return partyFill(candidates(m,'house',key));}
export function summary(m,view){
  if(view==='senate'){const ks=Object.keys(m.sen),n=ks.filter(k=>candidates(m,'senate',k).length).length;
    return `<b>${ks.length} Senate seats</b> are up in 2028. A candidate has announced in ${n} so far.`;}
  const all=Object.values(m.house).flat(),n=all.filter(x=>candidates(m,'house',x.seat).length).length;
  return `<b>All ${all.length} House seats</b> are up in 2028. A candidate has announced in ${n} so far.`;
}
const KEY='<span><i style="background:var(--cg-D)"></i>Democratic candidate announced</span><span><i style="background:var(--cg-R)"></i>Republican candidate announced</span><span><i style="background:var(--cg-split)"></i>Both parties</span>';
const LEGEND={senate:KEY+'<span><i style="background:var(--cg-none)"></i>No candidate announced yet, or no Senate race</span>',
  house:KEY+'<span><i style="background:var(--cg-none)"></i>No candidate announced yet</span>',
  district:KEY+'<span><i style="background:var(--cg-none)"></i>No candidate announced yet</span><span class="cg-m">Each shape is one House district</span>'};
const legendFor=(m,view)=>LEGEND[view==='house'&&m.hasDistricts?'district':view];

export function congressHTML(m,geo,view='senate',ids=new Set(),dist=null){
  const head=`${SWITCH('cong')}<div class="page-eyebrow">THE 2028 CONGRESSIONAL RACES</div><h1>Who's up for election in Congress in 2028</h1>`;
  if(!m||!geo?.states)return `<section class="section" id="cg">${head}<p class="r28-empty">Waiting: the seat data or the map didn't load.</p></section>`;
  const paths=Object.entries(geo.states).map(([st,g])=>`<path data-st="${esc(st)}" d="${esc(g.d)}" style="fill:${stateFill(m,view,st)}" tabindex="0" role="button" aria-label="${esc(STATES[st]||st)}"></path>`).join('');
  // With district shapes (public/us-districts.json), the House view draws every district under the state borders.
  const dists=m.hasDistricts?`<g class="cg-dists">${Object.entries(dist.districts).map(([k,g])=>`<path data-seat="${esc(k)}" data-st="${esc(k.split('-')[0])}" d="${esc(g.d)}" style="fill:${seatFill(m,k)}" aria-label="${esc(seatLabel(k))}"></path>`).join('')}</g>`:'';
  return `<section class="section" id="cg">${head}
<p class="intro">On ${fmtDate(ELECTION)}, every House seat and a third of the Senate are on the ballot along with the presidential race. Hover over a state${m.hasDistricts?' or a House district':''} (tap it on a phone) to see who is running there in 2028. Seats stay gray until someone announces.</p>
<div class="cg-bar"><div class="cg-seg" role="group" aria-label="Chamber"><button type="button" data-cg-view="senate" aria-pressed="${view==='senate'}">Senate</button><button type="button" data-cg-view="house" aria-pressed="${view==='house'}">House</button></div><p class="cg-sum">${summary(m,view)}</p></div>
<div class="cg-wrap"><div class="cg-mapbox"><svg viewBox="0 0 975 610" class="cg-map${m.hasDistricts?' has-dists':''}" data-view="${view}" role="group" aria-label="Map of the United States">${dists}<g class="cg-states">${paths}</g></svg><div class="cg-legend">${legendFor(m,view)}</div></div><aside class="cg-panel" aria-live="polite"><p class="cg-hint">Pick a state on the map to see who's up in 2028.</p></aside></div>
<p class="cg-foot small muted">A candidate counts once they announce with a dated source: a seat holder saying they'll run again, or a challenger launching a run. Gray means no one has announced yet, not that no one will run. Who holds each seat now: the Senate as it sits, the 2026 special elections in Florida and Ohio, and who won each House seat on Nov. 3, 2026. "Waiting" means the site hasn't read that person's records yet. Hand-checked ${fmtDate(m.checked)}. Map: US Census Bureau boundaries${m.hasDistricts?', House districts as drawn for the 2026 elections (Census, Jan. 1, 2026)':''}.</p></section>`;
}

const json=u=>fetch(u,{cache:'no-cache'}).then(r=>r.ok?r.json():null).catch(()=>null);
export function renderCongress(app,ids){
  app.innerHTML=`<section class="section" id="cg">${SWITCH('cong')}<p class="muted">Loading the 2028 Congressional races…</p></section>`;
  Promise.all(['/senate.json','/house-seats.json','/race-2028-congress.json','/us-states.json','/us-districts.json'].map(json)).then(([sen,hs,cur,geo,dist])=>{
    if(!location.hash.startsWith('#race-2028-congress'))return;
    const m=withDistricts(sen&&hs?congressModel(sen,hs,cur):null,dist);
    let view=sessionStorage.getItem('cg-view')==='house'?'house':'senate',sel=null,seat=null;
    app.innerHTML=congressHTML(m,geo,view,ids,dist);if(!m||!geo?.states)return;
    const root=app.querySelector('#cg'),panel=root.querySelector('.cg-panel'),svg=root.querySelector('.cg-map');
    // In the House view with district shapes, a district is what you point at; elsewhere it's the state.
    const target=e=>view==='house'&&m.hasDistricts?e.target.closest('path[data-seat]'):e.target.closest('.cg-states path[data-st]');
    const show=(st,k=null)=>{sel=st;seat=k;
      root.querySelectorAll('.cg-states path').forEach(p=>p.classList.toggle('on',p.dataset.st===st));
      root.querySelectorAll('.cg-dists path').forEach(p=>p.classList.toggle('on',p.dataset.seat===k));
      panel.innerHTML=view==='senate'?senatePanel(m,st,ids):housePanel(m,st,ids,k);
      const li=k&&panel.querySelector(`li[data-seat="${k}"]`);
      if(li&&panel.scrollHeight>panel.clientHeight)panel.scrollTop=li.offsetTop-panel.clientHeight/2;else panel.scrollTop=0;};
    const setView=v=>{view=v;sessionStorage.setItem('cg-view',v);svg.dataset.view=v;
      root.querySelectorAll('[data-cg-view]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.cgView===v)));
      root.querySelectorAll('.cg-states path').forEach(p=>{p.style.fill=stateFill(m,v,p.dataset.st);});
      root.querySelector('.cg-sum').innerHTML=summary(m,v);root.querySelector('.cg-legend').innerHTML=legendFor(m,v);if(sel)show(sel,v==='house'?seat:null);};
    const hover=matchMedia('(hover:hover)');
    const pick=p=>p&&show(p.dataset.st,p.dataset.seat||null);
    root.addEventListener('mouseover',e=>{const p=target(e);if(p&&hover.matches&&(p.dataset.seat||p.dataset.st)!==(seat||sel))pick(p);});
    root.addEventListener('focusin',e=>{const p=e.target.closest('.cg-states path[data-st]');if(p)show(p.dataset.st);});
    root.addEventListener('click',e=>{const p=target(e);if(p){pick(p);if(!hover.matches&&innerWidth<=860)panel.scrollIntoView({behavior:'smooth',block:'nearest'});return;}
      const b=e.target.closest('.cg-seg [data-cg-view]');if(b)setView(b.dataset.cgView);});
  });
}
