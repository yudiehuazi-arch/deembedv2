'use strict';
const assert=require('assert');const {openPage,tick}=require('../helpers/open-page');
(async()=>{const u=openPage('unified.html',{syncCheck:true}),s=openPage('index.html',{syncCheck:true});await tick(100);
try {const {w,d}=u,E=s.w.TraceEngine;
const factors={mil:1,micron:25.4,mm:0.0254,inch:0.001,cm:0.00254};
for(const [unit,scale] of Object.entries(factors)) {
 const width=5*scale, tol=0.01*scale;
 const snap={kind:'pcb-trace-rules',version:4,rules:[{enabled:true,layer:'Top',checkWidth:true,widthsText:String(width),checkLen:false,lenMode:'off',lenText:'',checkWidthLen:false,widthLensText:'',checkRad:false,radMode:'off',radText:''}],def:{enabled:false,layer:'',checkWidth:false,widthsText:'',checkLen:false,lenMode:'off',lenText:'',checkWidthLen:false,widthLensText:'',checkRad:false,radMode:'off',radText:''},tol,checkWidth:true,checkLen:false,checkWidthLen:false,checkRad:false,unit};
 d.getElementById('dataUnit_trace').value=unit;d.getElementById('cfgCheckLayerDiff').checked=false;d.getElementById('cfgCheckTotalDiff').checked=false;
 w.eval('UnifiedMasterRules').apply(snap);s.w.TraceApp.applyRulePack(snap);s.w.TraceApp.collectRules();
 for(const [delta,expected] of [[0,true],[0.009,true],[0.01,true],[0.011,false]]) {
  const val=(5+delta)*scale,text=`Item 1 < Trace >\nSubset: Top\nNet: A\nSeg: xy [0,0] xy [10,0] Width (${val})`;
  const rec=E.parseBlockText(text)[0],S=s.w.TraceApp.S;
  const single=E.runChecks([rec],S.rules,S.defaultRule,{tol:S.tol,checkWidth:true,checkLen:false,checkWidthLen:false,checkRad:false});
  const rows=w.runTraceEngine({tTrace:text,parsedTrace:w.PourChecker.parsePcbElements(text,unit)});
  assert.strictEqual(!single.recViol.get(rec.idx),expected,unit+' single '+delta);
  assert.strictEqual(rows.find(x=>x.item==='出线层线宽组合顺序').pass,expected,unit+' unified '+delta);
 }
 // 零容差不因固定两位小数造成误判。
 assert.strictEqual(E.checkWidthCombos([width],E.parseWidthCombos(String(width)),0).pass,true,unit);
 assert.strictEqual(E.checkWidthCombos([width+tol/10],E.parseWidthCombos(String(width)),0).pass,false,unit);
}
const combos=E.parseWidthCombos('5-5.0000001-5');
const rec=E.parseBlockText('Item 1 < Trace >\nNet: A\nSubset: Top\nSeg: xy [0,0] xy [1,0] Width (5)\nSeg: xy [1,0] xy [2,0] Width (5.0000001)\nSeg: xy [2,0] xy [3,0] Width (5)')[0];
assert.deepStrictEqual(Array.from(rec.widthSeq),[5,5.0000001,5]);assert(E.checkWidthCombos(rec.widthSeq,combos,0).pass);
assert(!E.checkWidthCombos(rec.widthSeq,E.parseWidthCombos('5'),0).pass);
const bad=E.checkWidthCombos([5.006],E.parseWidthCombos('5'),0);assert.strictEqual(bad.pass,false);assert(!/符合规则|符合规范/.test(bad.mutationReason));
assert.deepStrictEqual(u.errors,[]);assert.deepStrictEqual(s.errors,[]);console.log('PASS 线宽全精度、五单位边界和单项/综合对拍');
}finally{u.close();s.close()}})().catch(e=>{console.error(e);process.exitCode=1});
