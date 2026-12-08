'use strict';
const assert = require('assert');
const P = require('../../packages/engines/pour');
const via = {id: 1, x: 0, y: 0, padstack: 'TARGET', net: 'NET_P'};
const shapes = [
  {id:10,layer:'02IS01',set:'Shape',net:'NET_P',area:100,centroid:{x:0,y:0}},
  {id:11,layer:'02G01P',set:'Route Keepout',net:'NET_P',area:200,centroid:{x:0,y:0}},
  {id:12,layer:'L3',set:'Shape',net:'NET_P',area:300,centroid:{x:0,y:0}},
  {id:13,layer:'Soldermask Top',set:'Board Geometry',net:'NET_P',area:400,centroid:{x:0,y:0}}
];
const rule = (id, layer, set, area, extras = {}) => ({id, name:id, padstack:'TARGET', layer, set, expectedArea:area, areaTolerance:0.01, ...extras});
const shapeRule=rule('shape','L2','Shape',100), rko=rule('rko','L2','Route Keepout',200), mask=rule('mask','Soldermask Top','Board Geometry',400);
function run(vias, rules) { return P.checkSpecialShapedCopper(vias,shapes,rules); }
// 无 HDI：所有无搜索距离的适用规则都须通过，重复同层同 Set 亦不得互相覆盖。
for (const rules of [[shapeRule,rule('bad','02G01P','Shape',1),rko,mask],[rule('bad','02G01P','Shape',1),shapeRule,rko,mask]]) {
  const results=run([via],rules), group=P.groupResultsByTargetObject(results)[0];
  assert.strictEqual(results.length,4); assert.ok(!group.pass && group.failCount===1);
  assert.ok(results.find(r=>r.templateId==='bad'&&!r.pass) && results.find(r=>r.templateId==='shape'&&r.pass));
}
let result=run([via],[shapeRule,rko,mask]);
assert.ok(P.groupResultsByTargetObject(result)[0].pass);
assert.throws(()=>run([via],[rule('旧规则','L2','Shape',100,{differentialCenterDistance:10})]),/旧规则.*搜索距离/);
result=run([via],[rule('alias','L2,02IS01','Shape',100)]);
assert.strictEqual(result.length,1,'同规则物理层别名不重复');
// 搜索到 HDI：只执行该类别，全部适用层、Set 和重复规则同时满足。
const slp={id:2,x:1,y:0,padstack:'sLp',net:'NET_P'}, mate={id:3,x:1,y:10,padstack:'HDI',net:'NET_N'};
const bounded=(id,layer,set,area,center=10,radius=0.1)=>rule(id,layer,set,area,{differentialCenterDistance:center,hdiSearchRadiusMm:radius});
const withRules=[bounded('restricted-shape','L2','Shape',100),bounded('restricted-rko','L2','Route Keepout',200),
 bounded('restricted-mask','Soldermask Top','Board Geometry',999),rule('fallback-good','L2','Shape',100)];
result=run([via,slp,mate],withRules);
assert.strictEqual(result.length,3); assert.ok(!result.some(r=>r.templateId==='fallback-good'));
assert.ok(!P.groupResultsByTargetObject(result)[0].pass && result.find(r=>r.templateId==='restricted-mask'&&!r.pass));
result=run([via],withRules); assert.strictEqual(result.length,1); assert.strictEqual(result[0].templateId,'fallback-good'); assert.ok(result[0].pass);
result=run([via,slp,mate],[bounded('unmatched','L2','Shape',100,20),rule('fallback','L2','Shape',100)]);
assert.ok(result.length===1 && result[0].associationFailed && !result[0].pass,'找到 HDI 但孔距不符不能回退');
// 多个实际方案：按候选关联排序稳定选择一个方案，不按面积结果挑选，不混合中心距。
const other={id:4,x:3,y:0,padstack:'SLP',net:'NET_P'}, otherMate={id:5,x:3,y:20,padstack:'HDI',net:'NET_N'};
const choices=[bounded('10-shape','L2','Shape',1,10),bounded('10-rko','L2','Route Keepout',200,10),
 bounded('20-shape','L2','Shape',100,20),bounded('20-mask','Soldermask Top','Board Geometry',400,20)];
for(const templates of [choices,choices.slice().reverse()]) {
 result=run([via,slp,mate,other,otherMate],templates);
 assert.deepStrictEqual(result.map(r=>r.templateId).sort(),['10-rko','10-shape']);
 assert.ok(!P.groupResultsByTargetObject(result)[0].pass && result.find(r=>r.templateId==='10-shape'&&!r.pass));
}
// 轻微不同但均在已有中心距容差内的规则均属同一实际方案，必须全部检查。
result=run([via,slp,mate],[bounded('rounded-a','L2','Shape',100,10),bounded('rounded-b','L2','Route Keepout',999,10.005)]);
assert.strictEqual(result.length,2); assert.ok(!P.groupResultsByTargetObject(result)[0].pass);
// 同一方案内规则各自执行搜索距离，不得静默忽略不满足该规则距离的项目。
result=run([via,slp,mate],[bounded('wide','L2','Shape',100,10,0.1),bounded('narrow','L2','Route Keepout',200,10,0.01)]);
assert.ok(result.find(r=>r.templateId==='wide'&&r.pass) && result.find(r=>r.associationFailed), JSON.stringify(result));
assert.ok(!P.groupResultsByTargetObject(result)[0].pass);
console.log('PASS 两类互斥、每项全部满足、独立搜索距离、实际方案一致及旧配置校验');
{
  const k=25.4, pth={id:76,x:46048/k,y:18131.227/k,padstack:'TARGET',net:'54_N'}, slpN={id:75,x:46048.001/k,y:18156.228/k,padstack:'SLP',net:'54_N'}, pair={id:74,x:46048.001/k,y:18556.228/k,padstack:'SLP',net:'54_P'};
  const targetShape=[{id:4,layer:'L2',net:'54_N',area:100,centroid:{x:pth.x,y:pth.y}}];
  const strict=rule('400 µm','L2','Shape',100,{hdiSearchRadiusMm:0.025,differentialCenterDistance:400/k});
  let r=P.checkSpecialShapedCopper([pth,slpN,pair],targetShape,[strict])[0];
  assert.ok(r.associationFailed && r.hdiAssociationDistance*k>25); assert.match(r.associationSummary,/0\.98429134 mil/);
  assert.ok(P.checkSpecialShapedCopper([pth,slpN,pair],targetShape,[{...strict,hdiSearchRadiusMm:0.02501}])[0].pass);
  console.log('PASS 搜索距离严格判定，边界异常提示保留足够精度');
}
