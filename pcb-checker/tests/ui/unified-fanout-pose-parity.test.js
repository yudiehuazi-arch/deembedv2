'use strict';
const assert=require('assert'),fs=require('fs'),path=require('path');
const {openPage,tick}=require('../helpers/open-page');
(async()=>{const u=openPage('unified.html',{syncCheck:true}),s=openPage('fanout.html',{syncCheck:true});await tick(100);try{
 const {w,d}=u, sw=s.w, sd=s.d;
 const text=fs.readFileSync(path.join(__dirname,'../../sample/via_trace_airgap_sample.txt'),'utf8');
 const schemes=sw.State.library.toJSON();w.State.rules.fanoutSchemes=JSON.parse(JSON.stringify(schemes));w.State.fanoutExplicitlyCleared=false;
 d.getElementById('dataUnit_dfmFanout').value='mil';d.getElementById('cfgCenterDistTol').value='2';sd.getElementById('inpDistTol').value='2';
 for(const [rotation,mirror,arbitrary] of [[true,true,false],[false,false,false],[true,false,true],[true,true,true],[true,false,false],[false,true,false],[false,true,true],[false,false,true]]) {
  d.getElementById('cfgFanoutRotation').checked=rotation;d.getElementById('cfgFanoutMirror').checked=mirror;d.getElementById('cfgFanoutArbitrary').checked=arbitrary;
  sd.getElementById('chkAllowRotation').checked=rotation;sd.getElementById('chkAllowMirror').checked=mirror;sd.getElementById('chkAllowArbitraryRotation').checked=arbitrary;
  sd.getElementById('txtViaInput').value=text;sw.executeFanoutCheck();
  const result=w.runFanoutEngine({tDfmFanout:text});
  assert.strictEqual(result.length,sw.State.clusters.length);
  result.forEach((row,i)=>assert.strictEqual(row.pass,sw.State.clusters[i].matchResult.pass,`组 ${i}，选项 ${rotation}/${mirror}/${arbitrary}`));
 }
 const master=w.eval('UnifiedMasterRules');const saved=master.capture();assert.strictEqual(saved.fanout.allowRotation,false);assert.strictEqual(saved.fanout.allowMirror,false);assert.strictEqual(saved.fanout.allowArbitraryRotation,true);
 d.getElementById('cfgFanoutRotation').checked=true;d.getElementById('cfgFanoutMirror').checked=true;d.getElementById('cfgFanoutArbitrary').checked=false;
 master.apply(saved);assert(!d.getElementById('cfgFanoutRotation').checked);assert(!d.getElementById('cfgFanoutMirror').checked);assert(d.getElementById('cfgFanoutArbitrary').checked);
 assert.throws(()=>master.prepare({...saved,fanout:{...saved.fanout,allowMirror:'false'}}),/布尔值/);
 w.exportFanoutRulesPrompt();const exported=JSON.parse(d.getElementById('txtModalExportContent').value);assert.strictEqual(exported.allowArbitraryRotation,true);
 d.getElementById('cfgFanoutArbitrary').checked=false;d.getElementById('cfgCenterDistTol').value='9';
 const file=data=>({target:{files:[new w.File([JSON.stringify(data)],'fanout.json')],value:'x'}});
 w.handleFanoutRulesFile(file(exported));await tick(100);assert(d.getElementById('cfgFanoutArbitrary').checked);assert.strictEqual(d.getElementById('cfgCenterDistTol').value,'2');
 const before=JSON.stringify(w.State.rules.fanoutSchemes),alerts=[];w.alert=x=>alerts.push(x);
 w.handleFanoutRulesFile(file({...exported,allowMirror:'false',centerDistTolMil:4,schemes:[]}));await tick(100);
 assert.strictEqual(JSON.stringify(w.State.rules.fanoutSchemes),before);assert.strictEqual(d.getElementById('cfgCenterDistTol').value,'2');assert(alerts.length);

 assert.deepStrictEqual(u.errors,[]);assert.deepStrictEqual(s.errors,[]);console.log('PASS 综合与单项扇出旋转、镜像、任意角度逐群对拍及快照往返');
}finally{u.close();s.close()}})().catch(e=>{console.error(e);process.exitCode=1});
