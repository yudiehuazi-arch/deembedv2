'use strict';
const assert=require('assert');
const {openPage,tick}=require('../helpers/open-page');
(async()=>{const ctx=openPage('unified.html',{syncCheck:true,unifiedFixtureUnit:'mil'});await tick(100);const {w,d}=ctx;
try{
 // 手算：5 mil = 127 µm = 0.127 mm；0.01 mil = 0.254 µm = 0.000254 mm。
 for(const [unit,fromMil,toMil] of [['mil',1,1],['micron',25.4,1/25.4],['mm',0.0254,1/0.0254]]){
  const value=mil=>mil*fromMil*toMil;
  for(const [delta,pass] of [[0.009,true],[0.01,true],[0.011,false]]){
   const seq=w.compressWidthSequence([value(5+delta)]);
   const result=w.analyzeTraceWidthDiscrepancy(seq,String(value(5)));
   assert.strictEqual(result.pass,pass,`${unit} width ${delta}: ${result.reason}`);
  }
  const seq=w.compressWidthSequence([value(5.006),value(7.006)]);
  assert.strictEqual(w.analyzeTraceWidthDiscrepancy(seq,`${value(5)}-${value(7)}`).pass,true,unit+' numeric multi-segment');
  assert.strictEqual(w.analyzeTraceWidthDiscrepancy([...seq].reverse(),`${value(5)}-${value(7)}`).pass,true,unit+' reverse');
  assert.strictEqual(w.analyzeTraceWidthDiscrepancy(w.compressWidthSequence([value(5.011),value(7)]),`${value(5)}-${value(7)}`).pass,false,unit+' outside');
 }
 assert.strictEqual(w.compressWidthSequence([5,5.009,5.01,5.011]).length,2);
 assert.strictEqual(w.compressWidthSequence(['',null,undefined,NaN,0]).length,1);
 assert.strictEqual(w.compressWidthSequence([5.006])[0],5.006);
 assert.strictEqual(w.unifiedTraceWithinTolerance(1.1,1,0.1),true);
 assert.strictEqual(w.unifiedTraceWithinTolerance(1.1000001,1,0.1),false);
 assert.strictEqual(w.unifiedTraceWithinTolerance(1+Number.EPSILON,1,0),false);
 assert.strictEqual(w.unifiedTraceWithinTolerance(1,1,0),true);
 w.State.rules.traceLayers=[{layer:'Top',combos:'5',diffLayerTol:0.1}];
 d.getElementById('cfgCheckLayerDiff').checked=true;d.getElementById('cfgCheckTotalDiff').checked=true;d.getElementById('cfgDiffTol').value='0.1';
 const run=(p,n,width=5)=>w.runTraceEngine({tTrace:'test',parsedTrace:{traces:[{id:1,net:'A_P',layer:'Top',length:p,segments:[{width}]},{id:2,net:'A_N',layer:'Top',length:n,segments:[{width:5}]}]}});
 const at=run(1.1,1);assert(at.find(x=>x.item==='差分逐层线长差').pass);assert(at.find(x=>x.item==='差分总线长差').pass);
 const above=run(1.1000001,1);assert(!above.find(x=>x.item==='差分逐层线长差').pass);assert(above.find(x=>x.item==='差分总线长差').rule.includes('0.1 mil'));
 const zero=run(1,1,0).find(x=>x.target==='A_P');assert.strictEqual(zero,undefined);assert(w.State.results.trace.uncheckedCount);
 d.getElementById('cfgDiffTol').value='0.25';w.State.rules.traceLayers[0].diffLayerTol=0.25;
 const precise=run(1.25001,1);const layer=precise.find(x=>x.item==='差分逐层线长差');assert.strictEqual(layer.rule,'≤ 0.25 mil');assert(layer.reason.includes('0.25001'));
 assert.deepStrictEqual(ctx.errors,[]);console.log('PASS 综合走线线宽无预截断、零线宽、差分容差边界与 mil/mm/µm 等价');
}finally{ctx.close()}})().catch(e=>{console.error(e);process.exitCode=1});
