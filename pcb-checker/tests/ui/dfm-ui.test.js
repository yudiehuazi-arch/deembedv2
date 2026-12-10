/* ============================================================================
 * dfm-ui.test.js —— 加工能力检查模块全流程 UI 回归测试（基于三栏渐进式 EDA 工作台）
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
  try {
    fn();
    console.log(`  PASS  ${name}`);
    pass++;
  } catch (err) {
    console.error(`  FAIL  ${name} -> ${err.message}`);
    fail++;
  }
}

console.log('== DFM 加工能力检查：三栏 EDA 壳层与全流程测试 ==');

test('三栏 EDA 壳层完整、悬浮 Tips 正常、静态标题/标签无括号解释', () => {
  if (!d.body.classList.contains('eda-workbench')) throw new Error('缺少 body.eda-workbench');
  if (!d.querySelector('aside.eda-left-rail nav#tabs')) throw new Error('工序条不在左列导轨');
  if (!d.querySelector('aside.eda-right-dock .global-display-ctrl')) throw new Error('显示控制区不在右工具栏');
  const tabs = d.querySelectorAll('nav#tabs button');
  if (tabs.length !== 6) throw new Error('五个工序与检查说明页签应为 6，实际 ' + tabs.length);
  [...d.querySelectorAll('h1, h2, nav#tabs button, .form-item label')].forEach(el => {
    if (/[（(].+[)）]/.test(el.textContent)) {
      throw new Error('静态文案仍含括号解释：' + el.textContent.trim());
    }
  });
  const tipCarrier = d.querySelector('[data-tip]');
  w.EdaTooltip.show(tipCarrier);
  if ($('edaFloatingTooltip').style.display !== 'block') throw new Error('悬浮气泡未显示');
  w.EdaTooltip.hide();
});

test('孔到孔按孔对规则、孔到线按对象明细共用搜索栏', () => {
  const search = $('inpSearch');
  if (!search || !search.placeholder.includes('孔') || !search.placeholder.includes('走线') || !search.placeholder.includes('网络')) {
    throw new Error('结果搜索栏未提示对象搜索范围');
  }
  if (!search.dataset.tip.includes('孔到孔') || !search.dataset.tip.includes('孔到线') ||
      !search.dataset.tip.includes('全部明细') || !search.dataset.tip.includes('不区分大小写')) {
    throw new Error('结果搜索栏未说明两种对象视图的全文匹配范围');
  }
});

test('空间几何视图可按不显示、全显示、线到孔和孔到孔筛选不满足位置', () => {
  const mode = $('selDfmDefectMode');
  if (!mode) throw new Error('缺少不满足位置显示模式');
  const values = [...mode.options].map(option => option.value);
  if (values.join(',') !== 'none,all,line,pad') throw new Error('显示模式不完整：' + values.join(','));
  if (!$('ckDfmLineToGnd') || !$('ckDfmLineToSignal')) throw new Error('线到孔缺少 GND / 信号孔子类型');
  if (!$('inpDfmPadPairSearch') || $('inpDfmPadPairSearch').getAttribute('placeholder') !== 'Padstack / 网络名') {
    throw new Error('孔到孔缺少 Padstack / 网络名搜索栏');
  }
  ['线到 GND 孔不满足', '线到信号孔不满足', '孔到孔不满足'].forEach(label => {
    if (!$('canvasLegend').textContent.includes(label)) throw new Error('图例缺少：' + label);
  });
});

test('空间几何视图图例位于画布下方，不覆盖工具栏或画布内容', () => {
  const stage = d.querySelector('.dfm-canvas-stage');
  const legend = $('canvasLegend');
  if (!stage || !legend || stage.nextElementSibling !== legend) throw new Error('图例应紧随画布区域并位于视图最下方');
  if (!stage.contains($('pcbCanvas')) || !stage.contains($('canvasHud')) || !stage.contains($('measureCard'))) {
    throw new Error('画布浮层应保留在画布定位区域内');
  }
  if (w.getComputedStyle(legend).position === 'absolute') throw new Error('图例仍覆盖在画布或工具栏上');
});

test('加载 97 项坐标样本并验证双阈值计算（5.94 / 9.94 焊盘下 23 处超标）', () => {
  const sampleTxt = fs.readFileSync(path.join(CHECKER_DIR, 'sample/via_trace_airgap_sample.txt'), 'utf8');
  $('inpGndPadDiam').value = '5.94';
  $('inpSignalPadDiam').value = '9.94';
  $('inpThresholdGnd').value = '6.0';
  $('inpThresholdSignal').value = '6.0';
  w.loadTextData(sampleTxt, 'via_trace_airgap_sample.txt');
  w.runCheck(true);

  const badNum = parseInt($('statBadCount').textContent, 10);
  if (badNum !== 23) throw new Error('超标数应为 23，实际 ' + badNum);
  if (!$('statGndBadCount').textContent.includes('23')) throw new Error('GND 孔统计不匹配');
  const minVal = parseFloat($('statMinDist').textContent);
  if (Math.abs(minVal - 5.02) > 0.05) throw new Error('最小实测间距应约为 5.02 mil，实际 ' + minVal);
});

test('独立修改信号孔与 GND 孔阈值并验证筛选、一钻更新、标尺测量与复核', () => {
  $('inpThresholdGnd').value = '5.0';
  $('inpThresholdSignal').value = '8.0';
  $('btnRunCheck').click();
  if (parseInt($('statBadCount').textContent, 10) !== 9) throw new Error('收紧信号阈值后超标数应为 9');

  $('btnFilterGnd').click();
  if (w.State.activeFilter !== 'gnd') throw new Error('GND 筛选未生效');
  $('btnFilterBad').click();

  $('inpGndFirstDrill').value = '5.94';
  $('btnRunCheck').click();
  if (Math.abs(w.State.vias[0].firstDrill - 5.94) > 1e-4) throw new Error('一钻直径未更新');
  $('inpGndFirstDrill').value = '5.54';

  $('btnMeasureMode').click();
  if (!w.State.measureMode || !$('pcbCanvas').classList.contains('measuring')) throw new Error('测量模式未激活');
  w.State.measureSelection = [{ type: 'via', item: w.State.vias[0] }, { type: 'via', item: w.State.vias[1] }];
  w.updateMeasurements();
  if ($('measureCard').style.display !== 'block' || !$('measureCardBody').textContent.includes('孔中心到中心距')) {
    throw new Error('孔到孔测量卡片异常');
  }
  $('btnMeasureMode').click();

  $('inpThresholdGnd').value = '6.0';
  $('inpThresholdSignal').value = '6.0';
  $('btnRunCheck').click();

  $('btnViewPairList').click();
  const firstCk = d.querySelector('#resTableBody .ck-object-review');
  if (firstCk) {
    firstCk.click();
    $('btnFilterBad').click();
    if (![...d.querySelectorAll('#resTableBody .ck-object-review')].some(ck => ck.checked)) {
      throw new Error('走线对象复核状态未保留');
    }
  }
});

test('孔对直接展示、走线对象展开、XSS 防护与不可解析层名保守告警', () => {
  $('btnViewNetGroup').click();
  $('btnFilterAll').click();
  const pairRow = d.querySelector('#netGroupTableBody > tr.dfm-object-row');
  if (!pairRow || !pairRow.textContent.includes('定位孔对')) throw new Error('孔对行或定位操作缺失');
  if (d.querySelector('#netGroupTableBody .btn-toggle-object') || d.querySelector('#netGroupTableBody > tr.dfm-object-detail')) {
    throw new Error('孔对视图不应保留单孔对象展开层');
  }
  $('btnViewPairList').click();
  const traceToggle = d.querySelector('#resTableBody .btn-toggle-object');
  if (!traceToggle) throw new Error('走线对象缺少展开明细按钮');
  traceToggle.click();
  if (!d.querySelector('#resTableBody > tr.dfm-object-detail')) throw new Error('走线对象逐项明细未展开');

  const evil = '<img src=x onerror="window.__pwn=1">';
  const txt = `Total 2 Items\n\nItem 1 < Via >\n  Origin-xy: [100, 100]\n  Net: ${evil}\n  Padstack Name: P\n  Padstack Defined from <L2> to <L5>\n  Circle Drill: 3.94\n~~~~~~~~~~~~\nItem 2 < Trace >\n  Subset: SIGA\n  Net: SIG${evil}\n  Type: Seg\n  Seg Length: 100\n  Seg: xy [100, 103] xy [200, 103] Width (6.0)\n`;
  w.loadTextData(txt, 'evil.txt');
  w.runCheck(true);
  if (d.querySelectorAll('img[src="x"]').length) throw new Error('检测到未转义 HTML 注入');
  if (!/层名无法解析/.test($('runHint').textContent)) throw new Error('缺少未知层名保守检查提示：' + $('runHint').textContent);
});

test('规律分析：按信号孔/按走线切换、维度分布、排序 TopN、明细联动与 CSV 生成', () => {
  const sampleTxt = fs.readFileSync(path.join(CHECKER_DIR, 'sample/via_trace_airgap_sample.txt'), 'utf8');
  $('inpGndPadDiam').value = '7.906';
  $('inpSignalPadDiam').value = '9.94';
  $('inpThresholdGnd').value = '6.0';
  $('inpThresholdSignal').value = '6.0';
  w.loadTextData(sampleTxt, 'via_trace_airgap_sample.txt');
  w.runCheck(true);
  d.querySelector('nav#tabs button[data-tab="analysis"]').click();

  if (w.PatternState.last.objectCount !== 11) throw new Error('问题过孔对象数应为 11');
  if (w.PatternState.last.objects[0].failCount !== 9) throw new Error('首行过孔应有 9 处缺陷');

  $('btnPatObjTrace').click();
  if (w.PatternState.last.objectCount !== 36 || w.PatternState.last.kpis.defectCount !== 42) {
    throw new Error('按走线归纳统计不匹配');
  }

  $('btnPatObjVia').click();
  const csv = w.buildPatternCsv(w.PatternState.last);
  if (!csv.includes('对象维度') || !csv.includes('维度分布') || !csv.includes('亏欠量分档')) {
    throw new Error('规律分析 CSV 段落不完整');
  }

  const firstId = w.PatternState.last.objects[0].id;
  d.querySelector('#tblPatObjectsBody tr button').click();
  if ($('inpSearch').value !== 'Via ' + firstId) throw new Error('未联动跳转并填充搜索框');
  $('inpSearch').value = '';
  $('inpSearch').dispatchEvent(new w.Event('input', { bubbles: true }));
});

test('GND 孔盘到信号孔盘间距、分层规则覆盖与规则 JSON 快照读写', () => {
  const sampleTxt = fs.readFileSync(path.join(CHECKER_DIR, 'sample/via_trace_airgap_sample.txt'), 'utf8');
  $('inpGndPadDiam').value = '7.906';
  $('inpSignalPadDiam').value = '12.0';
  $('inpGndFirstDrill').value = '6.0';
  $('inpSignalFirstDrill').value = '6.0';
  $('inpThresholdPadPair').value = '10';
  w.loadTextData(sampleTxt, 'via_trace_airgap_sample.txt');
  w.runCheck(true);
  if (w.State.checkResult.padPairStats.fail !== 8) throw new Error('阈值 10 mil 时应有 8 对孔盘不满足');

  $('inpThresholdPadPair').value = '0';
  w.runCheck(true);
  if ($('statPadPairBadCount').textContent !== '未启用') throw new Error('填 0 时应显示未启用');

  $('btnLayerRuleTemplate').click();
  const rows = [...$('layerRuleBody').querySelectorAll('tr[data-row]')];
  if (rows.length !== 2) throw new Error('模板应生成 2 条分层规则');
  rows[1].querySelector('.lrGnd').value = '2';
  rows[1].querySelector('.lrSig').value = '2';
  w.runCheck(true);
  if (w.State.checkResult.failCount !== 0) throw new Error('内层放宽至 2 mil 后应为 0 超标');

  w.DfmRuleConfig.loadFromObject({
    kind: 'pcb-dfm-rule-config',
    version: 1,
    fields: { selMode: 'pad_to_trace', inpGndPadDiam: '7.906', selPadShape: 'circle', inpThresholdPadPair: '6.25', inpThresholdViaCenterSameNet: '9.5', inpThresholdViaCenterDiffNet: '11.5' },
    layerRules: [{ layers: 'Top、Bot', gnd: 4.5, sig: 5.5, pad: 6.5 }]
  });
  if ($('inpThresholdPadPair').value !== '6.25' || $('inpThresholdViaCenterSameNet').value !== '9.5' ||
      $('inpThresholdViaCenterDiffNet').value !== '11.5' || $('layerRuleBody').querySelectorAll('tr[data-row]').length !== 1) {
    throw new Error('JSON 规则快照恢复失败');
  }
});

test('同网络孔与不同网络孔中心距规则进入孔到孔结果、统计卡和运行提示', () => {
  const via = (id, x, net, from = 'L1', to = 'L3') => `Item ${id} < Via >\n  Origin-xy: [${x}, 0]\n  Net: ${net}\n  Padstack Name: P${id}\n  Padstack Defined from ${from} to ${to}\n  Circle Drill: 4\n`;
  const surface = (id, x) => `Item ${id} < Via >\n  Origin-xy: [${x}, 0]\n  Net: SURFACE\n  Padstack Name: S${id}\n  Padstack Defined only on Top\n`;
  const txt = `Total 6 Items\n\n${via(1, 0, 'BUS')}\n~~~~~~~~~~~~\n${via(2, 8, 'BUS')}\n~~~~~~~~~~~~\n${via(3, 20, 'OTHER')}\n~~~~~~~~~~~~\n${via(4, 3, 'OTHER', 'L3', 'L5')}\n~~~~~~~~~~~~\n${surface(5, 40)}\n~~~~~~~~~~~~\n${surface(6, 45)}`;
  $('inpThresholdPadPair').value = '0';
  $('inpThresholdViaCenterSameNet').value = '10';
  $('inpThresholdViaCenterDiffNet').value = '15';
  w.loadTextData(txt, 'center-distance.txt');
  if (w.State.checkResult !== null) throw new Error('导入中心距样本后不应自动检查');
  w.runCheck(true);
  const r = w.State.checkResult;
  if (r.sameNetCenterStats.fail !== 1 || r.diffNetCenterStats.fail !== 1) throw new Error('中心距规则统计不正确');
  if ($('statSameNetCenterBadCount').textContent !== '1 / 1' || $('statDiffNetCenterBadCount').textContent !== '1 / 2') {
    throw new Error('中心距统计卡未渲染');
  }
  w.showDfmResultView('via_object'); w.State.activeFilter = 'all'; w.renderResults();
  const pairRows = w.DfmObjectViews.viaPairRows(r);
  if (pairRows.length !== r.viaCenterPairs.length || pairRows.some(item => item.checks.length !== 1)) {
    throw new Error('每条中心距记录应各归入唯一物理孔对行');
  }
  const text = $('netGroupTableBody').textContent;
  if (!text.includes('同网络孔中心距') || !text.includes('不同网络孔中心距')) throw new Error('孔到孔行缺少中心距规则类型');
  if (!/同网络孔中心距核对 1 对/.test($('runHint').textContent) || !/不同网络孔中心距核对 2 对/.test($('runHint').textContent)) {
    throw new Error('运行提示缺少中心距核对汇总');
  }
  if (!/中心距检查已排除单层铜皮焊盘 2 个/.test($('runHint').textContent)) {
    throw new Error('运行提示缺少单层铜皮排除数量');
  }
});

test('Padstack 尺寸覆盖：全局尺寸输入移出可见区，导入后列出 Padstack 并可批量应用', () => {
  ['inpGndPadDiam', 'inpSignalPadDiam', 'inpGndFirstDrill', 'inpSignalFirstDrill'].forEach(id => {
    if (!$(id) || !$(id).closest('[hidden]')) throw new Error('全局尺寸控件应保留但隐藏：' + id);
  });
  const txt = fs.readFileSync(path.join(CHECKER_DIR, 'sample/via_trace_airgap_sample.txt'), 'utf8');
  w.eval(`loadTextData(${JSON.stringify(txt)}, 'padstack-rule-test.txt'); runCheck(true);`);
  const rows = [...$('padstackRuleBody').querySelectorAll('tr[data-padstack]')];
  if (rows.length < 2) throw new Error('应自动列出导入文件中的 Padstack，实际 ' + rows.length);
  const padBefore = rows[0].querySelector('.ps-pad-diameter').value;
  $('padstackSelectAll').click();
  if (rows.some(r => !r.querySelector('.ps-select').checked)) throw new Error('全选应选中全部 Padstack');
  if (rows[0].querySelector('.ps-pad-diameter').value !== padBefore) throw new Error('全选不应改动尺寸列');
  $('padstackSelectAll').click();
  if (rows.some(r => r.querySelector('.ps-select').checked)) throw new Error('再次点击应取消全选');
  $('btnApplyPadstackBulk').click();
  if (!/先勾选/.test($('padstackBulkHint').textContent)) throw new Error('未勾选时应提示先勾选：' + $('padstackBulkHint').textContent);
  rows.slice(0, 2).forEach(r => { r.querySelector('.ps-select').checked = true; });
  $('inpBulkPadDiameter').value = '10.5'; $('inpBulkFirstDrill').value = '4.5';
  $('btnApplyPadstackBulk').click();
  const chosen = rows.slice(0, 2).map(r => r.dataset.padstack);
  const via = w.State.vias.find(v => chosen.includes(v.padstack));
  if (!via || via.padDiameter !== 10.5 || via.firstDrill !== 4.5) throw new Error('批量尺寸未应用到解析后的过孔');
  if (w.State.padstackRules[chosen[0]].padDiameter !== 10.5 || w.State.padstackRules[chosen[1]].firstDrill !== 4.5) {
    throw new Error('Padstack 尺寸未写入规则状态');
  }
  const others = w.State.vias.filter(v => !chosen.includes(v.padstack));
  if (others.some(v => v.padDiameter === 10.5 && v.firstDrill === 4.5)) throw new Error('未勾选的 Padstack 不应被覆盖');
});

test('Padstack 尺寸覆盖：逐行改值自动启用，取消启用后规则移除', () => {
  const row = $('padstackRuleBody').querySelector('tr[data-padstack]');
  const name = row.dataset.padstack;
  row.querySelector('.ps-enable').checked = false;
  row.querySelector('.ps-enable').dispatchEvent(new w.Event('change', { bubbles: true }));
  if (w.State.padstackRules[name]) throw new Error('取消启用后规则应移除');
  const pad = row.querySelector('.ps-pad-diameter');
  pad.value = '9.25';
  pad.dispatchEvent(new w.Event('change', { bubbles: true }));
  if (!row.querySelector('.ps-enable').checked) throw new Error('修改尺寸应自动启用单独尺寸');
  if (w.State.padstackRules[name].padDiameter !== 9.25) throw new Error('逐行尺寸未生效');
});

test('Padstack 尺寸覆盖：规则快照含 padstackRules，载入后回填并先于数据保留', () => {
  const name = $('padstackRuleBody').querySelector('tr[data-padstack]').dataset.padstack;
  const snap = w.DfmRuleConfig.snapshot();
  if (!snap.padstackRules || !snap.padstackRules[name]) throw new Error('快照缺少 padstackRules');
  w.DfmRuleConfig.loadFromObject({
    kind: 'pcb-dfm-rule-config', version: 1, fields: {}, layerRules: [],
    padstackRules: { [name]: { padDiameter: 11, firstDrill: 5 }, '坏项': { padDiameter: -1, firstDrill: 5 } }
  });
  const rule = w.State.padstackRules[name];
  if (!rule || rule.padDiameter !== 11 || rule.firstDrill !== 5) throw new Error('载入后规则未回填');
  if (w.State.padstackRules['坏项']) throw new Error('非法条目应被丢弃');
  const row = $('padstackRuleBody').querySelector('tr[data-padstack="' + name + '"]');
  if (!row.querySelector('.ps-enable').checked || row.querySelector('.ps-pad-diameter').value !== '11') throw new Error('表格未回填载入的规则');
  // 清空数据后载入规则，再次读取不得丢失
  $('padstackRuleBody').innerHTML = '';
  if (!w.readPadstackRulesFromTable()[name]) throw new Error('无表格行时应保留已载入规则');
});

test('页面运行期零脚本错误', () => {
  if (ctx.errors.length) throw new Error(ctx.errors.join(' | '));
});

ctx.close();
console.log(`\n结果: ${pass} 通过, ${fail} 失败`);
if (fail > 0) process.exit(1);
