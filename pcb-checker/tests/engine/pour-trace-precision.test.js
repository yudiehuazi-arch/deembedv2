'use strict';
const assert=require('assert');
const {parsePcbElements}=require('../../packages/engines/pour');
function close(actual,expected){assert(Math.abs(actual-expected)<Math.max(1,Math.abs(expected))*1e-12,`${actual} != ${expected}`)}
const item=(id,body)=>`Item ${id} < Trace >\n  Subset: Top\n  Net: A\n${body}\n~~~~~~~~\n`;
const arc=(end,dir)=>`  Arc seg: xy [+2e0, 0] xy [${end}] Width (0)\n    Center-xy: [0e0, 0] Radius (2e0) ${dir}`;
const text=item(1,arc('0, +2e0','CCW'))+item(2,arc('0, 2e0','CW'))+item(3,arc('2, 0','CCW'))+
 item(4,'  Length: +1.2e-3\n  Seg: xy [+1e-3, -2e-3] xy [3e-3, -2e-3] Width (0)')+
 `Item 5 < Via >\n  Origin-xy: [+1e-3, -2e-3]\n  Circle Drill: 0e0\n  Net: GND\n~~~~~~~~\n`;
for(const [unit,scale] of [['mil',1],['micron',1/25.4],['mm',1/0.0254]]){
 const data=parsePcbElements(text,unit);assert.strictEqual(data.traces.length,4,unit);
 close(data.traces[0].length,Math.PI*scale);close(data.traces[1].length,3*Math.PI*scale);close(data.traces[2].length,4*Math.PI*scale);
 close(data.traces[0].segments[0].len,Math.PI*scale);close(data.traces[3].length,0.0012*scale);
 close(data.traces[3].segments[0].len,0.002*scale);assert.strictEqual(data.traces[3].width,0);
 close(data.vias[0].x,0.001*scale);close(data.vias[0].y,-0.002*scale);assert.strictEqual(data.vias[0].drill,0);
}
const bad=item(10,'  Length: 1e309\n  Seg: xy [0, 0] xy [1, 0] Width (1)')+item(11,'  Seg: xy [0, 0] xy [1e309, 0] Width (1)')+`Item 12 < Via >\n  Origin-xy: [1e309, 0]\n~~~~~~~~\n`;
assert.strictEqual(parsePcbElements(bad).traces.length,0);assert.strictEqual(parsePcbElements(bad).vias.length,0);
console.log('PASS 铜皮共享解析器：科学计数、零值、弧长及 mil/mm/µm 缩放');
