'use strict';
const assert = require('assert');
const { openPage, tick } = require('../helpers/open-page');

const ctx = openPage('dfm.html', { syncCheck: true });
const w = ctx.w;
const d = ctx.d;
const $ = id => d.getElementById(id);

(async () => {
  await tick(250);
  let pass = 0;
  let fail = 0;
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
  async function testAsync(name, fn) {
    try { await fn(); console.log(`  PASS  ${name}`); pass++; }
    catch (err) { console.error(`  FAIL  ${name} -> ${err.message}`); fail++; }
  }

  console.log('== DFM 导入数据单位与全流程统一显示 ==');

  test('数据单位位于导入区且初始未选择，不再自动加载样本', () => {
    const unit = $('dfmDataUnit');
    const drop = $('dropArea');
    assert.ok(unit && drop, '缺少数据单位或导入区');
    assert.strictEqual(unit.value, '', '数据单位不应自动选择');
    assert.ok(unit.compareDocumentPosition(drop) & w.Node.DOCUMENT_POSITION_FOLLOWING, '数据单位必须位于导入区之前');
    assert.strictEqual(w.State.rawText, '', '页面初始化不应自动加载样本');
    assert.strictEqual(w.State.vias.length, 0, '页面初始化不应存在自动样本过孔');
    const mode = $('selMode'), same = $('inpThresholdViaCenterSameNet'), diff = $('inpThresholdViaCenterDiffNet');
    assert.ok(mode && same && diff, '缺少同网络或不同网络孔中心距规则');
    assert.ok(mode.compareDocumentPosition(same) & w.Node.DOCUMENT_POSITION_FOLLOWING, '同网络孔中心距必须位于间距判定口径右侧');
    assert.ok(same.compareDocumentPosition(diff) & w.Node.DOCUMENT_POSITION_FOLLOWING, '不同网络孔中心距必须紧随同网络规则');
  });

  test('未选择单位时阻止点击导入与样本导入', () => {
    let fileClicks = 0;
    $('fileInput').click = () => { fileClicks++; };
    $('dropArea').click();
    assert.strictEqual(fileClicks, 0, '未选择单位时不应打开文件选择器');
    assert.match($('fileStatus').textContent, /请先选择数据单位/);
    $('btnLoadSample').click();
    assert.strictEqual(w.State.rawText, '', '未选择单位时不应加载样本');
    assert.match($('fileStatus').textContent, /请先选择数据单位/);
    let readerCount = 0;
    const OriginalReader = w.FileReader;
    w.FileReader = function () { readerCount++; };
    const drop = new w.Event('drop', { bubbles: true, cancelable: true });
    Object.defineProperty(drop, 'dataTransfer', { value: { files: [{ name: 'blocked.txt' }] } });
    $('dropArea').dispatchEvent(drop);
    w.FileReader = OriginalReader;
    assert.strictEqual(readerCount, 0, '未选择单位时拖入文件不应开始读取');
  });

  test('选择 µm 后转换全部规则输入、Padstack 状态、标签与预设名', () => {
    w.State.padstackRules = { P: { padDiameter: 10, firstDrill: 5 } };
    $('inpThresholdViaCenterSameNet').value = '10';
    $('inpThresholdViaCenterDiffNet').value = '20';
    $('dfmDataUnit').value = 'um';
    $('dfmDataUnit').dispatchEvent(new w.Event('change', { bubbles: true }));
    assert.strictEqual(w.DfmUnits.hasSelection(), true);
    assert.strictEqual(w.DfmUnits.label(), 'µm');
    assert.ok(Math.abs(Number($('inpThresholdGnd').value) - 102.00005) < 1e-5, '默认阈值未从 mil 转为 µm');
    assert.strictEqual(Number($('inpThresholdViaCenterSameNet').value), 254, '同网络孔中心距未转为 µm');
    assert.strictEqual(Number($('inpThresholdViaCenterDiffNet').value), 508, '不同网络孔中心距未转为 µm');
    assert.ok(Math.abs(w.State.padstackRules.P.padDiameter - 254) < 1e-9, '未渲染 Padstack 规则未随单位转换');
    assert.ok(Math.abs(w.State.padstackRules.P.firstDrill - 127) < 1e-9, 'Padstack 一钻未随单位转换');
    d.querySelectorAll('.dfm-unit-label').forEach(el => assert.strictEqual(el.textContent, 'µm'));
    assert.match($('btnDfmPreset6').textContent, /^152\.4 µm/);
    assert.match($('fileStatus').textContent, /已选择数据单位 µm/);
  });

  const micronText = `Total 2 Items

Item 1                < Via >
  Origin-xy: [2540.0000, 2540.0000]
  Net: GND
  Padstack Name: P
  Circle Drill: 100.0760

~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~
Item 2                < Trace >
  Subset: 02G01P
  Net: SIG
  Type: Seg
  Seg Length: 2540.0000
  Seg: xy [2540.0000, 2794.0000]  xy [5080.0000, 2794.0000] Width (152.4000)
`;

  await testAsync('点击“加载基础样本”只导入数据，不自动运行检查', async () => {
    const originalFetch = w.fetch;
    w.fetch = () => Promise.resolve({ ok: true, text: () => Promise.resolve(micronText) });
    w.State.checkResult = { stale: true };
    $('btnLoadSample').click();
    await tick(20);
    w.fetch = originalFetch;
    assert.strictEqual(w.State.sourceName, 'via_trace_airgap_sample.txt');
    assert.strictEqual(w.State.checkResult, null, '样本导入后不得自动运行检查');
    assert.match($('runHint').textContent, /手动点击.*运行空间几何间距检查/);
  });

  test('本地文件读取只导入数据，不自动运行检查', () => {
    const OriginalReader = w.FileReader;
    w.FileReader = function () { this.readAsText = () => this.onload({ target: { result: micronText } }); };
    Object.defineProperty($('fileInput'), 'files', { configurable: true, value: [{ name: 'manual-micron.txt' }] });
    w.State.checkResult = { stale: true };
    $('fileInput').dispatchEvent(new w.Event('change', { bubbles: true }));
    w.FileReader = OriginalReader;
    assert.strictEqual(w.State.sourceName, 'manual-micron.txt');
    assert.strictEqual(w.State.checkResult, null, '本地文件导入后不得自动运行检查');
  });

  test('µm 导入只解析数据并等待手动运行，不会自动产生检查结果', () => {
    w.loadTextData(micronText, 'micron.txt');
    assert.strictEqual(w.State.checkResult, null, '导入后不得自动运行检查');
    assert.match($('runHint').textContent, /手动点击.*运行空间几何间距检查/);
    w.runCheck(true);
    const via = w.State.vias[0];
    const trace = w.State.traces[0];
    assert.ok(Math.abs(via.origin[0] - 100) < 1e-9, '过孔 X 未规范化为 mil');
    assert.ok(Math.abs(via.origin[1] - 100) < 1e-9, '过孔 Y 未规范化为 mil');
    assert.ok(Math.abs(via.finishDrill - 3.94) < 1e-9, '完成孔径未规范化为 mil');
    assert.ok(Math.abs(trace.p1[1] - 110) < 1e-9, '走线坐标未规范化为 mil');
    assert.ok(Math.abs(trace.width - 6) < 1e-9, '走线线宽未规范化为 mil');
    assert.ok(Math.abs(via.padDiameter - 10) < 1e-9, 'Padstack µm 规则未转换为内部 mil');
    assert.strictEqual(w.State.checkResult.failCount, 1, '测试对偶应为不满足');
    assert.ok(Math.abs(w.State.checkResult.pairs[0].evalDist - 2) < 1e-9, '几何实测应为 2 mil 内部值');
  });

  test('结果、规律分析、视口测量与搜索文本统一显示 µm', () => {
    w.State.activeFilter = 'bad';
    $('btnViewPairList').click();
    w.renderResults();
    assert.match($('resTableBody').textContent, /50\.800 µm/);
    assert.doesNotMatch($('resTableBody').textContent, /\bmil\b/);
    d.querySelector('nav#tabs button[data-tab="analysis"]').click();
    assert.match($('patConclusion').textContent, /µm/);
    assert.doesNotMatch($('patConclusion').textContent, /\bmil\b/);
    assert.match($('patDeficitChart').textContent, /µm/);
    const csv = w.buildPatternCsv(w.PatternState.last);
    assert.match(csv, /最小间距\(µm\)/);
    assert.doesNotMatch(csv, /\(mil\)/);

    w.State.measureSelection = [
      { type: 'via', item: w.State.vias[0] },
      { type: 'trace', item: w.State.traces[0] }
    ];
    w.updateMeasurements();
    assert.match($('measureCardBody').textContent, /µm/);
    assert.doesNotMatch($('measureCardBody').textContent, /\bmil\b/);
  });

  test('检查后切换到 mm 会转换规则、Padstack 表和所有动态单位标签', () => {
    $('dfmDataUnit').value = 'mm';
    $('dfmDataUnit').dispatchEvent(new w.Event('change', { bubbles: true }));
    assert.strictEqual(w.DfmUnits.label(), 'mm');
    assert.ok(Math.abs(Number($('inpThresholdGnd').value) - 0.10200005) < 1e-7, '阈值未从 µm 转为 mm');
    assert.ok(Math.abs(w.State.padstackRules.P.padDiameter - 0.254) < 1e-9, 'Padstack 规则未从 µm 转为 mm');
    const rowPad = Number(d.querySelector('#padstackRuleBody .ps-pad-diameter').value);
    assert.ok(Math.abs(rowPad - 0.254) < 1e-9, 'Padstack 表未从 µm 转为 mm');
    d.querySelectorAll('.dfm-unit-label').forEach(el => assert.strictEqual(el.textContent, 'mm'));
    assert.match($('fileStatus').textContent, /数据单位 mm/);
    const snapshot = w.DfmRuleConfig.snapshot();
    assert.strictEqual(snapshot.fields.dfmDataUnit, 'mm');
    assert.strictEqual(Number(snapshot.fields.inpThresholdViaCenterSameNet), 0.254, '规则快照未保留同网络孔中心距');
    assert.strictEqual(Number(snapshot.fields.inpThresholdViaCenterDiffNet), 0.508, '规则快照未保留不同网络孔中心距');
    assert.ok(Math.abs(snapshot.padstackRules.P.padDiameter - 0.254) < 1e-9, '规则快照未保留所选单位数值');
  });

  test('页面运行期无脚本错误', () => {
    if (ctx.errors.length) throw new Error(ctx.errors.join(' | '));
  });

  console.log(`\n结果: ${pass} 通过, ${fail} 失败`);
  ctx.close();
  process.exitCode = fail ? 1 : 0;
})().catch(err => {
  console.error(err);
  ctx.close();
  process.exitCode = 1;
});
