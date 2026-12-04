/* ============================================================================
 * dfm-results-merge.test.js —— DFM 结果明细：孔到孔 / 孔到线对象视图、
 * 展开、搜索、复核、分页、定位往返与画布缺陷标记。
 * ========================================================================== */
'use strict';

const fs = require('fs');
const path = require('path');
const { openPage, CHECKER_DIR } = require('../helpers/open-page');

const ctx = openPage('dfm.html', { syncCheck: true });
const { w, d } = ctx;
const $ = id => d.getElementById(id);

let pass = 0, fail = 0;
function test(name, fn) {
  try { fn(); console.log(`  PASS  ${name}`); pass++; }
  catch (err) { console.error(`  FAIL  ${name} -> ${err.message}`); fail++; }
}
function assert(c, m) { if (!c) throw new Error(m); }

const sample = fs.readFileSync(path.join(CHECKER_DIR, 'sample/via_trace_airgap_sample.txt'), 'utf8');
const viaRows = () => [...d.querySelectorAll('#netGroupTableBody > tr.dfm-object-row')];
const traceRows = () => [...d.querySelectorAll('#resTableBody > tr.dfm-object-row')];
function setFilter(id) { $(id).click(); }
function setSearch(value) {
  $('inpSearch').value = value;
  $('inpSearch').dispatchEvent(new w.Event('input', { bubbles: true }));
}
function fixedRun(padPairThreshold = 10) {
  if (!$('dfmDataUnit').value) {
    $('dfmDataUnit').value = 'mil';
    $('dfmDataUnit').dispatchEvent(new w.Event('change', { bubbles: true }));
  }
  $('inpGndPadDiam').value = '7.906'; $('inpSignalPadDiam').value = '12.0';
  $('inpGndFirstDrill').value = '6.0'; $('inpSignalFirstDrill').value = '6.0';
  $('inpThresholdGnd').value = '20'; $('inpThresholdSignal').value = '20';
  $('inpThresholdPadPair').value = String(padPairThreshold);
  $('inpSearch').value = ''; w.State.searchQuery = '';
  w.State.activeFilter = 'bad'; w.State.reviewedKeys = {}; w.State.expandedNetKeys = {};
  w.State.pageSize = 50; $('selPageSize').value = '50'; w.State.currentPage = 1;
  w.loadTextData(sample, 'object-view.txt');
  w.runCheck(true);
}

console.log('== DFM 结果明细：孔到孔 / 孔到线对象视图 ==');

test('两个视图都有 9 列对象表头，共用分页与搜索，不保留旧独立孔盘卡片', () => {
  assert($('btnViewNetGroup').textContent.trim() === '孔到孔', '第一个视图应为孔到孔');
  assert($('btnViewPairList').textContent.trim() === '孔到线', '第二个视图应为孔到线');
  assert(!$('padPairCard') && !$('padPairBody'), '不应保留旧独立孔盘对卡片');
  const viaHead = d.querySelector('#netGroupTable thead').textContent;
  const traceHead = d.querySelector('#resTable thead').textContent;
  ['孔对象', '孔属性', '周围孔', '最小孔间距'].forEach(v => assert(viaHead.includes(v), '孔到孔表头缺少 ' + v));
  ['走线对象', '出线层与网络', '周围过孔', '最小孔线间距'].forEach(v => assert(traceHead.includes(v), '孔到线表头缺少 ' + v));
  assert(d.querySelectorAll('#netGroupTable thead th').length === 9, '孔到孔应为 9 列');
  assert(d.querySelectorAll('#resTable thead th').length === 9, '孔到线应为 9 列');
  assert($('paginationBar') && $('inpSearch') && $('selPageSize'), '缺少共用分页或搜索控件');
});

