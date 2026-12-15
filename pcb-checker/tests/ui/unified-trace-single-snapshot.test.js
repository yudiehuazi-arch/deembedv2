'use strict';const assert=require('assert'),fs=require('fs'),path=require('path');const {openPage,tick}=require('../helpers/open-page');
(async()=>{const c=openPage('unified.html',{syncCheck:true}),single=openPage('index.html',{syncCheck:true});await tick(100);try{
 const {w,d}=c, sw=single.w,alerts=[];w.alert=x=>alerts.push(String(x));d.getElementById('dataUnit_trace').value='mil';d.getElementById('cfgCheckLayerDiff').checked=false;d.getElementById('cfgCheckTotalDiff').checked=false;
 const row={enabled:true,layer:'Top',checkWidth:true,widthsText:'5',checkLen:true,lenMode:'mixed',lenText:'10,20-30',checkWidthLen:false,widthLensText:'',checkRad:true,radMode:'list',radText:'10,20'};
 const def={enabled:false,layer:'',checkWidth:true,widthsText:'',checkLen:false,lenMode:'off',lenText:'',checkWidthLen:false,widthLensText:'',checkRad:false,radMode:'off',radText:''};
 const snap={kind:'pcb-trace-rules',version:4,rules:[row],def,tol:0.05,checkWidth:true,checkLen:true,checkWidthLen:false,checkRad:true,unit:'mil'};
 const upload=async x=>{w.handleTraceRulesFile({target:{files:[new w.File([JSON.stringify(x)],'trace.json')],value:'x'}});await tick(80)};
 await upload(snap);assert.strictEqual(d.getElementById('cfgTraceTol').value,'0.05');assert.strictEqual(w.State.rules.traceSingle.rules[0].lenMode,'mixed');assert.strictEqual(w.State.rules.traceSingle.rules[0].lenText,'10,20-30');assert.strictEqual(w.State.rules.traceSingle.rules[0].radMode,'list');assert.deepStrictEqual(alerts,[]);
 const prior=JSON.stringify(w.State.rules.traceLayers);for(const bad of [{...snap,unit:'unsupported'},{...snap,def:{...def,checkWidth:'yes'}},{...snap,rules:[{...row,enabled:'true'}]},{...snap,tol:-1},{...snap,rules:[{...row,lenMode:'bad'}]}]){await upload(bad);assert.strictEqual(JSON.stringify(w.State.rules.traceLayers),prior);assert.strictEqual(d.getElementById('cfgTraceTol').value,'0.05');}assert.strictEqual(alerts.length,5);
 w.exportTraceRulesPrompt();const exported=JSON.parse(d.getElementById('txtModalExportContent').value);assert.strictEqual(exported.tol,0.05);d.getElementById('cfgTraceTol').value='0';await upload(exported);assert.strictEqual(d.getElementById('cfgTraceTol').value,'0.05');
 w.eval('UnifiedMasterRules').apply(snap);assert.strictEqual(d.getElementById('cfgTraceTol').value,'0.05');
 w.eval('UnifiedMasterRules').apply({version:'2.2-unified',traceLayers:[]});assert.strictEqual(d.getElementById('cfgTraceTol').value,'0.001');
 const dir=process.env.PCB_CHECKER_FIXTURES_DIR, file=dir&&path.join(dir,'rule_json_01-trace.json'), board=dir&&path.join(dir,'Data_01_trace.txt');
 if(file && fs.existsSync(file) && fs.existsSync(board)){
  const rule=JSON.parse(fs.readFileSync(file,'utf8')),text=fs.readFileSync(board,'utf8');alerts.length=0;await upload(rule);assert.deepStrictEqual(alerts,[]);assert.strictEqual(d.getElementById('cfgTraceTol').value,String(rule.tol));
  sw.TraceApp.applyRulePack(rule);sw.TraceApp.collectRules();const S=sw.TraceApp.S,source=sw.TraceEngine.parseBlockText(text);
  const expected=sw.TraceEngine.runChecks(source,S.rules,S.defaultRule,{tol:S.tol,checkWidth:S.checkWidth,checkLen:S.checkLen,checkWidthLen:S.checkWidthLen,checkRad:S.checkRad});
  const results=w.runTraceEngine({tTrace:text,parsedTrace:w.PourChecker.parsePcbElements(text)});let widths=0,lengths=0,arcs=0;
  for(const rec of source){const failure=expected.recViol.get(rec.idx),rows=results.filter(x=>String(x.objId)===String(rec.item));
   for(const r of rows){if(r.item==='出线层线宽组合顺序'){assert.strictEqual(r.pass,!(failure&&failure.width),rec.item+' 线宽');widths++;}
    if(r.item==='总线长'){assert.strictEqual(r.pass,!(failure&&failure.length),rec.item+' 长度');lengths++;}}
   const arcRows=rows.filter(x=>x.item==='最小圆弧半径'||x.item==='圆弧半径');if(arcRows.length){assert.strictEqual(arcRows.every(x=>x.pass),!(failure&&failure.radius),rec.item+' 半径');arcs+=arcRows.length;}
  }
  assert(widths>0&&lengths>0);console.log(`真实走线规则按假定 mil：${source.length} Item，${widths} 线宽、${lengths} 长度、${arcs} 弧半径与单项逐项对拍；容差 ${rule.tol} mil`);
 }
 assert.deepStrictEqual(c.errors,[]);assert.deepStrictEqual(single.errors,[]);console.log('PASS 单项走线快照安全导入、容差与模式恢复和不支持配置拒绝');
}finally{c.close();single.close()}})().catch(e=>{console.error(e);process.exitCode=1});
