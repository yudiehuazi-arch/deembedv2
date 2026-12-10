'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { openPage, tick, CHECKER_DIR } = require('../helpers/open-page');

(async () => {
  const ctx = openPage('fanout.html', { syncCheck: true });
  const w = ctx.w, d = ctx.d;
  await tick(250);
  const $ = id => d.getElementById(id);
  let pass = 0, fail = 0;
  async function test(name, fn) {
    try { await fn(); console.log('  PASS  ' + name); pass++; }
    catch (err) { console.error('  FAIL  ' + name + ' -> ' + err.stack); fail++; }
  }
  console.log('== 扇出冗余孔几何视口定位 ==');
  const cluster = {
    id: 'extra-test',
    vias: [
      { id: 42511, x: 0, y: 0, net: '25_N', padstack: 'SIG' },
      { id: 15835, x: 100, y: 20, net: 'GND', padstack: 'GND' },
      { id: 14185, x: -100, y: -20, net: 'GND', padstack: 'GND' }
    ],
    signalVias: [{ id: 42511, x: 0, y: 0, net: '25_N', padstack: 'SIG' }],
    centroid: { x: 0, y: 0 }, viaCount: 3,
    matchResult: { pass: false, status: 'GND_QUANTITY_MISMATCH', statusText: '伴随地孔数量不符',
      message: '周围伴随地孔比方案多 2 个', redundantViaIds: [15835, 14185], viaAudit: [] }
  };
  await test('冗余孔 ID 精确映射到实际坐标，多个问题同时保留并去重', () => {
    const markers = w.getFanoutClusterIssueMarkers(cluster);
    assert.deepStrictEqual(Array.from(markers, m => [m.kind, m.viaId, m.x, m.y, m.label]), [
      ['extra', 15835, 100, 20, '多出孔 #15835'], ['extra', 14185, -100, -20, '多出孔 #14185']
    ]);
    const mixed = { ...cluster, matchResult: { ...cluster.matchResult,
      extraVias: [{ viaId: 15835, x: 999, y: 999 }, { viaId: 42, x: 35, y: 40 }],
      padMismatchList: [{ viaId: 42511 }], missingVias: [{ expectedX: 7, expectedY: 8 }],
      redundantViaIds: [15835, 14185, 999999] } };
    const m = w.getFanoutClusterIssueMarkers(mixed);
    assert.deepStrictEqual(Array.from(m, x => x.kind), ['padstack', 'missing', 'extra', 'extra', 'extra']);
    assert.deepStrictEqual(Array.from(m.filter(x => x.kind === 'extra'), x => [x.viaId, x.x, x.y]),
      [[15835, 100, 20], [42, 35, 40], [14185, -100, -20]]);
    assert.strictEqual(w.getFanoutClusterIssueMarkers({ ...cluster, matchResult: { pass: true, redundantViaIds: [15835] } }).length, 0);
  });
  await test('缺孔并不推测或标记附近的冗余孔', () => {
    const m = w.getFanoutClusterIssueMarkers({ ...cluster, matchResult: { pass: false, missingVias: [{ expectedX: 12, expectedY: 13 }] } });
    assert.deepStrictEqual(Array.from(m, item => item.kind), ['missing']);
  });
  await test('从结果行定位时，视口实际绘制每个多出孔并适配到可见范围', async () => {
    const sample = fs.readFileSync(path.join(CHECKER_DIR, 'sample/via_trace_airgap_sample.txt'), 'utf8');
    $('txtViaInput').value = sample;
    $('btnRunCheck').click();
    w.State.clusters = [cluster];
    w.State.vias = cluster.vias;
    w.State.traces = [];
    w.setResultFilter('all');
    assert.match($('tblResultsBody').textContent, /#15835/);
    assert.match($('tblResultsBody').textContent, /#14185/);
    const drawnLabels = [];
    const canvas = $('mainCanvas');
    const original = canvas.getContext;
    const canvasCtx = new Proxy({ measureText: text => ({ width: String(text).length * 7 }),
      fillText: (text, x, y) => drawnLabels.push({ text, x, y }) },
      { get: (target, prop) => prop in target ? target[prop] : () => {} });
    canvas.getContext = () => canvasCtx;
    try {
      const row = $('row_extra-test');
      [...row.querySelectorAll('button')].find(b => b.textContent.trim() === '定位').click();
      await tick(100);
      assert.strictEqual(w.State.activeTab, 'tabCanvas');
      assert.strictEqual(w.State.selectedClusterId, cluster.id);
      assert.match($('infoBoxContent').textContent, /#15835/);
      assert.match($('infoBoxContent').textContent, /#14185/);
      assert.ok(drawnLabels.some(x => x.text === '多出孔 #15835'));
      assert.ok(drawnLabels.some(x => x.text === '多出孔 #14185'));
      const width = canvas.width || 900, height = canvas.height || 600;
      const viewportWidth = Math.max(width * 0.5, width - 380);
      for (const marker of w.getFanoutClusterIssueMarkers(cluster)) {
        const x = marker.x * w.State.canvas.zoom + w.State.canvas.panX;
        const y = w.State.canvas.panY - marker.y * w.State.canvas.zoom;
        assert.ok(x >= 0 && x <= viewportWidth && y >= 0 && y <= height, '冗余孔应在详情面板以外的可视区域');
      }
    } finally { canvas.getContext = original; }
  });
  await test('页面无脚本错误', () => assert.strictEqual(ctx.errors.length, 0, ctx.errors.join(' | ')));
  ctx.close();
  console.log(`\n结果: ${pass} 通过, ${fail} 失败`);
  if (fail) process.exitCode = 1;
})().catch(err => { console.error(err); process.exitCode = 1; });
