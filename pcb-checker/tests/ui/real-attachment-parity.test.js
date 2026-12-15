'use strict';
// 附件由用户本地提供；不得将大文件加入仓库。铜皮 7z 需先解压到同一目录。
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const {openPage, tick} = require('../helpers/open-page');
const dir = process.env.PCB_CHECKER_FIXTURES_DIR || '';
const get = name => path.join(dir, name);
const available = names => dir && names.every(name => fs.existsSync(get(name)));
const text = name => fs.readFileSync(get(name), 'utf8');
const json = name => JSON.parse(text(name));

async function copper() {
  const names = ['Data_02_via_RKO.txt', 'rule_json_02-RKO.json'];
  if (!available(names)) return console.log('SKIP 真实约束数据或规则未提供');
  const s=openPage('copper.html',{syncCheck:true}), u=openPage('unified.html',{syncCheck:true});
  await tick(100);
  try {
    const raw=text(names[0]), rules=json(names[1]), sw=s.w, sd=s.d, uw=u.w, ud=u.d;
    sw.S.sets=JSON.parse(JSON.stringify(rules.sets)); sw.S.stack=rules.layerCount; sw.S.scheme=rules.scheme;
    sd.getElementById('inpN').value=rules.layerCount; sw.CopperApp.reexpandAll();
    sw.UI.items=sw.CopperCheck.parseBoardItems(raw,'micron');
    sd.getElementById('posTol').value='0.05'; sd.getElementById('posTolUnit').value='mil';
    sd.getElementById('valTol').value='0.01'; sd.getElementById('valTolUnit').value='mil'; sw.runCheck();
    const expected=[]; let noConnection=0, noLayerRule=0;
    for (const group of sw.UI.result.groups) for (const row of group.rows) {
      if (row.status === '符合' || row.status === '不符合') expected.push({id:group.via.id, item:row.checkType, pass:row.status==='符合'});
      else if (row.enabled && row.reason === '无连接记录') noConnection++;
      else if (row.enabled && row.reason === '该层无约束') noLayerRule++;
    }
    ud.getElementById('dataUnit_constraint').value='micron'; ud.getElementById('cfgAntiPadTol').value='0.01';
    uw.eval('UnifiedMasterRules').apply({sets:rules.sets, layerCount:rules.layerCount});
    const actual=uw.runCopperEngine({tConstraint:raw}); assert.strictEqual(actual.length,expected.length);
    expected.forEach((x,i)=>{assert.strictEqual(actual[i].objId,x.id); assert.strictEqual(actual[i].item,x.item); assert.strictEqual(actual[i].pass,x.pass);});
    assert.deepStrictEqual([noConnection,noLayerRule],[8,862]);assert.strictEqual(uw.State.results.copper.noConnectionCount,noConnection);assert.strictEqual(uw.State.results.copper.pendingCopperCount,noLayerRule);
    assert.deepStrictEqual(s.errors, []); assert.deepStrictEqual(u.errors, []);
    console.log(`PASS 真实约束单项与综合逐项对拍：${actual.length} 项；未检查：无连接记录 ${noConnection}、该层无约束 ${noLayerRule}；测试位置/数值容差 0.05/0.01 mil`);
  } finally {s.close();u.close();}
}

