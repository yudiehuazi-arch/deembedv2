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

test('孔到孔使用孔 A / 孔 B 的 9 列孔对表头，并与孔到线共用分页和搜索', () => {
  assert($('btnViewNetGroup').textContent.trim() === '孔到孔', '第一个视图应为孔到孔');
  assert($('btnViewPairList').textContent.trim() === '孔到线', '第二个视图应为孔到线');
  assert(!$('padPairCard') && !$('padPairBody'), '不应保留旧独立孔盘对卡片');
  const viaHead = d.querySelector('#netGroupTable thead').textContent;
  const traceHead = d.querySelector('#resTable thead').textContent;
  ['孔 A', '孔 B', '检查项目', '实测间距', '规则阈值', '偏差值'].forEach(v => assert(viaHead.includes(v), '孔到孔表头缺少 ' + v));
  assert(!viaHead.includes('孔对象') && !viaHead.includes('周围孔'), '孔到孔不应再使用单孔汇总表头');
  ['走线对象', '出线层与网络', '周围过孔', '最小孔线间距'].forEach(v => assert(traceHead.includes(v), '孔到线表头缺少 ' + v));
  assert(d.querySelectorAll('#netGroupTable thead th').length === 9, '孔到孔应为 9 列');
  assert(d.querySelectorAll('#resTable thead th').length === 9, '孔到线应为 9 列');
  assert($('paginationBar') && $('inpSearch') && $('selPageSize'), '缺少共用分页或搜索控件');
});

test('引擎保留全部孔对，每组无序物理孔对只形成一行', () => {
  fixedRun(10);
  const result = w.State.checkResult;
  assert(result.padPairs.length === result.padPairStats.total && result.padPairs.length === 34,
    'padPairs 应保留全部 34 对核对记录');
  assert(result.padPairs.filter(p => p.status === '不满足').length === 8, '应有 8 对不满足');
  assert(result.padPairs.filter(p => p.status === '满足').length === 26, '应有 26 对满足');
  const rows = w.DfmObjectViews.viaPairRows(result);
  const physicalKeys = new Set(result.padPairs.map(pair =>
    w.DfmCheck.viaPairVias(pair).map(via => String(via.id)).sort((a, b) => a.localeCompare(b, undefined, { numeric: true })).join('|')));
  assert(rows.length === physicalKeys.size && rows.length === 34, '每组物理孔对应只形成一行');
  assert(rows.reduce((n, item) => n + item.checks.length, 0) === result.padPairs.length,
    '每条规则记录必须只归入对应孔对一次');
  rows.forEach(item => {
    assert(item.key === [String(item.viaA.id), String(item.viaB.id)].join('|'), '孔对键或端点顺序不稳定');
    assert(item.status === (item.defects.length ? '不满足' : '满足'), '孔对总体状态与规则记录不一致');
  });
});

test('同一物理孔对的孔盘与孔中心规则合并在同一行', () => {
  const viaA = { id: 2, origin: [0, 0], net: 'GND', padstack: 'GA', spanLabel: 'L1–L3', isGnd: true };
  const viaB = { id: 10, origin: [8, 0], net: 'SIG', padstack: 'SB', spanLabel: 'L1–L3', isGnd: false };
  const pad = { type: 'via_pad_to_via_pad', viaA, viaB, targetType: 'GND孔盘到信号孔盘', evalDist: 3, threshold: 5, diff: -2, status: '不满足' };
  const center = { type: 'via_center_diff_net', viaA: viaB, viaB: viaA, targetType: '不同网络孔中心距', evalDist: 8, threshold: 7, diff: 1, status: '满足' };
  const result = { padPairs: [pad], viaCenterPairs: [center], padPairStats: { enabled: true }, diffNetCenterStats: { enabled: true } };
  const pairs = w.DfmObjectViews.viaPairRows(result);
  assert(pairs.length === 1 && pairs[0].key === '2|10', '端点顺序相反的规则记录应归入同一无序孔对');
  assert(pairs[0].checks.length === 2 && pairs[0].defects.length === 1 && pairs[0].status === '不满足',
    '孔对行应保留全部规则并给出总体不满足状态');

  const previous = w.State.checkResult;
  w.State.checkResult = result; w.State.activeFilter = 'all'; w.State.pageSize = 'all'; w.State.currentPage = 1;
  w.DfmObjectViews.renderVia();
  assert(viaRows().length === 1, '多规则物理孔对应只渲染一行');
  const text = viaRows()[0].textContent;
  assert(text.includes('GND孔盘到信号孔盘') && text.includes('不同网络孔中心距'), '同一行应显示两条适用规则');
  assert(viaRows()[0].querySelectorAll('.dfm-pair-check-line').length === 8, '四个规则值列应各显示两条对齐记录');
  w.State.checkResult = previous; w.State.pageSize = 'all'; w.State.currentPage = 1; w.DfmObjectViews.renderVia();
});

