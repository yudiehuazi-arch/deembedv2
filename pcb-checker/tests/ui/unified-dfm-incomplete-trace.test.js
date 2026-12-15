'use strict';
const assert=require('assert');const {openPage,tick}=require('../helpers/open-page');
(async()=>{const c=openPage('unified.html',{syncCheck:true,unifiedFixtureUnit:'mil'});await tick(100);
try{const {w}=c;
 const via='Item 1 < Via >\nOrigin-xy: [0,0]\nNet: GND\nPadstack Name: P\nCircle Drill: 4\nPadstack Defined from Top to L2\n~~~~~~~\n';
 const make=line=>`Item 2 < Trace Seg >\nSubset: Top\nNet: SIG\n${line}\n~~~~~~~\n`;
 const good=make('Seg: xy [0,0] xy [10,0] Width (2)');
 assert(w.runDfmEngine({tDfmFanout:via+good}).length>0);assert.strictEqual(w.State.results.dfm.unchecked,false);
 for(const seg of ['Seg: xy [0,0] xy [10,0] Width (bad)','Seg: xy [0,0] xy [1e2,0] Width (2)','Seg: xy [0,0] xy [10,0] Width (2.3.4)','Seg: xy [0,0] xy [10,0] Width (-2)','Arc seg: xy [0,0] xy [10,0] Width (2)']) {
  const rows=w.runDfmEngine({tDfmFanout:via+make(seg)});assert.strictEqual(rows.length,0,seg);assert.strictEqual(w.State.results.dfm.pass,null);assert.match(w.State.results.dfm.uncheckedReason,/走线/);
 }
 const multiple=make('Seg: xy [100,0] xy [110,0] Width (2)\nSeg: xy [0,0] xy [10,0] Width (2)\nArc seg: xy [10,0] xy [20,10] Width (2)\nCenter-xy: [10,10] Radius (10) CCW');
 const rows=w.runDfmEngine({tDfmFanout:via+multiple});assert.strictEqual(w.State.results.dfm.unchecked,false);assert(rows.some(r=>String(r.objId).includes('segment:2')));
 for(const bad of ['Seg: xy [100,0] xy [110,0] Width (2)\nSeg: xy [0,0] xy [10,0] Width (oops)', 'Seg: xy [100,0] xy [110,0] Width (2)\nArc seg: xy [10,0] xy [20,10] Width (2)\nCenter-xy: [10,10] Radius (12) CCW']) {
   assert.strictEqual(w.runDfmEngine({tDfmFanout:via+make(bad)}).length,0);assert(w.State.results.dfm.unchecked);
 }
 assert.deepStrictEqual(c.errors,[]);console.log('PASS DFM 走线漏段、坏坐标、截断线宽和缺失弧信息不得误判通过');
}finally{c.close()}})().catch(e=>{console.error(e);process.exitCode=1});
