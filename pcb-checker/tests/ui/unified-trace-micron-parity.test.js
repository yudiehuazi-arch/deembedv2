'use strict';
const assert=require('assert');
const {openPage,tick}=require('../helpers/open-page');
(async()=>{const c=openPage('unified.html',{syncCheck:true});await tick(100);const {w,d}=c;
try {
 const row={enabled:true,layer:'Top',checkWidth:true,widthsText:'58',checkLen:true,lenMode:'list',lenText:'58',checkWidthLen:false,widthLensText:'',checkRad:false,radMode:'off',radText:''};
 const def={enabled:false,layer:'',checkWidth:true,widthsText:'',checkLen:false,lenMode:'off',lenText:'',checkWidthLen:false,widthLensText:'',checkRad:false,radMode:'off',radText:''};
 const snap={kind:'pcb-trace-rules',version:4,rules:[row],def,tol:0,checkWidth:true,checkLen:true,checkWidthLen:false,checkRad:false,unit:'micron'};
 d.getElementById('dataUnit_trace').value='micron';d.getElementById('cfgCheckLayerDiff').checked=false;d.getElementById('cfgCheckTotalDiff').checked=false;
 w.eval('UnifiedMasterRules').apply(snap);
 const item=(i,width,len)=>`Item ${i} < Trace >\nSubset: Top\nNet: A_${i}\nLength: ${len}\nSeg: xy [0,0] xy [${len},0] Width (${width})\n`;
 const text=item(1,58,58)+item(2,58.000001,58.000001)+item(3,57.999999,57.999999);
 let result=w.runTraceEngine({tTrace:text,parsedTrace:w.PourChecker.parsePcbElements(text,'micron')});
 const expected=w.TraceEngine.runChecks(w.TraceEngine.parseBlockText(text),[{...row,lengths:[58]}],null,{tol:0,checkWidth:true,checkLen:true,checkWidthLen:false,checkRad:false});
 for(const rec of w.TraceEngine.parseBlockText(text)){const failure=expected.recViol.get(rec.idx),rows=result.filter(x=>x.objId===Number(rec.item));
  assert.strictEqual(rows.find(x=>x.item==='出线层线宽组合顺序').pass,!(failure&&failure.width));
  assert.strictEqual(rows.find(x=>x.item==='总线长').pass,!(failure&&failure.length));}
 // 保留源精度的规则经模块导出/导入不丢失，编辑后不能继续使用过期的源值。
 w.exportTraceRulesPrompt();const saved=JSON.parse(d.getElementById('txtModalExportContent').value);
 w.handleTraceRulesFile({target:{files:[new w.File([JSON.stringify(saved)],'saved.json')],value:''}});await tick(100);
 result=w.runTraceEngine({tTrace:text,parsedTrace:w.PourChecker.parsePcbElements(text,'micron')});assert(result.find(x=>x.objId===1&&x.item==='出线层线宽组合顺序').pass);
 w.State.rules.traceSingle.rules[0].widthsText='3';result=w.runTraceEngine({tTrace:text,parsedTrace:w.PourChecker.parsePcbElements(text,'micron')});
 assert(result.filter(x=>x.item==='出线层线宽组合顺序').every(x=>!x.pass));
 // 差分 1e-9 在源单位应用，而不是先换成 mil 放大边界。
 w.State.rules.traceSingle=null;w.State.rules.traceLayers=[{layer:'Top',combos:'2.283464566929134',diffLayerTol:0}];
 d.getElementById('cfgCheckLayerDiff').checked=true;d.getElementById('cfgCheckTotalDiff').checked=true;d.getElementById('cfgDiffTol').value='0';
 const pair=item(1,58,10).replace('A_1','PAIR_P')+item(2,58,10.00000001).replace('A_2','PAIR_N');
 result=w.runTraceEngine({tTrace:pair,parsedTrace:w.PourChecker.parsePcbElements(pair,'micron')});
 assert.strictEqual(result.find(x=>x.item==='差分逐层线长差').pass,false);assert.strictEqual(result.find(x=>x.item==='差分总线长差').pass,false);
 assert.deepStrictEqual(c.errors,[]);console.log('PASS µm 快照、零容差精度、编辑失效及差分源单位边界');
}finally{c.close()}})().catch(e=>{console.error(e);process.exitCode=1});
