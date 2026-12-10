'use strict';
const assert = require('assert');
const { openPage } = require('../helpers/open-page');
const { w } = openPage('pour.html', { syncCheck: true });
{
  const target = {id:45799, x:0, y:0, padstack:'PTH', net:'54_P'};
  const candidates = [target, {id:45794,x:1,y:0,padstack:'SLP',net:'54_P'}, {id:46027,x:1,y:400/25.4,padstack:'SLP',net:'54_N'}];
  const shapes = [{id:10,layer:'L6',set:'Shape',net:'54_P',area:100,centroid:{x:0,y:0}},
    {id:11,layer:'L5',set:'Route Keepout',net:'54_P',area:100,centroid:{x:0,y:0}}];
  const rules = [300,400,500,600].map(pitch => ({id:String(pitch),name:`${pitch} µm BGA`,padstack:'PTH',set:'Shape',layer:'L5,L6',
    expectedArea:100,areaTolerance:1,hdiSearchRadiusMm:0.076,differentialCenterDistance:pitch/25.4}));
  const results = w.PourChecker.checkSpecialShapedCopper(candidates, shapes, rules);
  const grouped = w.PourChecker.groupResultsByTargetObject(results)[0];
  assert.strictEqual(grouped.failCount, 1);
  assert.ok(grouped.subRecords.find(r=>r.layer==='L6').pass);
  const message = w.formatPourResultProblem(grouped);
  assert.match(message,/L5.*400 µm BGA.*缺失异型铜皮/);
  assert.doesNotMatch(message,/300 µm BGA|500 µm BGA|600 µm BGA|模板关联条件未命中/);
  const l5 = grouped.subRecords.find(r=>r.layer==='L5');
  assert.match(w.formatPourSpecialShapeIssue(l5),/400 µm BGA/);
  assert.doesNotMatch(l5.message,/未匹配到适用|300 µm BGA|500 µm BGA|600 µm BGA/);
  assert.strictEqual(l5.templateId, '400', '只检查选定方案规则');
  const missing = w.PourChecker.checkSpecialShapedCopper([target], shapes, rules)[0];
  const unmatchedMessage = w.formatPourSpecialShapeIssues([missing]);
  assert.match(unmatchedMessage,/模板关联条件未命中/);
  assert.ok((unmatchedMessage.match(/模板关联条件未命中/g) || []).length === 1, unmatchedMessage);
  const doc = w.document;
  w.State.rawResults=results; w.State.groupedResults=[grouped]; w.State.viewMode='grouped';
  w.setCategoryFilter('special_shape'); w.setResultStatusFilter('all');
  assert.strictEqual(doc.getElementById('lblResultTargetHeader').textContent,'Padstack / 网络 / 目标对象');
  const text = doc.querySelector('#tblResultsBody tr[data-result-key]').textContent;
  assert.ok(text.includes('PTH / 54_P / 孔 #45799') && !text.includes('15.748'));
  assert.ok(text.includes('400 µm BGA') && !text.includes('300 µm BGA'));
  let csv=''; w.showExportBox=(_name,content)=>{csv=content};
  for (const view of ['grouped','flat']) {
    w.State.viewMode=view; w.applyFilters(); w.exportResultsCSV();
    assert.ok(csv.includes('Padstack/网络/目标对象') && !csv.includes('Padstack/网络/差分孔中心距/目标对象'));
    assert.ok(csv.includes('PTH / 54_P / 孔 #45799') && !csv.includes('300 µm BGA'));
  }
  console.log('PASS 仅呈现选定方案问题；无适用规则时保留汇总提示，目标列及 CSV 不含孔距');
}

{
  const d=w.document, $=id=>d.getElementById(id); let alertText=''; w.alert=msg=>{alertText=String(msg)};
  const before=w.State.specialShapeTemplates.length;
  w.openAddRule2Modal(); $('modalR2InpName').value='旧模式'; $('modalR2InpPadstack').value='TARGET';
  $('modalR2InpDiffDist').value='10'; $('modalR2InpHdiRadius').value=''; w.saveRule2FromModal();
  assert.match(alertText,/中心距.*搜索距离/); assert.strictEqual(w.State.specialShapeTemplates.length,before);
  const legacy={id:'legacy',name:'旧规则',padstack:'P',layer:'L2',differentialCenterDistance:10,hdiSearchRadiusMm:null};
  w.applyRuleSnapshot({specialShapeTemplates:[legacy]},false);
  assert.strictEqual(w.State.specialShapeTemplates[0].differentialCenterDistance,10, '旧配置不能被静默改写');
  assert.throws(()=>w.PourChecker.checkSpecialShapedCopper([],[],w.State.specialShapeTemplates),/旧规则.*搜索距离/);
  console.log('PASS 旧的仅中心距配置明确提示且不静默改写');
}
{
  let alertText=''; w.alert=msg=>{alertText=String(msg)};
  const legacy={id:'old',name:'历史中心距',padstack:'P',layer:'L2',differentialCenterDistance:10};
  const originalReader=w.FileReader;
  w.FileReader=function(){this.readAsText=()=>this.onload({target:{result:JSON.stringify({specialShapeTemplates:[legacy]})}})};
  w.importRulesFromLocalFile({target:{files:[{name:'old.json'}],value:'old'}});
  assert.match(alertText,/历史中心距.*搜索距离/);
  assert.strictEqual(w.State.specialShapeTemplates[0].differentialCenterDistance,10);
  assert.match(w.document.getElementById('tblRule2Body').textContent,/需补充搜索距离/);
  assert.match(w.document.getElementById('lblRuleFileStatus').textContent,/历史中心距.*搜索距离/);
  w.FileReader=originalReader;
  w.document.getElementById('txtDataInput').value='Item 1 < Via >\nOrigin-xy: [0, 0]\nPadstack Name: P\nNet: P';
  w.State.hasImportedText=false; alertText=''; w.executeCopperChecks();
  assert.match(alertText,/铜皮检查未完成.*历史中心距.*搜索距离/);
  assert.ok(!w.document.getElementById('btnRunCheck').disabled);
  console.log('PASS 导入旧规则明确提示、保留原值且阻止检查');
}