test('引擎保留全部孔对，孔到孔按两个端点分别归入孔对象', () => {
  fixedRun(10);
  const result = w.State.checkResult;
  assert(result.padPairs.length === result.padPairStats.total && result.padPairs.length === 34,
    'padPairs 应保留全部 34 对核对记录');
  assert(result.padPairs.filter(p => p.status === '不满足').length === 8, '应有 8 对不满足');
  assert(result.padPairs.filter(p => p.status === '满足').length === 26, '应有 26 对满足');
  const objects = w.DfmObjectViews.viaObjects(result);
  const uniqueVias = new Set(result.padPairs.flatMap(p => [String(p.gndVia.id), String(p.sigVia.id)]));
  assert(objects.length === uniqueVias.size, '每个参与核对的孔都应形成一个对象');
  assert(objects.reduce((n, item) => n + item.links.length, 0) === result.padPairs.length * 2,
    '每个孔对必须同时归入两个端点孔对象');
  objects.forEach(item => {
    assert(item.links.every(link => String(link.other.id) !== String(item.via.id)), '周围孔不能是对象自身');
    assert(item.status === (item.defects.length ? '不满足' : '满足'), '对象状态与明细不一致');
  });
});

test('孔到孔每行一个孔，汇总周围孔、核对数、最小间距与最大亏欠', () => {
  w.showDfmResultView('via_object');
  w.State.activeFilter = 'all'; w.State.pageSize = 'all'; $('selPageSize').value = 'all'; w.renderResults();
  const objects = w.DfmObjectViews.viaObjects(w.State.checkResult);
  assert(w.State.resViewMode === 'via_object', '视图状态应为 via_object');
  assert(viaRows().length === objects.length, `应显示 ${objects.length} 个孔对象，实际 ${viaRows().length}`);
  const first = viaRows()[0];
  assert(first.cells.length === 9, '孔对象汇总行应为 9 列');
  ['Via ', '共核对', 'mil', '查看明细', '定位孔'].forEach(v => assert(first.textContent.includes(v), '孔对象行缺少 ' + v));
  assert(/孔对象 本页 \d+ 条，共 \d+ 条/.test($('pageInfo').textContent), '分页文案未按孔对象统计');
});

test('孔到线按逻辑走线分组，并将同一 parentTraceId 的几何段合并', () => {
  const via = { id: 9, net: 'GND', padstack: 'P', isGnd: true };
  const pair = id => ({ via, trace: { id, parentTraceId: 77, subset: 'L2', net: 'SIG', width: 6 },
    evalDist: id === 1 ? 3 : 7, threshold: 5, diff: id === 1 ? -2 : 2, status: id === 1 ? '不满足' : '满足' });
  const grouped = w.DfmObjectViews.traceObjects({ netLayerAnalysis: [{ allPairs: [pair(1), pair(2)] }] });
  assert(grouped.length === 1 && grouped[0].traceId === 77, '同一逻辑走线应合成一个对象');
  assert(grouped[0].traces.size === 2 && grouped[0].links.length === 2, '走线对象应保留两个几何段及其孔核对');

  w.showDfmResultView('trace_object');
  w.State.activeFilter = 'all'; w.State.pageSize = 'all'; $('selPageSize').value = 'all'; w.renderResults();
  const objects = w.DfmObjectViews.traceObjects(w.State.checkResult);
  assert(w.State.resViewMode === 'trace_object', '视图状态应为 trace_object');
  assert(traceRows().length === objects.length, `应显示 ${objects.length} 条走线对象，实际 ${traceRows().length}`);
  assert(traceRows()[0].textContent.includes('Trace ') && traceRows()[0].textContent.includes('共核对'), '走线对象汇总内容不完整');
  assert(/走线对象 本页 \d+ 条，共 \d+ 条/.test($('pageInfo').textContent), '分页文案未按走线对象统计');
});

