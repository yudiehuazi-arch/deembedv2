'use strict';
const assert=require('assert');
const {openPage,tick}=require('../helpers/open-page');
(async()=>{const c=openPage('unified.html',{syncCheck:true});await tick(150);const {w,d}=c;w.TextDecoder=TextDecoder;let alerts=[];w.alert=x=>alerts.push(String(x));
const $=id=>d.getElementById(id), upload=async obj=>{w.handlePourRulesFile({target:{files:[new w.File([JSON.stringify(obj)],'r.json')],value:''}});await tick(100)};
try {
 const base={viaCoverageRules:[{padstack:'TEST',layers:['L2'],coverageRadius:0}],specialShapeTemplates:[{name:'test',differentialCenterDistance:12,hdiSearchRadiusMm:8,expectedArea:10,areaTolerance:0}],
 traceMarginRules:[{traceLayer:'Top',upperRefLayer:'',lowerRefLayer:'L2',minMargin:0}],smallCopperAreaThreshold:0,minArcRadius:0};
 let prior=JSON.stringify(w.State.rules);await upload(base);assert(alerts.some(x=>x.includes('请先选择')));assert.strictEqual(JSON.stringify(w.State.rules),prior);
 alerts=[];$('cfgPourLegacyRadiusUnit').value='mil';await upload(base);assert.deepStrictEqual(alerts,[]);
 assert.strictEqual(w.State.rules.specialShapeTemplates[0].hdiSearchRadiusMm,0.2032);assert.strictEqual(w.State.rules.pourRule1[0].radius,0);
 assert.strictEqual(w.State.rules.pourRule3[0].upperRef,'');assert.strictEqual(w.State.rules.pourRule3[0].margin,0);
 assert.strictEqual($('cfgPourMinArc').value,'0');
 w.exportPourRulesPrompt();const snapshot=JSON.parse($('txtModalExportContent').value);
 assert.strictEqual(snapshot.internalUnit,'mil');assert.strictEqual(snapshot.hdiRadiusUnit,'mm');
 $('cfgPourLegacyRadiusUnit').value='mm';await upload(snapshot);assert.strictEqual(w.State.rules.specialShapeTemplates[0].hdiSearchRadiusMm,0.2032);
 await upload({...base, internalUnit:'mil', specialShapeTemplates:[{...base.specialShapeTemplates[0],hdiSearchRadiusMm:0.175}]});
 assert.strictEqual(w.State.rules.specialShapeTemplates[0].hdiSearchRadiusMm,0.175);
 const invalids=[{...base,viaCoverageRules:[{padstack:'BAD',coverageRadius:-1}]},
  {...base,specialShapeTemplates:[{name:'bad',differentialCenterDistance:10,hdiSearchRadiusMm:0}]},
  {...base,specialShapeTemplates:[{name:'bad',hdiSearchRadiusMm:-10}]}, {...base, traceMarginRules:[{traceLayer:'T',minMargin:-1}]}];
 for(const invalid of invalids){prior=JSON.stringify(w.State.rules);alerts=[];await upload(invalid);assert(alerts.some(x=>x.includes('原配置保持不变')));assert.strictEqual(JSON.stringify(w.State.rules),prior);}
 const shape=`Item 1 < Shape >
Set: Shape
Subset: L2
Area: 400 (sq mil)
Exterior Boundary:
Seg: xy [0,0] xy [20,0]
Seg: xy [20,0] xy [20,20]
Seg: xy [20,20] xy [0,20]
Seg: xy [0,20] xy [0,0]`;
 const template={name:'mm source',padstack:'P',layer:'L2',set:'Shape',areaTolerance:0,expectedArea:400,rawShapeUnit:'mm',rawShapeText:w.convertPourShapeText(shape,'mil','mm')};
 w.State.rules.specialShapeTemplates.push(template);const idx=w.State.rules.specialShapeTemplates.length-1;
 w.editPourShapeTemplate(idx);assert.strictEqual($('modalPourShapeInpTol').value,'0');
 assert(Math.abs(w.parseModalPourShapeText($('modalPourShapeTxt').value).area-400)<1e-8);
 w.savePourShapeFromModal();assert.strictEqual(w.State.rules.specialShapeTemplates[idx].areaTolerance,0);assert.strictEqual(w.State.rules.specialShapeTemplates[idx].rawShapeUnit,'mil');
 assert(Math.abs(w.resolveShapePreview(w.State.rules.specialShapeTemplates[idx]).area-400)<1e-8);
 w.openAddPourShapeModal();$('modalPourShapeInpName').value='invalid';$('modalPourShapeTxt').value='Area: 3';
 const countBefore=w.State.rules.specialShapeTemplates.length;alerts=[];w.savePourShapeFromModal();
 assert(alerts.some(x=>x.includes('未保存模板')));assert.strictEqual(w.State.rules.specialShapeTemplates.length,countBefore);w.closePourShapeModal();
 const uploadText=async text=>{w.handlePourShapeTxtFile({target:{files:[new w.File([text],'shape.txt')],value:''}});await tick(100)};
 prior=JSON.stringify(w.State.rules);alerts=[];await uploadText('not a valid shape');
 assert(alerts.some(x=>x.includes('未导入任何模板')));assert.strictEqual(JSON.stringify(w.State.rules),prior);
 alerts=[];await uploadText(shape.replace('400 (sq mil)','400.123456789 (sq mil)'));
 assert.deepStrictEqual(alerts,[]);assert.strictEqual(w.State.rules.specialShapeTemplates.at(-1).expectedArea,400.123456789);
 w.State.rules.pourRule1=[{padstack:'P',layers:'L2',radius:-1}];w.State.dataInputs.pour.text=shape;
 w.State.allChecks=[{id:'pour_1',category:'pour',pass:false}];w.State.reviewedSet.add('pour_1');alerts=[];w.runMasterInspection();
 assert(alerts.some(x=>x.includes('旧铜皮检查结果已清除')));assert(!w.State.allChecks.some(x=>x.category==='pour'));assert(!w.State.reviewedSet.has('pour_1'));
 assert.deepStrictEqual(c.errors,[]);console.log('PASS 旧铜皮搜索距离明确选择、快照兼容、精度、异常输入与导入事务');
}finally{c.close()}})().catch(e=>{console.error(e);process.exitCode=1});
