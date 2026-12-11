'use strict';
const assert=require('assert'),fs=require('fs');
const {openPage,tick}=require('../helpers/open-page');
(async()=>{const ctx=openPage('unified.html',{syncCheck:true,unifiedFixtureUnit:'mil'});await tick(100);try{const {w,d}=ctx, safe=w.eval('UnifiedFanoutSafety');
 const txt='Item 1 < Via >\nOrigin-xy: [1000,1000]\nPadstack Name: SIG\nNet: A_P\nCircle Drill: 25.4\nItem 2 < Via >\nOrigin-xy: [1127,1000]\nPadstack Name: GND\nNet: GND\nCircle Drill: 50.8';
 d.getElementById('txtBatchFanoutInput').value=txt;w.parseBatchFanoutInput();assert(d.getElementById('btnConfirmBatchFanout').disabled);
 d.getElementById('batchFanoutUnit').value='micron';w.parseBatchFanoutInput();
 const s=w.eval('g_parsedBatchSchemes[0]');assert.strictEqual(s.unit,'mil');assert(Math.abs(s.vias[1].x-s.vias[0].x-5)<1e-10);assert(Math.abs(s.vias[0].drill-1)<1e-10);
 w.confirmBatchFanoutImport();const added=w.State.rules.fanoutSchemes.at(-1);assert.strictEqual(added.unit,'mil');assert(Math.abs(added.vias[1].x-added.vias[0].x-5)<1e-10);
 const normalized=safe.normalize({unit:'mm',vias:[{x:0.127,y:0,drill:0.0254}]});assert(Math.abs(normalized.vias[0].x-5)<1e-10);assert(Math.abs(normalized.vias[0].drill-1)<1e-10);
 assert.throws(()=>safe.normalize({unit:'furlong',vias:[]}),/不支持/);
 const alerts=[];w.alert=msg=>alerts.push(msg);const fileOf=obj=>new w.File([JSON.stringify(obj)],'schemes.json',{type:'application/json'});
 const prior=JSON.stringify(w.State.rules.fanoutSchemes);const input=obj=>({target:{files:[fileOf(obj)],value:'file'}});
 w.handleFanoutRulesFile(input({schemes:[added],geomTolMil:-1}));await tick(50);assert.strictEqual(JSON.stringify(w.State.rules.fanoutSchemes),prior);assert(alerts.length);
 for(const invalid of [{unit:'mil',vias:[]},{unit:'mil',vias:[{x:0,y:0,drill:-1}]},{unit:'',vias:[{x:0,y:0}]}]) {
  w.handleFanoutRulesFile(input({schemes:[invalid],centerDistTolMil:0}));await tick(50);assert.strictEqual(JSON.stringify(w.State.rules.fanoutSchemes),prior);
  w.importFanoutLibraryJSON(input({schemes:[invalid]}));await tick(50);assert.strictEqual(JSON.stringify(w.State.rules.fanoutSchemes),prior);
 }
 w.handleFanoutRulesFile(input({schemes:[],geomTolMil:0,centerDistTolMil:0}));await tick(50);
 assert.strictEqual(w.State.rules.fanoutSchemes.length,0);assert.strictEqual(w.State.fanoutExplicitlyCleared,true);assert.strictEqual(d.getElementById('cfgGeomTol').value,'0');assert.strictEqual(d.getElementById('cfgCenterDistTol').value,'0');
 w.runFanoutEngine({tDfmFanout:'Via data'});assert(w.State.results.fanout.unchecked);assert(w.State.results.fanout.uncheckedReason.includes('方案库为空'));
 w.State.rules.fanoutSchemes=[added];w.State.fanoutExplicitlyCleared=false;
 w.importFanoutLibraryJSON(input({schemes:[]}));await tick(50);assert.strictEqual(w.State.rules.fanoutSchemes.length,0);assert.strictEqual(w.State.fanoutExplicitlyCleared,true);

 const file=(process.env.PCB_CHECKER_FIXTURES_DIR ? require('path').join(process.env.PCB_CHECKER_FIXTURES_DIR, '04Fanout_via_rule.txt') : '');if(fs.existsSync(file)){const raw=fs.readFileSync(file,'utf8');const actual=safe.parseBatch(raw,0,'micron');const expected=w.FanoutChecker.parseMultiSchemeTxt(raw,0,'micron');assert.strictEqual(actual.length,expected.length);assert(actual.length>0);assert.strictEqual(actual.reduce((a,x)=>a+x.vias.length,0),expected.reduce((a,x)=>a+x.vias.length,0));
 for(let i=0;i<actual.length;i++){const source=expected[i].vias;const shift=Math.max(...source.map(v=>Math.max(Math.abs(v.rawX),Math.abs(v.rawY))))/25.4>200;const base=shift?(source.find(v=>v.type==='signal')||source[0]):{rawX:0,rawY:0};
  for(let j=0;j<source.length;j++){assert(Math.abs(actual[i].vias[j].x-(source[j].rawX-base.rawX)/25.4)<1e-9);assert(Math.abs(actual[i].vias[j].y-(source[j].rawY-base.rawY)/25.4)<1e-9);assert(Math.abs(actual[i].vias[j].drill-source[j].drill/25.4)<1e-9);}}
 console.log(`真实方案：${actual.length} 套，${actual.reduce((a,x)=>a+x.vias.length,0)} 孔，逐孔坐标及钻孔换算核验（按指定 µm 转 mil）`);}
 assert.deepStrictEqual(ctx.errors,[]);console.log('PASS 综合扇出批量单位、快照和精度保护');
}finally{ctx.close()}})().catch(e=>{console.error(e);process.exitCode=1});