test('两个对象视图都可展开逐项间距，并限制超大对象的明细行数', () => {
  w.showDfmResultView('via_object');
  const button = d.querySelector('#netGroupTableBody .btn-toggle-object');
  const objectKey = button.dataset.object;
  const object = w.DfmObjectViews.viaObjects(w.State.checkResult).find(item => item.key === objectKey);
  button.click();
  let detail = d.querySelector('#netGroupTableBody > tr.dfm-object-detail');
  assert(detail, '孔对象明细未展开');
  assert(detail.querySelectorAll('tbody > tr').length === object.links.length, '孔对象明细条数不对');
  ['周围孔', '对象关系', '实测间距', '规则阈值', '偏差值', '复核状态', '定位'].forEach(v =>
    assert(detail.textContent.includes(v), '孔对象明细缺少 ' + v));
  d.querySelector('#netGroupTableBody .btn-toggle-object').click();
  assert(!d.querySelector('#netGroupTableBody > tr.dfm-object-detail'), '再次点击应收起明细');

  w.showDfmResultView('trace_object');
  d.querySelector('#resTableBody .btn-toggle-object').click();
  detail = d.querySelector('#resTableBody > tr.dfm-object-detail');
  assert(detail && /Trace \d+ · 线到/.test(detail.textContent), '走线对象明细应显示具体 Trace 与孔类型');
});

test('搜索会匹配对象及全部明细；状态、GND/信号与满足筛选按对象生效', () => {
  w.showDfmResultView('via_object');
  w.State.activeFilter = 'all'; w.State.pageSize = 'all'; w.renderResults();
  const objects = w.DfmObjectViews.viaObjects(w.State.checkResult);
  setSearch('查看明细');
  assert(viaRows().length === objects.length, '操作关键词应匹配全部孔对象');
  const target = objects.find(item => item.links.length > 1);
  setSearch('via ' + target.via.id);
  assert(viaRows().length > 0 && viaRows().some(row => row.textContent.includes('Via ' + target.via.id)), '孔号搜索未命中');
  setSearch('不满足');
  assert(viaRows().length === objects.filter(item => item.defects.length).length, '状态搜索结果不对');
  setSearch('');

  setFilter('btnFilterGnd');
  assert(viaRows().length === objects.filter(item => item.via.isGnd && item.defects.length).length, 'GND 筛选应保留超标 GND 孔对象');
  setFilter('btnFilterSig');
  assert(viaRows().length === objects.filter(item => !item.via.isGnd && item.defects.length).length, '信号筛选应保留超标信号孔对象');
  setFilter('btnFilterOk');
  assert(viaRows().length === objects.filter(item => !item.defects.length).length, '满足筛选应只保留全满足孔对象');

  w.showDfmResultView('trace_object');
  w.State.activeFilter = 'all'; w.renderResults();
  const traceObject = w.DfmObjectViews.traceObjects(w.State.checkResult)[0];
  setSearch(String(traceObject.trace.net));
  assert(traceRows().length > 0, '走线网络搜索未命中');
  setSearch('via ' + traceObject.links[0].other.id);
  assert(traceRows().length > 0, '周围孔号应能从走线对象全部明细中搜索');
  setSearch(''); setFilter('btnFilterBad');
});

