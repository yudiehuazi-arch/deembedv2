'use strict';const assert=require('assert');const {openPage,tick}=require('../helpers/open-page');
(async()=>{const c=openPage('unified.html',{syncCheck:true});await tick(100);try {
 const {w,d}=c,alerts=[];w.alert=x=>alerts.push(String(x));const input=obj=>({target:{files:[new w.File([JSON.stringify(obj)],'rule.json')],value:'x'}});
 for(const [name,call,payload,check] of [
  ['走线',w.handleTraceRulesFile,{rules:[{layer:'Top',combos:'5'}]},()=>w.State.rules.traceLayers[0].layer==='Top'],
  ['约束',w.handleConstraintJsonFile,{sets:[]},()=>w.State.rules.constraintSets.length===0],
  ['扇出',w.handleFanoutRulesFile,{schemes:[],centerDistTolMil:0},()=>w.State.rules.fanoutSchemes.length===0]
 ]) {
  w.loadUnifiedSampleData();assert(w.State.allChecks.length);w.State.reviewedSet.add(w.State.allChecks[0].id);alerts.length=0;
  const old=w.runMasterInspection;w.runMasterInspection=()=>{throw new Error('模拟重检故障')};
  call(input(payload));await tick(80);w.runMasterInspection=old;
  assert(check(),name+' 配置已应用');assert.strictEqual(w.State.allChecks.length,0,name+' 旧结果清空');assert.strictEqual(w.State.reviewedSet.size,0,name+' 旧复核清空');
  assert(alerts.some(x=>x.includes('已导入')&&x.includes('重新检查失败')),name+' 提示实际状态');
 }
 assert.deepStrictEqual(c.errors,[]);console.log('PASS 单项规则导入后重检故障时提示已导入且旧结果与复核失效');
}finally{c.close()}})().catch(e=>{console.error(e);process.exitCode=1});
