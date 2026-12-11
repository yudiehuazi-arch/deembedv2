'use strict';
const assert=require('assert');const {openPage,tick}=require('../helpers/open-page');
(async()=>{const c=openPage('unified.html',{syncCheck:true,unifiedFixtureUnit:'mil'});await tick(150);const {w,d}=c;let alerts=[];w.alert=x=>alerts.push(String(x));
try{
 const trace=net=>`Item 1 < Trace >\nSubset: Top\nNet: ${net}\nLength: 10\nSeg: xy [0, 0] xy [10, 0] Width (5)\n~~~~~~~`;
 w.State.rules.traceLayers=[{layer:'Top',combos:'5',diffLayerTol:0.5}];
 w.State.dataInputs.trace.text=trace('OLD');w.runMasterInspection();assert(w.State.allChecks.some(x=>x.target==='OLD'));
 w.State.dataInputs.trace.text=trace('NEW');w.State.dataInputs.pour.text='Item 2 < Shape >\nSet: Shape\nSubset: Top';
 w.State.rules.pourRule1=[{padstack:'X',layers:'L2',radius:-1}];w.State.reviewedSet.add('pour_0');w.runMasterInspection();
 assert(w.State.allChecks.some(x=>x.target==='NEW'));assert(!w.State.allChecks.some(x=>x.target==='OLD'||x.category==='pour'));
 assert(w.State.results.pour.unchecked);assert(w.State.results.pour.uncheckedReason);assert(!w.State.reviewedSet.has('pour_0'));
 assert.strictEqual(d.getElementById('dashPourBadge').textContent,'未检查');assert(d.getElementById('dashPourDetail').textContent.includes('有限非负数'));
 assert(alerts.some(x=>x.includes('其他模块已重新检查')));assert.deepStrictEqual(c.errors,[]);
 console.log('PASS 铜皮规则无效时其他模块重新检查，旧结果与复核不残留');
}finally{c.close()}})().catch(e=>{console.error(e);process.exitCode=1});
