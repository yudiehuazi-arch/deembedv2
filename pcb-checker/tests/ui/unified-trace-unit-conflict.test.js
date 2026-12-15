'use strict';
const assert=require('assert');
const {openPage,tick}=require('../helpers/open-page');
(async()=>{const ctx=openPage('unified.html',{syncCheck:true});await tick(100);try {
 const {w,d}=ctx, $=id=>d.getElementById(id), prompts=[];let approve=false;
 w.confirm=x=>{prompts.push(String(x));return approve};
 const row={enabled:true,layer:'Top',checkWidth:true,widthsText:'127',checkLen:false,lenMode:'off',lenText:'',checkWidthLen:false,widthLensText:'',checkRad:false,radMode:'off',radText:''};
 const snap={kind:'pcb-trace-rules',version:4,rules:[row],def:{...row,enabled:false,layer:''},tol:1,checkWidth:true,checkLen:false,checkWidthLen:false,checkRad:false,unit:'mil'};
 const upload=async (kind,x)=>{w[kind]({target:{files:[new w.File([JSON.stringify(x)],'rules.json')],value:'x'}});await tick(80)};
 $('dataUnit_trace').value='micron';$('cfgTraceImportUnit').value='micron';
 const before=JSON.stringify(w.State.rules), tol=$('cfgTraceTol').value;
 await upload('handleTraceRulesFile',snap);assert.match(prompts.pop(),/文件标记 mil.*µm/);assert.strictEqual(JSON.stringify(w.State.rules),before);assert.strictEqual($('cfgTraceTol').value,tol);
 approve=true;await upload('handleTraceRulesFile',snap);assert.strictEqual(w.State.rules.traceSingle.unit,'micron');assert.strictEqual(snap.unit,'mil');assert.strictEqual(w.State.rules.traceSingle.rules[0].widthsText,'127');
 $('cfgTraceImportUnit').value='file';approve=false;const after=JSON.stringify(w.State.rules);
 await upload('handleTraceRulesFile',snap);assert.match(prompts.pop(),/走线数据选择 µm，规则按 mil/);assert.strictEqual(JSON.stringify(w.State.rules),after);
 const master=JSON.parse(JSON.stringify(w.eval('UnifiedMasterRules').capture()));master.traceSingle.unit='mil';approve=false;
 await upload('handleRulesFile',master);assert.match(prompts.pop(),/全套导入使用文件标记/);assert.strictEqual(JSON.stringify(w.State.rules),after);
 approve=true;await upload('handleRulesFile',master);assert.strictEqual(w.State.rules.traceSingle.unit,'mil');
 // 无冲突不询问；读取期间用户改变数据单位，不应用过期文件。
 $('dataUnit_trace').value='mil';prompts.length=0;await upload('handleTraceRulesFile',snap);assert.strictEqual(prompts.length,0);
 const originalReader=w.FileReader;let reader;w.FileReader=function(){reader=this;this.readAsArrayBuffer=()=>{}};
 const prior=JSON.stringify(w.State.rules);w.handleTraceRulesFile({target:{files:[{}],value:''}});$('dataUnit_trace').value='mm';reader.onload({target:{result:new TextEncoder().encode(JSON.stringify(snap)).buffer}});assert.strictEqual(JSON.stringify(w.State.rules),prior);
 $('dataUnit_trace').value='mil';w.handleRulesFile({target:{files:[{}],value:''}});$('dataUnit_trace').value='mm';reader.onload({target:{result:new TextEncoder().encode(JSON.stringify(master)).buffer}});assert.strictEqual(JSON.stringify(w.State.rules),prior);w.FileReader=originalReader;
 assert.deepStrictEqual(ctx.errors,[]);console.log('PASS 单项与全套规则单位冲突确认、取消保留及异步过期保护');
}finally{ctx.close()}})().catch(e=>{console.error(e);process.exitCode=1});
