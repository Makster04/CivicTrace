// The Governors page (since Dec. 8, 2026): #governors lists all 50, #governors-<state> opens one governor's page.
// Data: public/governors.json (scripts/build-governors.mjs). A governor casts no votes, so their record is the bills they
// sign or veto (rule G1: a signature counts 1, a veto 1.5). Scores without a governor rule or state records show what
// they're waiting for (unknown is not none).
import {topIssuesCard} from './top-issues.js';
import {gradeMark,gradeKey,pct1} from './grades.js';

const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const MONTHS=['Jan.','Feb.','March','April','May','June','July','Aug.','Sept.','Oct.','Nov.','Dec.'];
export const fmtDay=d=>{const m=/^(\d{4})-(\d{2})-(\d{2})/.exec(d||'');return m?`${MONTHS[+m[2]-1]} ${+m[3]}, ${m[1]}`:'—';};
const monthYear=d=>{const m=/^(\d{4})-(\d{2})/.exec(d||'');return m?`${MONTHS[+m[2]-1]} ${m[1]}`:'';};
const partyName=p=>p==='D'?'Democrat':p==='R'?'Republican':p==='I'?'Independent':p||'';
const ACTION={signed:'Signed',vetoed:'Vetoed',pocket:'Pocket veto',unsigned:'Became law unsigned'};
// The six scores in the order every profile shows them.
export const SIX=[['ideology','Ideology'],['word','Trustworthy'],['showsup','Effectiveness'],['unbought','Big Money Independence'],['aboveboard','Ethics Record'],['peoplefirst','Working Families First']];
const EMPTY={waiting:'Waiting',norule:'No rule yet'};

let FILE=null;
export const loadGovernors=()=>FILE||(FILE=fetch('/governors.json',{cache:'no-cache'}).then(r=>r.ok?r.json():null).catch(()=>null));

// One score tile: a letter when graded, "Provisional" and the number below the minimum, otherwise what it's waiting for.
export function scoreTile(key,label,x,href){
  const val=x.status==='graded'?`<b class="gr-${gradeKey(x.pct)}">${gradeMark(x.pct)}</b><span>${pct1(x.pct)}</span>`
    :x.status==='provisional'?`<b class="hc-prov">Provisional</b><span>${pct1(x.provisional)}</span>`
    :`<span class="hc-ng">${EMPTY[x.status]||'Waiting'}</span>`;
  return `<a class="hc-gt" data-six-tile="${key}" href="${href}" title="${esc(x.why||'')}"><div class="hc-gl">${esc(label)}</div><div class="hc-gv">${val}</div><div class="hc-gd">${esc(x.why||'')}</div></a>`;
}
const wffCell=x=>x.status==='graded'?`<b class="gr-${gradeKey(x.pct)}">${gradeMark(x.pct)}</b> <span class="small">${pct1(x.pct)}</span>`
  :x.status==='provisional'?`<b class="hc-prov">Provisional</b> <span class="small">${pct1(x.provisional)}</span>`:'<span class="muted small">Waiting</span>';
const catNames=Q=>Object.fromEntries((Q?.categories||[]).map(c=>[c.id,c.name]));
// Why a governor has no Top 3 yet, in a few words.
export function topGap(g){
  const t=g.topIssues;
  if(!t||(!t.read&&!t.skipped?.robotCheck))return 'Pulse has no statements from them yet';
  if(!t.read&&t.skipped?.robotCheck)return `Pulse has ${t.skipped.robotCheck}, but each is only a website's robot check`;
  return `${t.n} release${t.n===1?'':'s'} with a main issue so far`;
}