test('对象复核写入全部不满足明细，未复核筛选与当前页总复核正确联动', () => {
  w.State.reviewedKeys = {};
  w.showDfmResultView('via_object');
  w.State.pageSize = 'all'; $('selPageSize').value = 'all'; setFilter('btnFilterBadUnreviewed');
  const before = viaRows().length;
  const checkbox = d.querySelector('#netGroupTableBody .ck-object-review');
  const key = checkbox.dataset.object;
  const item = w.DfmObjectViews.viaObjects(w.State.checkResult).find(value => value.key === key);
  checkbox.click();
  assert(item.defects.every(pair => w.State.reviewedKeys[w.DfmObjectViews.reviewKey('via', pair)]), '对象复核未覆盖全部不满足明细');
  assert(viaRows().length < before, '已复核孔对象应从未复核筛选中消失');

  w.State.reviewedKeys = {};
  w.showDfmResultView('trace_object');
  w.State.activeFilter = 'bad'; w.State.pageSize = '50'; $('selPageSize').value = '50'; w.renderResults();
  const firstPair = w.DfmObjectViews.traceObjects(w.State.checkResult).find(item => item.defects.length).defects[0];
  w.State.reviewedKeys[w.DfmObjectViews.reviewKey('trace', firstPair)] = true;
  w.renderResults();
  assert($('ckReviewVisible').indeterminate, '部分明细已复核时总复核应为半选');
  const pageKeys = [...d.querySelectorAll('#resTableBody .ck-object-review')].map(el => el.dataset.object);
  $('ckReviewVisible').checked = true;
  $('ckReviewVisible').dispatchEvent(new w.Event('change', { bubbles: true }));
  const traceMap = new Map(w.DfmObjectViews.traceObjects(w.State.checkResult).map(item => [item.key, item]));
  pageKeys.forEach(objectKey => traceMap.get(objectKey).defects.forEach(pair =>
    assert(w.State.reviewedKeys[w.DfmObjectViews.reviewKey('trace', pair)], '总复核漏掉当前页对象明细')));
});

test('对象超过 1000 条时“全部显示”自动退回每页 200 条', () => {
  const base = w.State.checkResult;
  const mkVia = (id, isGnd) => ({ id, net: isGnd ? 'GND' : 'SIG_' + id, padstack: isGnd ? 'G' : 'S', isGnd });
  const center = mkVia(9000, true);
  const mkPair = i => ({ gndVia: center, sigVia: mkVia(10000 + i, false), evalDist: 1, padAirgap: 1,
    threshold: 6, diff: -5, centerDist: 9, status: '不满足' });
  w.State.checkResult = Object.assign({}, base, {
    padPairs: Array.from({ length: 1201 }, (_, i) => mkPair(i)),
    padPairDefects: Array.from({ length: 1201 }, (_, i) => mkPair(i)),
    padPairStats: { enabled: true, total: 1201, fail: 1201 }
  });
  w.showDfmResultView('via_object');
  w.State.activeFilter = 'all'; w.State.pageSize = 'all'; $('selPageSize').value = 'all'; w.renderResults();
  assert(w.State.pageSize === '200' && $('selPageSize').value === '200', '应自动改为每页 200 条');
  assert(viaRows().length === 200, '首页应渲染 200 个孔对象');
  assert(/第 1 \/ 7 页/.test($('pageCurrent').textContent), '1202 个对象应分 7 页：' + $('pageCurrent').textContent);
  assert(/共 1,202 条/.test($('pageInfo').textContent), '对象总数文案不对：' + $('pageInfo').textContent);
  w.State.checkResult = base; w.State.pageSize = 50; $('selPageSize').value = '50'; w.State.activeFilter = 'bad'; w.renderResults();
});

test('孔对象与走线对象定位都记录返回行，并切换空间视口', () => {
  fixedRun(10);
  w.showDfmResultView('via_object');
  const viaButton = d.querySelector('#netGroupTableBody .btn-locate-object');
  const viaKey = viaButton.dataset.object;
  const viaObject = w.DfmObjectViews.viaObjects(w.State.checkResult).find(item => item.key === viaKey);
  const expectedViaPair = viaObject.links[0].pair;
  viaButton.click();
  assert(w.State.resultReturnPosition && w.State.resultReturnPosition.rowId, '孔对象定位未记录返回行');
  assert(w.State.activeLocatedViaPair && w.State.activeLocatedViaPair.gndViaId === expectedViaPair.gndVia.id &&
    w.State.activeLocatedViaPair.sigViaId === expectedViaPair.sigVia.id, '孔对象应定位其最危险孔对');
  assert($('tab-canvas').classList.contains('active') && $('btnReturnDfmResults').style.display !== 'none', '未切到空间视口或返回按钮不可见');
  $('btnReturnDfmResults').click();
  assert($('tab-result').classList.contains('active'), '应返回检查结果页');

  w.showDfmResultView('trace_object');
  const traceButton = d.querySelector('#resTableBody .btn-locate-object');
  traceButton.click();
  assert(w.State.activeLocatedViaPair === null, '走线对象定位应清除孔对高亮');
  assert(w.State.resultReturnPosition && d.getElementById(w.State.resultReturnPosition.rowId), '走线对象定位未记录有效返回行');
  assert($('dfmSpatialRevBody').textContent.includes('走线:'), '走线对象定位后应显示空间复核卡');
  $('btnReturnDfmResults').click();
});

