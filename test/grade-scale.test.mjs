// Grades with a plus or minus (Nov. 29, 2026): A+ 97% and up, A 93, A− 90 … D− 60, F below 60. Only the label is finer:
// the percentages, and the colors (by letter alone; D in #ff9501 since the same day), are as before.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {gradeMark,letter,GRADE_SCALE} from '../public/grades.js';
import {gradeFill} from '../public/charts.js';

const read=f=>fs.readFileSync(new URL(f,import.meta.url),'utf8');
const app=read('../public/app.js'),css=read('../public/remake.css');

test('each step of the scale, at its edges',()=>{
  const at=[[100,'A+'],[97,'A+'],[96.9,'A'],[93,'A'],[92.9,'A−'],[90,'A−'],[89.9,'B+'],[87,'B+'],[86.9,'B'],[83,'B'],[82.9,'B−'],[80,'B−'],
    [79.9,'C+'],[77,'C+'],[73,'C'],[70,'C−'],[69.9,'D+'],[67,'D+'],[63,'D'],[60,'D−'],[59.9,'F'],[0,'F'],[104,'A+']];
  for(const [v,m] of at)assert.equal(gradeMark(v),m,`${v}%`);
  assert.equal(GRADE_SCALE.length,13);
  for(const [v] of at)assert.equal(gradeMark(v)[0],letter(Math.min(100,v)),'the mark always starts with the letter, so the colors agree');
});

test('shown wherever a grade is: the grade card, the tiles, Rankings, the Scores page, the scorecard and the ticker',()=>{
  assert.ok(app.includes('<b class="st2-letter gr-${g}">${gradeMark(res.pct)}</b>'));
  assert.ok(app.includes('<b class="gr-${g}">${gradeMark(res.pct)}</b><span>${pct1(res.pct)}</span>'));
  assert.ok(app.includes("mark:pct==null?null:gradeMark(pct),")&&app.includes('`<b class="gr-${p.grade}">${p.mark}</b>`'),'the score over time');
  assert.ok(read('../public/rankings.js').includes('<span class="rk-chip gr-${letter(Math.min(100,v))}">${gradeMark(v)}</span>'));
  assert.ok(read('../public/scorecard.js').includes('${text(gradeMark(g.value),R.x+440,y+4,'));
  const news=read('../scripts/build-news.mjs');
  assert.ok(news.includes('if(from!=null&&to!=null&&gradeMark(from)===gradeMark(to)&&Math.abs(to-from)<1)continue;'),'a move from B to B+ is news');
  assert.ok(news.includes('fromLetter:from==null?null:gradeMark(from),toLetter:to==null?null:gradeMark(to),'));
});

test('the methodology page shows the scale as a chart',()=>{
  assert.ok(app.includes('function gradeScaleHTML(){'));
  assert.ok(app.includes('<li><b>Scale:</b> A+ is 97.0% and up, A 93.0–96.9%, A− 90.0–92.9%, and so on down to D− 60.0–62.9%; F is below 60.0% (the chart below).'));
  assert.match(css,/\.gs-scale \{ display: grid; grid-template-columns: repeat\(3, minmax\(0, 150px\)\);/);
});

test('D grades in #ff9501: text, bars and chart dots',()=>{
  assert.match(css,/--grade-d: #ff9501;/);
  assert.match(css,/\.gr-D \{ color: var\(--grade-d\); \}/);
  assert.match(css,/\.st2-meter i\.gr-bg-D \{ background: var\(--grade-d\); \}/);
  assert.equal(gradeFill('D'),'var(--grade-d)');
  assert.ok(app.includes("D:'var(--grade-d)'"),'the Scores page bars');
});
