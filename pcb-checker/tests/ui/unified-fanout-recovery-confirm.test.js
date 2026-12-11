'use strict';const assert=require('assert');const {openPage,tick}=require('../helpers/open-page');
(async()=>{const c=openPage('unified.html',{syncCheck:true});await tick(100);try{
 const {w}=c;w.loadUnifiedSampleData();const prior=JSON.stringify(w.State.rules.fanoutSchemes),old=w.parseAndRepairFanoutJson;
 const scheme={id:'s',unit:'mil',vias:[{x:0,y:0,padstack:'SIG',net:'SIG'}]};
 w.parseAndRepairFanoutJson=()=>({success:true,recovered:true,schemes:[scheme],meta:{}});let asked=0;w.confirm=()=>{asked++;return false};
 const file={target:{files:[new w.File(['broken'],'data.json')],value:'x'}};w.handleFanoutRulesFile(file);await tick(80);assert.strictEqual(JSON.stringify(w.State.rules.fanoutSchemes),prior);
 w.importFanoutLibraryJSON({target:{files:[new w.File(['broken'],'data.json')],value:'x'}});await tick(80);assert.strictEqual(JSON.stringify(w.State.rules.fanoutSchemes),prior);assert.strictEqual(asked,2);
 w.confirm=()=>{asked++;return true};w.importFanoutLibraryJSON({target:{files:[new w.File(['broken'],'data.json')],value:'x'}});await tick(80);assert.strictEqual(w.State.rules.fanoutSchemes.length,1);assert.strictEqual(asked,3);w.parseAndRepairFanoutJson=old;
 assert.deepStrictEqual(c.errors,[]);console.log('PASS 恢复截断扇出方案须明确确认，否则原方案保持');
}finally{c.close()}})().catch(e=>{console.error(e);process.exitCode=1});
