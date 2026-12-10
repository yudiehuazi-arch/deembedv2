'use strict';
const assert = require('assert');
const {openPage,tick} = require('../helpers/open-page');
const text = `Item 1 < Shape >
 Set: Shape
 Subset: L2
 Area: 50 (sq mil)
 Exterior Boundary:
 Arc seg: xy [2,0] xy [2,0]
 Center-xy: [0,0] Radius (2) CCW
~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~\n`;
(async()=>{
 const a=openPage('pour.html',{syncCheck:true}), b=openPage('unified.html',{syncCheck:true});
 await tick(150); const u=a.w, s=b.w, d=a.d, e=b.d, alerts=[]; u.alert=s.alert=x=>alerts.push(x); s.TextDecoder=TextDecoder;
 try {
  d.getElementById('rule4InpArea').value='0'; d.getElementById('rule5InpRadius').value='0';
  u.State.viaCoverageRules=[];u.State.specialShapeTemplates=[];u.State.traceMarginRules=[];
  d.getElementById('txtDataInput').value=text;u.executeCopperChecks();
  assert.strictEqual(u.State.rawResults.length,0);assert.strictEqual(u.getRulesSnapshot().smallCopperAreaThreshold,0);assert.strictEqual(u.getRulesSnapshot().minArcRadius,0);
  s.State.dataInputs.pour.text=text; s.State.rules.pourRule1=[];s.State.rules.pourRule3=[];s.State.rules.specialShapeTemplates=[];
  e.getElementById('cfgPourSmallArea').value='0';e.getElementById('cfgPourMinArc').value='0';s.runMasterInspection();
  assert.strictEqual(s.State.results.pour.checks.length,0); s.exportMasterRules();
  const master=JSON.parse(e.getElementById('txtModalExportContent').value);assert.strictEqual(master.pourSmallArea,0);assert.strictEqual(master.pourMinArc,0);
  s.exportPourRulesPrompt();const single=JSON.parse(e.getElementById('txtModalExportContent').value);assert.strictEqual(single.smallCopperAreaThreshold,0);assert.strictEqual(single.minArcRadius,0);
  for (const [id,run] of [['rule4InpArea',()=>u.executeCopperChecks()],['rule5InpRadius',()=>u.exportRulesToLocalFile()],['cfgPourSmallArea',()=>s.runMasterInspection()],['cfgPourMinArc',()=>s.exportMasterRules()]]) {
   const el=(id.startsWith('cfg')?e:d).getElementById(id);for(const v of ['', '-1','1e309']) { alerts.length=0;el.value=v;run();assert(alerts.some(x=>/有限非负数/.test(x)),id+'='+v); } el.value='0';
  }
  const upload=async (handler,obj)=>{s[handler]({target:{files:[new s.File([JSON.stringify(obj)],'rules.json')],value:''}});await tick(100)};
  e.getElementById('cfgPourSmallArea').value='12';e.getElementById('cfgPourMinArc').value='13';await upload('handleRulesFile',master);
  assert.strictEqual(e.getElementById('cfgPourSmallArea').value,'0');assert.strictEqual(e.getElementById('cfgPourMinArc').value,'0');
  e.getElementById('cfgPourSmallArea').value='12';e.getElementById('cfgPourMinArc').value='13';await upload('handlePourRulesFile',single);
  assert.strictEqual(e.getElementById('cfgPourSmallArea').value,'0');assert.strictEqual(e.getElementById('cfgPourMinArc').value,'0');
  const original=JSON.stringify(s.State.rules.pourRule1);alerts.length=0;await upload('handlePourRulesFile',{viaCoverageRules:[{padstack:'MUTATED'}],minArcRadius:-1});
  assert(alerts.some(x=>/有限非负数/.test(x)));assert.strictEqual(JSON.stringify(s.State.rules.pourRule1),original);
  u.State.rawResults=[{checkCategory:'isolated_copper',areaThreshold:500,area:2,pass:false}];u.State.groupedResults=u.State.rawResults;u.State.viewMode='flat';u.applyFilters();assert(!d.getElementById('tblResultsBody').textContent.includes('无连接孤立碎铜'));
  assert.deepStrictEqual(a.errors,[]);assert.deepStrictEqual(b.errors,[]);console.log('PASS 双页铜皮阈值零、非法输入、快照和导入保护');
 } finally {a.close();b.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
