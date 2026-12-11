'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const {openPage, tick, CHECKER_DIR} = require('../helpers/open-page');
(async () => {
 const a = openPage('fanout.html', {syncCheck:true}), b = openPage('unified.html',{syncCheck:true,unifiedFixtureUnit:'mil'});
 await tick(150); const w=a.w, d=a.d, u=b.w, e=b.d; let alerts=[];
 w.alert=u.alert=msg=>alerts.push(String(msg)); u.TextDecoder=TextDecoder;
 try {
  const sample=fs.readFileSync(path.join(CHECKER_DIR,'sample/via_trace_airgap_sample.txt'),'utf8');
  d.getElementById('txtViaInput').value=sample;
  let observed=[]; const original=w.FanoutChecker.runFanoutInspection;
  w.FanoutChecker.runFanoutInspection=function(data,lib,options){observed.push(options.distanceTolerance);return original(data,lib,options)};
  const input=d.getElementById('inpDistTol'); input.value='0'; w.executeFanoutCheck();
  assert.strictEqual(observed.at(-1),0); assert.strictEqual(w.State.inspectionDistToleranceMil,0);
  w.State.reviewedClusters.add('old'); input.value='0.123456789012345'; w.syncDistTolerance();
  assert.strictEqual(d.getElementById('fanoutToleranceStaleNotice').hidden,false);
  const units=d.getElementById('selFanoutDataUnit'); units.value='mm';w.onFanoutDataUnitChange();
  assert(Math.abs(Number(input.value)/0.0254 - 0.123456789012345)<1e-14);
  w.executeFanoutCheck(); assert(Math.abs(observed.at(-1)-0.123456789012345)<1e-14);
  assert.strictEqual(w.State.reviewedClusters.size,0);assert.strictEqual(d.getElementById('fanoutToleranceStaleNotice').hidden,true);
  for (const bad of ['', '-1', '1e309']) {
   input.value=bad;w.syncDistTolerance();const before=observed.length;alerts=[];w.executeFanoutCheck();
   assert.strictEqual(observed.length,before);assert(alerts.some(x=>x.includes('有限非负数')));assert.strictEqual(d.getElementById('fanoutToleranceStaleNotice').hidden,false);
   units.value='mil';w.onFanoutDataUnitChange();assert.strictEqual(w.State.dataUnit,'mm');assert.strictEqual(units.value,'mm');
  }
  input.value='0';w.syncDistTolerance();
  const precision=0.123456789012345;
  w.State.library.loadFromJSON([{name:'precision',unit:'mil',vias:[{x:precision,y:-precision,drill:precision,net:'SIG'}]}]);
  assert.strictEqual(w.State.library.toJSON()[0].vias[0].x,precision);
  let exported='';w.showExportBox=(_name,content)=>{exported=content};w.exportLibraryJSON();
  const fromExport=JSON.parse(exported)[0];assert.strictEqual(fromExport.unit,'mm');
  const reloaded=new w.FanoutChecker.FanoutLibrary();reloaded.loadFromJSON([fromExport]);
  assert(Math.abs(reloaded.schemes[0].vias[0].x-precision)<1e-15);
  let got=[];const orig=u.FanoutChecker.runFanoutInspection;
  u.FanoutChecker.runFanoutInspection=function(data,lib,options){got.push(options.distanceTolerance);return {clusters:[]}};
  const ctx={tDfmFanout:sample,parsedDfmFanout:{vias:[{}]}};
  const center=e.getElementById('cfgCenterDistTol');center.value='0';u.State.reviewedSet.add('fanout_unit_1');u.runFanoutEngine(ctx);
  assert.strictEqual(got.at(-1),0);assert(!u.State.reviewedSet.has('fanout_unit_1'));
  u.exportMasterRules();const snapshot=JSON.parse(e.getElementById('txtModalExportContent').value);assert.strictEqual(snapshot.fanout.centerDistTol,0);
  const upload=async (handler,obj)=>{
   const OriginalReader=u.FileReader; let timer;
   try {
    await new Promise((resolve,reject)=>{
     timer=setTimeout(()=>reject(new Error('规则文件读取超时')),5000);
     u.FileReader=class extends OriginalReader { constructor(){super();this.addEventListener('loadend',resolve,{once:true});} };
     u[handler]({target:{files:[new u.File([JSON.stringify(obj)],'rules.json')],value:''}});
    });
   } finally { clearTimeout(timer);u.FileReader=OriginalReader; }
  };
  center.value='1';await upload('handleRulesFile',snapshot);assert.strictEqual(center.value,'0');
  await upload('handleFanoutRulesFile',{schemes:[{name:'A',vias:[]}],centerDistTolMil:0});assert.strictEqual(center.value,'0');
  for(const bad of ['', '-1','1e309']) {
   center.value=bad;const count=got.length;u.runFanoutEngine(ctx);assert.strictEqual(got.length,count);assert.strictEqual(u.State.results.fanout.unchecked,true);
   u.renderDashboard();assert.strictEqual(e.getElementById('dashFanoutBadge').textContent,'未检查');
   u.exportUnifiedCSV();assert(e.getElementById('txtModalExportContent').value.includes('扇出检查'));
   alerts=[];u.exportMasterRules();assert(alerts.some(x=>x.includes('有限非负数')));
  }
  center.value='1';const before=JSON.stringify(u.State.rules.fanoutSchemes);alerts=[];
  await upload('handleFanoutRulesFile',{schemes:[{name:'bad',vias:[]}],centerDistTolMil:-1});assert.strictEqual(JSON.stringify(u.State.rules.fanoutSchemes),before);assert(alerts.some(x=>x.includes('有限非负数')));
  u.FanoutChecker.runFanoutInspection=orig;
  assert.deepStrictEqual(a.errors,[]);assert.deepStrictEqual(b.errors,[]);
  console.log('PASS 扇出零/非法容差、重跑复核、单位精度、综合未检查和快照');
 } finally {a.close();b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
