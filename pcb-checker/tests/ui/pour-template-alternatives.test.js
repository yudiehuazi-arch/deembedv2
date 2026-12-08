'use strict';
const assert = require('assert');
const { openPage } = require('../helpers/open-page');
const { w } = openPage('pour.html', { syncCheck: true });
const record = (name, pass, area) => ({checkCategory: 'special_shape', viaId: 1, layer: 'L2', expectedSet: 'Shape', templateName: name,
  targetShapeId: 1, targetShapeIds: [1], actualArea: 100, expectedArea: area, areaTolerance: 1, pass});
const bad = record('规则A', false, 10), other = record('规则B', false, 20);
const combined = {...bad, templateAttempts: [bad, other]};
const issue = w.formatPourSpecialShapeIssues([combined]);
assert.ok(issue.includes('规则A') && issue.includes('规则B') && issue.includes('面积不符'), issue);
const pass = record('规则C', true, 100);
assert.ok(!w.formatPourSpecialShapeIssues([{...pass, templateAttempts: [bad, pass]}]).includes('面积不符'));
console.log('PASS 异型模板全失败逐条展示原因，任一通过不显示其他规则失败');
{
  const target = {id:45799, x:0, y:0, padstack:'PTH', net:'54_P'};
  const candidates = [target, {id:45794,x:1,y:0,padstack:'SLP',net:'54_P'}, {id:46027,x:1,y:400/25.4,padstack:'SLP',net:'54_N'}];
  const shapes = [{id:10,layer:'L6',set:'Shape',net:'54_P',area:100,centroid:{x:0,y:0}},
    {id:11,layer:'L5',set:'Route Keepout',net:'54_P',area:100,centroid:{x:0,y:0}}];
  const rules = [300,400,500,600].map(pitch => ({id:String(pitch),name:`${pitch} µm BGA`,padstack:'PTH',set:'Shape',layer:'L5,L6',
    expectedArea:100,areaTolerance:1,hdiSearchRadiusMm:0.076,differentialCenterDistance:pitch/25.4}));
  const results = w.PourChecker.checkSpecialShapedCopper(candidates, shapes, rules);
  const grouped = w.PourChecker.groupResultsByTargetObject(results)[0];
  assert.strictEqual(grouped.failCount, 1);
  assert.ok(grouped.subRecords.find(r=>r.layer==='L6').pass);
  const message = w.formatPourResultProblem(grouped);
  assert.match(message,/L5.*400 µm BGA.*缺失异型铜皮/);
  assert.doesNotMatch(message,/300 µm BGA|500 µm BGA|600 µm BGA|模板关联条件未命中/);
  const l5 = grouped.subRecords.find(r=>r.layer==='L5');
  assert.match(w.formatPourSpecialShapeIssue(l5),/400 µm BGA/);
  assert.doesNotMatch(l5.message,/未匹配到适用|300 µm BGA|500 µm BGA|600 µm BGA/);
  assert.ok(l5.templateAttempts.some(a=>a.associationFailed), '保留内部关联失败信息');
  const missing = w.PourChecker.checkSpecialShapedCopper([target], shapes, rules)[0];
  const unmatchedMessage = w.formatPourSpecialShapeIssues([missing]);
  assert.match(unmatchedMessage,/模板关联条件未命中/);
  assert.ok((unmatchedMessage.match(/模板关联条件未命中/g) || []).length === 1, unmatchedMessage);
  const doc = w.document;
  w.State.rawResults=results; w.State.groupedResults=[grouped]; w.State.viewMode='grouped';
  w.setCategoryFilter('special_shape'); w.setResultStatusFilter('all');
  assert.strictEqual(doc.getElementById('lblResultTargetHeader').textContent,'Padstack / 网络 / 目标对象');
  const text = doc.querySelector('#tblResultsBody tr[data-result-key]').textContent;
  assert.ok(text.includes('PTH / 54_P / 孔 #45799') && !text.includes('15.748'));
  assert.ok(text.includes('400 µm BGA') && !text.includes('300 µm BGA'));
  let csv=''; w.showExportBox=(_name,content)=>{csv=content};
  for (const view of ['grouped','flat']) {
    w.State.viewMode=view; w.applyFilters(); w.exportResultsCSV();
    assert.ok(csv.includes('Padstack/网络/目标对象') && !csv.includes('Padstack/网络/差分孔中心距/目标对象'));
    assert.ok(csv.includes('PTH / 54_P / 孔 #45799') && !csv.includes('300 µm BGA'));
  }
  console.log('PASS 仅呈现适用模板问题；无适用规则时保留汇总提示，目标列及 CSV 不含孔距');
}
