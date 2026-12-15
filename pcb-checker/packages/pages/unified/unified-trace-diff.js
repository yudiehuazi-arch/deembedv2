/* 综合差分：按单项页原始层名比较，并对缺失长度和歧义保留保护。 */
const UnifiedTraceDiff = (() => {
  const defaultSuffixes = '_P,_N;+,-';
  function parsePairs(text, separator, label) {
    if (typeof text !== 'string') throw new Error(label + '必须是文本');
    return text.split(separator).filter(part => part.trim()).map(part => {
      const pair = part.split(/[,，\t]/).map(x=>x.trim());
      if (pair.length !== 2 || !pair[0] || !pair[1] || pair[0] === pair[1]) throw new Error(label + '每组必须填写两个不同的值');
      return {pos:pair[0],neg:pair[1]};
    });
  }
  function validate(suffixes, manual) {
    const suffixPairs = parsePairs(suffixes, /[;；\n]+/, '差分后缀');
    const manualPairs = parsePairs(manual, /\r?\n/, '手动差分对');
    const used = new Set();
    for (const pair of manualPairs) {
      if (used.has(pair.pos) || used.has(pair.neg)) throw new Error('手动差分网络不能重复使用');
      used.add(pair.pos); used.add(pair.neg);
    }
    return {suffixPairs, manualPairs, used};
  }
  function pairGroups(traces, metrics, text, config) {
    const byName = new Map(), lengths = new Map([...metrics.lengths].map(([key, values]) => [key,values.slice()]));
    const strict = metrics.recognized > 0 || /^\s*Item\s+\d+/im.test(text || '');
    traces.forEach(t => {
      const name = String(t.net || '');
      const key = JSON.stringify([String(t.id),t.net,t.layer]);
      const values = lengths.get(key), length = strict ? (values && values.length ? values.shift() : NaN) : t.length / (metrics.scale || 1);
      if (!byName.has(name)) byName.set(name,[]);
      byName.get(name).push({layer:t.layer,length});
    });
    const auto = TraceEngine.detectPairs([...byName.keys()].filter(name => !config.used.has(name)),config.suffixPairs);
    const pairs = config.manualPairs.concat(auto.pairs), missing = pairs.filter(p => !byName.has(p.pos) || !byName.has(p.neg)).length;
    return {pending:missing + auto.ambiguous.length, pairs:pairs.filter(p => byName.has(p.pos) && byName.has(p.neg)).map(p => ({
      base:JSON.stringify([p.pos,p.neg]), pos:p.pos, neg:p.neg, P:byName.get(p.pos), N:byName.get(p.neg)
    }))};
  }
  function layerGroups(p, n) {
    const layers = new Map();
    [['P',p],['N',n]].forEach(([side,traces]) => traces.forEach(t => {
      const alias = String(t.layer || '');
      if (!layers.has(alias)) layers.set(alias,{alias,names:new Set(), P:[], N:[]});
      const group = layers.get(alias); group.names.add(t.layer); group[side].push(t.length);
    }));
    return layers;
  }
  function layerCheck(base, label, group, globalTolerance, scale) {
    const names = [...group.names], layer = names[0] || '未知层';
    if (!group.alias || names.some(n => !n || n === 'UNKNOWN_LAYER')) return null;
    const rules = new Set(names.map(n => findUnifiedTraceLayerRule(n,State.rules.traceLayers)).filter(Boolean));
    if (rules.size > 1) return null;
    // 多个同物理层规则但无法唯一命中时，不能回退全局阈值。
    if (names.some(n => !findUnifiedTraceLayerRule(n,State.rules.traceLayers)) && State.rules.traceLayers.filter(r => unifiedTraceLayerAlias(r.layer) === group.alias).length > 1) return null;
    if ([...group.P,...group.N].some(v => !Number.isFinite(v) || v < 0)) return null;
    const p = group.P.reduce((a,b)=>a+b,0), n = group.N.reduce((a,b)=>a+b,0);
    if (!Number.isFinite(p) || !Number.isFinite(n)) return null;
    const rule = [...rules][0], tol = rule && rule.diffLayerTol != null ? Number(rule.diffLayerTol) : globalTolerance;
    const missing = !group.P.length ? 'P 缺该层' : !group.N.length ? 'N 缺该层' : '';
    const netLens = new Map([['P',group.P.length ? new Map([[layer,p]]) : new Map()],['N',group.N.length ? new Map([[layer,n]]) : new Map()]]);
    const single = TraceEngine.computePairDiff({pos:'P',neg:'N'},netLens,{layerTol:tol/scale,checkTotal:false}).rows[0];
    const diff = single.diff * scale, pass = !single.exceed;
    return {id:JSON.stringify(['diff-layer',base,group.alias]),category:'trace',categoryName:'走线检查',
      target:label,targetType:'差分对',layer,item:'差分逐层线长差',
      actual:`P=${fmt(p*scale)} / N=${fmt(n*scale)} ，差 ${fmt(diff)} mil`,rule:`≤ ${fmt(tol)} mil`,pass,
      deviation:pass ? '0 mil' : `超差 +${fmt(diff-tol)} mil`,
      reason:pass ? (missing ? `数值符合；层分布不一致：${missing}` : '该层差分线长平衡') : `该层 P/N 线长差 ${fmt(diff)} mil 超过逐层允许值 ${fmt(tol)} mil${missing ? '；层分布不一致：' + missing : ''}`,objId:base, missing};
  }
  function totalCheck(base,label,p,n,tolerance,scale) {
    if ([...p,...n].some(t => !Number.isFinite(t.length) || t.length < 0)) return null;
    const totalP = p.reduce((s,t)=>s+t.length,0), totalN = n.reduce((s,t)=>s+t.length,0);
    if (!Number.isFinite(totalP) || !Number.isFinite(totalN)) return null;
    const netLens = new Map([['P',new Map([['total',totalP]])],['N',new Map([['total',totalN]])]]);
    const single = TraceEngine.computePairDiff({pos:'P',neg:'N'},netLens,{totalTol:tolerance/scale,checkLayer:false});
    const diff = single.total.diff * scale, pass = !single.total.exceed;
    return {id:JSON.stringify(['diff-total',base]),category:'trace',categoryName:'走线检查',target:label,
      targetType:'差分对',layer:'所有层合计',item:'差分总线长差',
      actual:`总P=${fmt(totalP*scale)} / 总N=${fmt(totalN*scale)} ，差 ${fmt(diff)} mil`,rule:`≤ ${fmt(tolerance)} mil`,pass,
      deviation:pass ? '0 mil' : `总超差 +${fmt(diff-tolerance)} mil`,reason:pass ? '差分网络总长匹配合格' : `所有层总 P/N 线长差 ${fmt(diff)} mil 超过总长允许值 ${fmt(tolerance)} mil`,objId:base};
  }
  function run(traces,metrics,text,options) {
    const result = {checks:[],pending:0};
    if (!options.layer && !options.total) return result;
    let config;
    try { config = validate($('cfgTraceSuffixPairs').value, $('cfgTraceManualPairs').value); }
    catch (_) { result.pending++; return result; }
    const groups = pairGroups(traces,metrics,text,config); result.pending += groups.pending;
    groups.pairs.forEach(pair => {
      const p = pair.P, n = pair.N;
      const label = `差分对 ${pair.pos} / ${pair.neg}`;
      if (options.layer) layerGroups(p,n).forEach(group => {
        const row = layerCheck(pair.base,label,group,options.layerTol,metrics.scale || 1);
        if (row) {
          result.checks.push(row);
          if (row.missing) result.checks.push(Object.assign({},row,{id:JSON.stringify(['diff-layer-mismatch',pair.base,group.alias]),item:'差分层分布一致性',pass:false,deviation:row.missing,reason:`层分布不一致：${row.missing}`}));
        } else result.pending++;
      });
      if (options.total) {
        const row = totalCheck(pair.base,label,p,n,options.totalTol,metrics.scale || 1);
        if (row) {
          result.checks.push(row);
        } else result.pending++;
      }
    });
    return result;
  }
  return {run, validate, defaultSuffixes};
})();
