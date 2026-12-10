// A president's record, read on its own (Dec. 10, 2026): laws, vetoes and orders (scripts/exec-actions.mjs), the White
// House's formal positions (scripts/exec-statements.mjs), promise-tracker counts (scripts/refresh-trackers.mjs), court
// leads and OGE links (scripts/president-legal.mjs), and the daily schedule.
import test from 'node:test';
import assert from 'node:assert/strict';
import {billAction,lawActions,orderRows,waiting,inTerm,billUrl,TERMS,fetchOrders} from '../scripts/exec-actions.mjs';
import {billsIn,positionOf,congressOn,listRows} from '../scripts/exec-statements.mjs';
import {trackerCounts,checkCounts} from '../scripts/refresh-trackers.mjs';
import {namesPresident,leadRows,ogeLinks} from '../scripts/president-legal.mjs';
import {executiveActions,attachExecActions} from '../public/scoring.js';
import {JOBS} from '../scripts/autopilot.mjs';

const terms=TERMS.trump.terms;
const bill=(id,steps,title='A bill')=>({id,short:[title],steps});

test('a law or veto counts for the president in office that day',()=>{
  assert.ok(inTerm('2025-07-04',terms));assert.ok(!inTerm('2022-08-16',terms),'the Inflation Reduction Act was Biden\'s');
  assert.ok(!inTerm('2021-01-20',terms),'inauguration day goes to the incoming president');assert.ok(inTerm('2017-01-20',terms));
  assert.deepEqual(billAction(bill('119-hr-4',[{date:'2025-07-24',what:'law',law:'119-28',text:'Became Public Law No: 119-28.'}],'Rescissions Act of 2025'),terms),
    {bill:'119-hr-4',kind:'signed',date:'2025-07-24',law:'119-28',title:'Rescissions Act of 2025'});
  assert.equal(billAction(bill('117-hr-5376',[{date:'2022-08-16',what:'law',law:'117-169'}]),terms),null);
  const overridden=bill('116-hr-6395',[{date:'2020-12-23',what:'vetoed'},{date:'2021-01-01',what:'law',law:'116-283'}]);
  assert.equal(billAction(overridden,terms).kind,'vetoed','a veto Congress overrode is still the president\'s veto');
  assert.equal(billAction(bill('x',[{date:'2025-03-01',what:'law',text:'Became Public Law without the President\'s signature.'}]),terms).kind,'unsigned');
  assert.equal(billUrl('119-sjres-28'),'https://www.congress.gov/bill/119th-congress/senate-joint-resolution/28');
});

test('signed scored bills count for Working Families First; Ideology matches are saved, not counted',()=>{
  const marks=new Map([['119-hr-4',{id:'119-hr-4',side:'profit'}],['115-hr-15',{id:'117-s-53',side:'people'}]]);
  const coded={about:'x','tax-the-rich':{'119-hr-4':[1,'why']}};
  const r=lawActions([bill('119-hr-4',[{date:'2025-07-24',what:'law',law:'119-28'}]),bill('119-hr-9',[{date:'2025-02-01',what:'law',text:'Became Public Law without signature'}]),
    bill('117-hr-5376',[{date:'2022-08-16',what:'law'}])],terms,{marks,coded});
  assert.equal(r.acts.length,2,'Biden\'s law is left out');
  assert.deepEqual(r.scored.map(s=>[s.bill,s.kind,s.side]),[['119-hr-4','signed','profit']]);
  assert.deepEqual(r.coded,[{question:'tax-the-rich',side:1,bill:'119-hr-4',kind:'signed',date:'2025-07-24',title:'A bill'}]);
});

test('the profile adds the weekly-found signatures to the reviewed record, each bill once',()=>{
  const s={id:'trump',record:[{bill:'119-hr-1',position:'Signed into law'},{bill:'eo-14251',position:'Signed'}]};
  attachExecActions([s],{people:{trump:{scored:[{bill:'119-hr-1',kind:'signed'},{bill:'119-hr-4',kind:'signed'},{bill:'119-s-9',kind:'vetoed'},{bill:'x',kind:'unsigned'}]}}});
  assert.deepEqual(executiveActions(s).map(a=>[a.bill,a.kind]),[['119-hr-1','signed'],['eo-14251','order'],['119-hr-4','signed'],['119-s-9','vetoed']]);
  const m={id:'ossoff'};attachExecActions([m],{people:{trump:{scored:[]}}});assert.equal(m.execActions,undefined);
});

