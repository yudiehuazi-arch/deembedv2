'use strict';
const assert = require('assert');
const {openPage,tick} = require('../helpers/open-page');
(async () => {
  const c=openPage('unified.html',{syncCheck:true}); await tick(100);
  try {
    const {w,d}=c, alerts=[]; w.alert=m=>alerts.push(String(m));
    w.State.rules.fanoutSchemes=[{id:'old',name:'old',tag:'test',unit:'mil',extra:'keep',vias:[
      {x:0,y:0,role:'Signal',type:'signal',padstack:'SIG',net:'NET_P',drill:0.12345},
      {x:1.23456789,y:-0.00002,role:'GND',type:'gnd',padstack:'GND',net:'GND',drill:1.23456}]}];
    w.openFanoutSchemeModal(0);
    const txt=d.getElementById('modalFanoutViaTxt'), before=JSON.stringify(w.State.rules.fanoutSchemes);
    assert(txt.value.includes('1.23456789')); assert(txt.value.includes('Circle Drill: 1.23456'));
    txt.value=''; w.parseModalFanoutViaTxt(); w.saveFanoutSchemeFromModal();
    assert.strictEqual(JSON.stringify(w.State.rules.fanoutSchemes),before); assert(alerts.length);
    w.setFanoutViaInputMode('table'); assert.strictEqual(d.getElementById('pnlFanoutViaModeTable').style.display,'none');
    txt.value='Item 1 < Via >\nOrigin-xy: [0, 0]\nPadstack Name: SIG\nNet: SIG\n\nItem 2 < Via >\nPadstack Name: GND\nNet: GND';
    w.parseModalFanoutViaTxt(); w.saveFanoutSchemeFromModal(); assert.strictEqual(JSON.stringify(w.State.rules.fanoutSchemes),before);
    txt.value='Item 1 < Via >\nOrigin-xy: [1e2, -2.5]\nPadstack Name: SIG\nNet: NET_P\nCircle Drill: 0.12345\n\nItem 2 < Via >\nOrigin-xy: [101.23456789, -2.50002]\nPadstack Name: GND\nNet: GND\nCircle Drill: 1.23456';
    assert(w.parseModalFanoutViaTxt()); w.setFanoutViaInputMode('table');
    const x=d.querySelector('#tblModalFanoutViasBody tr:nth-child(2) input[type=number]');
    x.value=''; x.dispatchEvent(new w.Event('input',{bubbles:true})); w.saveFanoutSchemeFromModal(); assert.strictEqual(JSON.stringify(w.State.rules.fanoutSchemes),before);
    x.value='1.23456789'; x.dispatchEvent(new w.Event('input',{bubbles:true}));
    w.setFanoutViaInputMode('txt'); assert(txt.value.includes('1.23456789')); assert(txt.value.includes('Circle Drill: 1.23456'));
    w.setFanoutViaInputMode('table'); w.saveFanoutSchemeFromModal();
    const scheme=w.State.rules.fanoutSchemes[0]; assert.strictEqual(scheme.extra,'keep'); assert.strictEqual(scheme.unit,'mil');
    assert.strictEqual(scheme.vias[1].x,1.23456789); assert.strictEqual(scheme.vias[1].rawX,scheme.vias[1].x); assert.strictEqual(scheme.vias[1].drill,1.23456); assert.strictEqual(scheme.vias[0].net,'NET_P');
    assert.deepStrictEqual(c.errors,[]); console.log('PASS 综合扇出手动编辑单位、无损模式切换、不完整数据与空坐标保护');
  } finally {c.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
