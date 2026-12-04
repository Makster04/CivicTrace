// The Ethics Record's legal record, checked automatically (scripts/legal-check.mjs, public/legal-checks.js; since Dec. 3,
// 2026): who a record names, what's found, and what an automatic "no case found" gives the grade.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {names,namesOf,givenMatch,found,fecCases,houseEthicsList,conductList,withoutPanel,cmteKey,fecDecision,otherNamed} from '../scripts/legal-check.mjs';
import {applyLegalCheck,legalCheckOf} from '../public/legal-checks.js';
import {aboveBoard} from '../public/six-scores.js';
import {gradedPeople} from '../public/scoring.js';

const P=(name,short,id='x')=>({id,name,short});
test('legal check: a record names someone by last name with their first name, a form of it, or a title, never a namesake',()=>{
  assert.deepEqual(namesOf(P('Nicholas J. Begich III','Begich')),{last:'Begich',given:['nicholas','j']});
  assert.ok(givenMatch('Nick',['nicholas','j']));assert.ok(givenMatch('Bill',['william']));assert.ok(!givenMatch('Mike',['susan','m']),'a middle initial isn\'t a first name');
  const yes=[['Regarding Representative Mike Collins',P('Mike Collins','Collins')],['Regarding Representative Nick Begich',P('Nicholas J. Begich III','Begich')],
    ['OCE Report Regarding Rep. Sheila Cherfilus-McCormick',P('Sheila Cherfilus-McCormick','Cherfilus-McCormick')],['Representative Hill said',P('J. French Hill','Hill')],
    ['Senator James C. Justice – Public Letter of Admonition',P('James C. Justice','Justice')]];
  for(const [t,p] of yes)assert.equal(names(t,p),true,`${t} names ${p.name}`);
  const no=[['Regarding Representative Mike Collins',P('Susan M. Collins','Collins')],['referred to the Department of Justice',P('James C. Justice','Justice')],
    ['staff on Capitol Hill',P('J. French Hill','Hill')],['Sincerely, Chairman Michael Guest, Ranking Member Mark DeSaulnier',P('Michael Guest','Guest')],
    ['Occ Referral Regarding Rep Ronny Jackson',P('Jonathan L. Jackson','Jackson')],['the Green New Deal',P('Al Green','Green')]];
  for(const [t,p] of no)assert.equal(names(t,p),false,`${t} doesn't name ${p.name}`);
  // an FEC respondent: a committee with their name, or with no first name at all, or "Last, First"
  assert.ok(names('Jon Ossoff for Senate',P('Jon Ossoff','Ossoff'),undefined,{loose:true}));
  assert.ok(names('Ossoff, Thomas Jonathan',P('Jon Ossoff','Ossoff'),undefined,{loose:true}));
  assert.ok(names('COLLINS FOR SENATE',P('Susan M. Collins','Collins'),undefined,{loose:true}));
  assert.ok(!names('Adrian Smith for Congress',P('Jason Smith','Smith'),undefined,{loose:true}));
});

test('legal check: reads the committees\' lists and the FEC\'s cases, and finds what names them',()=>{
  const he=houseEthicsList('<div><h2 class="grid-section__list-title"> <a href="/press-releases/x/">Statement Regarding Representative Troy Nehls</a> </h2> <div><time datetime="Nov 23, 2026">Nov 23, 2026</time></div></div>');
  assert.deepEqual(he,[{title:'Statement Regarding Representative Troy Nehls',url:'https://ethics.house.gov/press-releases/x/',date:'2026-11-23'}]);
  assert.equal(conductList('<a href="/reports/investigations/occ-referral-regarding-rep-lance-gooden" hreflang="en">OCC Referral Regarding Rep. Lance Gooden</a>')[0].title,'OCC Referral Regarding Rep. Lance Gooden');
  const res={murs:[],admin_fines:[],adrs:[{no:'1142',name:'Jon Ossoff for Senate',respondents:['Jon Ossoff for Senate'],close_date:'2024-02-07T00:00:00',url:'/legal/alternative-dispute-resolution/1142/'}],total_adrs:1,total_murs:0,total_admin_fines:0};
  assert.equal(fecCases(res).complete,true);assert.equal(fecCases({...res,total_murs:300}).complete,false,'more cases than came back: not complete');
  const hits=found(P('Jon Ossoff','Ossoff','ossoff'),{items:{'senate-ethics':[{title:'Senator Jon Ossoff – Letter',url:'u',date:'2025-01-01',text:''}]},fecRes:res});
  assert.deepEqual(hits.map(h=>[h.source,h.date]),[['senate-ethics','2025-01-01'],['fec','2024-02-07']]);
  assert.deepEqual(found(P('Al Green','Green'),{items:{'house-ethics':[{title:'Statement',url:'u',text:'the Green New Deal'}]},fecRes:{murs:[],adrs:[],admin_fines:[]}}),[]);
});

