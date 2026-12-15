/* DFM 参数先验证；单项页快照不可静默丢弃综合页尚未支持的判据。 */
const UnifiedDfmSafety = (() => {
  const ids = {
    gndAirgap:'inpThresholdGnd', signalAirgap:'inpThresholdSignal', padPairAirgap:'inpThresholdPadPair',
    minCenterDistanceSameNet:'inpUnifiedSameNetCenter', minCenterDistanceDiffNet:'inpUnifiedDiffNetCenter',
    gndPadDiam:'inpGndPadDiam', signalPadDiam:'inpSignalPadDiam', gndFirstDrill:'inpGndDrillDiam',
    signalFirstDrill:'inpSignalDrillDiam', gndPadW:'inpUnifiedGndPadW', gndPadH:'inpUnifiedGndPadH',
    signalPadW:'inpUnifiedSigPadW', signalPadH:'inpUnifiedSigPadH', padCorner:'inpUnifiedPadCorner', padRotation:'inpUnifiedPadRot'
  };
  function capture() {
    const dfm = {};
    Object.entries(ids).forEach(([key,id]) => {
      const raw = $(id).value, n = Number(raw);
      if (!raw.trim() || !Number.isFinite(n) || (key !== 'padRotation' && n < 0)) throw new Error(`${id} 必须是${key === 'padRotation' ? '有限数' : '有限非负数'}`);
      if (/PadDiam|FirstDrill|PadW|PadH/.test(key) && n <= 0) throw new Error(`${id} 必须大于零`);
      dfm[key] = n;
    });
    Object.assign(dfm, {mode:$('selDfmMode').value, netScope:$('selDfmNetScope').value,
      padShape:$('selUnifiedPadShape').value, layerRules:UnifiedDfmLayerRules.rows, padstackRules:UnifiedDfmPadstack.capture()});
    UnifiedMasterRules.prepare({dfm});
    return dfm;
  }
  // 漏读或截断任一 Via 都可能遗漏间距缺陷，不得用剩余孔给出通过。
  function viaInputError(text, parsed, scale) {
    const blocks = String(text || '').match(/^[ \t]*Item\s+\d+[^\r\n]*(?:\r?\n|$)[\s\S]*?(?=^[ \t]*Item\s+\d+\b|$(?![\s\S]))/gim) || [];
    const vias = blocks.filter(block => /<\s*Via\s*>/i.test(block.split(/\r?\n/, 1)[0]));
    if (vias.length !== parsed.length) return '存在未解析的 Via，DFM 未检查';
    const num = '[-+]?(?:\\d+(?:\\.\\d*)?|\\.\\d+)(?:[eE][-+]?\\d+)?';
    const xy = new RegExp('^[ \\t]*Origin-xy[ \\t]*:[ \\t]*\\[[ \\t]*(' + num + ')[ \\t]*,[ \\t]*(' + num + ')[ \\t]*\\]', 'im');
    for (let i = 0; i < vias.length; i++) {
      const m = vias[i].match(xy), origin = parsed[i].origin;
      if (!m || !origin || !origin.every(Number.isFinite) ||
          Number(m[1]) * scale !== origin[0] || Number(m[2]) * scale !== origin[1]) return 'Via 坐标无效或未完整解析，DFM 未检查';
    }
    return '';
  }
  function prepareImport(data) {
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('DFM 规则必须是对象');
    if (data.kind === 'pcb-dfm-rule-config') {
      const dfm = UnifiedDfmSingleImport.translate(data);
      UnifiedMasterRules.prepare({dfm}); return dfm;
    }
    if (data.kind && data.kind !== 'pcb-dfm-rules') throw new Error('不支持此规则格式；此单项页快照或规则字段尚未接入综合页');
    const unsupported = ['fields','minViaCenterSameNet','minViaCenterDiffNet','viaCenterSameNet','viaCenterDiffNet'];
    if (unsupported.some(key => Object.prototype.hasOwnProperty.call(data, key) || Object.prototype.hasOwnProperty.call(data.dfm || {}, key))) throw new Error('此单项页快照或规则字段尚未接入综合页');
    if (data.internalUnit && data.internalUnit !== 'mil') throw new Error('综合 DFM 规则只支持 mil');
    const src = data.dfm || data, dfm = {};
    const aliases = {gndAirgap:['gndAirgap','minClearanceGnd'], signalAirgap:['signalAirgap','minClearanceSignal'],
      padPairAirgap:['padPairAirgap','minClearancePadPair'], gndPadDiam:['gndPadDiam','gndPadDiameter'],
      signalPadDiam:['signalPadDiam','signalPadDiameter'], gndFirstDrill:['gndFirstDrill','firstDrill'], signalFirstDrill:['signalFirstDrill','firstDrill']};
    Object.keys(ids).concat(['mode','netScope','padShape','layerRules','padstackRules']).forEach(key => {
      const names = aliases[key] || [key];
      for (const name of names) if (src[name] != null) { dfm[key] = src[name]; break; }
    });
    if (!Object.keys(dfm).length) throw new Error('没有可导入的 DFM 规则');
    const newKeys = ['minCenterDistanceSameNet','minCenterDistanceDiffNet','padstackRules'];
    if (data.kind === 'pcb-dfm-rules' && data.version === 4 && newKeys.some(k => !Object.prototype.hasOwnProperty.call(dfm,k))) throw new Error('DFM 快照缺少孔中心距或 Padstack 配置');
    if (data.kind === 'pcb-dfm-rules' && (data.version === 2 || data.version === 3)) {
      if (!Object.prototype.hasOwnProperty.call(dfm,newKeys[0])) dfm[newKeys[0]] = 0;
      if (!Object.prototype.hasOwnProperty.call(dfm,newKeys[1])) dfm[newKeys[1]] = 0;
      if (!Object.prototype.hasOwnProperty.call(dfm,newKeys[2])) dfm[newKeys[2]] = {};
    }
    UnifiedMasterRules.prepare({dfm});
    return dfm;
  }
  return {capture, prepareImport, viaInputError};
})();