async function trace() {
  const names = ['Data_01_trace.txt', 'rule_json_01-trace.json'];
  if (!available(names)) return console.log('SKIP 真实走线数据或规则未提供');
  const c=openPage('index.html',{syncCheck:true}), u=openPage('unified.html',{syncCheck:true}); await tick(100);
  try {
    const {w,d}=c, app=w.TraceApp, rules=json(names[1]), raw=text(names[0]), uw=u.w, ud=u.d;
    app.S.rawText=raw; app.S.fileName=names[0]; app.handleText(); app.applyRulePack(rules);
    // 用户确认数据和规则源单位为 µm，明确覆盖附件中错误的 mil 标记。
    d.getElementById('selUnit').value='micron'; d.getElementById('selUnit').dispatchEvent(new w.Event('change'));
    w.runCheck(); assert(app.S.checkRes); assert.strictEqual(app.S.unit,'micron');
    assert.strictEqual(app.S.records.length,171); assert.strictEqual(app.S.checkRes.recViol.size,121);
    ud.getElementById('dataUnit_trace').value='micron'; ud.getElementById('cfgTraceImportUnit').value='micron';
    ud.getElementById('cfgCheckLayerDiff').checked=false; ud.getElementById('cfgCheckTotalDiff').checked=false;
    uw.confirm=message => { assert.match(message,/文件标记 mil/); return true; };
    uw.handleTraceRulesFile({target:{files:[new uw.File([JSON.stringify(rules)],'trace.json')],value:''}}); await tick(100);
    assert.strictEqual(Number(ud.getElementById('cfgTraceTol').value),rules.tol*(1/25.4));
    uw.State.dataInputs.trace.text=raw;
    const result=uw.runTraceEngine(uw.buildInspectionContext()); let widths=0,lengths=0,arcs=0;
    for (const rec of app.S.records) {
      const failure=app.S.checkRes.recViol.get(rec.idx), rows=result.filter(x=>String(x.objId)===String(rec.item));
      for (const row of rows) {
        if (row.item==='出线层线宽组合顺序') {assert.strictEqual(row.pass,!(failure&&failure.width),rec.item+' 线宽'); widths++;}
        if (row.item==='总线长') {assert.strictEqual(row.pass,!(failure&&failure.length),rec.item+' 长度'); lengths++;}
      }
      const arcRows=rows.filter(x=>x.item==='最小圆弧半径'||x.item==='圆弧半径');
      if (arcRows.length) {assert.strictEqual(arcRows.every(x=>x.pass),!(failure&&failure.radius),rec.item+' 半径');arcs+=arcRows.length;}
    }
    assert.deepStrictEqual([widths,lengths,arcs],[171,171,538]); assert.strictEqual(uw.State.results.trace.uncheckedCount,0);
    // 综合差分阈值 1 mil = 单项页 25.4 µm，复用单项配对及数值引擎逐项对拍。
    ud.getElementById('cfgCheckLayerDiff').checked=true; ud.getElementById('cfgCheckTotalDiff').checked=true;
    ud.getElementById('cfgDiffLayerTol').value='1'; ud.getElementById('cfgDiffTol').value='1';
    uw.State.rules.traceLayers.forEach(rule=>rule.diffLayerTol=1);
    const diff=uw.runTraceEngine(uw.buildInspectionContext());
    const pairs=w.TraceEngine.detectPairs([...app.S.netLens.keys()],[{pos:'_P',neg:'_N'},{pos:'+',neg:'-'}]).pairs;
    for (const pair of pairs) {
      const expected=w.TraceEngine.computePairDiff(pair,app.S.netLens,{layerTol:25.4,totalTol:25.4});
      const rows=diff.filter(x=>x.target===`差分对 ${pair.pos} / ${pair.neg}`);
      for (const layer of expected.rows) assert.strictEqual(rows.find(x=>x.item==='差分逐层线长差' && x.layer===layer.layer).pass,!layer.exceed,`${pair.base} ${layer.layer}`);
      assert.strictEqual(rows.find(x=>x.item==='差分总线长差').pass,!expected.total.exceed,pair.base+' 总长');
    }
    assert.strictEqual(diff.filter(x=>x.item==='差分总线长差').length,pairs.length);
    assert.deepStrictEqual(c.errors, []); assert.deepStrictEqual(u.errors, []);
    console.log(`PASS 真实走线 µm 单项与综合逐项对拍：${widths} 线宽、${lengths} 长度、${arcs} 圆弧、${pairs.length} 差分对；差分测试容差 25.4 µm`);
  } finally {c.close();u.close();}
}

async function dfm() {
  const names = ['Data_03_via_segment.txt', 'rule_json_03-DFM.json'];
  if (!available(names)) return console.log('SKIP 真实 DFM 数据或规则未提供');
  const s = openPage('dfm.html', {syncCheck:true}), u = openPage('unified.html', {syncCheck:true});
  await tick(100);
  try {
    const raw = text(names[0]), rules = json(names[1]);
    s.w.DfmRuleConfig.loadFromObject(rules); s.w.loadTextData(raw, names[0]); s.w.runCheck(true);
    const direct = s.w.DfmApp.State.checkResult; assert(direct);
    u.d.getElementById('dataUnit_dfmFanout').value = 'micron';
    u.w.eval('UnifiedMasterRules').apply(rules);
    const actual = u.w.runDfmEngine({tDfmFanout:raw});
    const expected = direct.defectPairs.map(x => `dfm_pair_${x.via.id}_${x.trace.id}`)
      .concat(direct.padPairDefects.map(x => `dfm_pad_pair_${x.gndVia.id}_${x.sigVia.id}`),
        direct.viaCenterDefects.map(x => `dfm_center_${x.type}_${x.viaA.id}_${x.viaB.id}`)).sort();
    assert.deepStrictEqual(Array.from(actual, x => x.id).sort(), Array.from(expected));
    for (const x of direct.padPairDefects) {
      const row = actual.find(item => item.id === `dfm_pad_pair_${x.gndVia.id}_${x.sigVia.id}`);
      assert(Math.abs(parseFloat(row.actual) - x.padAirgap) < 1e-8);
      assert(Math.abs(parseFloat(row.rule.slice(1)) - x.threshold) < 1e-8);
    }
    assert.deepStrictEqual(s.errors, []); assert.deepStrictEqual(u.errors, []);
    console.log(`PASS 真实 DFM 单项与综合缺陷逐项对拍：${actual.length} 条`);
  } finally {s.close(); u.close();}
}

