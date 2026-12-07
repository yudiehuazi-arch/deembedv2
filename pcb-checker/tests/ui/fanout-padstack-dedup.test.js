'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { openPage, tick, CHECKER_DIR } = require('../helpers/open-page');

(async () => {
  const ctx = openPage('fanout.html', { syncCheck: true });
  const w = ctx.w, d = ctx.d, $ = id => d.getElementById(id);
  await tick(250);
  let pass = 0, fail = 0;
  function test(name, fn) {
    try { fn(); console.log('  PASS  ' + name); pass++; }
    catch (err) { console.error('  FAIL  ' + name + ' -> ' + err.stack); fail++; }
  }
  console.log('== 扇出 Padstack 异常去重 ==');
  const actual = 'BGA-SLP-GND-60drill-ring25_L2_L4';
  const expected = 'BGA-SLP-GND-60drill-ring25_L1_L4';
  const via = { id: 17533, x: 116144.711 / 25.4, y: 58464.906 / 25.4, padstack: actual, net: 'GND' };
  const listItem = { viaId: 17533, actualPadstack: actual, expectedPadstack: expected, role: '伴随地孔' };
  const audit = { ...listItem, x: via.x, y: via.y, isMatch: false };
  const cluster = {
    id: 'pad-dedup', viaCount: 4, centroid: { x: via.x, y: via.y },
    vias: [via, { id: 17397, x: 116405.946 / 25.4, y: 57969.606 / 25.4, padstack: 'GND', net: 'GND' },
      { id: 17396, x: 116405.946 / 25.4, y: 58960.206 / 25.4, padstack: 'GND', net: 'GND' }],
    signalVias: [{ id: 42565, x: via.x, y: via.y, net: '54_P', padstack: 'SIG' }],
    matchResult: { pass: false, status: 'GND_QUANTITY_MISMATCH', statusText: '伴随地孔数量不符',
      message: '伴随地孔比方案多 2 个', schemeName: '测试方案',
      padMismatchList: [listItem], viaAudit: [audit], redundantViaIds: [17397, 17396] }
  };
  $('selFanoutDataUnit').value = 'micron';
  w.onFanoutDataUnitChange();
  const library = { schemes: [] };
  test('列表和审计中同一异常合并为一条，并保留审计坐标与完整 Padstack', () => {
    const before = JSON.stringify(cluster);
    const detail = w.FanoutResultDetails.build(cluster, library, 2);
    const pads = detail.issues.filter(i => i.kind === 'padstack');
    assert.strictEqual(pads.length, 1);
    assert.match(pads[0].text, /孔 #17533/);
    assert.ok(pads[0].text.includes('[116144.711, 58464.906] µm'));
    assert.ok(pads[0].text.includes(actual) && pads[0].text.includes(expected) && pads[0].text.includes('伴随地孔'));
    assert.strictEqual(detail.issues.filter(i => i.kind === 'extra').length, 2);
    assert.strictEqual(JSON.stringify(cluster), before, '渲染不能修改引擎结果');
  });
  test('不同孔号或不同目标仍是独立异常，同义记录大小写和空白不重复', () => {
    const res = { ...cluster.matchResult, redundantViaIds: [],
      padstackMismatches: [{ ...listItem, actualPadstack: ' ' + actual.toLowerCase() + ' ' }],
      padMismatchList: [listItem, { ...listItem, viaId: 17534 }, { ...listItem, expectedPadstack: 'OTHER_TARGET' }],
      viaAudit: [audit, { viaId: 17535, actualPadstack: actual, expectedPadstack: expected, isMatch: true }] };
    const pads = w.FanoutResultDetails.build({ ...cluster, matchResult: res }, library, 2).issues.filter(i => i.kind === 'padstack');
    assert.strictEqual(pads.length, 3);
    assert.ok(pads.some(p => p.text.includes('#17534')));
    assert.ok(pads.some(p => p.text.includes('OTHER_TARGET')));
    assert.ok(!pads.some(p => p.text.includes('#17535')));
  });
  test('结果表、几何视口详情与 CSV 导出均只展示一次', () => {
    $('txtViaInput').value = fs.readFileSync(path.join(CHECKER_DIR, 'sample/via_trace_airgap_sample.txt'), 'utf8');
    $('btnRunCheck').click();
    w.State.clusters = [cluster];
    w.State.vias = cluster.vias;
    w.setResultFilter('all');
    const row = $('row_pad-dedup');
    assert.strictEqual(row.querySelectorAll('.fanout-result-issues li.padstack').length, 1);
    assert.strictEqual(row.querySelectorAll('.fanout-result-issues li.extra').length, 2);
    w.openClusterDeepDive(cluster);
    assert.strictEqual(($('infoBoxContent').textContent.match(/Padstack 不对/g) || []).length, 1);
    assert.ok($('infoBoxContent').textContent.includes('[116144.711, 58464.906] µm'));
    w.exportResultsCSV();
    assert.strictEqual(($('exportModalText').value.match(/Padstack 不对/g) || []).length, 1);
    w.closeExportBox();
  });
  test('页面无脚本错误', () => assert.strictEqual(ctx.errors.length, 0, ctx.errors.join(' | ')));
  ctx.close();
  console.log(`\n结果: ${pass} 通过, ${fail} 失败`);
  if (fail) process.exitCode = 1;
})().catch(err => { console.error(err); process.exitCode = 1; });
