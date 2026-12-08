'use strict';
const assert = require('assert');
const P = require('../../packages/engines/pour');
const units = { mil: 1, inch: 1000, micron: 1 / 25.4, mm: 1 / 0.0254, cm: 1 / 0.00254 };
function input(scale) {
  const n = x => String(Number((x / scale).toFixed(10)));
  const a = x => String(Number((x / (scale * scale)).toFixed(10)));
  return `Item 1 < Shape >
Set: Shape
Subset: L2
Net: GND
Area: ${a(400)}
Exterior Boundary:
  Seg: xy [${n(0)}, ${n(0)}] xy [${n(20)}, ${n(0)}]
  Seg: xy [${n(20)}, ${n(0)}] xy [${n(20)}, ${n(20)}]
  Seg: xy [${n(20)}, ${n(20)}] xy [${n(0)}, ${n(20)}]
  Seg: xy [${n(0)}, ${n(20)}] xy [${n(0)}, ${n(0)}]
Item 2 < Via >
Origin-xy: [${n(10)}, ${n(10)}]
Padstack Name: SIG
Net: SIG
Circle Drill: ${n(4)}
Item 3 < Trace >
Subset: L2
Net: SIG
Seg Length: ${n(20)}
Seg: xy [${n(0)}, ${n(10)}] xy [${n(20)}, ${n(10)}] Width (${n(2)})`;
}
function near(a, b, label) { assert.ok(Math.abs(a - b) < 0.0001, `${label}: ${a} != ${b}`); }
console.log('== 铜皮引擎导入单位换算 ==');
assert.throws(() => P.parsePcbElements(input(1), 'invalid-unit'), /不支持的铜皮数据单位/);
for (const [unit, scale] of Object.entries(units)) {
  const text = input(scale);
  const parsed = P.parsePcbElements(text, unit);
  assert.strictEqual(parsed.shapes.length, 1); assert.strictEqual(parsed.vias.length, 1); assert.strictEqual(parsed.traces.length, 1);
  near(parsed.shapes[0].area, 400, unit + ' area');
  near(parsed.shapes[0].bbox.maxX, 20, unit + ' shape');
  near(parsed.vias[0].x, 10, unit + ' via');
  near(parsed.vias[0].drill, 4, unit + ' drill');
  near(parsed.traces[0].segments[0].width, 2, unit + ' width');
  near(parsed.traces[0].length, 20, unit + ' length');
  const n = x => String(Number((x / scale).toFixed(10)));
  const curved = P.parsePcbElements(`Item 5 < Shape >
Subset: L2
Exterior Boundary:
  Arc seg: xy [${n(20)}, ${n(10)}] xy [${n(20)}, ${n(10)}]
    Center-xy: [${n(10)}, ${n(10)}] Radius (${n(10)}) CCW
Void:
  Arc seg: xy [${n(15)}, ${n(10)}] xy [${n(15)}, ${n(10)}]
    Center-xy: [${n(10)}, ${n(10)}] Radius (${n(5)}) CCW`, unit).shapes[0];
  near(curved.arcs[0].radius, 10, unit + ' exterior arc');
  near(curved.voids[0].arcs[0].radius, 5, unit + ' void arc');
  near(curved.bbox.maxX, 20, unit + ' arc bbox');
  assert.ok(curved.area > 230 && curved.area < 240, unit + ' computed copper area with void');
  const result = P.runAllCopperChecks(text, { dataUnit: unit, viaCoverageRules: [{ padstack: 'SIG', layers: 'L2', coverageRadius: 1 }],
    specialShapeTemplates: [], traceMarginRules: [], smallCopperAreaThreshold: 100, minArcRadius: 1 });
  assert.strictEqual(result.summary.totalShapes, 1);
  assert.strictEqual(result.results.all.find(r => r.checkCategory === 'via_coverage').pass, true);
  console.log('  PASS  ' + unit + ' 输入统一规范化为 mil / sq mil 并保持判定');
}
