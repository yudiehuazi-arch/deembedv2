'use strict';
const assert=require('assert'),fs=require('fs'),path=require('path'),{openPage,tick,CHECKER_DIR}=require('../helpers/open-page');
(async()=>{const s=openPage('dfm.html',{syncCheck:true}),u=openPage('unified.html',{syncCheck:true,unifiedFixtureUnit:'mil'});await tick(100);
try{const {w:sw,d:sd}=s,{w,d}=u,raw=fs.readFileSync(path.join(CHECKER_DIR,'sample/via_trace_airgap_sample.txt'),'utf8');
 sd.getElementById('dfmDataUnit').value='mil';sd.getElementById('dfmDataUnit').dispatchEvent(new sw.Event('change'));sw.loadTextData(raw,'sample');
 sw.applyPresetScheme('std_6mil');w.applyDfmPreset('std_6mil');
 for(const layer of ['','19IS08','02G01P']) {
  sd.getElementById('selLayerFilter').value=layer;sw.runCheck(true);
  d.getElementById('inpDfmTraceLayer').value=layer;const rows=w.runDfmEngine({tDfmFanout:raw}),r=sw.DfmApp.State.checkResult;
  const ids=r.defectPairs.map(x=>`dfm_pair_${x.via.id}_${x.trace.id}`).concat(r.padPairDefects.map(x=>`dfm_pad_pair_${x.gndVia.id}_${x.sigVia.id}`),r.viaCenterDefects.map(x=>`dfm_center_${x.type}_${x.viaA.id}_${x.viaB.id}`));
  assert.deepStrictEqual(Array.from(rows,x=>x.id).sort(),Array.from(ids).sort(),layer);
  assert(rows.filter(x=>x.id.startsWith('dfm_pair_')).every(x=>!layer||x.layer===layer));
 }
 d.getElementById('inpThresholdPadPair').value='100';d.getElementById('inpDfmTraceLayer').value='NOT_A_LAYER';const bad=w.runDfmEngine({tDfmFanout:raw});assert(w.State.results.dfm.uncheckedCount);assert.match(w.State.results.dfm.uncheckedReason,/线到孔未检查/);assert(!bad.some(x=>x.id.startsWith('dfm_pair_')));
 assert(bad.length>0,'孔到孔缺陷应保留');assert(!w.State.results.dfm.unchecked);{w.State.allChecks=bad;w.renderDashboard();assert.match(d.getElementById('dashDfmDetail').textContent,/线到孔未检查/);w.exportUnifiedCSV();assert.match(d.getElementById('txtModalExportContent').value,/指定走线层没有可检查的走线，线到孔未检查/);w.exportUnifiedExcel();assert.match(d.getElementById('txtModalExportContent').value,/指定走线层没有可检查的走线，线到孔未检查/);}
 d.getElementById('inpDfmTraceLayer').value='19IS08';const snap=w.eval('UnifiedDfmSafety').capture();assert.strictEqual(snap.layerFilter,'19IS08');w.eval('UnifiedMasterRules').apply({dfm:snap});assert.strictEqual(d.getElementById('inpDfmTraceLayer').value,'19IS08');
 const full=w.eval('UnifiedMasterRules').capture();d.getElementById('inpDfmTraceLayer').value='02G01P';w.eval('UnifiedMasterRules').apply(full);assert.strictEqual(d.getElementById('inpDfmTraceLayer').value,'19IS08');
 assert.deepStrictEqual(s.errors,[]);assert.deepStrictEqual(u.errors,[]);console.log('PASS DFM 逐层筛选与单项对拍，未匹配层保护及快照');
}finally{s.close();u.close()}})().catch(e=>{console.error(e);process.exitCode=1});
