/* ============================================================================
 * trace-ui.test.js —— 走线检查模块全流程 UI 回归测试（基于三栏渐进式 EDA 工作台）
 * ========================================================================== */
'use strict';

const { openPage } = require('../helpers/open-page');

const ctx = openPage('index.html');
const { dom, w, d } = ctx;

let passed = 0, failed = 0;
function t(name, fn) {
  try { fn(); passed++; console.log('  PASS  ' + name); }
  catch (e) { failed++; console.log('  FAIL  ' + name + '  -> ' + e.message); }
}
function click(id) {
  const el = d.getElementById(id);
  if (!el) throw new Error('找不到 #' + id);
  el.click();
}
function clickTab(tabKey) {
  const btn = d.querySelector('#tabs button[data-tab="' + tabKey + '"]');
  if (!btn) throw new Error('找不到 tab: ' + tabKey);
  btn.click();
}
function activeTab() {
  const s = d.querySelector('section.tab.active');
  return s ? s.id : '(none)';
}

console.log('== 走线检查模块 UI 流程与三栏 EDA 壳层测试 ==');

t('三栏 EDA 壳层结构完整（左导轨 + 中视口渐进工序条 + 右遥测与工具栏）与悬浮 Tips 可用', () => {
  if (!d.body.classList.contains('eda-workbench')) throw new Error('缺少 body.eda-workbench');
  if (!d.querySelector('aside.eda-left-rail nav#tabs')) throw new Error('工序条 nav#tabs 应位于左列导轨');
  if (!d.querySelector('aside.eda-right-dock .global-display-ctrl')) throw new Error('工作区控制区应位于右列工具栏');
  if (!d.getElementById('edaActiveStageLabel') || !d.getElementById('btnEdaNextStage')) throw new Error('缺少渐进工序状态条');
  const tipCarrier = d.querySelector('[data-tip]');
  if (!tipCarrier) throw new Error('页面缺少 data-tip 悬浮提示载体');
  w.EdaTooltip.show(tipCarrier);
  const tipBox = d.getElementById('edaFloatingTooltip');
  if (!tipBox || tipBox.style.display !== 'block') throw new Error('悬浮气泡未能弹出');
  w.EdaTooltip.hide();
});

t('数据导入支持 Mil、Inch、Micron、Millimeter、Centimeter 五种原始单位', () => {
  const unit = d.getElementById('selUnit');
  if (!unit) throw new Error('缺少数据单位选择框');
  const labels = [...unit.options].map(option => option.textContent.trim());
  const values = [...unit.options].map(option => option.value);
  if (labels.join(',') !== 'Mil,Inch,Micron,Millimeter,Centimeter') throw new Error('单位名称或顺序错误：' + labels.join(','));
  if (values.join(',') !== 'mil,inch,micron,mm,cm') throw new Error('单位值错误：' + values.join(','));
  if (unit.value !== 'mil') throw new Error('默认单位应保持 Mil');
});

click('btnSample');
t('导入/加载数据后直接自动应用并统计，直接切换到概览页', () => {
  if (activeTab() !== 'tab-overview') throw new Error('当前页=' + activeTab());
  if (!/文件声明 10 个 Item/.test(d.getElementById('fmtLabel').textContent)) throw new Error(d.getElementById('fmtLabel').textContent);
});
t('概览卡含 TXT 声明 Item 总数=10 与记录数10', () => {
  const s = d.getElementById('ovCards').textContent;
  if (!s.includes('10TXT 声明 Item 总数')) throw new Error(s);
  if (!s.includes('10走线记录数')) throw new Error(s);
});
t('标题栏 hdrMeta 显示声明/解析/网络数', () => {
  const s = d.getElementById('hdrMeta').textContent;
  if (!/声明 10 个 Item \/ 解析 10 条记录 \/ 8 个网络/.test(s)) throw new Error(s);
});
t('导入后切换数据单位会立即刷新现有统计标注，但不换算原始数值', () => {
  const unit = d.getElementById('selUnit');
  const totalBefore = d.querySelector('#ovCards .stat:nth-child(5) .v').textContent;
  unit.value = 'micron';
  unit.dispatchEvent(new dom.window.Event('change'));
  if (w.S.unit !== 'micron') throw new Error('状态单位未更新：' + w.S.unit);
  if (!d.getElementById('ovCards').textContent.includes('总线长 · micron')) throw new Error('概览单位未刷新');
  const totalAfter = d.querySelector('#ovCards .stat:nth-child(5) .v').textContent;
  if (totalAfter !== totalBefore) throw new Error('切换单位不应换算原始数值：' + totalBefore + ' -> ' + totalAfter);
  unit.value = 'mil';
  unit.dispatchEvent(new dom.window.Event('change'));
});