function unifiedDfmCenterResult(d) {
  const a = d.viaA, b = d.viaB;
  return { id:`dfm_center_${d.type}_${a.id}_${b.id}`, category:'dfm', categoryName:'加工能力检查',
    target:`Via #${a.id} (${a.net}) × Via #${b.id} (${b.net})`, targetType:'过孔/过孔对',
    layer:d.ruleLayers || '相同连接层', item:d.ruleName, actual:`${fmt(d.centerDist)} mil`,
    rule:`≥ ${fmt(d.threshold)} mil`, pass:false, deviation:`${fmt(d.diff)} mil`,
    reason:`${d.ruleName} ${fmt(d.centerDist)} mil 小于阈值 ${fmt(d.threshold)} mil`,
    objId:a.id, viaId:a.id, viaCoord:a.origin };
}

function unifiedDfmTraceResult(d, mode) {
  const labels = {pad_to_trace:'焊盘边缘到走线边缘', drill_to_trace:'一钻孔壁到走线边缘',
    center_to_trace:'孔中心到走线边缘', center_to_center:'孔中心到走线中心'};
  const measure = labels[mode] || labels.pad_to_trace;
  const actual = fmt(d.evalDist), limit = fmt(d.threshold);
  return {id:`dfm_pair_${d.via.id}_${d.trace.id}`, category:'dfm', categoryName:'加工能力检查',
    target:`Trace #${d.trace.id} (${d.trace.net}) × Via #${d.via.id} [${d.via.spanShort || '层跨未知'}]`,
    targetType:'过孔/走线对', layer:d.trace.subset || '未知层', item:`${d.isGndVia ? 'GND' : '信号'}${measure}`,
    actual:`${actual} mil`, rule:`≥ ${limit} mil`, pass:false, deviation:`${fmt(d.evalDist-d.threshold)} mil`,
    reason:`${measure}实测 ${actual} mil，低于规则阈值 ${limit} mil`,
    objId:d.trace.id, viaId:d.via.id, viaCoord:d.via.origin};
}

function unifiedDfmPadPairResult(d) {
  const actual = fmt(d.padAirgap), limit = fmt(d.threshold);
  return {id:`dfm_pad_pair_${d.gndVia.id}_${d.sigVia.id}`, category:'dfm', categoryName:'加工能力检查',
    target:`GND Via #${d.gndVia.id} × 信号 Via #${d.sigVia.id}`, targetType:'孔盘/孔盘对',
    layer:d.ruleLayers || '重叠层', item:'GND 孔盘到信号孔盘间距', actual:`${actual} mil`, rule:`≥ ${limit} mil`,
    pass:false, deviation:`${fmt(d.padAirgap-d.threshold)} mil`,
    reason:`GND 孔盘到信号孔盘实测间隙 ${actual} mil，低于 ${d.ruleName || '默认'}规则阈值 ${limit} mil`,
    objId:d.gndVia.id, viaId:d.gndVia.id, viaCoord:d.gndVia.origin};
}