test('几何视口不满足位置：不显示、全显示、线到孔子类型与孔到孔搜索均生效', () => {
  fixedRun(10);
  const mode = $('selDfmDefectMode');
  mode.value = 'all'; mode.dispatchEvent(new w.Event('change', { bubbles: true }));
  let visible = w.getVisibleDfmDefects();
  assert(visible.line.length > 0 && visible.pad.length === 8 && visible.total === visible.line.length + 8,
    '全显示应同时包含线到孔与孔到孔不满足位置');
  mode.value = 'none'; mode.dispatchEvent(new w.Event('change', { bubbles: true }));
  visible = w.getVisibleDfmDefects();
  assert(visible.total === 0 && $('canvasHud').dataset.lineDefects === '0' && $('canvasHud').dataset.padDefects === '0', '不显示应清空特别标记');
  mode.value = 'line'; mode.dispatchEvent(new w.Event('change', { bubbles: true }));
  $('ckDfmLineToGnd').checked = false; $('ckDfmLineToGnd').dispatchEvent(new w.Event('change', { bubbles: true }));
  visible = w.getVisibleDfmDefects();
  assert(visible.line.length > 0 && visible.pad.length === 0 && visible.line.every(pair => !pair.isGndVia), '关闭 GND 后应只标记线到信号孔');
  $('ckDfmLineToGnd').checked = true; $('ckDfmLineToGnd').dispatchEvent(new w.Event('change', { bubbles: true }));
  mode.value = 'pad'; mode.dispatchEvent(new w.Event('change', { bubbles: true }));
  const first = w.State.checkResult.padPairDefects[0];
  $('inpDfmPadPairSearch').value = first.sigVia.net;
  $('inpDfmPadPairSearch').dispatchEvent(new w.Event('input', { bubbles: true }));
  visible = w.getVisibleDfmDefects();
  assert(visible.line.length === 0 && visible.pad.length > 0 && visible.pad.every(defect =>
    [defect.gndVia.net, defect.sigVia.net].some(value => String(value).toLowerCase().includes(first.sigVia.net.toLowerCase()))), '孔到孔搜索未按网络生效');
  $('inpDfmPadPairSearch').value = '';
  mode.value = 'all'; mode.dispatchEvent(new w.Event('change', { bubbles: true }));
});

test('视口复核卡的返回按钮走位置恢复入口', () => {
  const via = w.State.checkResult.defectPairs[0];
  w.renderDfmSpatialReviewCard ? w.renderDfmSpatialReviewCard(via.via.id, via.trace.id) : w.locateInCanvas(via.via.id, via.trace.id);
  const btn = [...$('dfmSpatialRevBody').querySelectorAll('button')].find(b => /返回/.test(b.textContent));
  assert(btn && btn.textContent === '返回检查结果明细', '复核卡应有返回检查结果明细');
  assert(/returnToDfmResults\(\)/.test(btn.getAttribute('onclick')), '应调用 returnToDfmResults');
});

test('rememberDfmResultPosition：记录行 id、位置与滚动；无行时不改状态', () => {
  w.State.resultReturnPosition = null;
  w.rememberDfmResultPosition(d.body);
  assert(w.State.resultReturnPosition === null, '不在表格行内时不应记录');
  const row = d.createElement('tr'); const cell = d.createElement('td'); const button = d.createElement('button');
  cell.appendChild(button); row.appendChild(cell); $('resTableBody').appendChild(row);
  w.rememberDfmResultPosition(button);
  const pos = w.State.resultReturnPosition;
  assert(pos && pos.rowId === row.id && /^dfmReturnRow_/.test(row.id), '应为无 id 行补 id 并记录');
  assert(typeof pos.rowTop === 'number' && typeof pos.scrollX === 'number' && typeof pos.scrollY === 'number', '位置字段不全');
  row.remove();
});

