'use strict';
const assert = require('assert');
const {openPage} = require('../helpers/open-page');
const {w,d} = openPage('pour.html',{syncCheck:true});
const $ = id => d.getElementById(id);
for (const id of ['modalR2InpDiffDist','modalR2InpHdiRadius']) {
  const tip = $(id).previousElementSibling.getAttribute('data-tip');
  assert.match(tip,/HDI 或 SLP/);
}
assert.ok($('tabGuide').textContent.includes('Padstack 名须包含 HDI 或 SLP'));
w.State.viaCoverageRules=[]; w.State.traceMarginRules=[];
w.State.specialShapeTemplates=[{id:'test',name:'SLP模板',padstack:'TARGET',layer:'L2',expectedArea:100,areaTolerance:1,differentialCenterDistance:10,hdiSearchRadiusMm:0.1}];
$('txtDataInput').value=`Item 1 < Shape >
Set: Shape
Subset: L2
Net: N_P
Area: 100
Exterior Boundary:
 Seg: xy [-5, -5] xy [5, -5]
 Seg: xy [5, -5] xy [5, 5]
 Seg: xy [5, 5] xy [-5, 5]
 Seg: xy [-5, 5] xy [-5, -5]
Item 2 < Via >
Origin-xy: [0, 0]
Padstack Name: TARGET
Net: N_P
Item 3 < Via >
Origin-xy: [10, 0]
Padstack Name: slp_signal
Net: N_P
Item 4 < Via >
Origin-xy: [20, 0]
Padstack Name: HDI_signal
Net: N_N`;
w.executeCopperChecks();
let r=w.State.rawResults.find(item=>item.checkCategory==='special_shape');
assert.ok(r.associationFailed && r.associationSummary.includes('SLP 孔 #3'), JSON.stringify(r));
w.State.specialShapeTemplates[0].hdiSearchRadiusMm=0.3;
w.executeCopperChecks(); r=w.State.rawResults.find(item=>item.checkCategory==='special_shape');
assert.ok(r.pass && r.actualHdiViaId===3 && r.pairedHdiViaId===4,JSON.stringify(r));
assert.match(r.message,/SLP 孔 #3.*差分 HDI 孔 #4/);
const issue=w.formatPourSpecialShapeIssue({...r,pass:false,hdiNetMismatch:true,hdiConnectionLayer:'L2',hdiConnectionShapeIds:[1],hdiConnectionShapeNets:['N_P'],actualHdiViaNet:'M_P'});
assert.match(issue,/SLP #3 为 M_P/);
console.log('  PASS 页面提示、检查说明、混合孔实际运行及 SLP 异常说明');
