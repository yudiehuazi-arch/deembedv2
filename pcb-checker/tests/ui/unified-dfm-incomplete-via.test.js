'use strict';
const assert = require('assert');
const {openPage, tick} = require('../helpers/open-page');

(async () => {
  const ctx = openPage('unified.html', {syncCheck:true, unifiedFixtureUnit:'mil'});
  await tick(100);
  try {
    const {w} = ctx;
    const via = (id, xy) => `Item ${id} < Via >\nOrigin-xy: [${xy}]\nNet: ${id === 1 ? 'GND' : 'SIG'}\nPadstack Name: P\nCircle Drill: 4\nPadstack Defined from Top to 05G02P\n~~~~~~~~~~~~~~~~\n`;
    for (const xy of ['bad,0', '1e2,0', '1.2.3,0']) {
      const rows = w.runDfmEngine({tDfmFanout:via(1,'0,0') + via(2,xy)});
      assert.strictEqual(rows.length, 0);
      assert.strictEqual(w.State.results.dfm.pass, null);
      assert.strictEqual(w.State.results.dfm.unchecked, true);
      assert.match(w.State.results.dfm.uncheckedReason, /Via/);
    }
    w.runDfmEngine({tDfmFanout:via(1,'0,0') + via(2,'1,0')});
    assert.strictEqual(w.State.results.dfm.unchecked, false);
    assert.strictEqual(w.State.results.dfm.pass, false);
    assert.deepStrictEqual(ctx.errors, []);
    console.log('PASS 综合 DFM Via 坐标漏读及截断时未检查，完整数据仍判定');
  } finally {ctx.close();}
})().catch(err => {console.error(err); process.exitCode=1;});