click('btnRunCheck');
t('运行检查后到结果页, 未检查横幅出现(403无规则)', () => {
  if (activeTab() !== 'tab-result') throw new Error(activeTab());
  if (!/未检查/.test(d.getElementById('resBanner').textContent)) throw new Error('横幅: ' + d.getElementById('resBanner').textContent);
});
t('结果卡: 8网络/通过3/不符合4/未检查1', () => {
  const s = d.getElementById('resCards').textContent;
  ['8网络总数', '3符合网络', '4不符合网络', '1未设规则网络'].forEach(x => { if (!s.includes(x)) throw new Error('缺 ' + x + ' in ' + s); });
});

click('btnQuickGen');
t('横幅一键生成 -> 规则页且3个层规则行', () => {
  if (activeTab() !== 'tab-rules') throw new Error(activeTab());
  const n = d.querySelectorAll('#ruleRows .rulegrid').length;
  if (n !== 3) throw new Error('rows=' + n);
});
const rows = [...d.querySelectorAll('#ruleRows .rulegrid')];
const r1 = rows.find(r => r.querySelector('.rN').value === '02G01P');
r1.querySelector('[data-act="fill"]').click();
t('按层数据填充按钮: 提取 02G01P 实际线宽组合 (5.6, 5.6-6) 填入, 线长方式=list', () => {
  const val = r1.querySelector('.rW').value;
  if (val !== '5.6, 5.6-6' && val !== '5.6,5.6-6') throw new Error('实际填充=' + val);
  if (r1.querySelector('.rM').value !== 'list') throw new Error(r1.querySelector('.rM').value);
});

