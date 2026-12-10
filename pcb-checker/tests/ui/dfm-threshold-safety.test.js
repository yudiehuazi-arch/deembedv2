'use strict';const assert=require('assert'),fs=require('fs');const {openPage,tick,CHECKER_DIR}=require('../helpers/open-page');
(async()=>{const c=openPage('dfm.html',{syncCheck:true});await tick(100);const {w,d}=c;try{let alerts=[],observed=[];w.alert=x=>alerts.push(x);d.getElementById('dfmDataUnit').value='mil';d.getElementById('dfmDataUnit').dispatchEvent(new w.Event('change'));
 w.DfmApp.loadTextData(fs.readFileSync(CHECKER_DIR+'/sample/via_trace_airgap_sample.txt','utf8'),'sample');const original=w.DfmCheck.runDfmCheck;w.DfmCheck.runDfmCheck=(v,t,o)=>{observed.push(o);return original(v,t,o)};
 const el=d.getElementById('inpThresholdGnd');el.value='0';w.DfmApp.runCheck(true);assert.strictEqual(observed.at(-1).minClearanceGnd,0);
 for(const bad of ['', '-1','1e309']){el.value=bad;alerts=[];const before=observed.length;w.DfmApp.runCheck(true);assert.strictEqual(observed.length,before);assert(alerts.some(x=>x.includes('有限非负数')));assert.strictEqual(w.DfmApp.State.checkResult,null)}
 assert.deepStrictEqual(c.errors,[]);console.log('PASS DFM 阈值零值、非法值和旧结果清理');
}finally{c.close()}})().catch(e=>{console.error(e);process.exitCode=1});
