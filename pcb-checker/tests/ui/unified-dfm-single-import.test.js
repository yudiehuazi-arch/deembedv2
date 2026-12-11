'use strict';
const assert=require('assert');const {openPage,tick}=require('../helpers/open-page');
(async()=>{const source=openPage('dfm.html',{syncCheck:true}),dest=openPage('unified.html',{syncCheck:true});await tick(120);try{
 const {w:sw,d:sd}=source,{w,d}=dest, safe=w.eval('UnifiedDfmSafety'),master=w.eval('UnifiedMasterRules');
 const scale={mil:1,um:25.4,mm:0.0254};
 for(const unit of ['mil','um','mm']){
  const v=scale[unit];sd.getElementById('dfmDataUnit').value=unit;
  for(const id of ['inpGndPadDiam','inpSignalPadDiam','inpGndFirstDrill','inpSignalFirstDrill','inpGndPadW','inpGndPadH','inpSigPadW','inpSigPadH']) sd.getElementById(id).value=10*v;
  for(const id of ['inpThresholdGnd','inpThresholdSignal','inpThresholdPadPair','inpThresholdViaCenterSameNet','inpThresholdViaCenterDiffNet','inpPadCorner']) sd.getElementById(id).value=2*v;
  sd.getElementById('inpPadRot').value='-45';sd.getElementById('selNetFilter').value='all_nets';
  sw.LayerRules.render([{layers:'L2',gnd:3*v,sig:0,pad:4*v}]);sw.DfmApp.PadstackRules.load({TEST:{padDiameter:12*v,firstDrill:5*v}});
  const snap=JSON.parse(JSON.stringify(sw.DfmRuleConfig.snapshot())),dfm=safe.prepareImport(snap);
  assert.strictEqual(dfm.minCenterDistanceSameNet,2);assert(Math.abs(dfm.gndPadDiam-10)<1e-10);assert(Math.abs(dfm.padstackRules.TEST.padDiameter-12)<1e-10);assert(Math.abs(dfm.padstackRules.TEST.firstDrill-5)<1e-10);assert(Math.abs(dfm.layerRules[0].gnd-3)<1e-10);assert.strictEqual(dfm.layerRules[0].sig,0);assert.strictEqual(dfm.padRotation,-45);
  master.apply(snap);assert(Math.abs(Number(d.getElementById('inpUnifiedSameNetCenter').value)-2)<1e-10);assert.strictEqual(d.getElementById('selDfmNetScope').value,'all_net');assert(Math.abs(w.eval('UnifiedDfmPadstack.capture().TEST.padDiameter')-12)<1e-10);
  const original=d.getElementById('inpThresholdGnd').value;const invalid=JSON.parse(JSON.stringify(snap));invalid.fields.inpSignalPadDiam='';assert.throws(()=>master.apply(invalid));assert.strictEqual(d.getElementById('inpThresholdGnd').value,original);
  invalid.fields=snap.fields;invalid.fields.dfmDataUnit='';assert.throws(()=>safe.prepareImport(invalid),/单位/);
 }
 assert.deepStrictEqual(source.errors,[]);assert.deepStrictEqual(dest.errors,[]);console.log('PASS 单项 DFM 快照 mil、µm、mm 换算及整套事务导入');
}finally{source.close();dest.close()}})().catch(e=>{console.error(e);process.exitCode=1});