r1.querySelector('.rW').value = '5.6';
r1.querySelector('.rM').value = 'range';
r1.querySelector('.rL').value = '1000,2500';
click('btnRunCheck');
t('重跑: 不符合网络=4, 未检查=1', () => {
  const s = d.getElementById('resCards').textContent;
  if (!s.includes('4不符合网络')) throw new Error(s);
  if (!s.includes('1未设规则网络')) throw new Error(s);
});
t('结果按出线层分表, 表头包含「应满足的线长」「线宽组合变化顺序」「应满足的线宽组合变化」, 且已移除「直/弧段」列', () => {
  const cards = [...d.querySelectorAll('#resLayers .layer-res')];
  const titles = cards.map(c => c.querySelector('h2').textContent);
  if (!titles.some(t => t.includes('02G01P'))) throw new Error(titles.join(' | '));
  if (!titles.some(t => t.includes('02G03P'))) throw new Error(titles.join(' | '));
  const ths = [...d.querySelectorAll('#resLayers .layer-res:first-child th')].map(th => th.textContent.trim());
  const lenIdx = ths.findIndex(txt => txt.includes('总线长'));
  if (lenIdx < 0 || ths[lenIdx + 1] !== '应满足的线长') throw new Error('总线长右侧应为「应满足的线长」: ' + ths.join(', '));
  const widIdx = ths.findIndex(txt => txt.includes('线宽组合变化顺序'));
  if (widIdx < 0 || ths[widIdx + 1] !== '应满足的线宽组合变化') throw new Error('线宽组合变化顺序右侧应为「应满足的线宽组合变化」: ' + ths.join(', '));
  if (ths.some(txt => txt.includes('直/弧段'))) throw new Error('直/弧段列未删除: ' + ths.join(', '));
  if (ths.some(txt => txt.includes('不符合原因'))) throw new Error('旧原因列还在');
  if (d.getElementById('netSumTbl')) throw new Error('旧汇总表还在');

  // 验证查看类型下拉筛选与应满足的线长匹配最近目标值（如 1050.0778 -> 1050mil）
  const fltType = d.getElementById('fltType');
  if (!fltType) throw new Error('缺少查看类型下拉框 #fltType');
  const optLabels = [...fltType.options].map(o => o.textContent.trim());
  if (optLabels.join(',') !== '全部,总线长,线宽组合变化,弧半径') throw new Error('查看类型选项不符: ' + optLabels.join(','));

  fltType.value = 'width';
  fltType.dispatchEvent(new dom.window.Event('change'));
  const widthRows = [...d.querySelectorAll('#resLayers tbody tr')];
  if (widthRows.length !== 1 || !widthRows[0].textContent.includes('106_P')) throw new Error('按线宽组合变化筛选结果错误');

  fltType.value = 'length';
  fltType.dispatchEvent(new dom.window.Event('change'));
  const lenRows = [...d.querySelectorAll('#resLayers tbody tr')];
  if (lenRows.length !== 3 || !lenRows.some(r => r.textContent.includes('301_P'))) throw new Error('按总线长筛选结果错误');

  fltType.value = '';
  fltType.dispatchEvent(new dom.window.Event('change'));

  // 验证列表模式下 1050.0778 对应应满足的线长为 1050mil
  const fakeRec = { layer: '02G01P', length: 1050.0778, widthsArr: [4.5, 7], widthSeq: [4.5, 7] };
  dom.window.TraceApp.S.rules = [{ layer: '02G01P', enabled: true, checkLen: true, lenMode: 'list', lengths: [800, 1050, 1500], checkWidth: true, widthsText: '4.5-6.8, 5.6' }];
  if (dom.window.TraceApp.formatExpectedLength(fakeRec) !== '1050mil') {
    throw new Error('应满足的线长计算错误: ' + dom.window.TraceApp.formatExpectedLength(fakeRec));
  }
  if (dom.window.TraceApp.formatExpectedWidthCombo(fakeRec) !== '4.5 → 6.8') {
    throw new Error('应满足的线宽组合变化计算错误: ' + dom.window.TraceApp.formatExpectedWidthCombo(fakeRec));
  }
  const physicalAliasRec = { ...fakeRec, layer: '02IS01' };
  if (dom.window.TraceApp.formatExpectedLength(physicalAliasRec) !== '1050mil' ||
      dom.window.TraceApp.formatExpectedWidthCombo(physicalAliasRec) !== '4.5 → 6.8') {
    throw new Error('02IS01 应按物理 L2 使用 02G01P 规则');
  }
  click('btnRunCheck');
});
t('02G01P 表中 106_P 整行标红, 线宽组合「5.6 → 6」标红高亮并给出原因提示', () => {
  const card = [...d.querySelectorAll('#resLayers .layer-res')].find(c => c.querySelector('h2').textContent.includes('02G01P'));
  if (card.textContent.includes('02G03P')) throw new Error('混层');
  const tr = [...card.querySelectorAll('tr')].find(x => x.textContent.includes('106_P'));
  if (!tr) throw new Error('no row');
  if (!tr.className.includes('fail')) throw new Error('not red');
  const bad = tr.querySelector('.badval');
  if (!bad || !bad.textContent.includes('5.6 → 6')) throw new Error(tr.innerHTML);
  if (!tr.querySelector('td.badcell')) throw new Error('badcell missing');
  if (!bad.getAttribute('data-tip').includes('线宽组合不符合')) throw new Error('缺少 data-tip 原因提示: ' + bad.getAttribute('data-tip'));
});

t('走线检查结果不符合行带复验勾选框，勾选后该行变灰', () => {
  const failTr = d.querySelector('#resLayers tr.fail');
  if (!failTr) throw new Error('没有不符合行');
  const chk = failTr.querySelector('.chk-trace-rev');
  if (!chk) throw new Error('缺少复验勾选框');
  if (failTr.classList.contains('reviewed')) throw new Error('初始不应为 reviewed');

  chk.checked = true;
  chk.dispatchEvent(new dom.window.Event('change', { bubbles: true }));
  if (!failTr.classList.contains('reviewed')) throw new Error('勾选后整行应增加 .reviewed 样式变灰');

  chk.checked = false;
  chk.dispatchEvent(new dom.window.Event('change', { bubbles: true }));
  if (failTr.classList.contains('reviewed')) throw new Error('取消勾选后应恢复原状');
});

