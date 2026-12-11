/* 单项 DFM 快照明确单位后整体换算为综合页内部 mil，不接受缺字段快照。 */
const UnifiedDfmSingleImport = (() => {
  const numbers = {
    inpThresholdGnd:'gndAirgap', inpThresholdSignal:'signalAirgap', inpThresholdPadPair:'padPairAirgap',
    inpThresholdViaCenterSameNet:'minCenterDistanceSameNet', inpThresholdViaCenterDiffNet:'minCenterDistanceDiffNet',
    inpGndPadDiam:'gndPadDiam', inpSignalPadDiam:'signalPadDiam', inpGndFirstDrill:'gndFirstDrill', inpSignalFirstDrill:'signalFirstDrill',
    inpGndPadW:'gndPadW', inpGndPadH:'gndPadH', inpSigPadW:'signalPadW', inpSigPadH:'signalPadH', inpPadCorner:'padCorner'
  };
  const has = (o,k) => Object.prototype.hasOwnProperty.call(o,k);
  function length(value, divisor, label) {
    if (value == null || String(value).trim() === '' || !Number.isFinite(Number(value) / divisor) || Number(value) < 0) throw new Error(`${label} 必须是有限非负数`);
    return Number(value) / divisor;
  }
  function convertLayers(rows, divisor) {
    if (!Array.isArray(rows)) throw new Error('DFM 分层规则必须是数组');
    return rows.map(r => {
      if (!r || typeof r !== 'object' || Array.isArray(r) || typeof r.layers !== 'string' || Object.keys(r).some(k => !['layers','gnd','sig','pad'].includes(k))) throw new Error('DFM 分层规则格式无效');
      const out = {layers:r.layers};
      for (const key of ['gnd','sig','pad']) out[key] = r[key] == null || r[key] === '' ? null : length(r[key],divisor,'DFM 分层阈值');
      return out;
    });
  }
  function convertPads(rules, divisor) {
    if (!rules || typeof rules !== 'object' || Array.isArray(rules)) throw new Error('Padstack 尺寸规则必须是对象');
    const out = Object.create(null);
    for (const [name, rule] of Object.entries(rules)) {
      if (!rule || typeof rule !== 'object' || Array.isArray(rule) || Object.keys(rule).some(k => !['padDiameter','firstDrill'].includes(k))) throw new Error('Padstack 尺寸规则格式无效');
      out[name] = {};
      for (const key of ['padDiameter','firstDrill']) if (rule[key] != null && rule[key] !== '') out[name][key] = length(rule[key],divisor,`${name} ${key}`);
    }
    UnifiedDfmPadstack.normalize(out);
    return out;
  }
  function translate(data) {
    if (!data || data.kind !== 'pcb-dfm-rule-config' || data.version !== 1 || !data.fields || typeof data.fields !== 'object' || Array.isArray(data.fields)) throw new Error('单项 DFM 规则快照格式无效');
    if (Object.keys(data).some(k => !['kind','version','savedAt','fields','layerRules','padstackRules'].includes(k))) throw new Error('单项 DFM 快照包含不支持的字段');
    const fields = data.fields, divisors = {mil:1, um:25.4, mm:0.0254}, divisor = divisors[fields.dfmDataUnit];
    if (!divisor) throw new Error('单项 DFM 快照必须明确数据单位 mil、µm 或 mm');
    const required = Object.keys(numbers).concat(['dfmDataUnit','selMode','selNetFilter','selPadShape','inpPadRot']);
    if (required.some(k => !has(fields,k)) || Object.keys(fields).some(k => !required.includes(k))) throw new Error('单项 DFM 快照字段不完整或包含不支持字段');
    const dfm = {};
    Object.entries(numbers).forEach(([key, dest]) => { dfm[dest] = length(fields[key],divisor,key); });
    if (fields.inpPadRot == null || String(fields.inpPadRot).trim() === '' || !Number.isFinite(Number(fields.inpPadRot))) throw new Error('焊盘旋转角必须是有限数');
    dfm.padRotation = Number(fields.inpPadRot);
    const net = {diff_only:'diff_net', all_nets:'all_net'};
    if (!has(net,fields.selNetFilter)) throw new Error('网络范围无效');
    Object.assign(dfm, {mode:fields.selMode, netScope:net[fields.selNetFilter], padShape:fields.selPadShape,
      layerRules:convertLayers(data.layerRules,divisor), padstackRules:convertPads(data.padstackRules,divisor)});
    return dfm;
  }
  return {translate};
})();
