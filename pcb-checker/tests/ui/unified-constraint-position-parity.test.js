'use strict';
const assert=require('assert'),{openPage,tick}=require('../helpers/open-page');
(async()=>{const s=openPage('copper.html',{syncCheck:true}),u=openPage('unified.html',{syncCheck:true,unifiedFixtureUnit:'mil'});await tick(100);
try {const sw=s.w,sd=s.d,w=u.w,d=u.d,alerts=[];w.alert=x=>alerts.push(x);
 const via={id:1,type:'via',origin:[0,0],net:'SIG',traceConnected:true,padstack:'X_SIG_L5_L7',traceLayers:['L5','L7']};
 const shape={id:2,type:'shape',circle:true,center:[0.1,0],radius:10,set:'Route Keepout',subset:'L5',head:'Route Keepout'};
 const rule={kind:'其他',title:'L5-L7',matchMode:'connections-trace-layers',constraints:[{cat:'反焊盘尺寸',name:'反焊盘半径',unit:'mil',values:{L5:'10'}}]};
 sw.S.sets=[rule];sw.S.scheme='product';sw.S.stack=7;sw.UI.items=[via,shape];sd.getElementById('inpN').value='7';sd.getElementById('posTolUnit').value='mil';sd.getElementById('valTolUnit').value='mil';sd.getElementById('valTol').value='0.01';
 w.State.rules.constraintSets=[rule];d.getElementById('cfgLayerCount').value='7';d.getElementById('cfgAntiPadTol').value='0.01';
 const parse=w.CopperCheck.parseBoardItems;w.CopperCheck.parseBoardItems=()=>[via,shape];
 for(const [pos,expected] of [[0,false],[0.05,false],[0.15,true]]) {
  sd.getElementById('posTol').value=String(pos);sw.runCheck();
  d.getElementById('cfgConstraintPosTol').value=String(pos);const rows=w.runCopperEngine({tConstraint:'data'});
  const source=sw.UI.result.groups[0].rows.find(r=>r.checkType==='反焊盘尺寸'&&r.layer===5);
  const actual=rows.find(r=>r.item==='反焊盘尺寸'&&r.layer==='L5');
  assert.strictEqual(source.status==='符合',expected);assert.strictEqual(actual.pass,expected);
 }
 d.getElementById('cfgConstraintPosTol').value='';assert.strictEqual(w.runCopperEngine({tConstraint:'data'}).length,0);assert(w.State.results.copper.uncheckedReason.includes('容差'));
 d.getElementById('cfgConstraintPosTol').value='0';w.exportConstraintJsonPrompt();const snapshot=JSON.parse(d.getElementById('txtModalExportContent').value);assert.strictEqual(snapshot.posTol,0);
 d.getElementById('cfgConstraintPosTol').value='1';w.handleConstraintJsonFile({target:{files:[new w.File([JSON.stringify(snapshot)],'r.json')],value:''}});await tick(100);assert.strictEqual(d.getElementById('cfgConstraintPosTol').value,'0');
 const master=w.eval('UnifiedMasterRules').capture();assert.strictEqual(master.constraintPosTol,0);d.getElementById('cfgConstraintPosTol').value='3';w.eval('UnifiedMasterRules').apply(master);assert.strictEqual(d.getElementById('cfgConstraintPosTol').value,'0');
 delete master.constraintPosTol;d.getElementById('cfgConstraintPosTol').value='3';w.eval('UnifiedMasterRules').apply(master);assert.strictEqual(d.getElementById('cfgConstraintPosTol').value,'0.05');
 w.CopperCheck.parseBoardItems=parse;assert.deepStrictEqual(alerts,[]);assert.deepStrictEqual(s.errors,[]);assert.deepStrictEqual(u.errors,[]);
 console.log('PASS 约束位置容差跨页几何对拍、零值及快照往返');
}finally{s.close();u.close()}})().catch(e=>{console.error(e);process.exitCode=1});