test('orders from the Federal Register, and the ones still waiting to be coded',()=>{
  const rows=orderRows([{presidential_document_type:'executive_order',executive_order_number:14251,title:' Exclusions ',signing_date:'2025-03-27',publication_date:'2025-03-31',html_url:'https://fr/1',document_number:'2025-05523'},
    {presidential_document_type:'proclamation',proclamation_number:10887,title:'Pardons',signing_date:'2025-01-20',html_url:'https://fr/2'},
    {presidential_document_type:'memorandum',title:'Memo',signing_date:'2025-02-01',html_url:'https://fr/3',document_number:'2025-0001'},
    {presidential_document_type:'notice',title:'Continuation',html_url:'https://fr/4'}]);
  assert.deepEqual(rows.map(r=>r.id),['eo-14251','proc-10887','memo-2025-0001']);assert.equal(rows[0].title,'Exclusions');
  assert.deepEqual(waiting(rows,{'eo-14251':{}}).map(r=>r.id),['proc-10887','memo-2025-0001'],'oldest first, coded ones left out');
});

test('the White House\'s formal positions: bills named and Rule 1\'s position from the words',()=>{
  assert.deepEqual(billsIn('H.R. 1 – One Big Beautiful Bill Act; S.J.Res. 28 and S. 1582'),['sjres-28','hr-1','s-1582']);
  assert.deepEqual(billsIn('H.J. Res. 18'),['hjres-18']);
  assert.equal(congressOn('2025-07-01'),119);assert.equal(congressOn('2026-12-01'),119);assert.equal(congressOn('2017-05-01'),115);
  assert.equal(positionOf('The Administration strongly supports passage of H.R. 1.'),'support');
  assert.equal(positionOf('If presented with this bill, his advisors would recommend that he veto it.'),'oppose');
  assert.equal(positionOf('The Administration strongly opposes H.R. 5.'),'oppose');
  assert.equal(positionOf('The Administration supports H.R. 2 but opposes section 4.'),null,'both: a reviewer decides');
  assert.equal(positionOf('The Administration looks forward to working with Congress.'),null);
});

test('promise-tracker counts are saved only when all five are found and nothing looks wrong',()=>{
  // PolitiFact's scorecard as it reads on Dec. 10, 2026: each label, its share, then its count ("0% 15 Promises").
  // Reading the first number took the 0 of "0%", so every count was 0 and the job stopped.
  const html='<h5>Promise Kept</h5><div>0%</div><a>15 Promises</a><h5>Compromise</h5><div>4%</div><a>3 Promises</a><h5>Promise Broken</h5><div>9%</div><a>7 Promises</a>'+
    '<h5>Stalled</h5><div>27%</div><a>20 Promises</a><h5>In the Works</h5><div>40%</div><a>30 Promises</a><ul><li>Compromise</li><li>Promise Kept</li></ul>';
  const c=trackerCounts(html);
  assert.deepEqual(c,{kept:15,compromise:3,broken:7,stalled:20,inTheWorks:30});
  assert.deepEqual(trackerCounts('<h5>Promise Kept</h5> 15 Promises <h5>Stalled</h5> 1 Promise'),{kept:15,compromise:null,broken:null,stalled:1,inTheWorks:null},'no share between them, and a lone promise');
  const old={kept:15,compromise:3,broken:3,stalled:22,inTheWorks:32};
  assert.equal(checkCounts(c,old),null,'75 promises then and now');
  assert.match(checkCounts({...c,stalled:null},old),/Stalled/);
  assert.match(checkCounts({...c,stalled:200},old),/total went from 75/);
  assert.match(checkCounts({kept:12,compromise:3,broken:3,stalled:22,inTheWorks:35},old),/rated promises fell/);
});

test('court leads: the full name is "named", relatives and companies are "other"',()=>{
  const n='Donald J. Trump';
  assert.ok(namesPresident('State of New York v. Donald J. Trump',n));assert.ok(namesPresident('Doe v. Trump, Donald John',n)===false,'surname first is left for a reviewer');
  assert.ok(namesPresident('Carroll v. Donald Trump',n));assert.ok(!namesPresident('Smith v. Donald Trump Jr.',n));assert.ok(!namesPresident('Doe v. Eric Trump',n));
  assert.deepEqual(leadRows([{caseName:'X v. Trump Organization',docketNumber:'1:25-cv-1',docket_absolute_url:'/docket/1/x/'},{caseName:'no url'}],n).map(r=>[r.named,r.url]),[['other','https://www.courtlistener.com/docket/1/x/']]);
  // The White House's Public Disclosures page (OGE's search answered 404, Dec. 10, 2026).
  const page='<a href="https://www.whitehouse.gov/wp-content/uploads/2026/06/President-Donald-J.-Trump-2025-Annual-Report.pdf">President Donald J. Trump 2025 Annual Report</a>'+
    '<a href="/wp-content/uploads/2025/06/President-Donald-J.-Trump.pdf">President Donald J. Trump</a>'+
    '<a href="https://www.whitehouse.gov/wp-content/uploads/2026/11/President-Donald-J.-Trump-Periodic-Transaction-Report-11.01.26.pdf">President Donald J. Trump Periodic Transaction Report 11.01.26</a>'+
    '<a href="https://www.whitehouse.gov/wp-content/uploads/2026/06/Vice-President-JD-Vance.pdf">Vice President JD Vance 2026 Annual Report</a>'+
    '<a href="https://www.whitehouse.gov/wp-content/uploads/2026/09/Martin-Margo-2026-Annual.pdf">Martin Margo 2026 Annual</a><a href="/news/">President Donald J. Trump news</a>';
  assert.deepEqual(ogeLinks(page,n).map(l=>[l.form,l.url.split('/').at(-1)]),[['278e','President-Donald-J.-Trump-2025-Annual-Report.pdf'],['278e','President-Donald-J.-Trump.pdf'],['278-T','President-Donald-J.-Trump-Periodic-Transaction-Report-11.01.26.pdf']]);
});

