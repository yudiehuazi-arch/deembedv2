'use strict';

const assert = require('assert');
const { openPage, tick } = require('../helpers/open-page');

const oldLibrary = [{
  id: 'original', name: '原方案', unit: 'mil', category: '自定义扇出',
  vias: [{ id: 1, x: 1, y: 2, drill: 3, padstack: 'old', net: 'SIG' },
    { id: 2, x: 4, y: 5, drill: 6, padstack: 'old-gnd', net: 'GND' }]
}];

function snippet(scale) {
  return [
    { x: 84968.929, y: 71090.762, padstack: 'signal_um', net: '53_P', drill: 30 },
    { x: 85268.929, y: 71090.762, padstack: 'ground_um', net: 'GND', drill: 100 },
    { x: 85000, y: 71100, padstack: 'smd', net: '53_N', drill: 0 },
    { x: 85020, y: 71120, padstack: 'unknown', net: '53_N' }
  ].map((v, i) => `Item ${i + 1} < Via >\nOrigin-xy: [${v.x * scale}, ${v.y * scale}]\nPadstack Name: ${v.padstack}\nNet: ${v.net}\n${v.drill === undefined ? '' : `Circle Drill: ${v.drill * scale} Plated\n`}`).join('\n');
}

async function upload(w, text) {
  w.importLibraryJSON({ target: { files: [new w.File([text], 'library.json', { type: 'application/json' })], value: 'library.json' } });
  await tick(60);
}

function near(actual, expected) {
  assert.ok(Math.abs(actual - expected) < 1e-8, `${actual} != ${expected}`);
}

(async () => {
  const ctx = openPage('fanout.html', { syncCheck: true });
  const { w, d } = ctx;
  const $ = id => d.getElementById(id);
  try {
    await tick(100);
    w.alert = message => { throw new Error(String(message)); };
    for (const [unit, scale] of [['micron', 1], ['mil', 1 / 25.4], ['mm', 1 / 1000]]) {
      $('selFanoutDataUnit').value = unit;
      w.onFanoutDataUnitChange();
      await upload(w, JSON.stringify(oldLibrary));
      w.editScheme('original');
      w.switchModalInputMode('snippet');
      $('modalTxtSnippet').value = snippet(scale);
      $('modalTxtSnippet').dispatchEvent(new w.Event('input', { bubbles: true }));
      assert.strictEqual(w.State.modalVias.length, 4);
      w.switchModalInputMode('table');
      w.renderModalTable();
      w.saveSchemeFromModal();
      let exportText;
      w.showExportBox = (_name, text) => { exportText = text; };
      w.exportLibraryJSON();
      const saved = JSON.parse(exportText)[0];
      assert.strictEqual(saved.unit, unit);
      const expected = [30, 100, 0, 0];
      saved.vias.forEach((v, i) => near(v.drill, expected[i] * scale));
      near(saved.vias[0].x, 84968.929 * scale);
      assert.strictEqual(saved.vias[0].padstack, 'signal_um');
      assert.strictEqual(saved.vias[1].net, 'GND');
      await upload(w, exportText);
      const reloaded = w.State.library.getScheme('original');
      reloaded.vias.forEach((v, i) => near(v.drill * 25.4, expected[i]));
      near(reloaded.vias[0].x * 25.4, 84968.929);
      console.log(`  PASS  ${unit} 片段保存、表格切换、JSON 导出及再导入保留钻径`);
    }
    assert.deepStrictEqual(ctx.errors, []);
  } finally {
    ctx.close();
  }
})().catch(err => { console.error(err.stack); process.exitCode = 1; });
