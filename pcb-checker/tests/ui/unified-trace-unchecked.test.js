'use strict';
const assert = require('assert');
const { openPage, tick } = require('../helpers/open-page');
(async () => {
 const ctx = openPage('unified.html',{syncCheck:true,unifiedFixtureUnit:'mil'}); await tick(100);
 try {
  const {w,d}=ctx;
  d.getElementById('cfgCheckLayerDiff').checked=false;
  d.getElementById('cfgCheckTotalDiff').checked=false;
  const t=(net,layer,width)=>({id:net,net,layer,length:100,segments:width == null ? [] : [{width}]});
  const run=traces=>w.runTraceEngine({tTrace:'data',parsedTrace:{traces}});
  w.State.rules.traceLayers=[{layer:'02IS01',combos:'5'},{layer:'02G01P',combos:'6'}];
  assert.strictEqual(w.findUnifiedTraceLayerRule('L2',w.State.rules.traceLayers),null);
  assert.strictEqual(w.findUnifiedTraceLayerRule('02IS01',w.State.rules.traceLayers).combos,'5');
  assert.strictEqual(run([t('a','L2',5),t('b','L3',5)]).length,0);
  assert.strictEqual(w.State.results.trace.unchecked,true);
  assert.strictEqual(w.State.results.trace.uncheckedCount,2);
  const checks=run([t('a','02IS01',5),t('b','L3',5),t('c','02IS01',null)]);
  assert.strictEqual(checks.length,1); assert(checks[0].pass);
  assert.strictEqual(w.State.results.trace.pass,null);
  assert.strictEqual(w.State.results.trace.uncheckedCount,2);
  assert(w.unifiedUncheckedModules().some(x=>x.reason.includes('2 组走线')));
  w.State.rules.traceLayers=[{layer:'Top',combos:'5',lenRange:'1-10',minArc:5}];
  assert(run([t('d','Top',5)])[0].pass); assert.strictEqual(w.State.results.trace.pass,null);
  assert(w.State.results.trace.uncheckedReason.includes('尚未检查'));
  w.State.rules.traceLayers.push({layer:'Top',combos:'6'}); assert.strictEqual(w.findUnifiedTraceLayerRule('Top',w.State.rules.traceLayers),null);
  assert.deepStrictEqual(ctx.errors,[]);
  console.log('PASS 综合走线无规则、冲突层、缺线宽标记未检查');
 } finally {ctx.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
