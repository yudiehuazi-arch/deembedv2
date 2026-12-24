'use strict';
const fs = require('fs');
const { openPage, CHECKER_DIR } = require('../helpers/open-page');
const ctx = openPage('dfm.html', { syncCheck: true });
const { w, d } = ctx, $ = id => d.getElementById(id);
let pass = 0, fail = 0;
function test(name, fn) { try { fn(); console.log('  PASS  ' + name); pass++; } catch (e) { console.error('  FAIL  ' + name + ' -> ' + e.stack); fail++; } }
function assert(c, m) { if (!c) throw new Error(m); }
const sample = fs.readFileSync(CHECKER_DIR + '/sample/via_trace_airgap_sample.txt', 'utf8');
$('inpThresholdGnd').value = '20'; $('inpThresholdSignal').value = '20'; $('inpThresholdPadPair').value = '10';
w.eval(`loadTextData(${JSON.stringify(sample)}, 'sample.txt'); runCheck(true);`);
d.querySelector('nav#tabs button[data-tab="analysis"]').click();
const raf = w.requestAnimationFrame; w.requestAnimationFrame = f => { f(); return 1; };
const main = d.querySelector('.eda-center-col > main');
const modal = () => $('dfmPatternLocateModal');
const open = (mode, index = 0) => $(mode === 'pad' ? 'patViaViaModes' : 'patViaTraceModes').rows[index].querySelector('.dfm-pattern-locate-group').click();
const analysis = () => w.buildDfmDefectPatternAnalysis(w.State.checkResult);

console.log('== DFM 规律分析：具体缺陷定位及来源返回 ==');
test('孔到孔搜索并定位非首项，返回重建行、筛选、滚动和复核状态', () => {
  $('btnPatObjTrace').click();
  const group = analysis().padRows[0];
  assert(group.defects.length >= 2, '样例须包含多个缺陷');
  const value = $('patViaViaModes').rows[0].cells[0].textContent.trim();
  w.PatternState.defectModeFilters.pad[0] = new w.Set([value]); w.renderPatternAnalysis();
  const row = $('patViaViaModes').rows[0], pair = group.defects[1], wrap = row.closest('.tbl-wrap');
  row.querySelector('.dfm-pattern-review').click();
  main.scrollTop = 270; wrap.scrollLeft = 45;
  open('pad');
  assert(modal().classList.contains('open') && modal().querySelectorAll('tbody tr').length === group.defects.length, '应逐项列出真实缺陷');
  const search = modal().querySelector('input'); search.value = 'Via #' + pair.viaB.id; search.dispatchEvent(new w.Event('input', { bubbles: true }));
  const selected = modal().querySelector('button[data-index="1"]'); assert(selected, '按对象号搜索应找到第二项'); selected.click();
  assert(w.State.activeLocatedViaPair.gndViaId === pair.viaA.id && w.State.activeLocatedViaPair.sigViaId === pair.viaB.id, '必须定位所选孔对');
  assert($('btnReturnDfmResults').textContent === '返回规律分析' && $('tab-canvas').classList.contains('active'), '应切到视口并标明返回来源');
  main.scrollTop = 0; $('btnReturnDfmResults').click();
  const restored = $('dfmPattern_pad_0');
  assert(restored && restored !== row && restored.classList.contains('dfm-return-pulse'), '重新渲染后应找到来源行并高亮');
  assert(main.scrollTop === 270 && restored.closest('.tbl-wrap').scrollLeft === 45, '恢复中栏和表格滚动');
  assert(restored.querySelector('.dfm-pattern-review').checked && w.PatternState.defectMode === 'pad', '复核与模式保留');
  assert(w.PatternState.defectModeFilters.pad[0].has(value) && restored.style.display !== 'none' &&
    [...$('patViaViaModes').rows].some(r => r.style.display === 'none'), '返回后保留并应用列筛选');
  restored.querySelector('.dfm-pattern-review').click(); delete w.PatternState.defectModeFilters.pad[0];
});
test('线到孔选择非首项，复核卡返回来源并保留复核', () => {
  $('btnPatObjVia').click(); const group = analysis().lineRows[0], pair = group.defects[1];
  const rep = $('patViaTraceModes').rows[0].querySelector('.dfm-pattern-filter-value').textContent.trim();
  w.PatternState.defectModeFilters.line[5] = new w.Set([rep]); w.renderPatternAnalysis();
  assert($('patViaTraceModes').rows[0].style.display !== 'none', '定位按钮不得改变代表对象筛选值');
  open('line'); modal().querySelector('button[data-index="1"]').click();
  assert(w.State.activeLocatedPair.viaId === pair.via.id && w.State.activeLocatedPair.traceId === pair.trace.id, '应定位所选线孔');
  const back = [...$('dfmSpatialRevBody').querySelectorAll('button')].find(b => b.textContent === '返回规律分析');
  assert(back, '复核卡返回按钮应标明来源');
  $('chkDfmSpatialReview').click();
  assert(w.State.reviewedKeys[pair.via.id + '_' + pair.trace.id], '视口复核应写入状态');
  back.click();
  assert($('tab-analysis').classList.contains('active') && $('dfmPattern_line_0').classList.contains('dfm-return-pulse'), '返回线到孔来源行');
  assert(w.PatternState.defectModeFilters.line[5].has(rep) && $('dfmPattern_line_0').style.display !== 'none', '代表对象筛选返回后保留');
  delete w.PatternState.defectModeFilters.line[5]; w.renderPatternAnalysis();
});
test('大组分页，搜索无结果和关闭焦点', () => {
  const row = $('patViaTraceModes').rows[0], group = analysis().lineRows[0], defects = [];
  for (let i = 0; i < 60; i++) defects.push(group.defects[i % group.defects.length]);
  const source = row.querySelector('.dfm-pattern-locate-group'); w.DfmPatternLocate.open({ defects }, 'line', source);
  assert(modal().querySelectorAll('tbody tr').length === 25 && modal().textContent.includes('第 1 / 3 页'), '每页最多 25 项');
  modal().querySelector('.dfm-pattern-locate-next').click();
  assert(modal().querySelector('button[data-index="25"]') && modal().textContent.includes('第 2 / 3 页'), '下一页应有第 26 项');
  const search = modal().querySelector('input'); search.value = '不存在的对象'; search.dispatchEvent(new w.Event('input', { bubbles: true }));
  assert(modal().textContent.includes('没有匹配的缺陷') && !modal().querySelector('.dfm-pattern-locate-item'), '无结果不得定位');
  modal().querySelector('.dfm-pattern-locate-close').click(); assert(d.activeElement === source, '关闭应恢复焦点');
});
test('从检查结果定位仍返回检查结果', () => {
  d.querySelector('nav#tabs button[data-tab="result"]').click();
  w.showDfmResultView('via_object');
  const resultButton = d.querySelector('#netGroupTableBody .btn-locate-object');
  assert(resultButton, '结果页应有定位按钮'); resultButton.click();
  assert($('btnReturnDfmResults').textContent === '返回检查结果明细', '返回按钮应切回结果来源');
  $('btnReturnDfmResults').click(); assert($('tab-result').classList.contains('active'), '返回结果页');
});
test('页面运行期无脚本错误', () => assert(ctx.errors.length === 0, ctx.errors.join('\n')));
w.requestAnimationFrame = raf; ctx.close();
console.log(`\n结果: ${pass} 通过, ${fail} 失败`); if (fail) process.exitCode = 1;
