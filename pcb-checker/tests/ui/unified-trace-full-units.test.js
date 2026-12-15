'use strict';
const assert=require('assert');const {openPage,tick}=require('../helpers/open-page');
(async()=>{const u=openPage('unified.html',{syncCheck:true}),s=openPage('index.html',{syncCheck:true});await tick(100);
try{const {w,d}=u,sw=s.w;
 const row={enabled:true,layer:'Top',checkWidth:true,widthsText:'1',checkLen:true,lenMode:'list',lenText:'10',checkWidthLen:true,widthLensText:'1>=9',checkRad:false,radMode:'off',radText:'leave this disabled'};
 const def={enabled:true,layer:'',checkWidth:false,widthsText:'bad but disabled',checkLen:true,lenMode:'mixed',lenText:'10,20-30',checkWidthLen:false,widthLensText:'',checkRad:false,radMode:'off',radText:''};
 const text=['Item 1 < Trace >\nSubset: Top\nNet: A\nLength: 10\nSeg: xy [0,0] xy [10,0] Width (1)', 'Item 2 < Trace >\nSubset: L2\nNet: B\nLength: 10\nSeg: xy [0,0] xy [10,0] Width (2)'].join('\n');
 for(const unit of ['mil','micron','mm','inch','cm']){
  const snap={kind:'pcb-trace-rules',version:4,rules:[row],def,tol:0,checkWidth:true,checkLen:true,checkWidthLen:true,checkRad:false,unit};
  d.getElementById('dataUnit_trace').value=unit;d.getElementById('cfgCheckLayerDiff').checked=false;d.getElementById('cfgCheckTotalDiff').checked=false;
  w.eval('UnifiedMasterRules').apply(snap);sw.TraceApp.applyRulePack(snap);sw.TraceApp.collectRules();
  const source=sw.TraceEngine.parseBlockText(text),S=sw.TraceApp.S;
  const expected=sw.TraceEngine.runChecks(source,S.rules,S.defaultRule,{tol:0,checkWidth:S.checkWidth,checkLen:S.checkLen,checkWidthLen:S.checkWidthLen,checkRad:S.checkRad});
  const result=w.runTraceEngine({tTrace:text,parsedTrace:w.PourChecker.parsePcbElements(text,unit)});
  for(const rec of source){const fail=expected.recViol.get(rec.idx),rows=result.filter(r=>r.objId===Number(rec.item));
   for(const r of rows){const field=r.item==='出线层线宽组合顺序'?'width':r.item==='总线长'?'length':r.item.includes('累计长度')?'widthLen':null;if(field)assert.strictEqual(r.pass,!(fail&&fail[field]),unit+' '+field);}}
  assert.strictEqual(result.filter(x=>x.item==='总线长').length,2,unit);assert.strictEqual(w.State.results.trace.uncheckedCount,0,unit);
 }
 // 综合简表可以显式切换到完整编辑，保留已配置判据与分层差分。
 w.eval('UnifiedMasterRules').apply({version:'2.2-unified',traceLayers:[{layer:'Top',combos:'5',lenRange:'10-20',specificRule:'',minArc:8,diffLayerTol:2}]});
 w.eval('UnifiedTraceSingleEditor').enable();assert(w.State.rules.traceSingle);assert.strictEqual(w.State.rules.traceSingle.rules[0].lenText,'10,20');assert.strictEqual(w.State.rules.traceLayers[0].diffLayerTol,2);
 assert.deepStrictEqual(u.errors,[]);assert.deepStrictEqual(s.errors,[]);console.log('PASS 单项完整规则五种源单位与单项引擎对拍，简表可切换完整编辑');
}finally{u.close();s.close()}})().catch(e=>{console.error(e);process.exitCode=1});