t('走线检查结果每一条不满足项均提供「定位」按钮，点击后切换到⑤空间几何视口与测量并支持空间复验与返回', () => {
  const failRows = [...d.querySelectorAll('#resLayers tr.fail')];
  if (failRows.length < 1) throw new Error('缺少不满足行');
  failRows.forEach(tr => {
    const btn = tr.querySelector('.btn-locate-trace');
    if (!btn || btn.textContent.trim() !== '定位') throw new Error('不满足行缺少定位按钮');
  });

  const targetRow = failRows.find(tr => tr.textContent.includes('106_P')) || failRows[0];
  const locBtn = targetRow.querySelector('.btn-locate-trace');
  locBtn.click();

  if (activeTab() !== 'tab-canvas') throw new Error('点击定位后未切换到 tab-canvas，当前=' + activeTab());
  const vp = dom.window.TraceApp.S.canvas.viewport;
  const cvs = d.getElementById('traceCanvas');
  const screenSpanW = (vp.maxX - vp.minX) * vp.zoom;
  const screenSpanH = (vp.maxY - vp.minY) * vp.zoom;
  const fillRatio = Math.max(screenSpanW / cvs.width, screenSpanH / cvs.height);
  if (fillRatio < 0.8) throw new Error('定位走线未放大填满视口，fillRatio=' + fillRatio.toFixed(3));
  const revCard = d.getElementById('traceSpatialReviewCard');
  if (!revCard || revCard.style.display === 'none') throw new Error('空间复核浮窗未显示');
  if (!revCard.textContent.includes('106_P')) throw new Error('空间复核浮窗未显示目标网络 106_P');
  const retBtn = d.getElementById('btnReturnTraceResults');
  if (!retBtn || retBtn.style.display === 'none') throw new Error('工具栏「返回检查结果明细」按钮未显示');

  // 定位态不再降低其他走线透明度，图例位于画布下方且不覆盖工具栏/画布
  const viewerSource = require('fs').readFileSync(require('path').join(__dirname, '../../packages/pages/trace/trace-canvas-viewer.js'), 'utf8');
  if (/locatedRec\)\s*ctx\.globalAlpha\s*=/.test(viewerSource)) throw new Error('定位态仍在透明处理其他走线');
  const canvasStage = d.querySelector('.trace-canvas-stage');
  const legend = d.getElementById('traceCanvasLegend');
  if (!canvasStage || !legend || canvasStage.nextElementSibling !== legend) throw new Error('图例应紧随画布区域并位于视图最下方');
  if (dom.window.getComputedStyle(legend).position === 'absolute') throw new Error('图例仍覆盖在画布或按钮上');

  // 在空间视图中勾选复验，应同步更新结果表对应行
  const spChk = d.getElementById('chkTraceSpatialReview');
  if (!spChk) throw new Error('空间复核浮窗缺少复验勾选框');
  spChk.checked = true;
  spChk.dispatchEvent(new dom.window.Event('change', { bubbles: true }));

  // 点击测量标尺按钮切换标尺模式
  click('btnTraceMeasureMode');
  if (!d.getElementById('traceCanvasHud').textContent.includes('标尺测量已开启')) throw new Error('标尺模式未开启');
  click('btnTraceMeasureMode');

  // 点击返回检查结果明细
  retBtn.click();
  if (activeTab() !== 'tab-result') throw new Error('点击返回检查结果明细后未回到 tab-result');
  const updatedRow = [...d.querySelectorAll('#resLayers tr.fail')].find(tr => tr.textContent.includes('106_P'));
  if (!updatedRow || !updatedRow.classList.contains('reviewed')) throw new Error('空间复验状态未同步到结果明细表');

  // 恢复未复验状态以便后续测试
  const rowChk = updatedRow.querySelector('.chk-trace-rev');
  rowChk.checked = false;
  rowChk.dispatchEvent(new dom.window.Event('change', { bubbles: true }));
});

