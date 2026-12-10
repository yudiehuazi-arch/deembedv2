'use strict';
const assert = require('assert');
const { openPage } = require('../helpers/open-page');
const { w, d } = openPage('pour.html', { syncCheck: true });
const $ = id => d.getElementById(id);
const near = (actual, expected) => assert.ok(Math.abs(Number(actual) - expected) < 1e-7, `${actual} != ${expected}`);
const units = { mil: 1, inch: 1000, micron: 1 / 25.4, mm: 1 / 0.0254, cm: 1 / 0.00254 };
const shape = `Item 1 < Shape >
Set: Shape
Subset: L2
Net: GND
Area: 400 (sq mil)
Exterior Boundary:
  Seg: xy [0, 0] xy [20, 0]
  Seg: xy [20, 0] xy [20, 20]
  Seg: xy [20, 20] xy [0, 20]
  Seg: xy [0, 20] xy [0, 0]`;
console.log('== 铜皮单位界面端到端回归 ==');
assert.deepStrictEqual([...$('selPourDataUnit').options].map(o => o.value), Object.keys(units));
for (const [unit, scale] of Object.entries(units)) {
  w.PourUnits.select(unit);
  near($('rule4InpArea').value, 500 / scale ** 2);
  near($('rule5InpRadius').value, 10 / scale);
  assert.strictEqual($('tblRule2Body').textContent.includes(w.PourUnits.unit(1)), true);
  w.openAddRule2Modal();
  $('modalR2InpPadstack').value = 'TEST';
  $('modalR2InpDiffDist').value = String(20 / scale);
  $('modalR2InpHdiRadius').value = String(10 / scale);
  $('modalR2InpLayer').value = 'L2';
  $('modalR2TxtShape').value = w.PourUnits.convertShapeText(shape, 'mil', unit);
  w.previewModalShape();
  near(w.State.modalShapeParsed.area, 400);
  w.saveRule2FromModal();
  const rule = w.State.specialShapeTemplates[w.State.specialShapeTemplates.length - 1];
  near(rule.differentialCenterDistance, 20); near(rule.hdiSearchRadiusMm, 0.254); near(rule.expectedArea, 400);
  assert.strictEqual(rule.rawShapeUnit, unit);
  const snapshot = JSON.parse(JSON.stringify(w.getRulesSnapshot()));
  w.PourUnits.select('mil');
  w.applyRuleSnapshot(snapshot, false);
  assert.strictEqual(w.State.dataUnit, unit);
  near(w.State.specialShapeTemplates.at(-1).shape.area, 400);
  w.openEditRule2Modal(w.State.specialShapeTemplates.length - 1);
  w.previewModalShape(); near(w.State.modalShapeParsed.area, 400);
  w.closeModal('modalRule2');
  const text = w.PourUnits.formatEngineText('孔【NET_10 mil】中心距 20 mil，搜索 0.254 / 0.508 mm，面积 400 sq mil，坐标 [20, 10]');
  assert.ok(text.includes('【NET_10 mil】'));
  assert.ok(text.includes(w.PourUnits.text(20)) && text.includes(w.PourUnits.text(400, 2)), text);
  assert.ok(text.includes(w.PourUnits.number(10) + ' / ' + w.PourUnits.number(20) + ' ' + w.PourUnits.label()), text);
  assert.ok(text.includes('[' + w.PourUnits.number(20) + ', ' + w.PourUnits.number(10) + ']'), text);
  console.log('  PASS ' + unit + ' 规则、模板、快照和显示');
}
const legacy = { specialShapeTemplates: [{ name: 'old', padstack: 'P', layer: 'L2', rawShapeText: shape, expectedArea: 400, areaTolerance: 1 }], smallCopperAreaThreshold: 500, minArcRadius: 10 };
w.applyRuleSnapshot(legacy, false); near(w.State.specialShapeTemplates[0].shape.area, 400);
console.log('  PASS 旧版模板默认按 mil 读取');
w.PourUnits.select('mm');
const record = { checkCategory: 'trace_ref_margin', checkCategoryName: '走线', traceId: 5, traceNet: 'N', layer: 'L2', refLayer: 'L2', pass: false, footprintCovered: false, missingPoint: { x: 100, y: 50 }, missingReason: '距离 10 mil', minMargin: 20, leftSideCopper: false, rightSideCopper: true };
w.State.rawResults = [record]; w.State.groupedResults = [record]; w.State.viewMode = 'flat';
w.applyFilters();
let csv = ''; w.showExportBox = (_name, content) => { csv = content; };
w.exportResultsCSV();
const problem = w.formatPourResultProblem(record);
assert.ok(problem.includes('[2.54, 1.27] mm') && problem.includes('0.254 mm') && problem.includes('0.508 mm'), problem);
assert.ok(csv.includes(problem), csv);
assert.ok($('tblResultsBody').textContent.includes(problem));
w.renderCanvas(); assert.ok($('canvasRulerReadout').textContent.includes('mm'));
console.log('  PASS 结果、CSV 和视口使用同一单位');
let terminated = false, message;
w.Worker = function () { this.postMessage = msg => { message = msg; }; this.terminate = () => { terminated = true; }; };
w.__SYNC_CHECK__ = false; $('txtDataInput').value = w.PourUnits.convertShapeText(shape, 'mil', 'mm');
w.State.hasImportedText = false; w.executeCopperChecks();
assert.strictEqual(message.config.dataUnit, 'mm');
const stale = w.State.checkWorker; const runId = w.State.checkRunId;
w.PourUnits.select('inch');
assert.ok(terminated && w.State.checkRunId > runId && !w.State.checkWorker && !$('btnRunCheck').disabled);
stale.onmessage({ data: { runId, type: 'result', result: {} } });
assert.strictEqual(w.State.summary, null);
console.log('  PASS 单位切换取消后台任务并丢弃旧结果');
// 模板转换后即使使用科学计数法，预览和检查也应读取相同的完整精度。
w.PourUnits.select('mil');
const precise = shape.replace('400 (sq mil)', '0.0000000123456789012345 (sq mil)')
  .replace(/20/g, '0.000111111111111111');
