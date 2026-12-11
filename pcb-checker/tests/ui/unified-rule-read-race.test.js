'use strict';
const assert = require('assert');
const {openPage,tick} = require('../helpers/open-page');
(async()=>{
 const c=openPage('unified.html',{syncCheck:true});await tick(100);
 const {w,d}=c, pending=[],alerts=[]; w.TextDecoder=TextDecoder; w.alert=x=>alerts.push(String(x));
 const OldReader=w.FileReader;
 w.FileReader=class {readAsArrayBuffer(file){this.file=file;this.mode='buffer';pending.push(this)} readAsText(file){this.file=file;this.mode='text';pending.push(this)}};
 const send=(fn,name)=>{const input={files:[{name}],value:'x'};w[fn]({target:input});assert.strictEqual(input.value,'');};
 const release=(name,obj)=>{const r=pending.find(x=>x.file.name===name);assert(r,name);const text=JSON.stringify(obj);r.onload({target:{result:r.mode==='text'?text:new TextEncoder().encode(text).buffer}})};
 const scheme=name=>({id:name,name,unit:'mil',vias:[{x:0,y:0,padstack:'SIG',net:'SIG',role:'Signal'}]});
 try {
  send('handleFanoutRulesFile','old');send('importFanoutLibraryJSON','new');
  release('new',{schemes:[scheme('new')]});release('old',{schemes:[scheme('old')]});assert.strictEqual(w.State.rules.fanoutSchemes[0].name,'new');
  send('handleFanoutRulesFile','before-clear');w.confirm=()=>true;w.clearFanoutLibrary();release('before-clear',{schemes:[scheme('old')]});assert.strictEqual(w.State.rules.fanoutSchemes.length,0);
  send('importFanoutLibraryJSON','empty-clear');w.clearFanoutLibrary();release('empty-clear',{schemes:[scheme('old')]});assert.strictEqual(w.State.rules.fanoutSchemes.length,0);
  w.loadFanoutPresets();send('handleFanoutRulesFile','edited');d.getElementById('cfgCenterDistTol').value='2.5';release('edited',{schemes:[scheme('bad')]});assert.notStrictEqual(w.State.rules.fanoutSchemes[0].name,'bad');
  send('handleRulesFile','old-master');send('handleFanoutRulesFile','later-fanout');release('old-master',{fanoutSchemes:[scheme('master')]});release('later-fanout',{schemes:[scheme('later')]});assert.strictEqual(w.State.rules.fanoutSchemes[0].name,'later');
  send('handleFanoutRulesFile','before-master');send('handleRulesFile','master');release('before-master',{schemes:[scheme('old')]});release('master',{fanoutSchemes:[scheme('master')]});assert.strictEqual(w.State.rules.fanoutSchemes[0].name,'master');
  send('handleRulesFile','edited-master');d.getElementById('cfgDiffTol').value='3';release('edited-master',{fanoutSchemes:[scheme('outdated')]});assert.strictEqual(w.State.rules.fanoutSchemes[0].name,'master');
  send('handleTraceRulesFile','trace');send('handleFanoutRulesFile','independent');release('independent',{schemes:[scheme('separate')]});release('trace',{kind:'pcb-trace-rules',rules:[]});assert.strictEqual(w.State.rules.fanoutSchemes[0].name,'separate');assert.strictEqual(w.State.rules.traceLayers.length,0);
  send('handleConstraintTxtFile','old-constraint');send('handleConstraintJsonFile','new-constraint');release('new-constraint',{sets:[]});release('old-constraint',{});assert.strictEqual(w.State.rules.constraintSets.length,0);
  const dfmBefore=d.getElementById('inpThresholdGnd').value;send('handleDfmRulesFile','old-dfm');d.getElementById('inpThresholdGnd').value='8.25';release('old-dfm',{gndAirgap:7});assert.strictEqual(d.getElementById('inpThresholdGnd').value,'8.25');assert.notStrictEqual(dfmBefore,'8.25');
  send('handleFanoutRulesFile','failed');pending.find(x=>x.file.name==='failed').onerror();assert(alerts.some(x=>x.includes('读取失败')));
  send('handleTraceRulesFile','aborted');pending.find(x=>x.file.name==='aborted').onabort();assert(alerts.filter(x=>x.includes('读取失败')).length>=2);
  w.FileReader=OldReader;w.loadUnifiedSampleData();assert(w.State.allChecks.length);w.State.reviewedSet.add(w.State.allChecks[0].id);
  const file=new w.File([JSON.stringify({schemes:[scheme('after-check')]})],'rules.json',{type:'application/json'});w.importFanoutLibraryJSON({target:{files:[file],value:'file'}});await tick(100);
  assert.strictEqual(w.State.rules.fanoutSchemes[0].name,'after-check');assert.strictEqual(w.State.allChecks.length,0);assert.strictEqual(w.State.reviewedSet.size,0);assert(w.State.results.fanout.unchecked);
  assert.deepStrictEqual(c.errors,[]);console.log('PASS 综合规则异步导入冲突、读取错误和检查快照失效保护');
 }finally{c.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
