// "Summary: Stance on Mainstream Issues" on the Ideology tab (Dec. 10, 2026, the owner's list and labels). Each issue
// reads one of the alignment questions (public/questions.json) the site already keeps a record on, with the same points
// (public/question-scores.js). Shown, never scored.
//   support      the question's side (index into its sides) that supports the issue
//   bills, why   only the coded bills whose title (bills) or plain-English reason (why) matches count (the issue is narrower than its question); the matching
//                bill ids are listed in public/mainstream-issues.json (scripts/build-question-record.mjs), so the page
//                doesn't need the whole question-meta.json for the counts
//   none         no question on the site covers it yet: "Not tracked yet"
// Marks: 3 points or more (MIN_POINTS, as a question's stance) and a stance of ±0.2 toward one side is Supports or Opposes;
// under 3 points it's Leans supports / Leans opposes (approved Dec. 10, 2026); between ±0.2 it's Mixed record; nothing on
// record is "No evidence yet", never an X.
import {creditItems,recordPoints,stanceOf,familyOf,billOf,billLink,rollUrl,MIN_POINTS} from './question-scores.js';

export const MAINSTREAM_ISSUES={
  liberal:[
    {label:'M4A',q:'single-payer',support:0},
    {label:'Abolish ICE',q:'abolish-ice',support:0},
    {label:'Cancel Student Debt',none:true},
    {label:'Wealth Tax for Billionaires',q:'tax-the-rich',support:0,approx:'Closest question: "Should taxes on the wealthy go up?", which is broader than a wealth tax'},
    {label:'Arms Embargo on Israel',q:'arms-human-rights',support:0,bills:'israel|palestinian',approx:'Only the bills on arms for Israel coded to "Should arms sales be restricted to countries accused of human rights abuses?"'},
    {label:'Raise Minimum Wage $15+',q:'minimum-wage',support:0,approx:'From the question "Should the federal minimum wage go up?"; the $15 level isn\'t checked'},
    {label:'Moratorium on Data Center Construction',q:'data-center-ban',support:0},
    {label:'Abolish the Filibuster',q:'end-filibuster',support:0},
    {label:'Free-Tuition College',q:'free-college',support:0},
    {label:'End Citizens United',q:'donation-limits',support:0,bills:'constitution',approx:'Only the constitutional amendments on campaign money coded to "Should there be a limit on how much one donor can give a candidate?"'},
    {label:'Ban Congressional Stock Trading',q:'congress-stock-trading',support:1},
    {label:'Recognize Gaza Genocide',none:true},
    {label:'Federally legalize Marijuana',q:'marijuana',support:0,approx:'From the question "Should marijuana be legal?", which also counts medical-marijuana and decriminalization bills'},
    {label:'Expand the Court',q:'court-reform',support:0,why:'from 9 to 13|nine justices|adding seats',approx:'Only the bills on the number of Supreme Court seats coded to "Should the Supreme Court get more seats and term limits for justices?" (the term-limit bills don\'t count)'},
    {label:'Ban on Semi-Automatic Weapons',q:'assault-weapons',support:0,why:'semiautomatic|bans new assault weapons',approx:'Only the bans on semiautomatic or assault weapons coded to "Should the federal government ban assault weapons or buy them back?" (magazine limits, buybacks and taxes don\'t count)'},
  ],
  conservative:[
    {label:'Ban Transgenderism in Sports',none:true},
    {label:'Deport All Undocumented Immigrants (Regardless of No Criminal Record)',none:true},
    {label:'Abolish the Department of Education',q:'abolish-education-dept',support:0},
    {label:'End Critical Race Theory in Every School',q:'critical-race-theory',support:1},
    {label:'Require Ten Commandments displays in schools',none:true},
    {label:'Finish the southern border wall',q:'border-wall',support:0},
    {label:'Federalize Voter ID law',q:'voter-id',support:0,approx:'From the question "Should voters have to show a photo ID?"'},
    {label:'Stop U.S. aid to Ukraine',q:'ukraine-aid',support:1},
    {label:'End Birth Right Citizenship',q:'birthright-citizenship',support:1},
    {label:'More Drilling and "Energy Dominance"',q:'offshore-drilling',support:0,approx:'From the question "Should the U.S. expand offshore oil drilling?", the drilling question with the most coded bills'},
    {label:'Eliminate Tax on Tips and Overtime',none:true},
    {label:'National concealed carry',q:'gun-purchase-limits',support:1,why:'concealed',approx:'Only the concealed-carry reciprocity bills coded to "Should buying a gun come with more restrictions than it does now?"'},
  ]};
export const issueKey=it=>it.label;
const ALL=()=>[...MAINSTREAM_ISSUES.liberal,...MAINSTREAM_ISSUES.conservative];

// The bills that count for each narrowed issue, from the question meta ({question: {bill: [side, why, title]}}):
// {issue: {bill id: title}}, the title so a bill reintroduced in a later Congress counts once (familyOf).
export function issueBills(meta){
  const out={};
  for(const it of ALL())if(it.bills||it.why){const re=new RegExp(it.bills||it.why,'i'),col=it.bills?2:1;out[issueKey(it)]=Object.fromEntries(Object.keys(meta?.[it.q]||{}).filter(b=>re.test(String(meta[it.q][b]?.[col]||''))).sort().map(b=>[b,String(meta[it.q][b]?.[2]||'')]));}
  return out;
}

