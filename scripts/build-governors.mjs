// The Governors page (since Dec. 8, 2026, the owner's call): all 50 governors, graded where the records and the rules
// allow and "waiting" everywhere else (unknown is not none). Reads:
//   data/pulse-governors-top3.json   each governor's Top 3 Issues from their press releases (America's Political Pulse,
//                                    npm run pulse:governors -- --top3, needs PULSE_KEY): shown only, not a grade
//   data/governor-actions.json       their signatures and vetoes on the bills the site already scores or tags, read by hand
//   public/state-pvp.json            the state bills Working Families First scores (Iowa, Maryland)
//   data/question-state-acts.json    the state bills tagged to the alignment questions (for Ideology's stances)
// Rule G1 (approved Dec. 8, 2026): a signature counts 1 toward the bill's side, a veto (or pocket veto) 1.5 toward the
// other side, a bill let become law unsigned 0. Working Families First uses it with the Congress formula and minimums
// (Scores/06_WORKING_FAMILIES_FIRST.md, Governors). Ideology, Trustworthy, Effectiveness, Big Money Independence and
// Ethics Record show what they're waiting for: their governor rules or state records aren't in yet.
// Writes public/governors.json.
//   npm run governors
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {gradeMark,MIN_PVP_ACTIONS} from '../public/grades.js';
import {PEOPLE_FIRST} from '../public/six-scores.js';

const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
export const OUT='public/governors.json';
export const G1={signed:1,vetoed:1.5,pocket:1.5,unsigned:0};
export const STATE_NAMES={AL:'Alabama',AK:'Alaska',AZ:'Arizona',AR:'Arkansas',CA:'California',CO:'Colorado',CT:'Connecticut',DE:'Delaware',FL:'Florida',GA:'Georgia',HI:'Hawaii',ID:'Idaho',IL:'Illinois',IN:'Indiana',IA:'Iowa',KS:'Kansas',KY:'Kentucky',LA:'Louisiana',ME:'Maine',MD:'Maryland',MA:'Massachusetts',MI:'Michigan',MN:'Minnesota',MS:'Mississippi',MO:'Missouri',MT:'Montana',NE:'Nebraska',NV:'Nevada',NH:'New Hampshire',NJ:'New Jersey',NM:'New Mexico',NY:'New York',NC:'North Carolina',ND:'North Dakota',OH:'Ohio',OK:'Oklahoma',OR:'Oregon',PA:'Pennsylvania',RI:'Rhode Island',SC:'South Carolina',SD:'South Dakota',TN:'Tennessee',TX:'Texas',UT:'Utah',VT:'Vermont',VA:'Virginia',WA:'Washington',WV:'West Virginia',WI:'Wisconsin',WY:'Wyoming'};
const round1=x=>Math.round(x*10)/10;
// The side a governor's action takes: a signature the bill's own side, a veto the other one, unsigned none.
export const sideTaken=(action,billSide,sides)=>G1[action]?(action==='signed'?billSide:sides.find(s=>s!==billSide)):null;

// Working Families First by rule G1: each action on a scored bill counts |score| ÷ 100 × its weight, for the side it takes.
export function governorWff(actions,pvpBills){
  const rows=[];let people=0,profit=0;
  for(const a of actions){const b=pvpBills[a.bill];if(!b)continue;
    const side=sideTaken(a.action,b.side,['people','profit']);if(!side)continue;
    const pts=Math.abs(b.score)/100*G1[a.action];if(side==='people')people+=pts;else profit+=pts;
    rows.push({...a,title:b.title,side,billSide:b.side,points:round1(pts),worker:b.worker,business:b.business});}
  const n=rows.length,bills=new Set(rows.map(r=>r.bill)).size,F=PEOPLE_FIRST.firm;
  const raw=n>=MIN_PVP_ACTIONS&&people+profit>0?round1(people/(people+profit)*100):null,firm=n>=F.actions&&bills>=F.bills;
  return {pct:firm?raw:null,mark:firm&&raw!=null?gradeMark(raw):null,provisional:raw!=null&&!firm?raw:null,n,bills,nPeople:rows.filter(r=>r.side==='people').length,rows,
    why:raw==null?(n?`Needs at least ${MIN_PVP_ACTIONS} scored actions (${n} so far)`:null):firm?null:`Provisional: ${n} scored action${n===1?'':'s'} on ${bills} bill${bills===1?'':'s'}; a grade needs ${F.actions} actions on ${F.bills} bills`};
}
// Ideology's stances from their actions on tagged bills (G1 points; a question needs 3 points for a stance, as in Congress).
export function governorStances(actions,tags,questions){
  const by={};
  for(const a of actions){const t=tags.get(a.bill);if(!t)continue;
    for(const [q,side] of t){const qq=questions.get(q);if(!qq)continue;const taken=sideTaken(a.action,side,[0,1]);if(taken==null)continue;
      (by[q]??={id:q,label:qq.label||qq.q,cat:qq.cat,pts:[0,0],bills:[]});by[q].pts[taken]+=G1[a.action];by[q].bills.push({...a,side:taken});}}
  const list=Object.values(by).map(x=>({...x,stance:x.pts[0]+x.pts[1]>=3?(x.pts[0]>=x.pts[1]?0:1):null}));
  return {questions:list,withStance:list.filter(x=>x.stance!=null).length,categories:new Set(list.filter(x=>x.stance!=null).map(x=>x.cat)).size};
}

