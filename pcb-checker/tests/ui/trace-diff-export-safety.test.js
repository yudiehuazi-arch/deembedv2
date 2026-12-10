'use strict';const assert=require('assert');const {openPage,tick}=require('../helpers/open-page');
(async()=>{const c=openPage('index.html',{syncCheck:true});await tick(100);const {w,d}=c;try{
 let alerts=[];w.alert=x=>alerts.push(x);d.getElementById('btnSample').click();d.getElementById('btnRunCheck').click();
 w.S.netLens=new w.Map([['A_P',new w.Map([['Top',100]])],['A_N',new w.Map([['Top',100.5]])]]);
 const orig=w.TraceEngine.generateUnifiedReportData;let report,items;w.TraceEngine.generateUnifiedReportData=(...args)=>{items=args[6];return report=orig(...args)};w.TraceApp.showExportBox=()=>{};
 const layer=d.getElementById('inpDiffTol'),total=d.getElementById('inpTotalDiffTol');layer.value='0';total.value='0';w.exportTraceReportExcel();assert(report.tsvText.includes('A_P'));assert.strictEqual(items[0].d.total.tol,0);assert(items[0].d.total.exceed);
 w.runDiff();layer.value='1';total.value='1';w.exportTraceReportExcel();assert.strictEqual(items[0].d.total.tol,1);assert(!items[0].d.total.exceed);
 let csv;w.TraceApp.download=(_,text)=>csv=text;layer.value='0';total.value='0';w.TraceApp.exportDiff();assert(csv.includes('逐层超差'));assert(csv.includes('总长超差'));
 for(const bad of ['', '-1','1e309']){layer.value=bad;alerts=[];const before=report;w.exportTraceReportExcel();assert.strictEqual(report,before);assert(alerts.some(x=>x.includes('有限非负数')));}
 assert.deepStrictEqual(c.errors,[]);console.log('PASS 差分导出使用当前容差和开关、零值及非法值保护');
}finally{c.close()}})().catch(e=>{console.error(e);process.exitCode=1});