test('the president\'s jobs run daily (the owner\'s call, Dec. 10, 2026)',()=>{
  for(const k of ['exec-actions','exec-statements','exec-trades','trackers','president-legal'])assert.equal(JOBS.find(j=>j.key===k)?.when,'days:1',k);
  const steps=JOBS.find(j=>j.key==='exec-actions').steps(new Date('2026-12-10T12:00:00'));
  assert.deepEqual(steps,[['scripts/build-bill-index.mjs','--from','119','--to','119'],['scripts/exec-actions.mjs']],'the bill files are read again first');
});

test('a reviewer-approved order code needs a side and a reason',async()=>{
  const {addCode}=await import('../scripts/exec-actions.mjs');
  const c=addCode({},'eo-14251',{questions:[{question:'union-rights',side:1,why:'Removes bargaining rights'}],today:'2026-12-10'});
  assert.deepEqual(c['eo-14251'].questions,[{question:'union-rights',side:1,why:'Removes bargaining rights'}]);
  assert.throws(()=>addCode({},'eo-1',{questions:[{question:'x',side:2,why:'y'}]}),/side 0 or 1/);
  assert.throws(()=>addCode({},'hr-1',{none:'n'}),/Not an order id/);
  assert.throws(()=>addCode({},'eo-1',{}),/at least one/);
});

test('the Federal Register is asked only for fields it returns (it answered 400 for presidential_document_type, Dec. 10, 2026)',async()=>{
  const asked=[];
  const fake=async u=>{asked.push(new URL(u));return {ok:true,json:async()=>({results:[{subtype:'Executive Order',executive_order_number:14251,title:'X',signing_date:'2025-03-27',html_url:'https://fr/1'}],next_page_url:null})};};
  const rows=await fetchOrders('donald-trump',[['2025-01-20','2029-01-20']],{fetchImpl:fake,log:()=>{}});
  const fields=asked[0].searchParams.getAll('fields[]');
  assert.ok(!fields.includes('presidential_document_type'));assert.ok(fields.includes('subtype'));
  assert.deepEqual(asked[0].searchParams.getAll('conditions[presidential_document_type][]'),['executive_order','proclamation','memorandum'],'still a search condition');
  assert.deepEqual(rows.map(r=>r.id),['eo-14251'],'the kind is read from subtype');
});

test('the American Presidency Project\'s collection table: one row per statement, header and pager skipped',()=>{
  const html='<table><thead><tr><th>Bill</th><th>President</th><th>Date</th><th>Title</th></tr></thead><tbody>'+
    '<tr><td></td><td><a href="/people/president/donald-j-trump">Donald J. Trump (2nd Term)</a></td><td><span class="date-display-single">Jun 03, 2026</span></td>'+
    '<td><a href="/documents/statement-administration-policy-h-con-res-86-directing-the-removal-united-states-armed-1">Statement of Administration Policy: H. Con. Res. 86 - Directing the Removal</a></td></tr>'+
    '<tr><td></td><td>Donald J. Trump (2nd Term)</td><td>May 21, 2026</td><td><a href="https://www.presidency.ucsb.edu/documents/statement-administration-policy-hr-1041-veterans-2nd-amendment-protection-act">Statement of Administration Policy: H.R. 1041 - Veterans 2nd Amendment Protection Act</a></td></tr>'+
    '</tbody></table><ul class="pager"><li><a href="/documents/presidential-documents-archive-guidebook/statements-administration-policy-reagan-1985?page=1">next</a></li></ul>';
  const rows=listRows(html);
  assert.deepEqual(rows.map(r=>[r.date,r.url.split('/').at(-1)]),[['2026-06-03','statement-administration-policy-h-con-res-86-directing-the-removal-united-states-armed-1'],['2026-05-21','statement-administration-policy-hr-1041-veterans-2nd-amendment-protection-act']]);
  assert.deepEqual(billsIn(rows[0].title),['hconres-86']);assert.deepEqual(billsIn(rows[1].title),['hr-1041']);
});
