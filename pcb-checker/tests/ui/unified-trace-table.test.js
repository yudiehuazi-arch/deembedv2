'use strict';
const assert=require('assert');const {openPage,tick}=require('../helpers/open-page');
(async()=>{const u=openPage('unified.html',{syncCheck:true,beforeParse(w){w.TextDecoder=TextDecoder;}}),s=openPage('index.html',{syncCheck:true});await tick(100);
try {const {w,d}=u, $=id=>d.getElementById(id);let alerts=[];w.alert=x=>alerts.push(x);
$('dataUnit_trace').value='mil';$('cfgCheckLayerDiff').checked=true;$('cfgCheckTotalDiff').checked=true;
const blank={enabled:true,layer:'Top',checkWidth:true,widthsText:'5',checkLen:true,lenMode:'range',lenText:'9,11',checkWidthLen:true,widthLensText:'5=10',checkRad:true,radMode:'min',radText:'2'};
const pack={kind:'pcb-trace-rules',version:4,rules:[blank],def:{...blank,layer:''},tol:0.01,checkWidth:true,checkLen:true,checkWidthLen:true,checkRad:true,unit:'mil'};
w.handleTraceRulesFile({target:{files:[new w.File([JSON.stringify(pack)],'r.json')],value:''}});await tick(100);
const csv='Net,Layer,Width,Length\nA_P,Top,5,10\nA_N,Top,6,12';
$('tracePasteText').value=csv;w.eval('UnifiedTraceTable.paste()');assert.strictEqual($('traceTableEditor').hidden,false);assert.match($('metaData_trace').textContent,/表格/);
let rows=w.State.results.trace.checks;assert.strictEqual(rows.filter(r=>r.item==='出线层线宽组合顺序').length,2);assert.strictEqual(rows.filter(r=>r.item==='总线长').length,2);assert.strictEqual(rows.filter(r=>r.item.includes('累计长度')).length,1);assert(rows.some(r=>r.item==='差分总线长差'));assert(rows.every(r=>r.noGeometry));assert(w.State.results.trace.uncheckedCount>=2);
// 对拍单项页的同一解析与规则引擎。
s.w.TraceApp.applyRulePack(pack);s.w.TraceApp.collectRules();const E=s.w.TraceEngine, S=s.w.TraceApp.S,grid=E.parseDelimited(csv,',',true), recs=E.recordsFromGrid(grid,E.autoMapColumns(grid.headers));
const single=E.runChecks(recs,S.rules,S.defaultRule,{tol:S.tol,checkWidth:true,checkLen:true,checkWidthLen:true,checkRad:true});
recs.forEach((r,i)=>{const fail=single.recViol.get(r.idx);assert.strictEqual(rows.find(x=>x.target===r.net&&x.item==='出线层线宽组合顺序').pass,!(fail&&fail.width));assert.strictEqual(rows.find(x=>x.target===r.net&&x.item==='总线长').pass,!(fail&&fail.length));});
$('traceMap_length').value='';$('traceMap_length').dispatchEvent(new w.Event('change',{bubbles:true}));assert(w.State.results.trace.unchecked);assert.strictEqual(w.State.results.trace.checks.length,0);
w.runMasterInspection();assert(!w.State.results.trace.checks.some(r=>r.item==='差分总线长差'));assert(w.State.results.trace.uncheckedCount>0);
$('traceMap_length').value='3';w.runMasterInspection();const id=w.State.results.trace.checks[0].id;w.State.allChecks=w.State.results.trace.checks;let notice='';w.showToast=x=>notice=x;w.locateDefectInCanvas('trace',id);assert.match(notice,/无法空间定位/); // no fabricated coordinates
const old=w.State.dataInputs.trace.text;w.applyCategoryTxtData('trace','Item 1 < Trace >\nNet: X',['x.txt'],20,true);assert.strictEqual(w.State.dataInputs.trace.text,old);assert(alerts.some(x=>/包含 Item/.test(x)));
// 自动映射与无表头，以及非法数字不被 parseFloat 宽松接受。
$('traceTableHeader').checked=false;$('tracePasteText').value='A_P Top 5 10\nA_N Top 6 12oops';w.eval('UnifiedTraceTable.paste()');rows=w.State.results.trace.checks;assert(rows.some(r=>r.target==='A_P'&&r.item==='总线长'));assert(!rows.some(r=>r.target==='A_N'&&r.item==='总线长'));assert(!rows.some(r=>r.item==='差分总线长差'));
// 无映射、重复映射、正确和错误的 CSV 引号。
$('traceMap_net').value='1';w.runMasterInspection();assert.strictEqual(w.State.results.trace.checks.length,0);
$('traceTableHeader').checked=true;$('tracePasteText').value='Net,Layer,Width,Length\n"BUS,NAME",Top,5,10\n"O""NE",Top,5,10';w.eval('UnifiedTraceTable.paste()');assert(w.State.results.trace.checks.some(r=>r.target==='BUS,NAME'));assert(w.State.results.trace.checks.some(r=>r.target==='O"NE'));
$('tracePasteText').value='Net,Layer,Width,Length\n"BROKEN,Top,5,10';w.eval('UnifiedTraceTable.paste()');assert.strictEqual(w.State.results.trace.checks.length,0);assert(w.State.results.trace.uncheckedCount);
// 单项表格输入的源单位换算与同一 mil 规则对齐。
$('cfgCheckLayerDiff').checked=false;$('cfgCheckTotalDiff').checked=false;
for (const [unit,width,length] of [['mil',5,10],['micron',127,254],['mm',0.127,0.254],['inch',0.005,0.01],['cm',0.0127,0.0254]]) {
 $('dataUnit_trace').value=unit;$('tracePasteText').value=`Net,Layer,Width,Length\nUNIT,Top,${width},${length}`;w.eval('UnifiedTraceTable.paste()');
 const checks=w.State.results.trace.checks;const expected=E.checkWidthCombos([width],E.parseWidthCombos(String(width)),0.01*width/5).pass;assert.strictEqual(checks.find(r=>r.item==='出线层线宽组合顺序').pass,expected,unit);assert.strictEqual(checks.find(r=>r.item==='总线长').pass,true,unit);
}
$('dataUnit_trace').value='mil';
// UTF-8 / GBK 实际文件读取和多文件混合拒绝。
const utf=new w.File(['Net,Layer,Width,Length\nUTF_P,Top,5,10'],'trace.csv');w.readCategoryTxtFiles('trace',[utf]);await tick(100);assert(w.State.dataInputs.trace.text.includes('UTF_P'));
const gb=new w.File([new Uint8Array(Buffer.from('cdf8c2e72cb2e32ccfdfbfed2ccfdfb3a40ad6d0cec45f502c546f702c352c3130','hex'))],'trace.log');w.readCategoryTxtFiles('trace',[gb]);await tick(100);assert(w.State.dataInputs.trace.text.includes('中文_P'));assert(w.State.results.trace.checks.some(r=>r.target==='中文_P'));
// 同表头追加 / 多文件合并，重复表头不能成为走线记录；手动映射保留。
$('tracePasteText').value='Net,Layer,Width,Length\nA,Top,5,10';w.eval('UnifiedTraceTable.paste()');$('traceMap_width').value='';
w.readCategoryTxtFiles('trace',[{name:'b.csv',content:'Net,Layer,Width,Length\n"B,NET",Top,5,10'}],true);
assert.strictEqual($('traceMap_width').value,'');assert.strictEqual(w.State.results.trace.checks.filter(x=>x.item==='总线长').length,2);assert(w.State.results.trace.checks.some(x=>x.target==='B,NET'));
const before=w.State.dataInputs.trace.text;w.readCategoryTxtFiles('trace',[{name:'wrong.csv',content:'Layer,Net,Width,Length\nTop,C,5,10'}],true);assert.strictEqual(w.State.dataInputs.trace.text,before);assert(alerts.some(x=>/表头或列数不一致/.test(x)));
w.readCategoryTxtFiles('trace',[{name:'a.csv',content:'Net,Layer,Width,Length\nA,Top,5,10'},{name:'b.csv',content:'Net,Layer,Width,Length\nB,Top,5,10'}]);assert.strictEqual(w.State.results.trace.checks.filter(x=>x.item==='总线长').length,2);
const kept=w.State.dataInputs.trace.text;w.readCategoryTxtFiles('trace',[{name:'a.csv',content:csv},{name:'b.txt',content:'Item 1 < Trace >\nNet: X'}]);assert.strictEqual(w.State.dataInputs.trace.text,kept);assert(alerts.some(x=>/包含 Item/.test(x)));
// 输入内容被安全渲染；清空隐藏映射。
$('tracePasteText').value='Net,Layer,Width,Length\n<img src=x onerror=alert(1)>,Top,5,10';w.eval('UnifiedTraceTable.paste()');assert.strictEqual(d.querySelector('#traceTableEditor img'),null);
w.clearCategoryData('trace');assert($('traceTableEditor').hidden);assert.deepStrictEqual(u.errors,[]);assert.deepStrictEqual(s.errors,[]);
console.log('PASS 综合走线表格映射、粘贴、判据、差分、缺失值及单项对拍');
}finally{u.close();s.close()}})().catch(e=>{console.error(e);process.exitCode=1});