// Titles for tagged bills that aren't scored: from the evidence lines in public/question-state.json ("CO HB1121 (2024): Title").
export function billTitles(qs){
  const out=new Map();
  for(const qq of Object.values(qs?.people||{}))for(const list of Object.values(qq))for(const e of list){
    const m=/^([A-Z]{2}) ([A-Z]+\d+) \((\d{4})\): (.+)$/.exec(String(e?.[3]||''));if(m&&!out.has(`${m[1]}-${m[2]}-${m[3]}`))out.set(`${m[1]}-${m[2]}-${m[3]}`,m[4]);}
  return out;
}
export function buildGovernors({root=ROOT,today=new Date().toISOString().slice(0,10)}={}){
  const R=f=>{try{return JSON.parse(fs.readFileSync(path.join(root,f),'utf8'));}catch{return null;}};
  const top=R('data/pulse-governors-top3.json'),check=R('data/pulse-governors-check.json'),acts=R('data/governor-actions.json')||{governors:{}};
  const pvp=R('public/state-pvp.json')?.bills||{},Q=R('public/questions.json')||{questions:[]},sa=R('data/question-state-acts.json')||{people:{}};
  const questions=new Map(Q.questions.map(q=>[q.id,q])),tags=new Map(),titles=billTitles(R('public/question-state.json'));
  for(const qs of Object.values(sa.people))for(const [q,list] of Object.entries(qs))for(const [side,key] of list){const t=tags.get(key)||[];if(!t.some(x=>x[0]===q))t.push([q,side]);tags.set(key,t);}
  const pvpStates=new Set(Object.keys(pvp).map(k=>k.split('-')[0])),tagStates=new Set([...tags.keys()].map(k=>k.split('-')[0]));
  const src=(top?.governors||check?.governors||[]);
  const governors=src.filter(g=>STATE_NAMES[g.state]).map(g=>{
    const st=g.state,a=acts.governors[st]&&acts.governors[st].name===g.name?acts.governors[st]:null,actions=a?.actions||[];
    const wff=pvpStates.has(st)?governorWff(actions,pvp):null,ideo=governorStances(actions,tags,questions);
    const t=top?.governors?.find(x=>x.state===st);
    const topIssues=t?{read:t.read,n:t.n,src:t.src,enough:t.enough,top:t.top,bySrc:t.bySrc,subs:t.subs,examples:t.examples,oldest:t.oldest,newest:t.newest,skipped:t.skipped||null}:null;
    const name=STATE_NAMES[st];
    return {id:st.toLowerCase(),state:st,wffState:!!wff,stateName:name,name:g.name,party:g.party,since:a?.since||null,
      actions:actions.map(x=>({...x,title:pvp[x.bill]?.title||titles.get(x.bill)||null,questions:(tags.get(x.bill)||[]).map(([q,side])=>{const t=sideTaken(x.action,side,[0,1]);return {id:q,label:questions.get(q)?.label||q,side:questions.get(q)?.sides?.[side]||null,taken:t==null?null:questions.get(q)?.sides?.[t]||null};})})),
      actionsNote:a?.note||null,unconfirmed:a?.unconfirmed||[],
      topIssues,
      scores:{
        ideology:ideo.questions.length?{status:'waiting',ideo,why:`Not placed yet: stances on ${ideo.withStance} of the 15 questions a lean needs, from ${actions.filter(x=>tags.has(x.bill)).length} tagged bills signed or vetoed`}
          :{status:'waiting',why:tagStates.has(st)?`${name} bills are tagged to the questions, but ${g.name}'s signatures and vetoes on them aren't read yet`:`${name}'s bills aren't tagged to the questions yet`},
        word:{status:'waiting',why:'Campaign promises and fact-checks not collected yet'},
        showsup:{status:'norule',why:'Governors cast no roll calls; a governor formula is waiting for approval'},
        unbought:{status:'waiting',why:`${name}'s campaign finance records not read yet`},
        aboveboard:{status:'waiting',why:`${name}'s ethics, disclosure and court records not read yet`},
        peoplefirst:wff?(wff.n?{status:wff.pct!=null?'graded':'provisional',...wff,why:wff.why||`${wff.nPeople} of ${wff.n} bills ${g.name.split(' ').pop()} signed or vetoed went the working-people way`}
          :{status:'waiting',why:`None of ${name}'s scored bills has a confirmed action by ${g.name} yet`})
          :{status:'waiting',why:`${name} has no bills scored from its own records of who was for and against them yet`},
      }};
  }).sort((x,y)=>x.stateName.localeCompare(y.stateName));
  return {about:'All 50 governors for the Governors page: Top 3 Issues from their press releases (America\'s Political Pulse), Working Families First from their signatures and vetoes by rule G1, and what each other score is waiting for. Written by npm run governors (scripts/build-governors.mjs).',
    built:today,rule:acts.rule||null,statementsSince:top?.since||null,statementsChecked:top?.checked||null,min:top?.min||15,minIssue:3,
    credit:'America\'s Political Pulse (Westwood and Lelkes, 2024), CC BY 4.0',governors};
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const out=buildGovernors();
  fs.writeFileSync(path.join(ROOT,OUT),JSON.stringify(out)+'\n');
  const G=out.governors,c=k=>G.filter(g=>g.scores.peoplefirst.status===k).length;
  console.log(`Governors: ${G.length}, ${G.filter(g=>g.topIssues?.enough).length} with a Top 3, Working Families First ${c('graded')} graded and ${c('provisional')} provisional. Wrote ${OUT}.`);
}
