'use strict';
const assert=require('assert'),fs=require('fs');const {openPage,tick}=require('../helpers/open-page');
const file=(process.env.PCB_CHECKER_FIXTURES_DIR ? require('path').join(process.env.PCB_CHECKER_FIXTURES_DIR, 'Data_03_via_segment-2.txt') : '');
(async()=>{if(!fs.existsSync(file)){console.log('SKIP 真实 DFM 数据附件不在当前环境');return;}
 const raw=fs.readFileSync(file,'utf8'),ctx=openPage('unified.html',{syncCheck:true,unifiedFixtureUnit:'mil'});await tick(100);try{const {w,d}=ctx;
 for(const id of ['inpThresholdGnd','inpThresholdSignal','inpThresholdPadPair']) d.getElementById(id).value='0';
 for(const id of ['inpUnifiedSameNetCenter','inpUnifiedDiffNetCenter']) d.getElementById(id).value='50';
 const parsed=w.DfmCheck.parseDfmItems(raw,{gndPadDiameter:7.906,signalPadDiameter:12,gndFirstDrill:6,signalFirstDrill:6});
 const expected=w.DfmCheck.runDfmCheck(parsed.vias,parsed.traces,{minClearanceGnd:0,minClearanceSignal:0,minClearancePadPair:0,minCenterDistanceSameNet:50,minCenterDistanceDiffNet:50,diffNetOnly:true,mode:'pad_to_trace'});
 const actual=w.runDfmEngine({tDfmFanout:raw}).filter(x=>x.item.includes('孔中心距'));
 assert.strictEqual(parsed.vias.length,43063);assert(expected.viaCenterDefects.length>0);assert.strictEqual(actual.length,expected.viaCenterDefects.length);
 expected.viaCenterDefects.forEach((item,i)=>{const result=actual[i];assert.strictEqual(result.item,item.ruleName);assert.strictEqual(result.target,`Via #${item.viaA.id} (${item.viaA.net}) × Via #${item.viaB.id} (${item.viaB.net})`);assert.strictEqual(Number(result.actual.split(' ')[0]),Number(item.centerDist.toPrecision(12)));assert.strictEqual(result.pass,false);});
 assert.deepStrictEqual(ctx.errors,[]);console.log(`PASS 真实 DFM：${parsed.vias.length} 孔、${parsed.traces.length} 线段，按假定 mil 与 50 mil 阈值对接引擎 ${actual.length} 条中心距不符合`);
 }finally{ctx.close()}})().catch(e=>{console.error(e);process.exitCode=1});
