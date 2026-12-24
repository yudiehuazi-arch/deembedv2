'use strict';

const assert = require('assert');
const { openPage, tick } = require('../helpers/open-page');

function cluster(id, status, options = {}) {
  const signal = { id: 100 + id, x: id, y: 0, padstack: 'SIG', net: `N${id}_P` };
  return {
    id: `group_${id}`, signalNet: `N${id}_P`, signalVias: [signal], vias: [signal],
    centroid: { x: id, y: 0 },
    matchResult: Object.assign({
      pass: status === 'MATCH_PASS', status, statusText: status, schemeName: 'S',
      padMismatchList: [], missingVias: [], advice: '无需调整'
    }, options)
  };
}

(async () => {
  const ctx = openPage('fanout.html', { syncCheck: true });
  const { w, d } = ctx;
  const $ = id => d.getElementById(id);
  try {
    await tick(150);
    $('selFanoutDataUnit').value = 'micron';
    w.onFanoutDataUnitChange();
    const mismatch = { viaId: 42163, net: 'GND', x: 1, y: 2, actualPadstack: 'via68_232um', expectedPadstack: 'via68_232mil' };
    const missing = { net: 'GND', expectedX: 3, expectedY: 4, expectedPadstack: '232mil' };
    w.State.clusters = [
      cluster(1, 'MATCH_PASS'),
      cluster(2, 'PADSTACK_MISMATCH', { padMismatchList: [mismatch], advice: '地孔 #42163 由「via68_232um」调整为「via68_232mil」；距离 1 mil' }),
      cluster(3, 'DISTANCE_MISMATCH', { padMismatchList: [mismatch], missingVias: [missing], advice: '缺少「232mil」；距离 1 mil' }),
      cluster(4, 'GND_QUANTITY_MISMATCH'),
      cluster(5, 'SIGNAL_NET_MISMATCH'),
      cluster(6, 'NO_MATCH_TOPOLOGY')
    ];
    w.State.summary = { totalVias: 6, totalClusters: 6, passCount: 1, failCount: 5, passRate: 16.7,
      padstackFailCount: 1, distFailCount: 2, signalNetFailCount: 1, noMatchCount: 1, schemeCoverage: {} };
    w.State.analysisPageSize = 20;
    w.updateTopKPIs();
    w.renderAnalysisTab();
    const pairs = [
      ['all', 'cntFilterAll', 'cntAnaFilterAll', 6], ['pass', 'cntFilterPass', 'cntAnaFilterPass', 1],
      ['fail', 'cntFilterFail', 'cntAnaFilterFail', 5], ['padstack', 'cntFilterPadstack', 'cntAnaFilterPadstack', 1],
      ['dist', 'cntFilterDist', 'cntAnaFilterPos', 2], ['signal', 'cntFilterSignal', 'cntAnaFilterSignal', 1],
      ['isolated', 'cntFilterIsolated', 'cntAnaFilterIsolated', 1]
    ];
    for (const [filter, resultId, analysisId, count] of pairs) {
      assert.strictEqual(Number($(resultId).textContent), count);
      assert.strictEqual(Number($(analysisId).textContent), count);
      w.setResultFilter(filter);
      const expected = Array.from(w.State.filteredClusters, c => c.signalNet);
      w.setAnalysisFilter(filter);
      const actual = Array.from(d.querySelectorAll('#tblDiffAnalysisBody tr')).map(row => row.cells[2] && row.cells[2].textContent).filter(Boolean);
      assert.deepStrictEqual(actual, expected, `筛选 ${filter} 的孔群不一致`);
    }
    w.setAnalysisFilter('all');
    let text = $('tblDiffAnalysisBody').textContent;
    assert.match(text, /via68_232um/);
    assert.match(text, /via68_232mil/);
    assert.match(text, /「232mil」/);
    assert.doesNotMatch(text, /5892\.8/);
    assert.match(text, /\[25\.4, 50\.8\] µm/);
    assert.match(text, /\[76\.2, 101\.6\] µm/);
    assert.strictEqual(w.formatFanoutDescription('间距1mil，名称via68_232mil，孔距0.3mm'), '间距25.4 µm，名称via68_232mil，孔距300 µm');
    assert.strictEqual(w.formatFanoutResultText('「via68_232um」到「via68_232mil」，间距 1mil', { padMismatchList: [mismatch] }), '「via68_232um」到「via68_232mil」，间距 25.4 µm');
    assert.strictEqual(w.formatFanoutResultText('「232mil」间距 1mil', { missingVias: [missing] }), '「232mil」间距 25.4 µm');
    w.toggleReviewCluster('group_2', true);
    assert.strictEqual($('cntAnaFilterPass').textContent, '1');
    assert.strictEqual($('cntAnaFilterFail').textContent, '5');
    assert.strictEqual($('cntAnaFilterPadstack').textContent, '1');
    const reviewed = Array.from(d.querySelectorAll('#tblDiffAnalysisBody tr')).find(row => row.textContent.includes('N2_P'));
    assert.match(reviewed.textContent, /PADSTACK_MISMATCH/);
    assert.match(reviewed.textContent, /via68_232mil/);
    assert.ok(reviewed.querySelector('input[type=checkbox]').checked);
    let csv = '';
    w.showExportBox = (_name, contents) => { csv = contents; };
    w.exportDiffAnalysisCSV();
    assert.match(csv, /via68_232um/);
    assert.match(csv, /via68_232mil/);
    assert.doesNotMatch(csv, /5892\.8|已复核通过/);
    assert.match(csv, /PADSTACK_MISMATCH.*已复核/);
    assert.deepStrictEqual(ctx.errors, []);
    console.log('PASS 扇出结果与规律分析主状态筛选、复核、名称及 CSV 一致');
  } finally { ctx.close(); }
})().catch(error => { console.error(error.stack); process.exitCode = 1; });
