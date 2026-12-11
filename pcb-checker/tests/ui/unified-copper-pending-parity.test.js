'use strict';
const assert=require('assert');const {openPage,tick}=require('../helpers/open-page');
(async()=>{const ctx=openPage('unified.html',{syncCheck:true,unifiedFixtureUnit:'mil'});await tick(100);try {
 const {w}=ctx;const oldParse=w.CopperCheck.parseBoardItems,oldRun=w.CopperCheck.runCopperCheck;
 try {
  w.CopperCheck.parseBoardItems=()=>[];
  w.CopperCheck.runCopperCheck=()=>({groups:[{via:{id:1,net:'SIG'},rows:[
   {checkType:'反焊盘尺寸',layer:1,status:'符合',enabled:true},
   {checkType:'反焊盘尺寸',layer:2,status:'无约束',enabled:true},
   {checkType:'反焊盘尺寸',layer:3,status:'未选规则',enabled:true},
   {checkType:'反焊盘尺寸',layer:4,status:'层未识别',enabled:true},
   {checkType:'焊盘尺寸',layer:1,status:'未检查',enabled:false}
  ]}]});
  const checks=w.runCopperEngine({tConstraint:'data'});
  assert.strictEqual(checks.length,1);assert(checks[0].pass);
  assert.strictEqual(w.State.results.copper.uncheckedCount,3);assert.strictEqual(w.State.results.copper.pass,null);
  assert(w.unifiedCopperPending().includes('3 项约束或层信息不完整'));
 }finally{w.CopperCheck.parseBoardItems=oldParse;w.CopperCheck.runCopperCheck=oldRun}
 assert.deepStrictEqual(ctx.errors,[]);console.log('PASS 约束未选规则、无约束、层未识别为未检查而非不符合');
}finally{ctx.close()}})().catch(e=>{console.error(e);process.exitCode=1});
