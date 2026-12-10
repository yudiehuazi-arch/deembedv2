'use strict';const assert=require('assert');const {openPage,tick}=require('../helpers/open-page');
(async()=>{const c=openPage('unified.html',{syncCheck:true});await tick(100);const {w,d}=c;w.TextDecoder=TextDecoder;
const pending=[],alerts=[];w.alert=x=>alerts.push(String(x));w.runMasterInspection=()=>{};
w.FileReader=class {readAsArrayBuffer(file){this.file=file;pending.push(this)}};
const send=(name,append=false)=>w.readCategoryTxtFiles('trace',[{name,size:3}],append);
const release=async(name,text)=>{const r=pending.find(x=>x.file.name===name);assert(r,`missing ${name}`);r.onload({target:{result:new TextEncoder().encode(text).buffer}});await tick(0)};
try{
 send('old.txt');send('new.txt');await release('new.txt','new');await release('old.txt','old');assert.strictEqual(w.State.dataInputs.trace.text,'new');
 send('slow.txt',true);send('fast.txt',true);await release('fast.txt','fast');assert.strictEqual(w.State.dataInputs.trace.text,'new');await release('slow.txt','slow');assert.strictEqual(w.State.dataInputs.trace.text,'new\nslow\nfast');
 send('cancel.txt',true);w.clearCategoryData('trace');await release('cancel.txt','should not return');assert.strictEqual(w.State.dataInputs.trace.text,'');
 send('late.txt');w.clearUnifiedData();await release('late.txt','should not return');assert.strictEqual(w.State.dataInputs.trace.text,'');
 send('before-sample.txt');w.loadUnifiedSampleData();const sample=w.State.dataInputs.trace.text;await release('before-sample.txt','should not replace sample');assert.strictEqual(w.State.dataInputs.trace.text,sample);
 w.showToast('<img src=x onerror=alert(1)>');assert.strictEqual(d.querySelector('#appToast img'),null);assert(d.getElementById('appToast').textContent.includes('<img'));
 assert.deepStrictEqual(alerts,[]);assert.deepStrictEqual(c.errors,[]);console.log('PASS 导入替换、追加、清空、示例并发顺序与提示安全');
}finally{c.close()}})().catch(e=>{console.error(e);process.exitCode=1});
