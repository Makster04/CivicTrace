import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {MAINSTREAM_ISSUES,issueMark,issueMarks,issueBills,issueSources,issueTally} from '../public/mainstream-issues.js';

const Q=JSON.parse(fs.readFileSync(new URL('../public/questions.json',import.meta.url))).questions;
const byLabel=l=>[...MAINSTREAM_ISSUES.liberal,...MAINSTREAM_ISSUES.conservative].find(x=>x.label===l);

test('the owner\'s list: 15 liberal and 12 conservative issues, renamed labels, every question exists', ()=>{
  assert.equal(MAINSTREAM_ISSUES.liberal.length,15);assert.equal(MAINSTREAM_ISSUES.conservative.length,12);
  for(const l of ['Stop U.S. aid to Ukraine','Abolish the Department of Education','Require Ten Commandments displays in schools'])assert.ok(byLabel(l),l);
  for(const it of [...MAINSTREAM_ISSUES.liberal,...MAINSTREAM_ISSUES.conservative])if(!it.none){const q=Q.find(x=>x.id===it.q);assert.ok(q,it.q);assert.ok(it.support===0||it.support===1);}
});

test('unknown is not none: no record is "No evidence yet", an untracked issue is "Not tracked yet", never an X', ()=>{
  assert.equal(issueMark(byLabel('Abolish ICE'),{st:null}).mark,'none');
  assert.equal(issueMark(byLabel('Cancel Student Debt'),{}).mark,'untracked');
});

test('3 points or more is a full mark; under 3 leans; the support side follows the issue', ()=>{
  const wall=byLabel('Finish the southern border wall'),ukr=byLabel('Stop U.S. aid to Ukraine');
  assert.equal(issueMark(wall,{st:{a:4,b:0}}).mark,'yes');
  assert.equal(issueMark(wall,{st:{a:0,b:4}}).mark,'no');
  assert.equal(issueMark(wall,{st:{a:1.5,b:0}}).mark,'lean-yes');
  assert.equal(issueMark(wall,{st:{a:0,b:1}}).mark,'lean-no');
  assert.equal(issueMark(wall,{st:{a:3,b:3}}).mark,'mixed');
  // Ukraine: "Stop aid" is the question's No side, so a record for aid (sides[0]) opposes it.
  assert.equal(issueMark(ukr,{st:{a:5,b:0}}).mark,'no');
  assert.equal(issueMark(ukr,{st:{a:0,b:3}}).mark,'yes');
});

test('a narrowed issue counts only its own bills (Arms Embargo on Israel: only the Israel arms bills)', ()=>{
  const meta={'arms-human-rights':{'118-sjres-111':[0,'x','A joint resolution providing for congressional disapproval of the proposed foreign military sale to the Government of Israel'],'116-sjres-36':[0,'x','A joint resolution providing for congressional disapproval of the proposed transfer to the Kingdom of Saudi Arabia'],'118-hr-8369':[1,'x','Israel Security Assistance Support Act']}};
  const bills=issueBills(meta)['Arms Embargo on Israel'];
  assert.deepEqual(Object.keys(bills),['118-hr-8369','118-sjres-111']);
  const it=byLabel('Arms Embargo on Israel');
  // Saudi votes alone: nothing on Israel.
  assert.equal(issueMark(it,{ev:[['116-sjres-36','s','2019-05-01',0],['116-sjres-36#S116-1','y','2019-06-20',0],['116-sjres-36#S116-2','y','2019-06-21',0]],bills}).mark,'none');
  assert.equal(issueMark(it,{ev:[['118-hr-8369','c','2024-05-01',1]],bills}).mark,'lean-no');
  assert.equal(issueMark(it,{ev:[['118-sjres-111','s','2024-09-25',0],['118-sjres-111#S118-1','y','2024-11-20',0]],bills}).mark,'lean-yes');
});

