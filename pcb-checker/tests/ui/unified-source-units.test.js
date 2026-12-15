'use strict';
const assert=require('assert');const {openPage,tick}=require('../helpers/open-page');
(async()=>{const c=openPage('unified.html',{syncCheck:true});await tick(100);try{
 const {w,d}=c, $=id=>d.getElementById(id);const units={mil:1,micron:1/25.4,mm:1/0.0254};
 for(const key of ['trace','constraint','dfmFanout','pour']) { assert.strictEqual($('dataUnit_'+key).value,''); w.State.dataInputs[key].text='Item 1 < Via >\nOrigin-xy: [1,2]'; }
 w.runMasterInspection();
 for(const key of ['trace','copper','dfm','fanout','pour']) {assert.strictEqual(w.State.results[key].pass,null,key);assert(w.State.results[key].uncheckedReason.includes('源数据单位'),key);}
 assert.strictEqual(w.State.allChecks.length,0);w.exportUnifiedCSV();assert($('txtModalExportContent').value.includes('源数据单位'));
 for(const key of ['trace','constraint','dfmFanout','pour']) w.State.dataInputs[key].text='';

 const number=(v,scale)=>String(Number((v/scale).toFixed(10)));
 const data=scale=>{const n=v=>number(v,scale),a=v=>number(v,scale*scale);return `Item 1 < Via >\nOrigin-xy: [${n(10)}, ${n(10)}]\nNet: SIG_P\nPadstack Name: SIG_L1_L2\nCircle Drill: ${n(4)}\nConnections:\n  Trace: Top\n~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~\nItem 2 < Via >\nOrigin-xy: [${n(20)}, ${n(10)}]\nNet: GND\nPadstack Name: GND_L1_L2\nCircle Drill: ${n(4)}\n~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~\nItem 3 < Trace >\nSubset: Top\nNet: SIG_P\nSeg Length: ${n(20)}\nSeg: xy [${n(0)},${n(10)}] xy [${n(20)},${n(10)}] Width (${n(2)})\n~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~\nItem 4 < Shape >\nSet: Shape\nSubset: Top\nNet: GND\nArea: ${a(400)}\nExterior Boundary:\nSeg: xy [${n(0)},${n(0)}] xy [${n(20)},${n(0)}]\nSeg: xy [${n(20)},${n(0)}] xy [${n(20)},${n(20)}]\nSeg: xy [${n(20)},${n(20)}] xy [${n(0)},${n(20)}]\nSeg: xy [${n(0)},${n(20)}] xy [${n(0)},${n(0)}]\n~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~\n`};
 let base;
 for(const [unit,scale] of Object.entries(units)){
  for(const key of ['constraint','dfmFanout','pour'])$('dataUnit_'+key).value=unit;
  const text=data(scale);for(const key of ['constraint','dfmFanout','pour'])w.State.dataInputs[key].text=text;
  const ctx=w.buildInspectionContext();
  const board=w.CopperCheck.parseBoardItems(text,unit);const via=board.find(x=>x.type==='via');assert(Math.abs(via.origin[0]-10)<1e-7,unit+' constraint');
  const orig=w.DfmCheck.parseDfmItems;let dfm;w.DfmCheck.parseDfmItems=(txt,opts)=>{const parsed=orig(txt,opts);if(opts)dfm=parsed;return parsed};const dr=w.runDfmEngine(ctx);w.DfmCheck.parseDfmItems=orig;
  assert(dfm.vias.length);assert(Math.abs(dfm.vias[0].origin[0]-10)<1e-7,unit+' dfm');
  const missingDrill=w.DfmCheck.parseDfmItems(text.replace(/Circle Drill: [^\n]+/g,''),{sourceScale:scale});
  assert(Math.abs(missingDrill.vias[0].finishDrill-3.94)<1e-10,unit+' 默认完成孔径应按 mil，不能二次缩放');
  assert(Math.abs(missingDrill.vias[0].padRing-(missingDrill.vias[0].padDiameter-3.94)/2)<1e-10,unit+' 默认环宽');
  const inspect=w.FanoutChecker.runFanoutInspection;let fanout;w.FanoutChecker.runFanoutInspection=(items,lib,opts)=>{fanout=items;return inspect(items,lib,opts)};const fr=w.runFanoutEngine(ctx);w.FanoutChecker.runFanoutInspection=inspect;
  assert(fanout.vias.length);assert(Math.abs(fanout.vias[0].x-10)<1e-7,unit+' fanout');
  w.State.rules.pourRule1=[{padstack:'SIG',layers:'Top',radius:1}];w.State.rules.specialShapeTemplates=[];w.State.rules.pourRule3=[];
  const pr=w.runPourEngine(ctx);assert(ctx.parsedPour.shapes.length);assert(Math.abs(ctx.parsedPour.shapes[0].area-400)<1e-5,unit+' pour');
  const state={dfm:dr.map(x=>[x.item,x.pass]),fanout:fr.map(x=>[x.item,x.pass]),pour:pr.map(x=>[x.item,x.pass])};
  if(base)assert.deepStrictEqual(JSON.parse(JSON.stringify(state)),base,unit);else base=JSON.parse(JSON.stringify(state));
 }
 for(const [unit,scale] of [['inch',1000],['cm',1/0.00254]]){
  $('dataUnit_dfmFanout').value=unit;$('dataUnit_pour').value=unit;const text=data(scale);w.State.dataInputs.dfmFanout.text=text;w.State.dataInputs.pour.text=text;
  const ctx=w.buildInspectionContext();assert(Math.abs(ctx.parsedPour.shapes[0].area-400)<0.01,unit+' 面积');
  const rows=w.runDfmEngine(ctx);assert.deepStrictEqual(JSON.parse(JSON.stringify(rows.map(x=>[x.item,x.pass]))),base.dfm,unit+' DFM');
  const fan=w.runFanoutEngine(ctx);assert.deepStrictEqual(JSON.parse(JSON.stringify(fan.map(x=>[x.item,x.pass]))),base.fanout,unit+' 扇出');
  const pour=w.runPourEngine(ctx);assert.deepStrictEqual(JSON.parse(JSON.stringify(pour.map(x=>[x.item,x.pass]))),base.pour,unit+' 铜皮');
 }
 assert(!$('dataUnit_constraint').querySelector('option[value=inch]'));
 w.loadUnifiedSampleData();assert(w.State.allChecks.length);$('dataUnit_pour').value='mm';$('dataUnit_pour').dispatchEvent(new w.Event('change',{bubbles:true}));
 assert.strictEqual(w.State.allChecks.length,0);assert(w.State.results.pour.unchecked);assert.strictEqual(w.State.elements.shapes.length,0);
 assert.deepStrictEqual(c.errors,[]);console.log('PASS 约束、DFM、扇出、铜皮源单位换算与 mil 对拍，切换单位旧结果失效');
}finally{c.close()}})().catch(e=>{console.error(e);process.exitCode=1});