t('适应全屏与聚焦不满足区域支持 Micron 等大坐标范围，并正确切换按钮状态', () => {
  const records = w.S.records;
  const savedSegs = records.map(record => record.segs);
  const scaleFields = ['x1', 'y1', 'x2', 'y2', 'cx', 'cy', 'radius', 'width', 'len'];
  records.forEach(record => {
    record.segs = (record.segs || []).map(seg => {
      const scaled = Object.assign({}, seg);
      scaleFields.forEach(key => { if (Number.isFinite(scaled[key])) scaled[key] *= 1000; });
      return scaled;
    });
  });

  try {
    w.S.canvas.locatedIdx = null;
    w.TraceApp.initCanvasData();
    clickTab('canvas');
    const vp = w.S.canvas.viewport;
    const canvas = d.getElementById('traceCanvas');
    const assertFits = (padX, padY, label) => {
      const spanW = (vp.maxX - vp.minX) * vp.zoom;
      const spanH = (vp.maxY - vp.minY) * vp.zoom;
      if (spanW > canvas.width - padX * 2 + 0.01 || spanH > canvas.height - padY * 2 + 0.01) {
        throw new Error(label + ' 未完整纳入视口：' + spanW.toFixed(2) + '×' + spanH.toFixed(2));
      }
    };

    vp.zoom = 2;
    vp.panX = 999;
    vp.panY = -777;
    click('btnTraceFitView');
    assertFits(80, 64, '适应全屏');
    if (vp.zoom >= 0.05) throw new Error('测试未覆盖大坐标低缩放场景，zoom=' + vp.zoom);
    if (!d.getElementById('btnTraceFitView').classList.contains('active') || d.getElementById('btnTraceZoomDefects').classList.contains('active')) {
      throw new Error('适应全屏按钮状态未同步');
    }

    vp.zoom = 2;
    vp.panX = -999;
    vp.panY = 777;
    click('btnTraceZoomDefects');
    assertFits(72, 56, '聚焦不满足区域');
    if (!d.getElementById('btnTraceZoomDefects').classList.contains('active') || d.getElementById('btnTraceFitView').classList.contains('active')) {
      throw new Error('聚焦不满足区域按钮状态未同步');
    }
  } finally {
    records.forEach((record, index) => { record.segs = savedSegs[index]; });
    w.S.canvas.locatedIdx = null;
    w.TraceApp.initCanvasData();
    clickTab('result');
  }
});

t('规则行带线宽组合/总线长/指定线宽线长/弧半径各自的检查输入与勾选', () => {
  if (!r1.querySelector('.rCW') || !r1.querySelector('.rCL') || !r1.querySelector('.rCWL') || !r1.querySelector('.rCR')) throw new Error('缺检查勾选');
  if (!r1.querySelector('.rW') || !r1.querySelector('.rWL')) throw new Error('缺输入框');
  if (!r1.querySelector('.rW').getAttribute('placeholder').includes('6.9-6-3.94')) throw new Error('placeholder未更新');
});