test('sources list the leading side first, with links', ()=>{
  const it=byLabel('Finish the southern border wall'),metaQ={'119-hr-1':[0,'The 2025 tax and spending law: about $46.5 billion to build the border wall.','FEHB Protection Act of 2025'],'116-hjres-46':[1,'Ends the 2019 national emergency used to pay for the border wall.','Relating to a national emergency']};
  const ev=[['119-hr-1#H119-190','n','2025-07-03',1],['116-hjres-46#H116-94','y','2019-02-26',1]];
  const src=issueSources(it,{st:{a:0,b:2,statements:[]},ev,metaQ});
  assert.equal(src.length,2);assert.ok(src.every(x=>!x.forIssue));
  assert.match(src[0].text,/^Voted (yes|no) on: /);assert.match(src[0].url,/voteview\.com/);
});

test('real record: Sanders and Hawley on the wall, voter ID and Ukraine', ()=>{
  const ev=bg=>JSON.parse(fs.readFileSync(new URL(`../public/question-evidence/${bg}.json`,import.meta.url)));
  const bills=JSON.parse(fs.readFileSync(new URL('../public/mainstream-issues.json',import.meta.url))).bills;
  const QS=JSON.parse(fs.readFileSync(new URL('../public/question-stances.json',import.meta.url))).people;
  const st=bg=>Object.fromEntries(Object.entries(QS[bg]).map(([q,r])=>[q,{a:r[0],b:r[1]}]));
  const m=bg=>Object.fromEntries([...Object.values(issueMarks({stances:st(bg),evidence:ev(bg),bills}))].flat().map(x=>[x.label,x.mark]));
  const s=m('S000033'),h=m('H001089');
  assert.equal(s['Finish the southern border wall'],'no');assert.equal(h['Finish the southern border wall'],'yes');
  assert.equal(s['Federalize Voter ID law'],'no');assert.equal(h['Federalize Voter ID law'],'yes');
  assert.equal(h['Stop U.S. aid to Ukraine'],'yes');
  assert.equal(s['Arms Embargo on Israel'],'yes');
  const t=issueTally(issueMarks({stances:st('S000033'),evidence:ev('S000033'),bills}));
  assert.equal(t.supports+t.opposes+t.mixed+t.none,27);
});

test('Expand the Court counts the Court-size bills, not the term-limit ones', ()=>{
  const meta={'court-reform':{'117-hr-2584':[0,'Judiciary Act: raises the number of Supreme Court justices from 9 to 13.','Judiciary Act of 2021'],'119-hr-1074':[0,'Sets 18-year term limits for Supreme Court justices, with regular appointments.','Supreme Court Term Limits and Regular Appointments Act of 2025'],'118-hjres-8':[1,'Constitutional amendment to keep the Supreme Court at nine justices.','Proposing an amendment']}};
  const bills=issueBills(meta)['Expand the Court'];
  assert.deepEqual(Object.keys(bills),['117-hr-2584','118-hjres-8']);
  assert.equal(issueMark(byLabel('Expand the Court'),{ev:[['119-hr-1074','c','2025-02-05',0]],bills}).mark,'none');
  assert.equal(issueMark(byLabel('Eliminate Tax on Tips and Overtime'),{}).mark,'untracked');
});

test('a narrowed issue counts a reintroduced bill once, as the questions do', ()=>{
  const bills={'117-s-1522':'Constitutional Concealed Carry Reciprocity Act of 2021','118-s-214':'Constitutional Concealed Carry Reciprocity Act of 2023','119-s-65':'Constitutional Concealed Carry Reciprocity Act of 2025'};
  const x=issueMark(byLabel('National concealed carry'),{ev:[['117-s-1522','c','2021-05-04',1],['118-s-214','c','2023-02-01',1],['119-s-65','c','2025-01-09',1]],bills});
  assert.equal(x.pts,1);assert.equal(x.mark,'lean-yes');
});
