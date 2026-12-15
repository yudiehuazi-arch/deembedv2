'use strict';
const assert=require('assert');const {openPage,tick}=require('../helpers/open-page');
(async()=>{const u=openPage('unified.html',{syncCheck:true}),s=openPage('index.html',{syncCheck:true});await tick(100);
try{const {w,d}=u,sw=s.w;const blank=(layer)=>({enabled:true,layer,checkWidth:false,widthsText:'',checkLen:false,lenMode:'off',lenText:'',checkWidthLen:false,widthLensText:'',checkRad:false,radMode:'off',radText:''});
 const top={...blank('Top'),checkWidth:false,widthsText:'999',checkLen:true,lenMode:'range',lenText:'9,11'};
 const off={...blank('L2'),enabled:false,checkWidth:true,widthsText:'123'};
 const def={...blank(''),checkWidth:true,widthsText:'5',checkLen:true,lenMode:'list',lenText:'15',checkRad:false,radMode:'min',radText:'55'};
 const pack={kind:'pcb-trace-rules',version:4,rules:[top,off],def,tol:0.01,checkWidth:true,checkLen:true,checkWidthLen:false,checkRad:false,unit:'micron'};
 const item=(id,layer,width,len)=>`Item ${id} < Trace >\nSubset: ${layer}\nNet: N${id}\nLength: ${len}\nSeg: xy [0,0] xy [${len},0] Width (${width})\n`;
 const text=item(1,'Top',5,10)+item(2,'L2',5,15)+item(3,'L3',6,15)+item(4,'Top',6,12);
 d.getElementById('dataUnit_trace').value='micron';d.getElementById('cfgCheckLayerDiff').checked=false;d.getElementById('cfgCheckTotalDiff').checked=false;
 const upload=async r=>{w.handleTraceRulesFile({target:{files:[new w.File([JSON.stringify(r)],'r.json')],value:''}});await tick(100)};
 await upload(pack);assert(w.State.rules.traceSingle);assert.strictEqual(w.State.rules.traceSingle.rules[0].widthsText,'999');
 sw.TraceApp.applyRulePack(pack);sw.TraceApp.collectRules();const S=sw.TraceApp.S,recs=sw.TraceEngine.parseBlockText(text);
 const expected=sw.TraceEngine.runChecks(recs,S.rules,S.defaultRule,{tol:S.tol,checkWidth:S.checkWidth,checkLen:S.checkLen,checkWidthLen:S.checkWidthLen,checkRad:S.checkRad});
 let rows=w.runTraceEngine({tTrace:text,parsedTrace:w.PourChecker.parsePcbElements(text,'micron')});
 for(const rec of recs){const fail=expected.recViol.get(rec.idx), actual=rows.filter(x=>x.objId===Number(rec.item));
   if(rec.layer==='Top'){assert(!actual.some(x=>x.item==='出线层线宽组合顺序'));assert.strictEqual(actual.find(x=>x.item==='总线长').pass,!(fail&&fail.length));}
   else {assert.strictEqual(actual.find(x=>x.item==='出线层线宽组合顺序').pass,!(fail&&fail.width));assert.strictEqual(actual.find(x=>x.item==='总线长').pass,!(fail&&fail.length));}}
 const master=w.eval('UnifiedMasterRules').capture();w.eval('UnifiedMasterRules').apply(master);assert.strictEqual(w.State.rules.traceSingle.rules[0].widthsText,'999');
 w.exportTraceRulesPrompt();const saved=JSON.parse(d.getElementById('txtModalExportContent').value);await upload(saved);assert.strictEqual(w.State.rules.traceSingle.def.radText,'55');
 const toggle=d.querySelector('[data-scope="0"][data-field="checkWidth"]');toggle.checked=true;toggle.dispatchEvent(new w.Event('change',{bubbles:true}));
 rows=w.runTraceEngine({tTrace:text,parsedTrace:w.PourChecker.parsePcbElements(text,'micron')});assert.strictEqual(rows.find(x=>x.objId===1&&x.item==='出线层线宽组合顺序').pass,false);
 // 单项范围可仅有下限，反向范围也不能被排序成通过。
 const range=w.State.rules.traceSingle.rules[0];range.checkWidth=false;range.checkLen=true;range.lenMode='range';range.lenText='11';
 rows=w.runTraceEngine({tTrace:text,parsedTrace:w.PourChecker.parsePcbElements(text,'micron')});
 assert.strictEqual(rows.find(x=>x.objId===1&&x.item==='总线长').pass,false);
 assert.strictEqual(rows.find(x=>x.objId===4&&x.item==='总线长').pass,true);
 range.lenText='12,9';rows=w.runTraceEngine({tTrace:text,parsedTrace:w.PourChecker.parsePcbElements(text,'micron')});
 assert.strictEqual(rows.find(x=>x.objId===1&&x.item==='总线长').pass,false);
 const original=JSON.stringify(w.State.rules.traceSingle);w.alert=()=>{};await upload({...pack,def:{...def,radMode:'bad'}});assert.strictEqual(JSON.stringify(w.State.rules.traceSingle),original);
 assert.deepStrictEqual(u.errors,[]);assert.deepStrictEqual(s.errors,[]);console.log('PASS 默认规则、禁用分层、独立开关、关闭内容、编辑和快照跨页对拍');
}finally{u.close();s.close()}})().catch(e=>{console.error(e);process.exitCode=1});
