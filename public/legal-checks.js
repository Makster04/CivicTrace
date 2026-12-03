// The legal record, checked automatically (scripts/legal-check.mjs, since Dec. 3, 2026): someone graded without a
// reviewed legal record whose name no official ethics or enforcement record carries counts as reviewed, with no case.
// checks: public/legal-checks.json ({searched, sources, people: {id: day checked}}). A person's own review always wins.
const MONTHS=['Jan.','Feb.','March','April','May','June','July','Aug.','Sept.','Oct.','Nov.','Dec.'];
const day=d=>{const [y,m,dd]=String(d).split('-').map(Number);return y&&m&&dd?`${MONTHS[m-1]} ${dd}, ${y}`:String(d);};
export function legalCheckOf(id,checks){
  const on=checks?.people?.[id];if(!on)return null;
  return {ethicsSearched:`Searched automatically on ${day(on)}: ${checks.searched}. No case found. Court records and news coverage weren't searched.`,
    ethics:[{title:'Official ethics and enforcement records',type:'Automatic check',date:on,auto:true,outcome:'None found',
      summary:`Reviewed automatically, no case found: none of ${checks.searched} names them (checked ${day(on)}). Anything found would wait for a person to review it.`,
      sources:(checks.sources||[]).map(s=>({t:s.t,u:s.u}))}],legalAuto:on};
}
// person, with the automatic check's result when they have no reviewed legal record (changed in place, and returned).
export function applyLegalCheck(person,checks){
  if(!person||(typeof person.ethicsSearched==='string'&&person.ethicsSearched.trim()))return person;
  const c=legalCheckOf(person.id,checks);return c?Object.assign(person,c):person;
}