export function listHTML(file,Q,party=''){
  const cat=catNames(Q),G=file.governors,show=G.filter(g=>!party||g.party===party);
  const nTop=G.filter(g=>g.topIssues?.enough).length,nWff=G.filter(g=>g.wffState).length;
  const graded=G.filter(g=>SIX.some(([k])=>g.scores[k].status==='graded')).length;
  const rows=show.map(g=>{const t=g.topIssues;
    const top=t?.enough?t.top.map(([c,k])=>`<span class="gv-iss">${esc(cat[c]||c)} <span class="muted">${k}</span></span>`).join(''):`<span class="muted small">Not enough yet · ${esc(topGap(g))}</span>`;
    return `<a class="gv-row" href="#governors-${g.id}" data-state="${g.state}"><span class="gv-st mono">${g.state}</span><span class="gv-who"><b>${esc(g.name)}</b> <span class="chip ${esc(g.party)}">${esc(partyName(g.party))}</span><span class="gv-stn small muted">${esc(g.stateName)}</span></span><span class="gv-top">${top}</span><span class="gv-wff">${wffCell(g.scores.peoplefirst)}</span></a>`;}).join('');
  const f=(p,l)=>`<button type="button" class="gv-f${party===p?' on':''}" data-party="${p}" aria-pressed="${party===p}">${l}</button>`;
  return `<section class="section gv">
    <div class="page-eyebrow">STATE GOVERNMENTS</div><h1>Governors</h1>
    <p class="intro">All 50 governors, graded from the same kinds of public records as Congress where those records exist. A governor casts no votes, so their record is the bills they sign or veto: a signature counts 1, a veto 1.5. Most scores are still <b>waiting</b> for state records or a governor rule. Waiting means not read yet, never a clean record.</p>
    <div class="gv-stats"><div><b>${G.length}</b><span>governors</span></div><div><b>${nTop}</b><span>with a Top 3 issues</span></div><div><b>${nWff}</b><span>states with Working Families First bills</span></div><div><b>${graded}</b><span>with a letter grade on any score</span></div></div>
    <div class="gv-filters" role="group" aria-label="Party">${f('','All')}${f('D','Democrats')}${f('R','Republicans')}</div>
    <div class="gv-table"><div class="gv-head" aria-hidden="true"><span>State</span><span>Governor</span><span>Top 3 issues they talk about</span><span>Working Families First</span></div>${rows}</div>
    <p class="small muted gv-foot">Top 3 issues: from their press releases and statements since ${esc(monthYear(file.statementsSince))}, counted by the same rules as Congress (${esc(file.credit)}). Working Families First: ${esc(file.rule||'')} It covers Iowa and Maryland, the states whose bills are scored from their own records of who was for and against them. Updated ${esc(fmtDay(file.built))}.</p>
  </section>`;
}

function actionsTable(rows,{points=false}={}){
  if(!rows.length)return '';
  return `<div class="tablewrap"><table class="gv-acts"><thead><tr><th>Date</th><th>Bill</th><th>What they did</th>${points?'<th>Side it took</th><th class="r">Points</th>':'<th>Question it bears on</th>'}</tr></thead><tbody>${rows.map(r=>`<tr>
    <td class="mono nowrap">${esc(fmtDay(r.date))}</td>
    <td><a href="${esc(r.url)}" target="_blank" rel="noopener">${esc(r.bill.split('-').slice(1,2)[0])} (${esc(r.bill.split('-')[2])}) ↗</a><div class="small muted">${esc(r.title||'')}${r.as?` · ${esc(r.as)}`:''}</div></td>
    <td><span class="gv-act ${esc(r.action)}">${esc(ACTION[r.action]||r.action)}</span></td>
    ${points?`<td>${r.side==='people'?'Working people':'Corporate interests'}</td><td class="r mono">${r.points.toFixed(1)}</td>`:`<td class="small">${(r.questions||[]).map(q=>`${esc(q.label)}${q.taken?` (${esc(q.taken)}${r.action==='signed'?'':', by veto'})`:''}`).join('; ')||'—'}</td>`}
  </tr>`).join('')}</tbody></table></div>`;
}