// One issue's mark. st: the person's stance on the question (personStances), ev: their record items on it
// ([[ref, kind, date, side]]), bills: the ids that count for a narrowed issue, metaQ: the question's meta, when loaded
// (only for the sources' titles and families).
export function issueMark(it,{st=null,ev=[],bills=null,metaQ=null}={}){
  if(it.none)return {mark:'untracked',pts:0,against:0,n:0};
  let a,b,n;
  if(it.bills||it.why){
    const B=bills||{},raw=(ev||[]).filter(([ref])=>billOf(ref) in B).map(([ref,kind,date,side])=>({ref,kind,date,side}));
    const family=id=>familyOf(id,B[id]??metaQ?.[id]?.[2]),r=recordPoints(raw,{family});a=r.a;b=r.b;n=creditItems(raw,{family}).length;
  }else{a=st?.a||0;b=st?.b||0;n=null;}
  const pts=Math.round((it.support===0?a:b)*10)/10,against=Math.round((it.support===0?b:a)*10)/10,x=stanceOf(a,b);
  let mark;
  if(a+b<=0)mark='none';
  else if(x.s==null)mark=pts>against?'lean-yes':pts<against?'lean-no':'mixed';
  else{const t=it.support===0?x.s:-x.s;mark=t>=0.2?'yes':t<=-0.2?'no':'mixed';}
  return {mark,pts,against,n};
}
export function issueMarks({stances={},evidence={},bills={}}={}){
  const one=it=>({...it,...issueMark(it,{st:stances[it.q],ev:evidence?.[it.q],bills:bills[issueKey(it)]})});
  return {liberal:MAINSTREAM_ISSUES.liberal.map(one),conservative:MAINSTREAM_ISSUES.conservative.map(one)};
}

// The record behind one issue, for its open row: statements, group ratings, then sponsored bills, votes and
// cosponsorships, newest first, the issue's leading side first. Each: {forIssue, text, date, url, link}.
const KIND={s:'Sponsored',c:'Cosponsored',y:'Voted yes on',n:'Voted no on',vote:'Voted on',state:'State vote on',act:'Official act'};
export function issueSources(it,{st=null,ev=[],bills=null,metaQ={}}={}){
  if(it.none)return [];
  const keep=it.bills||it.why?(bills||{}):null,family=id=>familyOf(id,metaQ?.[id]?.[2]);
  const raw=(ev||[]).filter(([ref])=>!keep||billOf(ref) in keep).map(([ref,kind,date,side])=>({ref,kind,date,side}));
  const rank={s:0,y:1,n:1,vote:1,c:2};
  const items=creditItems(raw,{family}).sort((x,y)=>(rank[x.kind]??3)-(rank[y.kind]??3)||String(y.date).localeCompare(String(x.date))).map(c=>{
    const bill=billOf(c.ref),m=metaQ?.[bill]||[],L=billLink(bill),roll=String(c.ref).split('#')[1];
    const what=m[1]&&!/^Coded automatically/.test(m[1])?String(m[1]):(m[2]||L.label);
    return {forIssue:c.side===it.support,text:`${KIND[c.kind]||c.kind}: ${what}`,date:c.date,url:roll?rollUrl(roll):L.url,link:L.label.replace(/ \(\d+th Congress\)/,'')};});
  const said=keep?[]:(st?.statements||[]).filter(x=>x.status!=='cancelled').map(x=>({forIssue:x.side===it.support,said:true,text:String(x.why||'').replace(/\s+/g,' ').trim(),date:x.date,url:x.src?.u||null,link:'Source'}));
  const rated=keep?[]:(st?.ratings||[]).map(r=>({forIssue:r.side===it.support,text:`Rated ${r.grade||`${r.score}%`} by ${r.org}${r.year?`, ${r.year}`:''}`,date:'',url:r.url||null,link:'Scorecard'}));
  const all=[...said,...rated,...items],lead=/no$/.test(issueMark(it,{st,ev,bills,metaQ}).mark)?false:true;
  return all.sort((x,y)=>(x.forIssue===lead?0:1)-(y.forIssue===lead?0:1));
}

export const MARK_ICON={yes:'✓','lean-yes':'✓',no:'✕','lean-no':'✕',mixed:'◐',none:'–',untracked:'○'};
export const MARK_WORD={yes:'Supports','lean-yes':'Leans supports',no:'Opposes','lean-no':'Leans opposes',mixed:'Mixed record',none:'No evidence yet',untracked:'Not tracked yet'};
export function issueTally(marks){
  const all=[...marks.liberal,...marks.conservative],c=k=>all.filter(x=>k.includes(x.mark)).length;
  return {supports:c(['yes','lean-yes']),opposes:c(['no','lean-no']),mixed:c(['mixed']),none:c(['none','untracked'])};
}
export const hasEvidence=x=>!['none','untracked'].includes(x.mark);
export {MIN_POINTS};
