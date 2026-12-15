'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const {openPage, tick, CHECKER_DIR} = require('../helpers/open-page');

(async () => {
  const single = openPage('dfm.html', {syncCheck:true});
  const unified = openPage('unified.html', {syncCheck:true, unifiedFixtureUnit:'mil'});
  await tick(150);
  try {
    const sd = single.d, ud = unified.d, sw = single.w, uw = unified.w;
    const fields = [
      ['inpThresholdGnd','inpThresholdGnd'], ['inpThresholdSignal','inpThresholdSignal'],
      ['inpThresholdPadPair','inpThresholdPadPair'], ['inpGndPadDiam','inpGndPadDiam'],
      ['inpSignalPadDiam','inpSignalPadDiam'], ['inpGndFirstDrill','inpGndDrillDiam'],
      ['inpSignalFirstDrill','inpSignalDrillDiam']
    ];
    const sample = fs.readFileSync(path.join(CHECKER_DIR,'sample/via_trace_airgap_sample.txt'),'utf8');
    sd.getElementById('dfmDataUnit').value = 'mil';
    sd.getElementById('dfmDataUnit').dispatchEvent(new sw.Event('change'));
    sw.loadTextData(sample, 'sample');
    for (const [singlePreset, unifiedPreset] of [['eda_project','current_eda'], ['std_6mil','std_6mil'], ['high_density_5mil','high_density_5mil']]) {
      sd.getElementById('selNetFilter').value = 'all_nets';
      ud.getElementById('selDfmNetScope').value = 'all_net';
      sw.applyPresetScheme(singlePreset);
      uw.applyDfmPreset(unifiedPreset);
      for (const [a,b] of fields) assert.strictEqual(Number(sd.getElementById(a).value), Number(ud.getElementById(b).value), `${singlePreset}: ${a}`);
      assert.strictEqual(sd.getElementById('selMode').value, ud.getElementById('selDfmMode').value);
      assert.strictEqual(ud.getElementById('selDfmNetScope').value, 'all_net');
      sw.runCheck(true);
      const singleResult = sw.DfmApp.State.checkResult;
      assert(singleResult, `${singlePreset}: 单项检查未运行`);
      const expected = singleResult.defectPairs.length + singleResult.padPairDefects.length + singleResult.viaCenterDefects.length;
      const actual = uw.runDfmEngine({tDfmFanout:sample});
      assert.strictEqual(actual.length, expected, `${singlePreset}: 缺陷数量`);
      for (const defect of singleResult.defectPairs) {
        const row = actual.find(item => item.id === `dfm_pair_${defect.via.id}_${defect.trace.id}`);
        assert(row, `${singlePreset}: 缺少线孔对 ${defect.via.id}/${defect.trace.id}`);
        assert(Math.abs(parseFloat(row.actual) - defect.evalDist) < 1e-8, `${singlePreset}: 线孔间距`);
        assert(Math.abs(parseFloat(row.rule.slice(1)) - defect.threshold) < 1e-8, `${singlePreset}: 线孔阈值`);
      }
    }
    assert.deepStrictEqual(single.errors, []);
    assert.deepStrictEqual(unified.errors, []);
    console.log('PASS 三种 DFM 预设参数及样例线孔缺陷逐项跨页一致，保留网络范围');
  } finally { single.close(); unified.close(); }
})().catch(err => {console.error(err); process.exitCode = 1;});