test('不满足筛选只聚合相关孔对并缓存结果，同时保留同对的满足规则', () => {
  const viaA = { id: 1, origin: [0, 0], net: 'GND', padstack: 'A', isGnd: true };
  const viaB = { id: 2, origin: [8, 0], net: 'SIG', padstack: 'B', isGnd: false };
  const viaC = { id: 3, origin: [30, 0], net: 'SIG2', padstack: 'C', isGnd: false };
  const bad = { type: 'via_pad_to_via_pad', viaA, viaB, evalDist: 2, threshold: 5, status: '不满足' };
  const samePairPass = { type: 'via_center_diff_net', viaA, viaB, evalDist: 8, threshold: 7, status: '满足' };
  const clean = { type: 'via_center_diff_net', viaA, viaB: viaC, evalDist: 30, threshold: 7, status: '满足' };
  const result = { padPairs: [bad], viaCenterPairs: [samePairPass, clean] };
  const defectRows = w.DfmObjectViews.viaPairRows(result, true);
  assert(defectRows.length === 1 && defectRows[0].checks.length === 2,
    '不满足范围应跳过纯满足孔对，但保留问题孔对上的全部适用规则');
  assert(w.DfmObjectViews.viaPairRows(result, true) === defectRows, '同一结果的缺陷孔对聚合应复用缓存');
  const allRows = w.DfmObjectViews.viaPairRows(result);
  assert(allRows.length === 2 && w.DfmObjectViews.viaPairRows(result) === allRows, '全部孔对聚合应独立缓存且不丢记录');
});

