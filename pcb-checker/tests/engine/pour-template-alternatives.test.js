'use strict';
const assert = require('assert');
const P = require('../../packages/engines/pour');
const via = { id: 1, x: 0, y: 0, padstack: 'TARGET', net: 'NET_P' };
const shapes = [
  { id: 10, x: 0, layer: '02IS01', set: 'Shape', net: 'NET_P', area: 100, centroid: { x: 0, y: 0 } },
  { id: 11, x: 0, layer: '02G01P', set: 'Route Keepout', net: 'NET_P', area: 200, centroid: { x: 0, y: 0 } },
  { id: 12, x: 0, layer: 'L3', set: 'Shape', net: 'NET_P', area: 300, centroid: { x: 0, y: 0 } },
  { id: 13, x: 0, layer: 'Soldermask Top', set: 'Board Geometry', net: 'NET_P', area: 400, centroid: { x: 0, y: 0 } }
];
const rule = (id, layer, set, area, extras = {}) => ({ id, name: id, padstack: 'TARGET', layer, set, expectedArea: area, areaTolerance: 0.01, ...extras });
const rules = [rule('bad', '02G01P', 'Shape', 1), rule('good', 'L2', 'Shape', 100),
  rule('rko', 'L2', 'Route Keepout', 200), rule('layer3', 'L3', 'Shape', 300),
  rule('mask', 'Soldermask Top', 'Board Geometry', 400)];
for (const config of [rules, [rules[1], rules[0], ...rules.slice(2)]]) {
  const result = P.checkSpecialShapedCopper([via], shapes, config);
  assert.strictEqual(result.length, 4, '同物理层同 Set 仅一个检查项');
  const l2 = result.find(r => r.expectedSet === 'Shape' && P.physicalLayerAlias(r.layer) === 'L2');
  assert.ok(l2.pass && l2.templateName === 'good');
  assert.deepStrictEqual(l2.templateAttempts.map(r => r.templateName).sort(), ['bad', 'good']);
  assert.ok(P.groupResultsByTargetObject(result)[0].pass);
}
const noPass = P.checkSpecialShapedCopper([via], shapes, [rules[0], rule('bad2', 'L2', 'Shape', 2)]);
assert.strictEqual(noPass.length, 1); assert.ok(!noPass[0].pass);
assert.deepStrictEqual(noPass[0].templateAttempts.map(r => r.templateName), ['bad', 'bad2']);
for (const removed of [11, 12, 13]) {
  const result = P.checkSpecialShapedCopper([via], shapes.filter(s => s.id !== removed), rules);
  const group = P.groupResultsByTargetObject(result)[0];
  assert.ok(!group.pass && group.failCount === 1, '其他层或 Set 通过不能掩盖缺失');
}
const needs = rule('needs SLP', 'L2', 'Shape', 100, {hdiSearchRadiusMm: 0.1});
let r = P.checkSpecialShapedCopper([via], shapes, [needs, rules[1]]);
assert.ok(r[0].pass && r[0].templateAttempts.some(t => t.associationFailed), '未配置距离的规则平等参与');
r = P.checkSpecialShapedCopper([via], shapes, [needs, rule('wrong area', 'L2', 'Shape', 50)]);
assert.ok(!r[0].pass && r[0].templateAttempts.some(t => t.associationFailed));
assert.ok(r[0].templateAttempts.some(t => t.associationSummary && t.associationSummary.includes('needs SLP')));
r = P.checkSpecialShapedCopper([via], shapes, [rule('span', 'L2,02IS01', 'Shape', 100)]);
assert.strictEqual(r.length, 1); assert.ok(!r[0].templateAttempts, '同规则同物理层别名不重复');
r = P.checkSpecialShapedCopper([via], shapes, [rules[1], rule('missing association elsewhere', 'L3', 'Route Keepout', 200, {hdiSearchRadiusMm: 0.1})]);
assert.strictEqual(r.length, 2); assert.ok(r.find(x => x.layer === 'L3').associationFailed, '其他层或 Set 未命中不能被当前孔其他项掩盖');
console.log('PASS 规则平等：同孔同物理层同 Set 任一通过、失败原因、跨层/Set 隔离和关联条件');
{
  const k = 25.4;
  const pth = {id: 76, x: 46048 / k, y: 18131.227 / k, padstack: 'TARGET', net: '54_N'};
  const slp = {id: 75, x: 46048.001 / k, y: 18156.228 / k, padstack: 'SLP', net: '54_N'};
  const pair = {id: 74, x: 46048.001 / k, y: 18556.228 / k, padstack: 'SLP', net: '54_P'};
  const targetShape = [{id: 4, layer: 'L2', net: '54_N', area: 100, centroid: {x: pth.x, y: pth.y}}];
  const strict = rule('400 µm', 'L2', 'Shape', 100, {hdiSearchRadiusMm: 0.025, differentialCenterDistance: 400 / k});
  const result = P.checkSpecialShapedCopper([pth, slp, pair], targetShape, [strict])[0];
  assert.ok(result.associationFailed && result.hdiAssociationDistance * k > 25);
  assert.match(result.associationSummary, /0\.98429134 mil/);
  assert.ok(!P.checkSpecialShapedCopper([pth, slp, pair], targetShape, [strict])[0].pass, '未擅自放宽搜索距离');
  assert.ok(P.checkSpecialShapedCopper([pth, slp, pair], targetShape, [{...strict, hdiSearchRadiusMm: 0.02501}])[0].pass);
  console.log('PASS 搜索距离严格判定，边界异常提示保留足够精度');
}