t('总线长新增综合模式，分层与默认规则可经 JSON 保存并实际恢复', () => {
  const labels = [...r1.querySelector('.rM').options].map(option => option.textContent);
  const defMode = d.getElementById('defLenMode');
  const defLengths = d.getElementById('defLengths');
  const defCheck = d.getElementById('defCheckLen');
  const defLabels = [...defMode.options].map(option => option.textContent);
  if (labels.join('/') !== '不检查/列表/范围/综合' || defLabels.join('/') !== labels.join('/')) throw new Error(labels.join('/'));
  const previousDefault = { mode: defMode.value, text: defLengths.value, check: defCheck.checked };
  r1.querySelector('.rM').value = 'mixed';
  r1.querySelector('.rL').value = '13970，25400，5130-5270.5';
  r1.querySelector('.rCL').checked = true;
  defMode.value = 'mixed';
  defLengths.value = '4000,5000-5100.25';
  defCheck.checked = true;
  w.TraceApp.collectRules();
  const mixed = w.TraceApp.S.rules.find(rule => rule.layer === '02G01P');
  if (!mixed || mixed.lenMode !== 'mixed' || mixed.lengths.join('/') !== '13970/25400') throw new Error(JSON.stringify(mixed));
  if (mixed.lenRanges.length !== 1 || mixed.lenRanges[0].min !== 5130 || mixed.lenRanges[0].max !== 5270.5) throw new Error(JSON.stringify(mixed.lenRanges));
  if (w.TraceApp.S.defaultRule.lengths.join('/') !== '4000' || w.TraceApp.S.defaultRule.lenRanges[0].max !== 5100.25) throw new Error(JSON.stringify(w.TraceApp.S.defaultRule));
  const snapshot = JSON.parse(JSON.stringify(w.TraceApp.ruleSnapshot()));
  const savedMixed = snapshot.rules.find(rule => rule.layer === '02G01P');
  if (snapshot.version !== 4 || savedMixed.lenMode !== 'mixed' || savedMixed.lenText !== '13970，25400，5130-5270.5') throw new Error(JSON.stringify(savedMixed));
  w.TraceApp.applyRulePack(snapshot);
  const restored = [...d.querySelectorAll('#ruleRows .rulegrid')].find(row => row.querySelector('.rN').value === '02G01P');
  if (!restored || restored.querySelector('.rM').value !== 'mixed' || restored.querySelector('.rL').value !== savedMixed.lenText) throw new Error('分层规则未恢复');
  if (defMode.value !== 'mixed' || defLengths.value !== '4000,5000-5100.25') throw new Error('默认规则未恢复');
  w.TraceApp.collectRules();
  if (w.TraceApp.S.defaultRule.lengths[0] !== 4000 || w.TraceApp.S.defaultRule.lenRanges[0].min !== 5000) throw new Error('恢复后默认规则未重新解析');
  const layerRecord = w.S.records.find(record => record.layer === '02G01P');
  if (w.TraceApp.formatExpectedLength(layerRecord) !== '13970 / 25400 / 5130~5270.5mil') throw new Error('结果未展示完整综合要求');
  restored.querySelector('.rM').value = 'range';
  restored.querySelector('.rL').value = '1000,2500';
  defMode.value = previousDefault.mode;
  defLengths.value = previousDefault.text;
  defCheck.checked = previousDefault.check;
  w.TraceApp.syncMasterSwitches();
  w.TraceApp.collectRules();
});

t('检查总开关与分层检查开关联动测试', () => {
  const chkRad = d.getElementById('chkRad');
  const defRad = d.getElementById('defCheckRad');
  chkRad.checked = true;
  chkRad.dispatchEvent(new dom.window.Event('change'));
  if (!defRad.checked) throw new Error('默认规则弧半径检查应被勾选');
  const allRCR = [...d.querySelectorAll('.rCR')];
  if (allRCR.length === 0) throw new Error('应有层规则行');
  if (!allRCR.every(el => el.checked === true)) throw new Error('所有层规则弧半径检查应全部被勾选');

  chkRad.checked = false;
  chkRad.dispatchEvent(new dom.window.Event('change'));
  if (defRad.checked) throw new Error('默认规则弧半径检查应被取消');
  if (!allRCR.every(el => el.checked === false)) throw new Error('所有层规则弧半径检查应全部被取消');

  const chkW = d.getElementById('chkWidth');
  const defW = d.getElementById('defCheckWidth');
  chkW.checked = false;
  chkW.dispatchEvent(new dom.window.Event('change'));
  if (defW.checked) throw new Error('defW checked');
  const allRCW = [...d.querySelectorAll('.rCW')];
  if (!allRCW.every(el => el.checked === false)) throw new Error('所有层规则线宽检查应全部被取消');

  chkW.checked = true;
  chkW.dispatchEvent(new dom.window.Event('change'));
  if (!allRCW.every(el => el.checked === true)) throw new Error('所有层规则线宽检查应全部被勾选');

  allRCR[0].checked = true;
  allRCR[0].dispatchEvent(new dom.window.Event('change', { bubbles: true }));
  if (!chkRad.checked) throw new Error('部分勾选时总开关应为 checked');
  if (!chkRad.indeterminate) throw new Error('部分勾选时总开关应为 indeterminate 半选');
});