export function profileHTML(g,file,Q){
  const cat=catNames(Q),w=g.scores.peoplefirst,t=g.topIssues,short=g.name.split(' ').pop();
  const signed=g.actions.filter(a=>a.action==='signed').length,vetoed=g.actions.filter(a=>a.action==='vetoed'||a.action==='pocket').length;
  const initials=g.name.replace(/[^A-Za-z .-]/g,'').split(/[ .-]+/).filter(Boolean).map(x=>x[0]).join('').slice(0,2).toUpperCase();
  const card=t?topIssuesCard(g.id,{people:{[g.id]:t},since:file.statementsSince,min:file.min,minIssue:file.minIssue},cat,{governor:true,why:t.n?'':topGap(g)}):'';
  const ex=t?.enough?`<section class="st2-card gv-ex" id="gov-releases"><header class="st2-ch"><span class="st2-ico" aria-hidden="true">📰</span><div><h3>Their latest releases on these issues</h3><p>Up to 3 per issue, newest first · links open the governor's own site</p></div></header>${t.top.map(([c])=>`<h4 class="st-sub">${esc(cat[c]||c)}</h4><ul class="gv-exl">${(t.examples?.[c]||[]).map(e=>`<li><span class="mono muted">${esc(fmtDay(e.date))}</span> <a href="${esc(e.url)}" target="_blank" rel="noopener">${esc(e.title||e.url)}</a></li>`).join('')}</ul>`).join('')}</section>`:'';
  const wffBody=w.rows?.length?`<p>${esc(w.why)}. ${w.status==='graded'?`${pct1(w.pct)} is a <b>${gradeMark(w.pct)}</b>.`:`The share so far is ${pct1(w.provisional)}, shown without a letter or a ranking.`}</p>${actionsTable(w.rows,{points:true})}`:`<p class="note">${esc(w.why)}. Waiting means not read yet, never a clean record.</p>`;
  const other=g.actions.filter(a=>!w.rows?.some(r=>r.bill===a.bill));
  const ideo=g.scores.ideology.ideo;
  return `<header class="phead profile-hero gv-hero" data-party="${esc(g.party)}">
    <div class="profile-main"><div class="profile-photo"><div class="gv-initials" aria-hidden="true">${esc(initials)}</div></div><div class="profile-identity">
      <div class="page-eyebrow">THE PUBLIC RECORD · GOVERNOR</div><h1>${esc(g.name)}</h1>
      <p class="profile-office">${esc(partyName(g.party))} · ${esc(g.stateName)} · Governor</p>
      <div class="row"><span class="chip ghost">Governor profile · scores filling in</span>${g.since?`<span class="small muted">Governor since ${esc(fmtDay(g.since))}</span>`:''}</div>
    </div><div class="profile-actions"><a class="profile-compare" href="#governors">All governors</a></div></div>
    <div class="profile-facts">
      <div class="profile-fact"><span>Scored or tagged bills signed</span><b>${g.actions.length?signed:'—'}</b></div>
      <div class="profile-fact"><span>Vetoed</span><b>${g.actions.length?vetoed:'—'}</b></div>
      <div class="profile-fact"><span>Press releases read</span><b>${t?.read??0}</b></div>
    </div>
    <p class="profile-period small muted">${g.actions.length?'Bills: the legislature\'s bill pages and LegiScan · ':'No signatures or vetoes read yet · '}Statements: America's Political Pulse${t?.oldest?`, ${esc(fmtDay(t.oldest))} to ${esc(fmtDay(t.newest))}`:''}</p>
  </header>
  <section class="profile-report" aria-label="Six measures from the public record"><div class="hc-rc hc-six">${SIX.map(([k,l])=>scoreTile(k,l,g.scores[k],k==='peoplefirst'?'#gov-wff':k==='ideology'&&ideo?'#gov-bills':'#gov-waiting')).join('')}</div>
    <p class="profile-coverage">Working Families First uses the governor rule approved Dec. 8, 2026: a signature counts 1 toward the bill's side, a veto 1.5 toward the other side, and the Congress minimum of 10 actions on 5 bills. The other scores wait for state records or a governor rule; none of them is a clean record.</p></section>
  <div class="gv-body">
    ${card}${ex}
    <section class="st2-card" id="gov-wff"><header class="st2-ch"><span class="st2-ico" aria-hidden="true">🛠️</span><div><h3>Working Families First</h3><p>The scored bills they signed or vetoed, and which side each took</p></div></header>${wffBody}
      <details class="st2-acc"><summary>How this is counted</summary><ul class="st-src">
        <li><b>Which bills:</b> state bills scored from the state's own records of which labor groups and which business groups were for and against them (the same as state legislators' Working Families First). So far that's Iowa and Maryland.</li>
        <li><b>Their action:</b> a signature takes the bill's own side and counts 1; a veto takes the other side and counts 1.5, since a veto stops a bill the legislature passed; a bill they let become law unsigned counts 0. A pocket veto counts as a veto. A bill passed in House and Senate versions counts once.</li>
        <li><b>Each bill</b> weighs its score ÷ 100, as in Congress. The share is the working-people points over all points.</li>
        <li><b>A minimum:</b> 10 actions on 5 bills for a letter grade. Below that it shows as provisional.</li></ul></details></section>
    ${other.length?`<section class="st2-card" id="gov-bills"><header class="st2-ch"><span class="st2-ico" aria-hidden="true">🖊️</span><div><h3>${w.rows?.length?'Other bills':'Bills'} they signed or vetoed</h3><p>Bills tagged to the issue questions · they'll count toward Ideology once a lean can be placed</p></div></header>
      ${ideo?`<p>Stances so far on ${ideo.withStance} question${ideo.withStance===1?'':'s'} (a stance needs 3 points: a signature counts 1, a veto 1.5). A lean needs stances on 15 questions across 5 categories, so ${esc(short)} isn't placed yet.</p>`:''}
      ${actionsTable(other)}${g.actionsNote?`<p class="small muted">${esc(g.actionsNote)}</p>`:''}</section>`:''}
    <section class="st2-card" id="gov-waiting"><header class="st2-ch"><span class="st2-ico" aria-hidden="true">⏳</span><div><h3>What the other scores are waiting for</h3><p>Not read yet is not the same as a clean record</p></div></header>
      <ul class="gv-wait">${SIX.filter(([k])=>!['graded','provisional'].includes(g.scores[k].status)).map(([k,l])=>`<li><b>${esc(l)}:</b> ${esc(g.scores[k].why)}.</li>`).join('')}</ul></section>
  </div>`;
}