async function fanout() {
  const names = ['Data_03_via_segment.txt', 'rule_json_04-fanout.json'];
  if (!available(names)) return console.log('SKIP 真实扇出数据或规则未提供');
  const s = openPage('fanout.html', {syncCheck:true}), u = openPage('unified.html', {syncCheck:true});
  await tick(100);
  try {
    const raw = text(names[0]), rules = json(names[1]), sd=s.d, sw=s.w, ud=u.d, uw=u.w;
    sd.getElementById('selFanoutDataUnit').value='micron'; sw.onFanoutDataUnitChange();
    sw.State.library.loadFromJSON(rules); sd.getElementById('inpDistTol').value='25.4';
    const poses=[[true,true,false],[false,false,false],[true,false,true],[true,true,true],[true,false,false],[false,true,false],[false,true,true],[false,false,true]];
    sd.getElementById('txtViaInput').value=raw;
    ud.getElementById('dataUnit_dfmFanout').value='micron'; ud.getElementById('cfgCenterDistTol').value='1';
    uw.State.rules.fanoutSchemes=rules.map(uw.eval('UnifiedFanoutSafety').normalize);
    let count=0;
    for (const [rotation,mirror,arbitrary] of poses) {
      sd.getElementById('chkAllowRotation').checked=rotation;sd.getElementById('chkAllowMirror').checked=mirror;sd.getElementById('chkAllowArbitraryRotation').checked=arbitrary;
      ud.getElementById('cfgFanoutRotation').checked=rotation;ud.getElementById('cfgFanoutMirror').checked=mirror;ud.getElementById('cfgFanoutArbitrary').checked=arbitrary;
      sw.executeFanoutCheck(); const expected=sw.State.clusters,actual=uw.runFanoutEngine({tDfmFanout:raw});
      assert.strictEqual(actual.length,expected.length);
      expected.forEach((cluster,i) => {
        const match=cluster.matchResult, row=actual[i];
        assert.strictEqual(row.pass,match.pass,`孔群 ${i} ${rotation}/${mirror}/${arbitrary}`);
        if(match.schemeName && match.schemeName !== '无') assert(row.actual.includes(match.schemeName),`方案 ${i}`);
      });
      count=actual.length;
    }
    assert.deepStrictEqual(s.errors, []); assert.deepStrictEqual(u.errors, []);
    console.log(`PASS 真实扇出单项与综合逐群对拍：${count} 群，8 种姿态开关；测试容差 25.4 µm`);
  } finally {s.close(); u.close();}
}

async function pour() {
  const names = ['Data_04_via_shape_RKO_soldmask_trace.txt', 'rule_json_05-shape-1207-1400.json'];
  if (!available(names)) return console.log('SKIP 真实铜皮数据或规则未提供');
  const s = openPage('pour.html', {syncCheck:true}), u = openPage('unified.html', {syncCheck:true});
  await tick(100);
  try {
    const raw=text(names[0]), rules=json(names[1]);
    s.w.applyRuleSnapshot(rules,false); s.w.setPourImportedText(raw,names[0],raw.length); s.w.executeCopperChecks();
    const expected=s.w.State.rawResults;
    u.d.getElementById('dataUnit_pour').value='micron'; u.w.eval('UnifiedPourImport').apply(rules);
    const actual=u.w.runPourEngine({tPour:raw}).map(x=>x.pourRecord);
    const clean=x=>JSON.stringify(x,(key,value)=>key==='_rawKey' ? undefined : value);
    assert.strictEqual(actual.length,expected.length);
    expected.forEach((x,i)=>assert.strictEqual(clean(actual[i]),clean(x),`铜皮结果 ${i}`));
    assert.deepStrictEqual(s.errors, []); assert.deepStrictEqual(u.errors, []);
    console.log(`PASS 真实铜皮单项与综合逐项对拍：${actual.length} 条`);
  } finally {s.close(); u.close();}
}
(async()=>{await trace(); await copper(); await dfm(); await fanout(); await pour();})().catch(error=>{console.error(error); process.exitCode=1;});