test('画布过孔绘制：全板总览用方点，放大后画完整孔，孔对高亮带标注', () => {
  const calls = [];
  const rec = new Proxy({}, { get: (_, key) => (...args) => { calls.push([key, ...args]); }, set: (_, key, value) => { calls.push(['set:' + key, value]); return true; } });
  const via = { id: 7, origin: [0, 0], padRadius: 5, drill: 4, firstDrillRadius: 3, isGnd: false, viaSpanType: 'thru', spanShort: '' };
  const base = (zoom, located) => ({ vias: [via], vp: { zoom }, bounds: { minX: -100, maxX: 100, minY: -100, maxY: 100 },
    worldToScreen: (x, y) => [x * zoom, y * zoom], showLabels: false, activeLayerFocus: '', measureSelection: [], locatedPair: located });
  const names = () => calls.map(call => call[0]);
  w.DfmCanvasVias.draw(rec, base(0.5, null));
  assert(names().includes('fillRect') && !names().includes('arc'), '总览应只用 fillRect');
  calls.length = 0; w.DfmCanvasVias.draw(rec, base(2, null));
  assert(names().filter(name => name === 'arc').length === 3 && !names().includes('fillRect'), '放大后应画完整孔');
  calls.length = 0; w.DfmCanvasVias.draw(rec, base(0.5, { gndViaId: 7, sigViaId: 8 }));
  assert(calls.some(call => call[0] === 'fillText' && call[1] === '孔到孔 Via 7') && names().includes('arc'), '孔对应有高亮圈与标注');
});

test('不满足位置：线到 GND、线到信号与孔到孔使用独立颜色和标记', () => {
  const calls = [];
  const rec = new Proxy({}, { get: (_, key) => (...args) => { calls.push([key, ...args]); }, set: (_, key, value) => { calls.push(['set:' + key, value]); return true; } });
  const gnd = { id: 1, origin: [0, 0], padRadius: 4, isGnd: true, net: 'GND', padstack: 'G' };
  const sig = { id: 2, origin: [20, 0], padRadius: 5, isGnd: false, net: 'SIG', padstack: 'S' };
  const drawn = w.DfmCanvasDefects.draw(rec, {
    selection: { line: [{ via: gnd, proj: [0, 6], isGndVia: true, evalDist: 2.5 }, { via: sig, proj: [20, 7], isGndVia: false, evalDist: 3.5 }],
      pad: [{ gndVia: gnd, sigVia: sig, padAirgap: 4.5 }] },
    vp: { zoom: 1 }, bounds: { minX: -50, maxX: 50, minY: -50, maxY: 50 }, worldToScreen: (x, y) => [x + 100, 100 - y], showLabels: true
  });
  const styles = calls.filter(call => call[0] === 'set:strokeStyle' || call[0] === 'set:fillStyle').map(call => call[1]);
  assert(drawn.line === 2 && drawn.pad === 1 && drawn.total === 3, '三类标记数量不正确');
  ['#f59e0b', '#fb7185', '#a78bfa'].forEach(color => assert(styles.includes(color), '缺少颜色 ' + color));
  const labels = calls.filter(call => call[0] === 'fillText').map(call => call[1]).join('|');
  assert(labels.includes('线→GND') && labels.includes('线→信号') && labels.includes('孔→孔'), '标记文字不完整');
});

test('页面运行期零脚本错误', () => { assert(!ctx.errors.length, ctx.errors.join(' | ')); });

ctx.close();
console.log(`\n结果: ${pass} 通过, ${fail} 失败`);
if (fail > 0) process.exit(1);
