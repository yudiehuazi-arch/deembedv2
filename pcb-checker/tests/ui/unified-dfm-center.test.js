'use strict';
const assert=require('assert');const {openPage,tick}=require('../helpers/open-page');
function via(id,x,net,span='from Top to 05G02P'){return `Item ${id} < Via >\nOrigin-xy: [${x},0]\nNet: ${net}\nPadstack Name: TEST\nCircle Drill: 4\nPadstack Defined ${span}\n~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~\n`;}
(async()=>{const ctx=openPage('unified.html',{syncCheck:true,unifiedFixtureUnit:'mil'});await tick(100);try{const {w,d}=ctx;const el=id=>d.getElementById(id);
 el('inpThresholdPadPair').value='0';el('inpUnifiedSameNetCenter').value='5';el('inpUnifiedDiffNetCenter').value='5';
 const text=via(1,0,'A')+via(2,4,'A')+via(3,8,'B')+via(4,3,'B','from 06IS03 to 10IS05')+via(5,2,'B','only on Top')+via(6,1,'B').replace('Circle Drill: 4','Circle Drill: 0');
 let checks=w.runDfmEngine({tDfmFanout:text});const center=checks.filter(x=>x.item.includes('孔中心距'));
 assert.strictEqual(center.length,2);assert(center.some(x=>x.item==='同网络孔中心距'&&x.actual==='4 mil'));assert(center.some(x=>x.item==='不同网络孔中心距'&&x.actual==='4 mil'));
 el('inpUnifiedSameNetCenter').value='4.00005';el('inpUnifiedDiffNetCenter').value='0';checks=w.runDfmEngine({tDfmFanout:text});assert.strictEqual(checks.filter(x=>x.item.includes('孔中心距')).length,0);
 el('inpUnifiedSameNetCenter').value='4.00011';checks=w.runDfmEngine({tDfmFanout:text});assert.strictEqual(checks.filter(x=>x.item.includes('孔中心距')).length,1);
 const safety=w.eval('UnifiedDfmSafety'),master=w.eval('UnifiedMasterRules'),snap=safety.capture();assert.strictEqual(snap.minCenterDistanceSameNet,4.00011);assert.strictEqual(snap.minCenterDistanceDiffNet,0);
 master.apply({dfm:{minCenterDistanceSameNet:6,minCenterDistanceDiffNet:7}});assert.strictEqual(el('inpUnifiedSameNetCenter').value,'6');master.apply({dfm:safety.prepareImport(snap)});assert.strictEqual(el('inpUnifiedSameNetCenter').value,'4.00011');
 el('inpUnifiedSameNetCenter').value='-1';w.runDfmEngine({tDfmFanout:text});assert(w.State.results.dfm.unchecked);assert.deepStrictEqual(ctx.errors,[]);
 console.log('PASS 综合 DFM 同/异网络孔中心距、层跨、表面焊盘、边界与快照');
}finally{ctx.close()}})().catch(e=>{console.error(e);process.exitCode=1});
