'use strict';const assert=require('assert');const {openPage,tick}=require('../helpers/open-page');
(async()=>{const c=openPage('unified.html',{syncCheck:true,unifiedFixtureUnit:'mil'});await tick(150);const {w,d}=c;w.alert=()=>{};
try {
 for(const key of ['trace','constraint','dfmFanout','pour'])w.State.dataInputs[key].text='无法识别的报告';
 w.runMasterInspection();for(const key of ['trace','copper','dfm','fanout','pour']){
  const r=w.State.results[key];assert(r.unchecked,key);assert.strictEqual(r.pass,null,key);assert.strictEqual(r.score,null,key);
 }
 for(const badge of ['dashTraceBadge','dashCopperBadge','dashDfmBadge','dashFanoutBadge','dashPourBadge'])assert.strictEqual(d.getElementById(badge).textContent,'未检查',badge);
 assert.strictEqual(d.getElementById('kpiHealthScore').textContent,'未评估');
 for(const key of ['trace','copper','dfm','fanout','pour'])assert.strictEqual(w.unifiedModuleScore(w.State.results[key]),'未检查',key);
 for(const exportName of ['exportUnifiedCSV','exportUnifiedExcel']){w[exportName]();const txt=d.getElementById('txtModalExportContent').value;for(const name of ['走线检查','约束检查','加工能力检查','扇出检查','铜皮检查'])assert(txt.includes(name),exportName+name);assert(txt.includes('未检查'))}
 w.State.rules.traceLayers=[{layer:'Top',combos:'5',diffLayerTol:0.5}];
 const pair=[{id:1,net:'A_P',layer:'Top',length:10,segments:[{width:5}]},{id:2,net:'A_N',layer:'Top',length:10,segments:[{width:5}]}];
 d.getElementById('cfgCheckLayerDiff').checked=false;d.getElementById('cfgCheckTotalDiff').checked=false;
 let rows=w.runTraceEngine({tTrace:'test',parsedTrace:{traces:pair}});assert.strictEqual(rows.length,2);assert(rows.every(x=>x.item==='出线层线宽组合顺序'));
 d.getElementById('cfgCheckLayerDiff').checked=true;rows=w.runTraceEngine({tTrace:'test',parsedTrace:{traces:pair}});assert(rows.some(x=>x.item==='差分逐层线长差'));assert(!rows.some(x=>x.item==='差分总线长差'));
 const noConn='Item 9 < Via >\n Origin-xy: [0,0]\n Net: SIG\n Padstack Name: SIG_X\n~~~~~~~~';
 const checks=w.runCopperEngine({tConstraint:noConn,parsedConstraint:w.parsePcbElementsSafe(noConn)});assert.strictEqual(checks.length,0);assert(w.State.results.copper.unchecked);
 w.loadUnifiedSampleData();assert.strictEqual(w.State.results.copper.uncheckedCount,2);w.exportUnifiedCSV();assert(d.getElementById('txtModalExportContent').value.includes('2 个信号孔无连接记录'));assert(d.getElementById('kpiHealthScore').textContent.includes('含未检查项'));
 const originalCopper=w.CopperCheck.runCopperCheck;w.CopperCheck.runCopperCheck=()=>({groups:[]});
 const fallbackInput={vias:[{id:3,padstack:'SIG_L2',connectedLayers:['02IS01']}]};
 assert.strictEqual(w.runCopperEngine({tConstraint:'dummy',parsedConstraint:fallbackInput}).length,0);assert(w.State.results.copper.unchecked);w.CopperCheck.runCopperCheck=originalCopper;
 const traceOnly='Item 10 < Trace >\n Net: X\n Subset: Top\n Seg: xy [0,0] xy [1,0] Width (1)\n~~~~~~~~';
 w.runFanoutEngine({tDfmFanout:traceOnly,parsedDfmFanout:w.parsePcbElementsSafe(traceOnly)});assert(w.State.results.fanout.unchecked);assert.match(w.State.results.fanout.uncheckedReason,/信号孔群/);
 assert.deepStrictEqual(c.errors,[]);console.log('PASS 五模块空数据未检查、导出、差分开关与缺失连接保护');
}finally{c.close()}})().catch(e=>{console.error(e);process.exitCode=1});