// Renders #governors (sub empty) or one governor's page (#governors-md).
export async function renderGovernors(app,sub,Q){
  const hash=location.hash;
  app.innerHTML='<section class="section"><p class="muted">Loading governors…</p></section>';
  const file=await loadGovernors();
  if(location.hash!==hash)return;
  if(!file?.governors?.length){app.innerHTML='<section class="section"><h1>Governors</h1><p class="note">The governors file didn\'t load. Try refreshing the page.</p></section>';return;}
  if(sub){const g=file.governors.find(x=>x.id===sub);
    if(!g){app.innerHTML=`<section class="section"><div class="page-eyebrow">PAGE NOT FOUND</div><h1>No governor here</h1><p>No state matches <code>${esc(sub)}</code>. <a href="#governors">All governors</a></p></section>`;return;}
    document.body.dataset.party=['D','R'].includes(g.party)?g.party:'I';document.title=`${g.name}, Governor of ${g.stateName} · Public Ledger`;
    app.innerHTML=profileHTML(g,file,Q);return;}
  document.title='Governors · Public Ledger';
  let party='';const draw=()=>{app.innerHTML=listHTML(file,Q,party);
    app.querySelectorAll('.gv-f').forEach(b=>b.addEventListener('click',()=>{party=b.dataset.party;draw();}));};
  draw();
}
