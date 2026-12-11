'use strict';
const assert = require('assert');
const {openPage,tick} = require('../helpers/open-page');
(async()=>{const c=openPage('unified.html',{syncCheck:true});await tick(150);const {w,d}=c;w.alert=()=>{};
try {
 w.loadUnifiedSampleData();const ctx=w.buildInspectionContext();const mapped=w.runPourEngine(ctx), run=w.State.results.pour.engineResult;
 assert.strictEqual(mapped.length,run.results.all.length);
 for(let i=0;i<mapped.length;i++){assert.strictEqual(mapped[i].pourRecord,run.results.all[i]);assert.strictEqual(mapped[i].pass,run.results.all[i].pass);}
 assert(mapped.some(x=>x.pourRecord.checkCategory==='special_shape'));assert(mapped.some(x=>x.pourRecord.checkCategory==='via_coverage'));
 w.State.allChecks=Array.from({length:205},(_,i)=>({...mapped[0],id:'safe_'+i,target:i===0?'<img src=x onerror=alert(1)>':`X ${i}`,actual:'5"mil',rule:'<img src=x onerror=alert(1)>'}));
 w.filterDefects('all');assert.strictEqual(d.querySelectorAll('#tblMasterDefectsBody tr').length,200);assert.strictEqual(d.querySelectorAll('#tblMasterDefectsBody img').length,0);
 w.moveMasterDefectPage(1);assert.strictEqual(d.querySelectorAll('#tblMasterDefectsBody tr').length,5);w.exportUnifiedCSV();
 const csv=d.getElementById('txtModalExportContent').value;assert(csv.includes('"5""mil"'));assert(csv.includes('X 204'));
 const top='Item 1 < Trace >\n Set: Trace\n Subset: Top\n Net: X\n Seg: xy [0,0] xy [10,0] Width (1)\n~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~\n';
 w.State.rules.pourRule1=[];w.State.rules.pourRule3=[];w.State.rules.specialShapeTemplates=[];
 d.getElementById('cfgPourSmallArea').value='0';d.getElementById('cfgPourMinArc').value='0';w.State.dataInputs.pour.text=top;w.runMasterInspection();
 assert(w.State.results.pour.unchecked);assert.strictEqual(w.State.results.pour.uncheckedReferences,1);assert.strictEqual(w.State.results.pour.pass,null);
 w.State.allChecks=[];w.exportUnifiedCSV();assert(d.getElementById('txtModalExportContent').value.includes('1 条走线无参考层规则'));w.exportUnifiedExcel();assert(d.getElementById('txtModalExportContent').value.includes('1 条走线无参考层规则'));
 w.State.allChecks=[{category:'pour',id:'pour_1',pass:false}];w.State.reviewedSet.add('pour_1');w.State.dataInputs.pour.text=top;d.getElementById('cfgPourMinArc').value='';w.runMasterInspection();
 assert(!w.State.allChecks.some(x=>x.category==='pour'));assert(w.State.allChecks.length>0);assert(!w.State.reviewedSet.has('pour_1'));assert(w.State.results.pour.unchecked);
 assert.deepStrictEqual(c.errors,[]);console.log('PASS 综合铜皮五类引擎判定、未检查、分页、安全显示与完整导出');
} finally {c.close();}})().catch(e=>{console.error(e);process.exitCode=1});