const converted = w.PourUnits.convertShapeText(precise, 'mil', 'mm');
assert.match(converted, /Area: .*e-/);
const originalParsed = w.PourChecker.parsePcbElements(precise, 'mil').shapes[0];
const previewTemplate = {rawShapeText: converted, rawShapeUnit: 'mm'};
const resolved = w.resolveShapePreview(previewTemplate);
assert(Math.abs((resolved.area - originalParsed.area) / originalParsed.area) < 1e-14);
assert(Math.abs((resolved.boundary[0].x2 - originalParsed.boundary[0].x2) / originalParsed.boundary[0].x2) < 1e-14);
w.State.viaCoverageRules.push({padstack:'PRECISION',layers:'L2',coverageRadius:0.123456789012345});
w.openEditRule1Modal(w.State.viaCoverageRules.length - 1);
assert.strictEqual(Number($('modalR1InpDist').value), 0.123456789012345);
w.closeModal('modalRule1');
$('rule4InpArea').value = '0.123456789012345';
w.PourUnits.select('mm'); w.PourUnits.select('mil');
assert(Math.abs(Number($('rule4InpArea').value) - 0.123456789012345) < 1e-14);
w.PourUnits.select('cm');
let overflowAlert = ''; w.alert = text => { overflowAlert = text; };
$('rule4InpArea').value = '1e308'; const oldRadius = $('rule5InpRadius').value;
w.PourUnits.select('mil');
assert.strictEqual(w.State.dataUnit, 'cm');assert.strictEqual($('selPourDataUnit').value, 'cm');
assert.strictEqual($('rule4InpArea').value, '1e308');assert.strictEqual($('rule5InpRadius').value, oldRadius);
assert(overflowAlert.includes('单位未更改'));
console.log('  PASS 模板精度、科学计数、预览单位和溢出事务保护');
