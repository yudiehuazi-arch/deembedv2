'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { openPage, tick, CHECKER_DIR } = require('../helpers/open-page');

(async () => {
  const ctx = openPage('fanout.html', { syncCheck: true });
  const w = ctx.w, d = ctx.d;
  const $ = id => d.getElementById(id);
  const sample = fs.readFileSync(path.join(CHECKER_DIR, 'sample/via_trace_airgap_sample.txt'), 'utf8');
  const trace = fs.readFileSync(path.join(CHECKER_DIR, 'sample/走线示例.txt'), 'utf8');
  await tick(250);
  let calls = 0, pass = 0, fail = 0;
  const inspect = w.FanoutChecker.runFanoutInspection;
  w.FanoutChecker.runFanoutInspection = function () { calls++; return inspect.apply(this, arguments); };
  w.alert = message => { throw new Error('Unexpected alert: ' + message); };
  async function test(name, fn) {
    try { await fn(); console.log('  PASS  ' + name); pass++; }
    catch (e) { console.error('  FAIL  ' + name + ' -> ' + e.stack); fail++; }
  }
  function run() { $('btnRunCheck').click(); }
  function noResults() {
    assert.strictEqual(w.State.summary, null);
    assert.strictEqual(w.State.clusters.length, 0);
    assert.strictEqual(w.State.filteredClusters.length, 0);
    assert.strictEqual($('cntFilterAll').textContent, '0');
    assert.match($('tblResultsBody').textContent, /运行检查/);
    assert.match($('fanoutRunHint').textContent, /手动点击/);
  }
  function upload(text, name) {
    const Reader = w.FileReader;
    w.FileReader = function () { this.readAsText = () => this.onload({ target: { result: text } }); };
    Object.defineProperty($('fileViaInput'), 'files', { configurable: true, value: [{ name }] });
    try { $('fileViaInput').dispatchEvent(new w.Event('change', { bubbles: true })); }
    finally { w.FileReader = Reader; }
  }

  console.log('== 扇出待检数据导入与手动运行 ==');
  await test('文件导入仅解析预览，手动点击后才执行', async () => {
    w.switchTab('tabImport');
    upload(sample, 'sample.txt');
    await tick(80);
    assert.strictEqual(calls, 0);
    assert.strictEqual(w.State.activeTab, 'tabImport');
    noResults();
    assert.strictEqual(w.State.vias.length, 26);
    assert.strictEqual(w.State.traces.length, 71);
    assert.strictEqual($('statTotalVias').textContent, '26');
    assert.strictEqual($('statTotalTraces').textContent, '71');
    assert.strictEqual($('cardImportedTraceOverview').style.display, 'block');
    run();
    assert.strictEqual(calls, 1);
    assert.ok(w.State.summary && w.State.clusters.length > 0);
    assert.strictEqual(w.State.activeTab, 'tabResults');
    assert.match($('fanoutRunHint').textContent, /检查完成/);
  });
  await test('更换文件清除旧结果、复核和分析，仅在手动运行后生成新结果', async () => {
    w.switchTab('tabAnalysis');
    const oldId = w.State.clusters[0].id;
    w.State.reviewedClusters.add(oldId);
    w.State.canvas.returnPosition = { clusterId: oldId };
    upload(trace, 'trace.txt');
    await tick(80);
    assert.strictEqual(calls, 1);
    noResults();
    assert.strictEqual(w.State.reviewedClusters.size, 0);
    assert.strictEqual(w.State.canvas.returnPosition, null);
    assert.match($('pnlDefectRanking').textContent, /尚无数据/);
    assert.match($('tblDiffAnalysisBody').textContent, /暂无差分/);
    assert.ok(w.State.traces.length > 0);
    run();
    assert.strictEqual(calls, 2);
    assert.ok(w.State.summary);
  });
  await test('两个样本按钮均只导入预览，不触发检查', async () => {
    w.fetch = url => Promise.resolve({ text: () => Promise.resolve(url.includes('via_trace') ? sample : trace) });
    w.loadSample26Vias();
    await tick(30);
    assert.strictEqual(calls, 2);
    noResults();
    assert.strictEqual(w.State.vias.length, 26);
    assert.strictEqual(w.State.traces.length, 71);
    run();
    assert.strictEqual(calls, 3);
    w.loadSampleTraceOnly();
    await tick(30);
    assert.strictEqual(calls, 3);
    noResults();
    assert.ok(w.State.traces.length > 0);
    run();
    assert.strictEqual(calls, 4);
  });
  await test('粘贴编辑立即清除旧结果，立即运行不会被延迟预览覆盖', async () => {
    $('txtViaInput').value = sample;
    $('txtViaInput').dispatchEvent(new w.Event('input', { bubbles: true }));
    noResults();
    assert.strictEqual(calls, 4);
    await tick(200);
    assert.strictEqual(w.State.vias.length, 26);
    assert.strictEqual(w.State.traces.length, 71);
    assert.strictEqual(calls, 4);
    $('txtViaInput').dispatchEvent(new w.Event('input', { bubbles: true }));
    run();
    assert.strictEqual(calls, 5);
    await tick(200);
    assert.ok(w.State.summary && w.State.clusters.length > 0, '延迟预览不得清空刚执行的结果');
    assert.match($('fanoutRunHint').textContent, /检查完成/);
  });
  await test('大型文件及大型粘贴均可预览且等待手动运行', async () => {
    const big = sample + '\n' + ('# padding\n'.repeat(40000));
    upload(big, 'large.txt');
    assert.strictEqual(calls, 5);
    noResults();
    assert.ok($('txtViaInput').value.startsWith('[ 已加载大型文件:'));
    assert.strictEqual(w.State.vias.length, 26);
    run();
    assert.strictEqual(calls, 6);
    assert.strictEqual(w.State.vias.length, 26);
    $('txtViaInput').value = big;
    $('txtViaInput').dispatchEvent(new w.Event('input', { bubbles: true }));
    noResults();
    await tick(250);
    assert.strictEqual(calls, 6);
    assert.strictEqual(w.State.vias.length, 26);
    assert.strictEqual(w.State.traces.length, 71);
    assert.strictEqual(w.State.rawText, '');
  });
  await test('待运行数据切换单位后重新解析预览但不执行检查', async () => {
    const firstX = w.State.vias[0].x;
    $('selFanoutDataUnit').value = 'mm';
    $('selFanoutDataUnit').dispatchEvent(new w.Event('change', { bubbles: true }));
    await tick(200);
    assert.strictEqual(calls, 6);
    noResults();
    assert.ok(Math.abs(w.State.vias[0].x - firstX / 0.0254) < 0.001);
    $('selFanoutDataUnit').value = 'mil';
    $('selFanoutDataUnit').dispatchEvent(new w.Event('change', { bubbles: true }));
    await tick(200);
  });
  await test('较晚完成的样本请求不会覆盖用户新粘贴的数据', async () => {
    let resolveFetch;
    w.fetch = () => new Promise(resolve => { resolveFetch = resolve; });
    w.loadSampleTraceOnly();
    $('txtViaInput').value = sample;
    $('txtViaInput').dispatchEvent(new w.Event('input', { bubbles: true }));
    resolveFetch({ text: () => Promise.resolve(trace) });
    await tick(200);
    assert.strictEqual(calls, 6);
    noResults();
    assert.strictEqual(w.State.vias.length, 26);
    assert.strictEqual(w.State.traces.length, 71);
  });
  await test('无脚本错误', () => assert.strictEqual(ctx.errors.length, 0, ctx.errors.join(' | ')));
  ctx.close();
  console.log(`\n结果: ${pass} 通过, ${fail} 失败`);
  if (fail) process.exitCode = 1;
})().catch(err => { console.error(err); process.exitCode = 1; });