test('legal check: "no case found" counts as a reviewed legal record with no case; a person\'s own review wins',()=>{
  const checks={searched:'the records',sources:[{t:'House Ethics',u:'https://ethics.house.gov/'}],people:{x:'2026-12-03'}};
  const p=applyLegalCheck({id:'x',name:'A B',ethics:[]},checks);
  assert.match(p.ethicsSearched,/^Searched automatically on Dec\. 3, 2026: the records\. No case found\. Court records and news coverage weren't searched\.$/);
  assert.equal(p.ethics[0].outcome,'None found');assert.equal(p.ethics[0].auto,true);
  const ab=aboveBoard(p,{});assert.notEqual(ab.why,'The legal record hasn\'t been reviewed yet');assert.equal(ab.parts.find(x=>x.key==='legal').points,-0);
  assert.equal(aboveBoard({id:'y',ethics:[]},{}).why,'The legal record hasn\'t been reviewed yet');
  const own={id:'x',ethicsSearched:'Searched by hand',ethics:[{title:'Case',status:'finding'}]};
  assert.equal(applyLegalCheck({...own},checks).ethicsSearched,'Searched by hand');
  assert.equal(legalCheckOf('z',checks),null);
  // the basic profiles get it too
  const people=gradedPeople({members:[]},{house:[{id:'x',name:'A B'}],legal:checks});assert.equal(people[0].ethics[0].outcome,'None found');
});

test('legal check: runs monthly on autopilot, an hour after the FEC money job',async()=>{
  const {JOBS}=await import('../scripts/autopilot.mjs');
  const i=JOBS.findIndex(j=>j.key==='legal');assert.equal(JOBS[i-1].key,'money');assert.equal(JOBS[i].wait,60);
  assert.deepEqual(JOBS[i].steps,[['scripts/legal-check.mjs']]);
  const pkg=JSON.parse(fs.readFileSync(new URL('../package.json',import.meta.url),'utf8'));assert.match(pkg.scripts['legal:check'],/legal-check\.mjs/);
});

test('legal check: someone else\'s first name, a committee with no first name, or a seat on the investigating panel isn\'t them (Dec. 4, 2026)',()=>{
  // their last name as another person's first name
  assert.equal(names('Regarding Representative James E. Clyburn',P('John James','James')),false);
  assert.equal(names('Regarding Representative James E. Clyburn',P('James E. Clyburn','Clyburn')),true);
  assert.equal(names('JACK GRAHAM FOR U.S. SENATE',P('Brian Jack','Jack')),false);
  assert.equal(names('Kim Klacik for Congress',P('Young Kim','Kim')),false);
  assert.equal(names('Senator Collins Public Letter of Admonition',P('Susan M. Collins','Collins')),true,'a title\'s words after the name');
  assert.equal(names('Representative Hill said',P('J. French Hill','Hill')),true);
  // the investigating panel's members, named in the statement about someone else
  const body='The Committee voted to establish an investigative subcommittee. Representative Suzanne Bonamici will serve as the Ranking Member of the subcommittee. Representative Blake Farenthold is under review.';
  assert.equal(names(withoutPanel(body),P('Suzanne Bonamici','Bonamici')),false);
  assert.equal(names(withoutPanel(body),P('Blake Farenthold','Farenthold')),true);
  const two='The two members of the Investigative Subcommittee are the Honorable Andrew R. Garbarino and the Honorable Troy A. Carter. The Committee will review Rep. Jane Doe.';
  assert.equal(names(withoutPanel(two),P('John R. Carter','Carter')),false,'an initial\'s period doesn\'t end the sentence');
  assert.equal(names(withoutPanel(two),P('Jane Doe','Doe')),true);
  // an FEC respondent: their first name, or one of their own committees; a committee with no first name alone isn't them
  const res={murs:[{no:'1',name:'COLLINS FOR SENATOR',respondents:['Collins for Senator'],dispositions:[{respondent:'Collins for Senator',disposition:'Dismissed',penalty:null}],case_status:'Closed'},
    {no:'2',name:'SMITH FOR CONGRESS',respondents:['Smith for Congress']}],adrs:[],admin_fines:[],total_murs:2,total_adrs:0,total_admin_fines:0};
  assert.deepEqual(found(P('Susan M. Collins','Collins'),{fecRes:res}).length,0,'no committee names: not counted');
  const c=found(P('Susan M. Collins','Collins'),{fecRes:res,cmtes:['COLLINS FOR SENATOR']});
  assert.deepEqual(c.map(x=>[x.no,x.respondent,x.dispositions]),[['1','Collins for Senator',[['Dismissed',null]]]]);
  assert.equal(found(P('Adrian Smith','Smith'),{fecRes:res,cmtes:['ADRIAN SMITH FOR CONGRESS']}).length,0,'another Smith\'s committee');
  assert.equal(found(P('Adrian Smith','Smith'),{fecRes:res,looseFec:true}).length,1,'without the committee files: every namesake waits, as before');
  assert.equal(cmteKey('Friends of Jason Smith, Inc.'),'FRIENDS OF JASON SMITH');
});

test('legal check: a shared initial isn\'t a match when the first name differs, nor their last name as a given name (Dec. 4, 2026)',()=>{
  assert.equal(names('Adams, A. Bruce',P('Alma S. Adams','Adams')),false);
  assert.equal(names('Harris, Amanda A.',P('Andy Harris','Harris')),false);
  assert.equal(names('Priest, W. Allen',P('Rick W. Allen','Allen')),false);
  assert.equal(names('Smith, Frances A.; treasurer',P('Adrian Smith','Smith')),false);
  assert.equal(names('Allen, Rick W.',P('Rick W. Allen','Allen')),true);
  assert.equal(names('Representative Nicholas J. Begich',P('Nicholas J. Begich III','Begich')),true);
  assert.equal(names('Rep. A. Bruce Adams',P('Alma S. Adams','Adams')),false);
  assert.equal(names('Ossoff, Thomas Jonathan',P('Jon Ossoff','Ossoff')),true);
  assert.equal(names('Susan M. Collins',P('Susan M. Collins','Collins')),true);
});

test('legal check: a case by committee name alone, from before their first campaign, is another candidate\'s',()=>{
  const res={murs:[{no:'1662',name:'',respondents:['Beatty for Congress Committee'],close_date:'1989-07-20T00:00:00'},{no:'8000',name:'',respondents:['Beatty for Congress'],close_date:'2016-05-01T00:00:00'}],adrs:[],admin_fines:[],total_murs:2,total_adrs:0,total_admin_fines:0};
  const hits=found(P('Joyce Beatty','Beatty'),{fecRes:res,cmtes:['BEATTY FOR CONGRESS'],since:2012});
  assert.deepEqual(hits.map(h=>h.no),['8000']);
});

test('legal check: FEC cases decided by their recorded outcome, scored as the full profiles\' reviews score them (Dec. 4, 2026)',async()=>{
  const {legalTrouble}=await import('../public/grades.js');
  const x=o=>({source:'fec',title:'Matter Under Review 4965: TAMMY BALDWIN FOR CONGRESS',url:'https://www.fec.gov/legal/matter-under-review/4965/',date:'2000-04-14',respondent:'Tammy Baldwin for Congress',...o});
  const fine=fecDecision(x({dispositions:[['Conciliation: Pre Probable Cause',7000]]}));
  assert.deepEqual([fine.status,fine.kind,fine.decided,fine.outcome],['finding','technical',2000,'Conciliation: Pre Probable Cause; $7,000 civil penalty']);
  const adr=fecDecision(x({title:'Alternative dispute resolution 1187: Elect Jim Baird for Congress',respondent:'Elect Jim Baird for Congress',date:'2025-03-05',dispositions:[['Received from RAD',7475],['Settlement Agreement',7475]]}));
  assert.equal(adr.status,'finding');
  const dis=fecDecision(x({date:'2025-04-14',dispositions:[['Dismiss Pursuant to Prosecutorial Discretion',null],['No Reason to Believe',null]]}));
  assert.deepEqual([dis.status,dis.stage],['investigation','closed']);assert.match(dis.outcome,/^Closed without a finding/);
  assert.equal(fecDecision(x({dispositions:[]})),null,'no outcome listed: a person decides');
  assert.equal(fecDecision(x({dispositions:[['Received from RAD',0]]})),null,'still open');
  // points: a recent finding 10 (20 × ½ technical), an old one 5; a closed case 2.5, an old one 1.25
  const L=legalTrouble([adr,fine,dis,fecDecision(x({date:'2001-01-01',dispositions:[['No Reason to Believe',null]]}))],{asOfYear:2026});
  assert.deepEqual(L.rows.map(r=>r.points),[10,5,2.5,1.25]);
  // the page: a check with cases gives the profile its cases and says how they were decided
  const {legalCheckOf}=await import('../public/legal-checks.js');
  const c=legalCheckOf('a',{searched:'the records',people:{a:{checked:'2026-12-04',cases:[adr,dis,{title:'Statement regarding Representative A',type:'House Ethics Committee',status:'investigation',stage:'open',kind:'ethics'}]}}});
  assert.equal(c.ethics.length,3);assert.match(c.ethicsSearched,/Found 3 cases: 2 FEC cases decided by their recorded outcome and 1 read and decided individually\./);
  // the records naming them were read and none was about them: no case, said so
  const k=legalCheckOf('b',{searched:'the records',people:{b:{checked:'2026-12-04',cases:[],cleared:1}}});
  assert.equal(k.ethics[0].outcome,'None found');assert.match(k.ethicsSearched,/No case found: the one record naming them was read and wasn't about them\./);
});

test('legal check: the reviewed records (data/legal-reviews.json) are complete cases the grade can count (Dec. 4, 2026)',async()=>{
  const {legalTrouble,ETHICS_COST,CASE_KIND}=await import('../public/grades.js');
  const r=JSON.parse(fs.readFileSync(new URL('../data/legal-reviews.json',import.meta.url),'utf8'));
  for(const [id,p] of Object.entries(r.people)){
    assert.ok(p.records?.length,`${id}: the records read`);
    if(!p.cases.length)assert.ok(p.note,`${id}: why no record is about them`);
    for(const c of p.cases){
      for(const f of ['title','type','date','summary','outcome'])assert.ok(c[f],`${id}: ${c.title} has ${f}`);
      assert.ok(c.status in ETHICS_COST||c.status==='investigation',`${id}: ${c.title} status`);assert.ok(c.kind in CASE_KIND,`${id}: ${c.title} kind`);
      if(c.status==='investigation')assert.ok(['open','closed'].includes(c.stage),`${id}: ${c.title} stage`);
      if(c.status==='finding'||c.stage==='closed')assert.ok(Number.isInteger(c.decided),`${id}: ${c.title} decided`);
      assert.ok(c.sources?.length&&c.sources.every(x=>x.t&&/^https:\/\//.test(x.u)),`${id}: ${c.title} sources`);
      assert.ok(!c.auto,'read individually, not automatic');}}
  // as decided: Schweikert's reprimand and fine a finding (20), an upheld mask fine a technical finding (10), an
  // unresolved referral open (15), a granted appeal closed (2.5), an old closed matter halved (1.25)
  const pts=id=>legalTrouble(r.people[id].cases,{asOfYear:2026}).index;
  assert.deepEqual(['schweikert','massie','hunt','crenshaw','aderholt'].map(pts),[20,10,15,2.5,1.25]);
});

test('legal check: the right chamber, after they took office, not a namesake\'s record, not staff or a panel (Dec. 4, 2026)',()=>{
  const it=(source,title,text,date='2021-10-21')=>({[source]:[{title,url:`u:${title}`,date,text}]});
  const kelly=it('house-ethics','Statement Regarding Representative Mike Kelly','The Committee is reviewing allegations relating to Representative Kelly.');
  assert.equal(found(P('Mark Kelly','Kelly'),{items:kelly}).length,0,'the record is about Mike Kelly');
  assert.equal(found(P('Mike Kelly','Kelly'),{items:kelly}).length,1);
  const joint=it('house-ethics','Statement Regarding Representatives Fallon, Jacobs and Suozzi','Representative Thomas Suozzi failed to file.');
  assert.equal(found(P('Thomas R. Suozzi','Suozzi'),{items:joint}).length,1,'listed by last name only: the text decides');
  assert.equal(otherNamed('Statement Regarding Representative Mike Kelly',namesOf(P('Mark Kelly','Kelly'))),true);
  const sen=it('senate-ethics','Senator Robert Menendez – Public Letter of Admonition','',"2018-04-26");
  assert.equal(found(P('Robert Menendez','Menendez'),{items:sen,served:{H:'2023-01-03',S:null}}).length,0,'never a senator');
  assert.equal(found(P('Robert Menendez','Menendez'),{items:sen,served:{H:null,S:'2006-01-18'}}).length,1);
  const old=it('house-ethics','Statement Regarding the Complaint Filed by Representative Bell','Representative Bell filed it.','2004-11-18');
  assert.equal(found(P('Wesley Bell','Bell'),{items:old,served:{H:'2025-01-03',S:null}}).length,0,'before they took office');
  assert.equal(names('Mr. Kim was selected as Deputy Chief Counsel.',P('Andy Kim','Kim')),false,'staff');
  assert.equal(names(withoutPanel('Representative Jamie Raskin will serve as a member of the ISC.'),P('Jamie Raskin','Raskin')),false);
  assert.equal(names('Regarding Representative Mariannette Miller-Meeks',P('Mary E. Miller','Miller')),false,'a hyphenated name');
});

test('legal check: the committee\'s chair or ranking member signing, and a panel that "also served", aren\'t the subject',()=>{
  assert.equal(names('today the Chairman, Representative Jo Bonner, and the Ranking Member, Representative Linda T. Sanchez, submitted a report',P('Linda T. Sánchez','Sánchez')),false);
  assert.equal(names(withoutPanel('Representatives Robert E. Latta and Adam B. Schiff also served on the Subcommittee.'),P('Adam B. Schiff','Schiff')),false);
  assert.equal(names('In the Matter of Allegations Relating to Representative Judy Chu',P('Judy Chu','Chu')),true);
});

test('legal check: a working group, a panel in its own sentence, and a member who stepped aside',()=>{
  assert.equal(names(withoutPanel('The working group will consist of Representative Nathaniel Moran and Representative Sylvia Garcia.'),P('Nathaniel Moran','Moran')),false);
  assert.equal(names(withoutPanel('The other two members are Representative Phil English and Representative Robert C. Bobby Scott.'),P('Robert C. "Bobby" Scott','Scott')),false);
  assert.equal(names(withoutPanel('Representative Michael T. McCaul, at his request, did not participate in consideration of or voting on this matter.'),P('Michael T. McCaul','McCaul')),false);
});
