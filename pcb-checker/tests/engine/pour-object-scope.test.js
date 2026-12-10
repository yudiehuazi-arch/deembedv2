'use strict';
const assert = require('assert');
const P = require('../../packages/engines/pour');
const base = { layer: '02G01P', area: 50, areaMm2: 0.032, centroid: {x: 0, y: 0}, bbox: {minX:-20,minY:-20,maxX:20,maxY:20}, boundary: [], arcs: [{radius:2,cx:0,cy:0}] };
const objects = [
  {...base, id: 1, set:'Shape'}, {...base, id: 2, set:'Route Keepout'},
  {...base, id: 3, set:'Board Geometry'}, {...base, id: 4, set:'Shape', layer:'Soldermask Top'},
  {...base, id: 5, set:'Package Geometry'}, {...base, id: 6, set:'Shape', layer:'UNKNOWN_LAYER'}
];
assert.deepStrictEqual(P.checkIsolatedSmallCopper(objects, [], 100).map(x=>x.shapeId), [1]);
assert.deepStrictEqual(P.checkCopperArcRadius(objects, 10).map(x=>x.shapeId), [1]);
const via = {id:1,padstack:'V',x:0,y:0}, rule = [{padstack:'V',layers:['L2'],coverageRadius:0}];
assert.strictEqual(P.checkViaLayerCoverage([via], objects.slice(1), rule, ['L2'])[0].pass, false);
assert.strictEqual(P.checkViaLayerCoverage([via], objects, rule, ['L2'])[0].pass, true);
const grouped = P.groupResultsByTargetObject(P.checkViaLayerCoverage([via], objects, rule, ['L2']));
assert.strictEqual(grouped[0].requiredDist, 0);assert(grouped[0].message.includes('孔心 0 mil'));
const trace = {id:8,layer:'Top',net:'X',width:2,segments:[{type:'line',x1:-1,y1:0,x2:1,y2:0,width:2,len:2}]};
const ref = [{traceLayer:'Top',upperRefLayer:'L2',minMargin:0}];
assert.strictEqual(P.checkTraceReferenceMargin([trace], objects.slice(1), ref, [])[0].pass, false);
assert.strictEqual(P.checkTraceReferenceMargin([trace], objects, ref, [])[0].pass, true);
assert.strictEqual(P.checkViaLayerCoverage([via], objects, [{padstack:'V',layers:'*',coverageRadius:0}], ['Soldermask Top','L2']).length,1);
console.log('PASS 铜皮四类检查仅采用导电层 Set=Shape，异型对象保留在解析数据中');
