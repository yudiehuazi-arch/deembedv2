'use strict';
const assert = require('assert');
const fs = require('fs');
const {openPage,tick}=require('../helpers/open-page');
(async()=>{
 const ctx=openPage('unified.html',{syncCheck:true,unifiedFixtureUnit:'mil'}); await tick(100);
 try {
  const {w,d}=ctx, metrics=w.eval('UnifiedTraceMetrics');
  d.getElementById('cfgCheckLayerDiff').checked=false; d.getElementById('cfgCheckTotalDiff').checked=false;
  const item=(id,body)=>`Item ${id} < Trace >\nSubset: Top\nNet: N${id}\n${body}\n`;
  const seg='Seg: xy [0,0] xy [10,0] Width (5)';
  const arc='Arc seg: xy [10,0] xy [0,10] Width (5)\nCenter-xy: [0,0] CCW\nRadius (10)';
  const text=item(1,`Length: 25.7079632679\n${seg}\n${arc}`);
  const parsed=w.PourChecker.parsePcbElements(text,'mil');
  w.State.rules.traceLayers=[{layer:'Top',combos:'5',lenRange:'25-26',specificRule:'5:25~26',minArc:10}];
  let checks=w.runTraceEngine({tTrace:text,parsedTrace:parsed});
  assert.deepStrictEqual(Array.from(checks.filter(c=>c.item==='总线长'),c=>c.pass),[true]);
  assert.deepStrictEqual(Array.from(checks.filter(c=>c.item.includes('累计长度')),c=>c.pass),[true]);
  assert.deepStrictEqual(Array.from(checks.filter(c=>c.item==='最小圆弧半径'),c=>c.pass),[true]);
  w.State.rules.traceLayers[0].lenRange='1-5';w.State.rules.traceLayers[0].specificRule='5<=2';w.State.rules.traceLayers[0].minArc=11;
  checks=w.runTraceEngine({tTrace:text,parsedTrace:parsed});
  for(const name of ['总线长','线宽 5 mil 累计长度','最小圆弧半径']) assert.strictEqual(checks.find(c=>c.item===name).pass,false,name);
  w.State.rules.traceLayers[0].specificRule='5<=2 garbage';
  let result=metrics.run(text,parsed.traces); assert.strictEqual(result.pending,1); assert(!result.checks.some(c=>c.item.includes('累计长度')));
  w.State.rules.traceLayers[0].specificRule='5<=2';
  result=metrics.run(text.replace('[0,0] xy [10,0]','[0x,0] xy [10,0]'),parsed.traces); assert(result.pending); assert(!result.checks.some(c=>c.item.includes('累计长度')));
  result=metrics.run(text.replace('Radius (10)',''),parsed.traces); assert(result.pending>=2); assert(!result.checks.some(c=>c.item.includes('累计长度')||c.item==='最小圆弧半径'));
  result=metrics.run(item(2,`Length: nope\n${seg}`),[{id:2,net:'N2',layer:'Top'}]); assert(result.pending>=1); assert(!result.checks.some(c=>c.item==='总线长'));
  result=metrics.run(item(3,`Length: 10\n${seg}`),parsed.traces); assert(result.pending>=1);
  w.State.rules.traceLayers[0].combos='5garbage'; checks=w.runTraceEngine({tTrace:text,parsedTrace:parsed}); assert(!checks.some(c=>c.item==='出线层线宽组合顺序')); assert(w.State.results.trace.uncheckedCount);
  assert.throws(()=>w.parseTraceRulesJson({kind:'pcb-trace-rules',unit:'mm',rules:[{layer:'Top',enabled:false}]}),/尚不能无损/);
  assert.throws(()=>w.eval('UnifiedMasterRules').prepare({kind:'pcb-trace-rules',unit:'mm',traceLayers:[{layer:'Top',combos:'5'}]}),/尚不能无损/);
  assert.throws(()=>w.parseTraceRulesJson({rules:[{layer:'Top',lenMode:'list',lenText:'1,10'}],traceLayers:[]}),/不支持/);
  const rule=w.parseTraceRulesJson({rules:[{layer:'Top',combos:'5'}]})[0]; assert.strictEqual(rule.lenRange,''); assert.strictEqual(rule.minArc,null);
  const original=JSON.stringify(w.State.rules.traceLayers); const alerts=[]; w.alert=msg=>alerts.push(msg);
  const upload=async obj=>{ const file=new w.File([JSON.stringify(obj)],'rules.json',{type:'application/json'}); w.handleTraceRulesFile({target:{files:[file],value:'x'}}); await tick(50); };
  await upload({kind:'pcb-trace-rules',unit:'mm',rules:[{layer:'Top',enabled:false}]});
  assert(alerts.some(msg=>msg.includes('尚不能无损')));assert.strictEqual(JSON.stringify(w.State.rules.traceLayers),original);
  d.getElementById('cfgDiffTol').value='2'; await upload({rules:[{layer:'Top',combos:'5'}],tol:0.001}); assert.strictEqual(JSON.stringify(w.State.rules.traceLayers),original);
  await upload({rules:[{layer:'Top',combos:'5'}],checkLayerDiff:'false'});assert.strictEqual(JSON.stringify(w.State.rules.traceLayers),original);
  await upload({rules:[{layer:'Top',combos:'5'}]});
  assert.strictEqual(d.getElementById('cfgDiffTol').value,'2');assert.strictEqual(w.State.rules.traceLayers[0].minArc,null);
  d.getElementById('cfgDiffLayerTol').value='0';d.getElementById('cfgDiffTol').value='0';
  w.exportTraceRulesPrompt();const saved=JSON.parse(d.getElementById('txtModalExportContent').value);assert.strictEqual(saved.rules[0].minArc,null);assert.strictEqual(saved.diffLayerTol,0);assert.strictEqual(saved.diffTotalTol,0);
  d.getElementById('cfgDiffTol').value='';d.getElementById('txtModalExportContent').value='unchanged';w.exportTraceRulesPrompt();assert.strictEqual(d.getElementById('txtModalExportContent').value,'unchanged');
  d.getElementById('cfgDiffTol').value='0';const unchanged=JSON.stringify(w.State.rules.traceLayers);await upload({rules:[{layer:'Top',combos:'5',diffLayerTol:-1}]});assert.strictEqual(JSON.stringify(w.State.rules.traceLayers),unchanged);
  await upload({diffLayerTol:null,rules:[]});assert.strictEqual(JSON.stringify(w.State.rules.traceLayers),unchanged);
  await upload({rules:'bad'});assert.strictEqual(JSON.stringify(w.State.rules.traceLayers),unchanged);
  await upload({rules:[]});assert.strictEqual(w.State.rules.traceLayers.length,0);

  w.State.rules.traceLayers=[{layer:'Top',combos:'5',minArc:'\"><img src=x>',diffLayerTol:'\"><img src=x>'}];w.renderRulesUI();assert.strictEqual(d.querySelectorAll('#tblTraceLayerRulesBody img').length,0);

  const file=(process.env.PCB_CHECKER_FIXTURES_DIR ? require('path').join(process.env.PCB_CHECKER_FIXTURES_DIR, 'Data_01_trace.txt') : '');
  if(fs.existsSync(file)) {
    const actual=fs.readFileSync(file,'utf8');const ps=w.PourChecker.parsePcbElements(actual,'mil');
    w.State.rules.traceLayers=[{layer:'Top',combos:'67',lenRange:'0-100000',specificRule:'67>=0',minArc:0}];
    const r=metrics.run(actual,ps.traces); const direct=w.TraceEngine.parseBlockText(actual).filter(x=>x.layer==='Top');
    const all=w.TraceEngine.parseBlockText(actual); assert.strictEqual(r.recognized,all.length); assert.strictEqual(r.pending,all.length-direct.length);
    assert.strictEqual(r.checks.filter(x=>x.item==='总线长').length,direct.length);
    assert(r.checks.filter(x=>x.item==='总线长').every(x=>x.pass));
    w.State.rules.traceLayers[0].lenRange='50-80';w.State.rules.traceLayers[0].specificRule='67<=25';
    const checked=metrics.run(actual,ps.traces), directRule={enabled:true,layer:'Top',lenMode:'range',lenMin:50,lenMax:80,checkLen:true};
    const directResult=w.TraceEngine.runChecks(direct,[directRule],null,{tol:0.001,checkWidth:false,checkLen:true,checkWidthLen:false,checkRad:false});
    let fail=0;for(const rec of direct) {const row=checked.checks.find(x=>x.objId===Number(rec.item)&&x.item==='总线长');assert(row);const expected=!directResult.recViol.has(rec.idx);assert.strictEqual(row.pass,expected);if(!expected)fail++;}
    console.log(`真实附件 Top 总线长逐项对拍 ${direct.length} 条，其中 ${fail} 条不符合假设的 50–80 mil`);
    console.log(`真实附件：${r.recognized} Item，Top ${direct.length}，仅按假定 mil 对拍`);
  }
  assert.deepStrictEqual(ctx.errors,[]);console.log('PASS 综合走线附加判据与不完整输入保护');
 }finally{ctx.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
