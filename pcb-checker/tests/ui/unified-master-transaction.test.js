'use strict';
const assert=require('assert');
const {openPage,tick}=require('../helpers/open-page');
(async()=>{
 const c=openPage('unified.html',{syncCheck:true,unifiedFixtureUnit:'mil'}); await tick(150);
 const {w,d}=c; w.TextDecoder=TextDecoder;let alerts=[];w.alert=x=>alerts.push(String(x));const $=id=>d.getElementById(id);
 const upload=async obj=>{w.handleRulesFile({target:{files:[new w.File([JSON.stringify(obj)],'snapshot.json')],value:''}});await tick(100)};
 try {
  const values={cfgDiffLayerTol:'0.123456789012345',cfgDiffTol:'1.23456789012345',cfgAntiPadTol:'0.7',cfgConstraintPosTol:'0.25',cfgPourSmallArea:'0',cfgPourMinArc:'0',
   cfgLayerCount:'',inpThresholdGnd:'3.4',inpThresholdSignal:'5.1',inpThresholdPadPair:'0',inpGndPadDiam:'8.2',inpSignalPadDiam:'9.1',
   inpGndDrillDiam:'3.2',inpSignalDrillDiam:'3.4',inpUnifiedGndPadW:'10.1',inpUnifiedGndPadH:'11.2',inpUnifiedSigPadW:'12.3',inpUnifiedSigPadH:'13.4',
   inpUnifiedPadCorner:'0.25',inpUnifiedPadRot:'-45',cfgGeomTol:'0.2',cfgCenterDistTol:'0',selDfmMode:'center_to_trace',selDfmNetScope:'all_net',selUnifiedPadShape:'roundrect',cfgRedundantPolicy:'ALLOW_ANY'};
  const checks={cfgCheckLayerDiff:false,cfgCheckTotalDiff:true,cfgCheckAntiPad:false,cfgCheckNfp:true,cfgCheckPadstackLayers:false,cfgAllowSubsetMatch:false};
  for(const [id,value] of Object.entries(values)) $(id).value=value;
  for(const [id,value] of Object.entries(checks)) $(id).checked=value;
  w.eval("UnifiedDfmLayerRules.rows = [{layers:'L2',gnd:0,sig:1.2,pad:2.3}]");
  w.exportMasterRules(); assert.deepStrictEqual(alerts,[]);
  const snapshot=JSON.parse($('txtModalExportContent').value);
  assert.strictEqual(snapshot.internalUnit,'mil');assert.strictEqual(snapshot.hdiRadiusUnit,'mm');assert.strictEqual(snapshot.layerCountAuto,true);
  assert.strictEqual(snapshot.fanout.centerDistTol,0);assert.strictEqual(snapshot.dfm.padPairAirgap,0);
  Object.keys(values).forEach(id=>{if($(id).type==='number')$(id).value='9';});
  Object.keys(checks).forEach(id=>$(id).checked=!checks[id]);
  $('selDfmMode').value='pad_to_trace';$('selDfmNetScope').value='diff_net';$('selUnifiedPadShape').value='circle';$('cfgRedundantPolicy').value='ANY_GND_REDUNDANT';
  w.State.rules.traceLayers=[]; w.eval('UnifiedDfmLayerRules.rows = []');
  await upload(snapshot);assert.deepStrictEqual(alerts,[]);
  for(const [id,value] of Object.entries(values)) assert.strictEqual($(id).value,value,id);
  for(const [id,value] of Object.entries(checks)) assert.strictEqual($(id).checked,value,id);
  assert.strictEqual(w.State.rules.traceLayers.length,snapshot.traceLayers.length);
  assert.deepStrictEqual(JSON.parse(w.eval('JSON.stringify(UnifiedDfmLayerRules.rows)')),[{layers:'L2',gnd:0,sig:1.2,pad:2.3}]);
  $('cfgAntiPadTol').value='0';$('cfgDiffTol').value='0';$('cfgDiffLayerTol').value='0';
  assert.strictEqual(w.unifiedNonnegativeOrDefault('cfgDiffTol',1),0);assert.strictEqual(w.unifiedNonnegativeOrDefault('cfgDiffLayerTol',1),0);
  const oldCopper=w.CopperCheck.runCopperCheck;let copperOpts;
  w.CopperCheck.runCopperCheck=(items,sets,opts)=>{copperOpts=opts;throw new Error('inspection probe')};
  assert.throws(()=>w.runCopperEngine({tConstraint:'Item 1 < Via >',parsedConstraint:{vias:[]}}),/inspection probe/);
  assert.strictEqual(copperOpts.valTol,0);w.CopperCheck.runCopperCheck=oldCopper;
  const oldParse=w.DfmCheck.parseDfmItems,oldDfm=w.DfmCheck.runDfmCheck;let dfmOpts;
  w.DfmCheck.parseDfmItems=()=>({vias:[],traces:[]});w.DfmCheck.runDfmCheck=(vias,traces,opts)=>{dfmOpts=opts;return {}};
  $('inpThresholdGnd').value='0';$('inpThresholdSignal').value='0';w.runDfmEngine({tDfmFanout:'x'});
  assert.strictEqual(dfmOpts.minClearanceGnd,0);assert.strictEqual(dfmOpts.minClearanceSignal,0);
  w.DfmCheck.parseDfmItems=oldParse;w.DfmCheck.runDfmCheck=oldDfm;
  w.State.rules.traceLayers[0].minArc=0;w.renderRulesUI();
  assert.strictEqual($('tblTraceLayerRulesBody').querySelectorAll('tr')[0].querySelectorAll('input')[4].value,'0');
  w.exportTraceRulesPrompt();const traceExport=JSON.parse($('txtModalExportContent').value);
  assert.strictEqual(traceExport.rules[0].minArc,0);assert.strictEqual(traceExport.diffTotalTol,0);assert.strictEqual(traceExport.diffLayerTol,0);
  const before=JSON.stringify(w.State.rules), beforeTol=$('cfgDiffTol').value, beforeRows=w.eval('JSON.stringify(UnifiedDfmLayerRules.rows)'), beforeSaved=w.localStorage.getItem('pcb.unified.dfm.layerRules.v1');
  const invalids=[
   {...snapshot, diffTotalTol:999, specialShapeTemplates:[{name:'invalid',differentialCenterDistance:4,hdiSearchRadiusMm:null}]},
   {...snapshot, dfm:{...snapshot.dfm, layerRules:[{layers:'L2',gnd:-1}]}},
   {...snapshot, fanout:{...snapshot.fanout,centerDistTol:-1}},
   {...snapshot, checkLayerDiff:'false'},
   {...snapshot, constraintSets:[{title:'bad',constraints:{}}]},
   {...snapshot, internalUnit:'mm'}
  ];
  for(const invalid of invalids){alerts=[];await upload(invalid);assert(alerts.some(x=>x.includes('原配置保持不变')),JSON.stringify(alerts));
   assert.strictEqual(JSON.stringify(w.State.rules),before);assert.strictEqual($('cfgDiffTol').value,beforeTol);assert.strictEqual(w.eval('JSON.stringify(UnifiedDfmLayerRules.rows)'),beforeRows);assert.strictEqual(w.localStorage.getItem('pcb.unified.dfm.layerRules.v1'),beforeSaved);
  }
  alerts=[];const originalRender=w.renderRulesUI;let first=true;
  w.renderRulesUI=()=>{if(first){first=false;throw new Error('模拟渲染错误')}return originalRender()};
  await upload({...snapshot,diffTotalTol:12});w.renderRulesUI=originalRender;
  assert(alerts.some(x=>x.includes('原配置保持不变')));assert.strictEqual(JSON.stringify(w.State.rules),before);
  assert.strictEqual($('cfgDiffTol').value,beforeTol);assert.strictEqual(w.localStorage.getItem('pcb.unified.dfm.layerRules.v1'),beforeSaved);
  alerts=[];await upload({traceLayers:[],constraintSets:[],fanoutSchemes:[],pourRule1:[],specialShapeTemplates:[],pourRule3:[],layerCount:20,checkLayerDiff:false});
  assert.deepStrictEqual(alerts,[]);for(const key of ['traceLayers','constraintSets','fanoutSchemes','pourRule1','specialShapeTemplates','pourRule3'])assert.strictEqual(w.State.rules[key].length,0,key);
  assert.strictEqual($('cfgLayerCount').value,'20');assert.strictEqual($('cfgCheckLayerDiff').checked,false);
  w.runFanoutEngine({tDfmFanout:'some data',parsedDfmFanout:{vias:[{}]}});
  assert.strictEqual(w.State.results.fanout.unchecked,true);assert.match(w.State.results.fanout.uncheckedReason,/方案库为空/);
  assert.deepStrictEqual(c.errors,[]);console.log('PASS 全套规则完整往返、旧版与空数组、异常回滚与零值');
 } finally {c.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
