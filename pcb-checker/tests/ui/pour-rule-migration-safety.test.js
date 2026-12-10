'use strict';const assert=require('assert');const {openPage,tick}=require('../helpers/open-page');
(async()=>{const c=openPage('pour.html',{syncCheck:true});await tick(100);const {w,d}=c;try{
 let alerts=[];w.alert=x=>alerts.push(x);w.PourUnits.select('mil');const legacy={specialShapeTemplates:[{name:'A',hdiSearchRadiusMm:8,areaTolerance:0,expectedArea:1},{name:'B',hdiSearchRadiusMm:.175,areaTolerance:0,expectedArea:1}]};
 const original=w.State.specialShapeTemplates;w.prompt=()=>null;assert.throws(()=>w.applyRuleSnapshot(legacy,false),/明确选择/);assert.strictEqual(w.State.specialShapeTemplates,original);
 w.prompt=()=> 'mil';w.applyRuleSnapshot(legacy,false);assert(Math.abs(w.State.specialShapeTemplates[0].hdiSearchRadiusMm-.2032)<1e-12);assert.strictEqual(legacy.specialShapeTemplates[0].hdiSearchRadiusMm,8);w.openEditRule2Modal(0);assert(Math.abs(Number(d.getElementById('modalR2InpHdiRadius').value)-8)<1e-8);
 w.prompt=()=> 'mm';w.applyRuleSnapshot(legacy,false);assert.strictEqual(w.State.specialShapeTemplates[1].hdiSearchRadiusMm,.175);
 const before=w.State.specialShapeTemplates;assert.throws(()=>w.applyRuleSnapshot({viaCoverageRules:[{coverageRadius:-1}]},false));assert.strictEqual(w.State.specialShapeTemplates,before);
 w.openAddRule1Modal();d.getElementById('modalR1InpDist').value='0';w.saveRule1FromModal();assert.strictEqual(w.State.viaCoverageRules.at(-1).coverageRadius,0);
 w.openAddRule1Modal();d.getElementById('modalR1InpDist').value='-1';const n=w.State.viaCoverageRules.length;w.saveRule1FromModal();assert.strictEqual(w.State.viaCoverageRules.length,n);assert(alerts.length);
 w.openAddRule2Modal();d.getElementById('modalR2TxtShape').value='not valid';const count=w.State.specialShapeTemplates.length;w.saveRule2FromModal();assert.strictEqual(w.State.specialShapeTemplates.length,count);assert(alerts.some(x=>x.includes('Shape 文本无效')));
 w.localStorage.setItem('pcb_pour_saved_rules',JSON.stringify(legacy));w.prompt=()=>null;w.loadSavedRules();assert.strictEqual(w.State.savedRulesInvalid,true);alerts=[];w.executeCopperChecks();assert(alerts.some(x=>x.includes('未能载入')));assert(w.localStorage.getItem('pcb_pour_saved_rules'));w.confirm=()=>true;w.resetToDefaultRules();assert.strictEqual(w.State.savedRulesInvalid,false);
 assert.deepStrictEqual(c.errors,[]);console.log('PASS 铜皮旧规则单位、零值、非法输入与事务');
}finally{c.close()}})().catch(e=>{console.error(e);process.exitCode=1});
