'use strict';
const assert = require('assert');
const P = require('../../packages/engines/pour');
console.log('== 铜皮规则 2 的 HDI/SLP 候选关联 ==');
const target = { id:1, x:0, y:0, padstack:'TARGET', net:'PAIR_P' };
const shape = {id:10,layer:'L2',set:'Shape',net:'PAIR_P',area:100,centroid:{x:0,y:0}};
const base = {padstack:'TARGET',layer:'L2',expectedArea:100,areaTolerance:1};
function run(vias, params) { return P.checkSpecialShapedCopper(vias,[shape],[{...base,...params}])[0]; }
for (const [candidate,mate] of [['HDI_P','HDI_N'], ['slp_P','sLp_N'], ['HDI_P','SLP_N'], ['sLp_P','hDi_N']]) {
  const vias = [target, {id:2,x:2,y:0,padstack:candidate,net:'PAIR_P'}, {id:3,x:12,y:0,padstack:mate,net:'PAIR_N'}];
  for (const config of [
    {differentialCenterDistance:10}, {hdiSearchRadiusMm:0.1},
    {differentialCenterDistance:10,hdiSearchRadiusMm:0.1}
  ]) {
    const result = run(vias,config);
    assert.ok(result.pass, JSON.stringify(result)); assert.strictEqual(result.actualHdiViaId,2);
    if (config.differentialCenterDistance) {assert.strictEqual(result.pairedHdiViaId,3); assert.strictEqual(result.actualDifferentialCenterDistance,10);}
    if (/slp/i.test(candidate)) assert.match(result.message, /SLP 孔 #2/);
    if (config.differentialCenterDistance && /slp/i.test(mate)) assert.match(result.message, /差分 SLP 孔 #3/);
  }
}
console.log('  PASS 仅中心距、仅搜索距离及两者同时配置均支持 HDI/SLP 混合和大小写');
const slp = {id:2,x:2,y:0,padstack:'SLP_SIGNAL',net:'PAIR_P'};
const mate = {id:3,x:12,y:0,padstack:'SLP_MATE',net:'PAIR_N'};
let r = run([target,slp,mate],{hdiSearchRadiusMm:0.0254});
assert.ok(r.associationFailed && /最近同网络 SLP 孔 #2/.test(r.associationSummary));
r = run([target,slp,mate],{differentialCenterDistance:11,hdiSearchRadiusMm:0.1});
assert.ok(r.associationFailed && /SLP 与差分 SLP 孔 #3/.test(r.associationSummary));
r = run([target,{...slp,padstack:'PTH'}, {...mate,padstack:'PTH'}],{differentialCenterDistance:10,hdiSearchRadiusMm:0.1});
assert.ok(r.associationFailed && /HDI 或 SLP/.test(r.associationSummary));
r = run([{...target,padstack:'SLP_TARGET'},mate],{padstack:'SLP_TARGET',hdiSearchRadiusMm:0.1});
assert.ok(r.associationFailed); assert.strictEqual(r.actualHdiViaId,null);
console.log('  PASS 搜索超距、孔距不符、其他 Padstack 排除、目标孔不自关联');
const boundary = [[-2,-2,20,-2],[20,-2,20,2],[20,2,-2,2],[-2,2,-2,-2]].map(([x1,y1,x2,y2])=>({type:'line',x1,y1,x2,y2}));
const copper = {id:50,layer:'L2',set:'Shape',net:'PAIR_P',area:88,boundary,arcs:[],voids:[],centroid:{x:9,y:0},bbox:{minX:-2,maxX:20,minY:-2,maxY:2}};
const foreign = {id:51,x:5,y:0,padstack:'slp_L1_L2',net:'OTHER_P',minLayerNum:1,maxLayerNum:2};
const foreignMate = {id:52,x:5,y:10,padstack:'HDI_L1_L2',net:'OTHER_N',minLayerNum:1,maxLayerNum:2};
r = P.checkSpecialShapedCopper([target,foreign,foreignMate],[copper],[{...base,expectedArea:88,differentialCenterDistance:10,hdiSearchRadiusMm:0.5}])[0];
assert.strictEqual(r.actualHdiViaId,51); assert.strictEqual(r.pairedHdiViaId,52); assert.strictEqual(r.hdiAssociationMode,'copper_connected');
assert.strictEqual(r.hdiNetMismatch,true); assert.strictEqual(r.pass,false); assert.match(r.message,/SLP Net=OTHER_P/);
const far = {...foreign,id:53,y:10};
r = P.checkSpecialShapedCopper([target,far,foreignMate],[copper],[{...base,expectedArea:88,hdiSearchRadiusMm:0.5}])[0];
assert.ok(r.associationFailed, '只有空间接近但未接触的异网络 SLP 不能关联');
console.log('  PASS 真实接触的异 Net SLP 仍报告网络不一致，未接触的不参与');
for (const [unit,scale] of Object.entries({mil:1,inch:1000,micron:1/25.4,mm:1/0.0254,cm:1/0.00254})) {
 const n = value => (value/scale).toFixed(10), a = value => (value/(scale*scale)).toFixed(10);
 const data = `Item 10 < Shape >
Set: Shape
Subset: L2
Net: PAIR_P
Area: ${a(100)}
Exterior Boundary:
 Seg: xy [${n(-5)}, ${n(-5)}] xy [${n(5)}, ${n(-5)}]
 Seg: xy [${n(5)}, ${n(-5)}] xy [${n(5)}, ${n(5)}]
 Seg: xy [${n(5)}, ${n(5)}] xy [${n(-5)}, ${n(5)}]
 Seg: xy [${n(-5)}, ${n(5)}] xy [${n(-5)}, ${n(-5)}]
Item 1 < Via >
Origin-xy: [0, 0]
Padstack Name: TARGET
Net: PAIR_P
Item 2 < Via >
Origin-xy: [${n(2)}, 0]
Padstack Name: SLP_P
Net: PAIR_P
Item 3 < Via >
Origin-xy: [${n(12)}, 0]
Padstack Name: SLP_N
Net: PAIR_N`;
 const res=P.runAllCopperChecks(data,{dataUnit:unit,viaCoverageRules:[],traceMarginRules:[],specialShapeTemplates:[{...base,differentialCenterDistance:10,hdiSearchRadiusMm:0.1}],smallCopperAreaThreshold:1,minArcRadius:1});
 const hit=res.results.all.find(x=>x.checkCategory==='special_shape');
 assert.ok(hit.pass && hit.actualHdiViaId===2 && hit.pairedHdiViaId===3, unit+': '+JSON.stringify(hit));
}
console.log('  PASS 五种数据单位下 SLP 搜索与差分中心距判定一致');