click('btnExpAll');
t('导出全部 CSV 弹出可见窗口且含表头「线宽组合顺序」和 105_P', () => {
  const mask = d.getElementById('expMask');
  if (!mask || mask.style.display === 'none') throw new Error('导出窗口没出现');
  const text = d.getElementById('expText').value;
  if (!text.includes('线宽组合顺序') || !text.includes('105_P')) throw new Error(text.slice(0, 180));
  if (!d.getElementById('expLink').getAttribute('download')) throw new Error('缺下载链接');
});

click('btnSaveRules');
t('保存规则到本地：弹出窗口且 JSON 含 02G01P', () => {
  const mask = d.getElementById('expMask');
  if (!mask || mask.style.display === 'none') throw new Error('保存窗口没出现');
  const text = d.getElementById('expText').value;
  const data = JSON.parse(text);
  if (data.kind !== 'pcb-trace-rules') throw new Error(data.kind);
  if (!data.rules.some(r => r.layer === '02G01P' && r.widthsText === '5.6')) throw new Error(JSON.stringify(data.rules));
  if (!d.getElementById('expLink').getAttribute('download').endsWith('.json')) throw new Error('不是 json');
});
const saved = JSON.parse(d.getElementById('expText').value);
saved.rules = [{ layer: 'L9', widthsText: '6.9-6-3.94, 6.9-5.7-6.9', lenMode: 'off', lenText: '', enabled: true, checkWidth: true, checkLen: false, checkRad: false, radMode: 'off', radText: '' }];
const file = new dom.window.File([JSON.stringify(saved)], '走线检查规则.json', { type: 'application/json' });
const input = d.getElementById('ruleFile');
input.onchange({ target: { files: [file], value: '' } });

click('btnDiffRun');
t('差分分析: 3对, 301 超差, 逐层 2/4, 包含所有层总线长差检查', () => {
  const cards = d.getElementById('diffCards').textContent;
  if (!cards.includes('3差分对数')) throw new Error(cards);
  if (!cards.includes('1超差对数')) throw new Error(cards);
  if (!cards.includes('总长超差对数')) throw new Error('缺总长超差对数卡片');
  const tbl = d.getElementById('diffTbl').textContent;
  if (!tbl.includes('301')) throw new Error('no 301');
  if (!tbl.includes('总线长差 · 所有层合计')) throw new Error('缺总线长差合计行');
  const totalRows = d.querySelectorAll('#diffTbl tr.totalrow');
  if (totalRows.length !== 3) throw new Error('总长行数应为 3，实际：' + totalRows.length);
  const failTotal = d.querySelector('#diffTbl tr.totalrow.fail');
  if (!failTotal) throw new Error('301 总长超差未标红');
  if (!failTotal.textContent.includes('总长超差')) throw new Error('总长判定文本不对');
});

t('差分分析报错结果前带复验勾选框，勾选后该行变灰', () => {
  const diffFailRow = d.querySelector('#diffTbl tr.fail');
  if (!diffFailRow) throw new Error('缺少差分超差行');
  const chk = diffFailRow.querySelector('.chk-diff-rev');
  if (!chk) throw new Error('缺少差分复验勾选框');
  if (diffFailRow.classList.contains('reviewed')) throw new Error('初始不应为 reviewed');

  chk.checked = true;
  chk.dispatchEvent(new dom.window.Event('change', { bubbles: true }));
  if (!diffFailRow.classList.contains('reviewed')) throw new Error('勾选后超差行应增加 .reviewed 变灰');

  click('btnDiffRun');
  const reRow = d.querySelector('#diffTbl tr.reviewed');
  if (!reRow) throw new Error('重新运行或筛选后复验状态应保留');

  click('btnClearDiffRev');
  if (d.querySelectorAll('#diffTbl tr.reviewed').length !== 0) throw new Error('清空复验标记后不应有 reviewed 行');
});