test('孔到孔每行直接展示一组孔对、两端属性与规则检查值', () => {
  w.showDfmResultView('via_object');
  w.State.activeFilter = 'all'; w.State.pageSize = 'all'; $('selPageSize').value = 'all'; w.renderResults();
  const pairs = w.DfmObjectViews.viaPairRows(w.State.checkResult);
  assert(w.State.resViewMode === 'via_object', '视图状态应为 via_object');
  assert(viaRows().length === pairs.length, `应显示 ${pairs.length} 组孔对，实际 ${viaRows().length}`);
  const first = viaRows()[0];
  assert(first.cells.length === 9, '孔对行应为 9 列');
  ['Via ', 'GND孔盘到信号孔盘', 'mil', '定位孔对'].forEach(v => assert(first.textContent.includes(v), '孔对行缺少 ' + v));
  assert(first.textContent.match(/Via /g).length === 2, '孔对行应直接显示两个端点');
  assert(!first.querySelector('.btn-toggle-object'), '孔对行不应再通过单孔对象展开周围孔');
  assert(/孔对 本页 \d+ 条，共 \d+ 条/.test($('pageInfo').textContent), '分页文案未按孔对统计');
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

test('孔对规则直接显示在行内，孔到线仍可展开逐项间距明细', () => {
  w.showDfmResultView('via_object');
  const pairRow = d.querySelector('#netGroupTableBody > tr.dfm-object-row');
  assert(pairRow && pairRow.querySelectorAll('.dfm-pair-check-line').length >= 3,
    '孔对行应在检查、实测、阈值和偏差列直接显示规则值');
  assert(!d.querySelector('#netGroupTableBody .btn-toggle-object') && !d.querySelector('#netGroupTableBody > tr.dfm-object-detail'),
    '孔到孔不应保留单孔对象展开层');

  w.showDfmResultView('trace_object');
  d.querySelector('#resTableBody .btn-toggle-object').click();
  const detail = d.querySelector('#resTableBody > tr.dfm-object-detail');
  assert(detail && /Trace \d+ · 线到/.test(detail.textContent), '走线对象明细应显示具体 Trace 与孔类型');
});

test('搜索匹配孔对两端及全部规则，状态与孔类型筛选按孔对生效', () => {
  w.showDfmResultView('via_object');
  w.State.activeFilter = 'all'; w.State.pageSize = 'all'; w.renderResults();
  const pairs = w.DfmObjectViews.viaPairRows(w.State.checkResult);
  setSearch('定位孔对');
  assert(viaRows().length === pairs.length, '操作关键词应匹配全部孔对');
  const target = pairs[0];
  setSearch('via ' + target.viaB.id);
  assert(viaRows().length > 0 && viaRows().some(row => row.textContent.includes('Via ' + target.viaB.id)), '孔对任一端孔号搜索未命中');
  setSearch('不满足');
  assert(viaRows().length === pairs.filter(item => item.defects.length).length, '孔对状态搜索结果不对');
  setSearch('');

  setFilter('btnFilterGnd');
  assert(viaRows().length === pairs.filter(item => (item.viaA.isGnd || item.viaB.isGnd) && item.defects.length).length,
    'GND 筛选应保留包含 GND 孔的不满足孔对');
  setFilter('btnFilterSig');
  assert(viaRows().length === pairs.filter(item => (!item.viaA.isGnd || !item.viaB.isGnd) && item.defects.length).length,
    '信号筛选应保留包含信号孔的不满足孔对');
  setFilter('btnFilterOk');
  assert(viaRows().length === pairs.filter(item => !item.defects.length).length, '满足筛选应只保留全部规则满足的孔对');

  w.showDfmResultView('trace_object');
  w.State.activeFilter = 'all'; w.renderResults();
  const traceObject = w.DfmObjectViews.traceObjects(w.State.checkResult)[0];
  setSearch(String(traceObject.trace.net));
  assert(traceRows().length > 0, '走线网络搜索未命中');
  setSearch('via ' + traceObject.links[0].other.id);
  assert(traceRows().length > 0, '周围孔号应能从走线对象全部明细中搜索');
  setSearch(''); setFilter('btnFilterBad');
});

test('孔对复核写入该孔对全部不满足规则，未复核筛选与当前页总复核正确联动', () => {
  w.State.reviewedKeys = {};
  w.showDfmResultView('via_object');
  w.State.pageSize = 'all'; $('selPageSize').value = 'all'; setFilter('btnFilterBadUnreviewed');
  const before = viaRows().length;
  const checkbox = d.querySelector('#netGroupTableBody .ck-object-review');
  const key = checkbox.dataset.object;
  const item = w.DfmObjectViews.viaPairRows(w.State.checkResult).find(value => value.key === key);
  checkbox.click();
  assert(item.defects.every(pair => w.State.reviewedKeys[w.DfmObjectViews.reviewKey('via', pair)]), '对象复核未覆盖全部不满足明细');
  assert(viaRows().length < before, '已复核孔对应从未复核筛选中消失');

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

test('孔对超过 1000 条时“全部显示”自动退回每页 200 条', () => {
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
  assert(viaRows().length === 200, '首页应渲染 200 组孔对');
  assert(/第 1 \/ 7 页/.test($('pageCurrent').textContent), '1201 组孔对应分 7 页：' + $('pageCurrent').textContent);
  assert(/共 1,201 条/.test($('pageInfo').textContent), '孔对总数文案不对：' + $('pageInfo').textContent);
  w.State.checkResult = base; w.State.pageSize = 50; $('selPageSize').value = '50'; w.State.activeFilter = 'bad'; w.renderResults();
});

test('孔对与走线对象定位都记录返回行，并切换空间视口', () => {
  fixedRun(10);
  w.showDfmResultView('via_object');
  const viaButton = d.querySelector('#netGroupTableBody .btn-locate-object');
  const viaKey = viaButton.dataset.object;
  const viaPair = w.DfmObjectViews.viaPairRows(w.State.checkResult).find(item => item.key === viaKey);
  viaButton.click();
  assert(w.State.resultReturnPosition && w.State.resultReturnPosition.rowId, '孔对定位未记录返回行');
  assert(w.State.activeLocatedViaPair && w.State.activeLocatedViaPair.gndViaId === viaPair.viaA.id &&
    w.State.activeLocatedViaPair.sigViaId === viaPair.viaB.id, '孔对行应定位其两个端点');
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

test('返回结果时恢复完整对象卡片与中栏滚动位置，并触发标记动画', () => {
  w.State.resultReturnPosition = null;
  w.rememberDfmResultPosition(d.body);
  assert(w.State.resultReturnPosition === null, '不在表格行内时不应记录');
  const body = $('resTableBody');
  const row = d.createElement('tr'); row.className = 'dfm-object-row';
  const cell = d.createElement('td'); row.appendChild(cell);
  const detail = d.createElement('tr'); detail.className = 'dfm-object-detail';
  const detailCell = d.createElement('td'); const nestedTable = d.createElement('table'); const nestedRow = d.createElement('tr'); const nestedCell = d.createElement('td'); const button = d.createElement('button');
  nestedCell.appendChild(button); nestedRow.appendChild(nestedCell); nestedTable.appendChild(nestedRow); detailCell.appendChild(nestedTable); detail.appendChild(detailCell);
  body.appendChild(row); body.appendChild(detail);
  row.getBoundingClientRect = () => ({ top: 86 });
  const main = d.querySelector('.eda-center-col > main'); const oldScroll = main.scrollTop; main.scrollTop = 327;
  w.rememberDfmResultPosition(button);
  const pos = w.State.resultReturnPosition;
  assert(pos && pos.rowId === row.id && /^dfmReturnRow_/.test(row.id), '嵌套明细定位应记录所属完整对象卡片');
  assert(pos.rowTop === 86 && pos.mainScrollTop === 327 && typeof pos.scrollX === 'number' && typeof pos.scrollY === 'number', '位置字段不全');
  main.scrollTop = 0;
  const oldRaf = w.requestAnimationFrame; w.requestAnimationFrame = fn => { fn(); return 1; };
  w.returnToDfmResults();
  w.requestAnimationFrame = oldRaf;
  assert(main.scrollTop === 327, '返回后未恢复中栏滚动位置');
  assert(row.classList.contains('dfm-return-pulse') && detail.classList.contains('dfm-return-pulse'), '完整对象卡片及展开明细未触发标记动画');
  row.remove(); detail.remove(); main.scrollTop = oldScroll;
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
