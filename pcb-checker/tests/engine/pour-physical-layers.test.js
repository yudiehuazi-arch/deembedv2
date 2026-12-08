'use strict';
const assert = require('assert');
const P = require('../../packages/engines/pour');
console.log('== 铜皮检查物理层归一 ==');
for (const layer of ['02IS01', '02G01P', 'L2', 'l02', 'Layer 2', '2']) assert.strictEqual(P.physicalLayerAlias(layer), 'L2', layer);
for (const layer of ['Top', 'L1', '01IS01']) assert.strictEqual(P.physicalLayerAlias(layer), 'L1');
assert.strictEqual(P.physicalLayerAlias('Soldermask Top'), 'SOLDERMASK TOP');
assert.strictEqual(P.physicalLayerAlias('Soldermask Bot'), 'SOLDERMASK BOT');
assert.notStrictEqual(P.physicalLayerAlias('Soldermask Top'), P.physicalLayerAlias('Top'));
assert.notStrictEqual(P.physicalLayerAlias('Soldermask Bot'), P.physicalLayerAlias('Bottom'));
assert.notStrictEqual(P.physicalLayerAlias('Bottom'), P.physicalLayerAlias('L20'));
assert.notStrictEqual(P.physicalLayerAlias('Custom Layer 2'), P.physicalLayerAlias('L2'));
assert.deepStrictEqual(P.expandLayerRange('02IS01,02G01P,L2,L1-L3,Soldermask Top'), ['02IS01','L1','L3','Soldermask Top']);
assert.deepStrictEqual(P.expandLayerRange('*', ['02IS01', '02G01P', 'Soldermask Top']), ['02IS01', 'Soldermask Top']);
console.log('  PASS 物理层映射、列表去重、阻焊和未知层隔离');
const input = `Item 1 < Shape >
Set: Shape
Subset: 02IS01
Net: 44_P
Area: 33528.0000 (sq um)
Exterior Boundary:
  Seg: xy [126394.999, 26299.452] xy [126504.999, 26299.452] Width (0.000)
  Seg: xy [126504.999, 26299.452] xy [126504.999, 25994.652] Width (0.000)
  Seg: xy [126504.999, 25994.652] xy [126394.999, 25994.652] Width (0.000)
  Seg: xy [126394.999, 25994.652] xy [126394.999, 26299.452] Width (0.000)
Item 4 < Via >
Origin-xy: [126450, 26100]
Padstack Name: SMA-SLP-SIG-60drill-ring25_L1_L2
Net: 44_P`;
const parsed = P.parsePcbElements(input, 'micron');
const rule = { padstack: 'SMA-SLP', layer: '02G01P', expectedArea: 33528 / (25.4 ** 2), areaTolerance: 0.01 };
let result = P.checkSpecialShapedCopper(parsed.vias, parsed.shapes, [rule])[0];
assert.ok(result.pass); assert.deepStrictEqual(result.actualShapeLayers, ['02IS01']); assert.strictEqual(result.targetShapeId, 1); assert.strictEqual(parsed.shapes[0].layer, '02IS01');
result = P.checkSpecialShapedCopper(parsed.vias, parsed.shapes, [{...rule, layer: 'Soldermask Top'}])[0];
assert.strictEqual(result.targetShapeId, null);
console.log('  PASS 用户 micron Shape 与不同名称的第 2 层规则匹配，阻焊不误匹配');
function rect(id, layer, x1, x2, y1 = -2, y2 = 2, set = 'Shape', net = 'N') {
 const b = [[x1,y1,x2,y1], [x2,y1,x2,y2], [x2,y2,x1,y2], [x1,y2,x1,y1]].map(([x1,y1,x2,y2])=>({type:'line',x1,y1,x2,y2}));
 return {id,layer,set,net,area:(x2-x1)*(y2-y1),boundary:b,arcs:[],voids:[],centroid:{x:(x1+x2)/2,y:(y1+y2)/2},bbox:{minX:x1,maxX:x2,minY:y1,maxY:y2}};
}
const shapes = [rect(1,'02G01P',-2,2), rect(2,'02IS01',2,6), rect(3,'Soldermask Top',-2,2), rect(4,'L2',6,8,-2,2,'Route Keepout')];
const via = {id: 4, x:0,y:0,net:'N',padstack:'TARGET'};
result = P.checkSpecialShapedCopper([via], shapes, [{padstack:'TARGET',layer:'02G01P',expectedArea:32,areaTolerance:0.001}])[0];
assert.ok(result.pass, JSON.stringify(result));
assert.deepStrictEqual(result.targetShapeIds, [1,2]);
assert.deepStrictEqual(result.actualShapeLayers, ['02G01P','02IS01']);
assert.strictEqual(result.actualArea, 32);
let coverage = P.checkViaLayerCoverage([{...via,x:5}], shapes, [{padstack:'TARGET',layers:'02G01P',coverageRadius:0.1}]);
assert.ok(coverage[0].pass); assert.strictEqual(coverage[0].nearestShapeId, 2);
coverage = P.checkViaLayerCoverage([via], shapes, [{padstack:'TARGET',layers:'Top',coverageRadius:0.1}]);
assert.strictEqual(coverage[0].pass, false);
console.log('  PASS 同物理层相连 Shape 面积合并一次；孔层搜索覆盖所有别名并隔离 Set/阻焊');
const trace = {id:5,layer:'03IS01',net:'N',segments:[{type:'line',x1:-8,y1:0,x2:8,y2:0,width:1}],bbox:{minX:-8,maxX:8,minY:0,maxY:0}};
const refs = [rect(10,'02G01P',-10,0,-10,10),rect(11,'02IS01',0,10,-10,10)];
result = P.checkTraceReferenceMargin([trace], refs, [{traceLayer:'03G02P',upperRefLayer:'02G01P',minMargin:2}], [])[0];
assert.ok(result.pass, JSON.stringify(result));
result = P.checkTraceReferenceMargin([trace], refs.slice(0,1), [{traceLayer:'L3',upperRefLayer:'L2',minMargin:2}], [])[0];
assert.strictEqual(result.pass, false);
console.log('  PASS 走线层及参考层按物理层识别，汇集所有别名对应铜皮');
const hdi = {id:9,x:5,y:0,padstack:'HDI_TEST',net:'OTHER',minLayerNum:1,maxLayerNum:2};
const connected = P.findCopperConnectedHdiCandidates(via, ['02G01P'], P.buildShapePointIndexes(shapes.filter(s=>s.set==='Shape')), P.buildPointGrid([hdi],20), null);
assert.strictEqual(connected.length, 1);
assert.deepStrictEqual(connected[0].connectionShapeIds, [1,2]);
assert.strictEqual(connected[0].hdiNetMismatch, true);
console.log('  PASS HDI 实际接触可跨同物理层名称相连的 Shape 搜索');