t('差分分析独立开关与允许值联动测试', () => {
  d.getElementById('inpDiffTol').value = '5.0';
  d.getElementById('inpTotalDiffTol').value = '1.0';
  click('btnDiffRun');
  const failLayers = d.querySelectorAll('#diffTbl tr.pairhead.fail, #diffTbl tr.fail:not(.totalrow)');
  if (failLayers.length !== 0) throw new Error('逐层应全部通过：' + failLayers.length);
  const totalFail = d.querySelectorAll('#diffTbl tr.totalrow.fail');
  if (totalFail.length !== 1) throw new Error('总长应有1对超差：' + totalFail.length);

  click('btnExpDiff');
  const mask = d.getElementById('expMask');
  if (!mask || mask.style.display === 'none') throw new Error('差分导出窗口未弹出');
  const csvText = d.getElementById('expText').value;
  if (!csvText.includes('总线长差(所有层合计)')) throw new Error('差分 CSV 缺少总线长差行');
  if (!csvText.includes('301')) throw new Error('差分 CSV 缺少 301 网络');
  d.getElementById('expMask').style.display = 'none';

  d.getElementById('inpDiffTol').value = '1';
  d.getElementById('inpTotalDiffTol').value = '1';
  click('btnDiffRun');
});

t('第④页「输出检查汇总报告」：导出包含第④和⑤页汇总「问题网络 (网络名+所在层)、问题原因、如何修改」', () => {
  clickTab('result');
  click('btnExpReport');
  const mask = d.getElementById('expMask');
  if (!mask || mask.style.display === 'none') throw new Error('走线检查报告导出窗口未弹出');
  const title = d.getElementById('expTitle').textContent;
  if (!title.includes('PCB走线检查汇总报告_问题网络与修改建议.xlsx')) throw new Error('报告文件名错误: ' + title);
  const link = d.getElementById('expLink');
  if (!link || !link.href) throw new Error('缺少 Excel 下载链接');
  const text = d.getElementById('expText').value;
  if (!text.includes('问题网络 (网络名+所在层)') || !text.includes('问题原因') || !text.includes('如何修改')) {
    throw new Error('报告缺少核心列: ' + text.slice(0, 100));
  }
  if (!text.includes('106_P (02G01P)') || !text.includes('301_P / 301_N')) {
    throw new Error('汇总报告应同时包含走线 106_P 与差分 301_P/301_N');
  }
  d.getElementById('expMask').style.display = 'none';
});

t('第⑤页「输出检查汇总报告」：点击同样导出④+⑤完整汇总报告', () => {
  clickTab('diff');
  click('btnExpDiffReport');
  const mask = d.getElementById('expMask');
  if (!mask || mask.style.display === 'none') throw new Error('差分检查报告导出窗口未弹出');
  const title = d.getElementById('expTitle').textContent;
  if (!title.includes('PCB走线检查汇总报告_问题网络与修改建议.xlsx')) throw new Error('报告文件名错误: ' + title);
  const text = d.getElementById('expText').value;
  if (!text.includes('301_P / 301_N') || !text.includes('106_P (02G01P)')) {
    throw new Error('差分页触发的汇总报告应包含完整走线与差分问题');
  }
  d.getElementById('expMask').style.display = 'none';
});

setTimeout(() => {
  t('从本地文件读取：载入后层规则被替换且包含组合「6.9-6-3.94, 6.9-5.7-6.9」', () => {
    const layers = [...d.querySelectorAll('#ruleRows .rN')].map(el => el.value);
    if (layers.join(',') !== 'L9') throw new Error('layers=' + layers.join(',') + ' label=' + d.getElementById('ruleFileLabel').textContent);
    const row = d.querySelector('#ruleRows .rulegrid');
    if (!row || row.querySelector('.rW').value !== '6.9-6-3.94, 6.9-5.7-6.9') throw new Error(row ? row.querySelector('.rW').value : 'no row');
    if (!d.getElementById('ruleFileLabel').textContent.includes('走线检查规则.json')) throw new Error(d.getElementById('ruleFileLabel').textContent);
  });
  t('页面运行期零脚本错误', () => {
    if (ctx.errors.length) throw new Error(ctx.errors.join(' | '));
  });
  ctx.close();
  console.log('\n结果: ' + passed + ' 通过, ' + failed + ' 失败');
  process.exit(failed ? 1 : 0);
}, 80);
