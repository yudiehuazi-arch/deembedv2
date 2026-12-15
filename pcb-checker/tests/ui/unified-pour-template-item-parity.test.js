'use strict';
const assert = require('assert');
const {openPage, tick} = require('../helpers/open-page');

(async () => {
  const single = openPage('pour.html', {syncCheck:true});
  const unified = openPage('unified.html', {syncCheck:true});
  await tick(100);
  try {
    const shape = `Item 1 < Shape >\nSet: Shape\nSubset: L2\nArea: 400 (sq mil)\nExterior Boundary:\nSeg: xy [0,0] xy [20,0]\nSeg: xy [20,0] xy [20,20]\nSeg: xy [20,20] xy [0,20]\nSeg: xy [0,20] xy [0,0]\n`;
    const template = {name:'P', padstack:'P', layer:'L2', set:'Shape', expectedArea:400,
      areaTolerance:0, rawShapeUnit:'mil', rawShapeText:shape, shapeItemCount:3};
    const snapshot = {internalUnit:'mil', dataUnit:'mil', viaCoverageRules:[], traceMarginRules:[],
      specialShapeTemplates:[template], smallCopperAreaThreshold:0, minArcRadius:0};
    single.w.applyRuleSnapshot(snapshot, false);
    unified.w.eval('UnifiedPourImport').apply(snapshot);
    const s = single.w.State.specialShapeTemplates[0];
    const u = unified.w.State.rules.specialShapeTemplates[0];
    assert.strictEqual(s.shapeItemCount, 1);
    assert.strictEqual(u.shapeItemCount, s.shapeItemCount);
    assert.strictEqual(u.shape.area, s.shape.area);
    const engine = unified.w.PourChecker;
    const data = `Item 2 < Via >\nOrigin-xy: [10,10]\nNet: X\nPadstack Name: P\nPadstack Defined from Top to L2\n~~~~~~~~~~~~~~~~\n${shape}`;
    const cfg = t => ({dataUnit:'mil', specialShapeTemplates:[t], viaCoverageRules:[], traceMarginRules:[], smallCopperAreaThreshold:0, minArcRadius:0});
    const a = engine.runAllCopperChecks(data, cfg(s)).results.specialShape;
    const b = engine.runAllCopperChecks(data, cfg(u)).results.specialShape;
    assert(a.length > 0);
    assert.strictEqual(b[0].expectedShapeItemCount, a[0].expectedShapeItemCount);
    assert.strictEqual(b[0].pass, a[0].pass);
    const prior = JSON.stringify(unified.w.State.rules.specialShapeTemplates);
    assert.throws(() => unified.w.eval('UnifiedPourImport').apply({...snapshot, specialShapeTemplates:[{...template, rawShapeText:'bad'}]}), /Shape 文本无效/);
    assert.strictEqual(JSON.stringify(unified.w.State.rules.specialShapeTemplates), prior);
    assert.deepStrictEqual(single.errors, []); assert.deepStrictEqual(unified.errors, []);
    console.log('PASS 铜皮模板重建与单项页一致，损坏文本不覆盖原规则');
  } finally {single.close(); unified.close();}
})().catch(error => {console.error(error); process.exitCode=1;});
