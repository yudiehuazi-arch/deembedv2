/* 全套规则快照：先验证并准备，完整应用失败时恢复旧配置。 */
const UnifiedMasterRules = (() => {
  const numbers = {
    traceTol: 'cfgTraceTol', diffLayerTol: 'cfgDiffLayerTol', diffTotalTol: 'cfgDiffTol', antiPadTol: 'cfgAntiPadTol', constraintPosTol: 'cfgConstraintPosTol',
    pourSmallArea: 'cfgPourSmallArea', pourMinArc: 'cfgPourMinArc'
  };
  const switches = {
    checkLayerDiff: 'cfgCheckLayerDiff', checkTotalDiff: 'cfgCheckTotalDiff',
    checkAntiPad: 'cfgCheckAntiPad', checkNfp: 'cfgCheckNfp', checkPadstackLayers: 'cfgCheckPadstackLayers'
  };
  const dfmNumbers = {
    gndAirgap: 'inpThresholdGnd', signalAirgap: 'inpThresholdSignal', padPairAirgap: 'inpThresholdPadPair',
    minCenterDistanceSameNet: 'inpUnifiedSameNetCenter', minCenterDistanceDiffNet: 'inpUnifiedDiffNetCenter',
    gndPadDiam: 'inpGndPadDiam', signalPadDiam: 'inpSignalPadDiam', gndFirstDrill: 'inpGndDrillDiam',
    signalFirstDrill: 'inpSignalDrillDiam', gndPadW: 'inpUnifiedGndPadW', gndPadH: 'inpUnifiedGndPadH',
    signalPadW: 'inpUnifiedSigPadW', signalPadH: 'inpUnifiedSigPadH', padCorner: 'inpUnifiedPadCorner'
  };
  const fanoutNumbers = { geomTol: 'cfgGeomTol', centerDistTol: 'cfgCenterDistTol' };
  const fanoutSwitches = {allowRotation:'cfgFanoutRotation', allowMirror:'cfgFanoutMirror', allowArbitraryRotation:'cfgFanoutArbitrary'};
  const selections = { mode: 'selDfmMode', netScope: 'selDfmNetScope', padShape: 'selUnifiedPadShape' };
  const present = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key);
  const clone = obj => JSON.parse(JSON.stringify(obj));
  function object(value, name) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(name + '必须是对象');
    return value;
  }
  function array(value, name) {
    if (!Array.isArray(value) || value.some(x => !x || typeof x !== 'object' || Array.isArray(x))) throw new Error(name + '必须是对象数组');
    return clone(value);
  }
  function finite(value, name, signed) {
    if (value == null || String(value).trim() === '' || !Number.isFinite(Number(value)) || (!signed && Number(value) < 0)) throw new Error(name + '必须是' + (signed ? '有限数' : '有限非负数'));
    return Number(value);
  }
  function stageFields(src, map, values, signed) {
    Object.entries(map).forEach(([key, id]) => { if (present(src, key)) values[id] = String(finite(src[key], key, signed)); });
  }
  function stageSwitches(src, map, values) {
    Object.entries(map).forEach(([key, id]) => {
      if (!present(src, key)) return;
      if (typeof src[key] !== 'boolean') throw new Error(key + '必须是布尔值');
      values[id] = src[key];
    });
  }
  function stageSelect(src, map, values) {
    Object.entries(map).forEach(([key, id]) => {
      if (!present(src, key)) return;
      if (![...$(id).options].some(option => option.value === src[key])) throw new Error(key + '不是有效选项');
      values[id] = src[key];
    });
  }
  function normalizeLayerRules(rows) {
    return array(rows, 'DFM 分层规则').map(r => {
      const output = { layers: String(r.layers || r.raw || '') };
      [['gnd', 'minClearanceGnd'], ['sig', 'minClearanceSignal'], ['pad', 'minClearancePadPair']].forEach(([key, alias]) => {
        const value = r[key] ?? r[alias]; output[key] = value == null || value === '' ? null : finite(value, 'DFM 分层 ' + key);
      });
      return output;
    });
  }
  function prepare(data) {
    object(data, '规则快照');
    if (data.kind === 'pcb-dfm-rule-config') data = {dfm:UnifiedDfmSingleImport.translate(data)};
    if (['fields','padstackRules','minViaCenterSameNet','minViaCenterDiffNet','viaCenterSameNet','viaCenterDiffNet'].some(key => present(data, key))) throw new Error('此单项页快照或规则字段尚未接入综合页');
    if (data.internalUnit != null && data.internalUnit !== 'mil') throw new Error('综合快照内部单位必须明确为 mil');
    if (data.hdiRadiusUnit != null && data.hdiRadiusUnit !== 'mm') throw new Error('综合快照 HDI 搜索距离内部单位必须为 mm');
    if (data.kind === 'pcb-trace-rules') validateUnifiedTraceImport(data);
    else if (present(data, 'traceLayers')) validateUnifiedTraceImport({traceLayers:data.traceLayers});
    const rules = Object.assign({}, State.rules), values = {};
    const arrays = ['traceLayers', 'constraintSets', 'fanoutSchemes', 'pourRule1', 'specialShapeTemplates', 'pourRule3'];
    arrays.forEach(key => { if (present(data, key)) rules[key] = array(data[key], key); });
    if (present(data, 'fanoutSchemes')) rules.fanoutSchemes = rules.fanoutSchemes.map(UnifiedFanoutSafety.normalize);
    if (UnifiedTraceSingleImport.isSnapshot(data)) {
      const result = UnifiedTraceSingleImport.prepare(data); rules.traceLayers = result.rules; rules.traceSingle = result.single;
    } else if (present(data,'traceSingle')) {
      rules.traceSingle = data.traceSingle == null ? null : UnifiedTraceSingleImport.fullSnapshot(data.traceSingle);
      if (rules.traceSingle && (!present(data,'traceLayers') || rules.traceLayers.length !== rules.traceSingle.rules.length || rules.traceLayers.some((r,i)=>r.layer !== rules.traceSingle.rules[i].layer))) throw new Error('单项走线规则与差分分层表不一致');
    } else if (present(data,'traceLayers')) rules.traceSingle = null;
    else if (data.rules || data.layers) { rules.traceLayers = parseTraceRulesJson(data); rules.traceSingle = null; }
    if (!present(data, 'constraintSets') && present(data, 'sets')) rules.constraintSets = array(data.sets, 'sets');
    const pourInput = { internalUnit: 'mil', hdiRadiusUnit: 'mm' };
    ['pourRule1', 'specialShapeTemplates', 'pourRule3'].forEach(key => { if (present(data, key)) pourInput[key] = data[key]; });
    const pour = UnifiedPourImport.prepare(pourInput);
    ['pourRule1', 'specialShapeTemplates', 'pourRule3'].forEach(key => { if (present(pour, key)) rules[key] = pour[key]; });
    stageFields(data, numbers, values); stageSwitches(data, switches, values);
    if (data.version && /^(?:2\.1|2\.2)-unified$/.test(data.version) && !present(data,'constraintPosTol')) values.cfgConstraintPosTol='0.05';
    if (present(data,'traceSuffixPairs') || present(data,'traceManualPairs')) {
      const suffixes = present(data,'traceSuffixPairs') ? data.traceSuffixPairs : $('cfgTraceSuffixPairs').value;
      const manual = present(data,'traceManualPairs') ? data.traceManualPairs : $('cfgTraceManualPairs').value;
      UnifiedTraceDiff.validate(suffixes,manual);
      values.cfgTraceSuffixPairs = suffixes; values.cfgTraceManualPairs = manual;
    } else if (present(data,'traceLayers') && data.version && /^(?:2\.1|2\.2)-unified$/.test(data.version)) {
      values.cfgTraceSuffixPairs = UnifiedTraceDiff.defaultSuffixes; values.cfgTraceManualPairs = '';
    }
    if (data.kind === 'pcb-trace-rules' && Object.prototype.hasOwnProperty.call(data,'tol')) {
      if (unifiedFanoutTolerance(data.tol) === null) throw new Error('走线数值容差必须是有限非负数');
      values.cfgTraceTol = String(UnifiedTraceSingleImport.isSnapshot(data) ? UnifiedTraceSingleImport.tolerance(data) : data.tol);
    }
    if (present(data,'traceLayers') && data.version && /^(?:2\.1|2\.2)-unified$/.test(data.version) && !present(data,'traceTol')) values.cfgTraceTol = '0.001';
    if (present(data, 'layerCountAuto') && typeof data.layerCountAuto !== 'boolean') throw new Error('layerCountAuto必须是布尔值');
    if (data.layerCountAuto === true) values.cfgLayerCount = '';
    else if (present(data, 'layerCount')) {
      const count = finite(data.layerCount, '总叠层数');
      if (!Number.isInteger(count) || count < 1 || count > 64) throw new Error('总叠层数必须是 1 到 64 的整数');
      values.cfgLayerCount = String(count);
    }
    let layerRules;
    if (present(data, 'dfm')) {
      const dfm = object(data.dfm, 'DFM 规则');
      const newKeys = ['minCenterDistanceSameNet','minCenterDistanceDiffNet','padstackRules'];
      if (data.version === '2.2-unified' && newKeys.some(key => !present(dfm,key))) throw new Error('综合 DFM 快照缺少孔中心距或 Padstack 配置');
      if (data.version === '2.1-unified') {
        if (!present(dfm,newKeys[0])) values.inpUnifiedSameNetCenter = '0';
        if (!present(dfm,newKeys[1])) values.inpUnifiedDiffNetCenter = '0';
        if (!present(dfm,newKeys[2])) rules.dfmPadstackRules = [];
      }
      if (['fields', 'minViaCenterSameNet', 'minViaCenterDiffNet', 'viaCenterSameNet', 'viaCenterDiffNet'].some(key => present(dfm, key))) throw new Error('此单项页快照或规则字段尚未接入综合页');
      stageFields(dfm, dfmNumbers, values); stageFields(dfm, {padRotation: 'inpUnifiedPadRot'}, values, true);
      ['gndPadDiam', 'signalPadDiam', 'gndFirstDrill', 'signalFirstDrill', 'gndPadW', 'gndPadH', 'signalPadW', 'signalPadH'].forEach(key => {
        if (present(dfm, key) && Number(dfm[key]) <= 0) throw new Error(key + '必须大于零');
      });
      stageSelect(dfm, selections, values);
      if (present(dfm,'layerFilter')) { if (typeof dfm.layerFilter !== 'string' || dfm.layerFilter.length > 200) throw new Error('DFM 走线层名无效'); values.inpDfmTraceLayer = dfm.layerFilter.trim(); }
      else if (/^(?:2\.1|2\.2)-unified$/.test(data.version || '')) values.inpDfmTraceLayer = '';
      if (present(dfm, 'layerRules')) layerRules = normalizeLayerRules(dfm.layerRules);
      if (present(dfm, 'padstackRules')) rules.dfmPadstackRules = UnifiedDfmPadstack.normalize(dfm.padstackRules);
    }
    if (present(data, 'fanout')) {
      const fanout = object(data.fanout, '扇出规则');
      stageFields(fanout, fanoutNumbers, values);
      stageSwitches(fanout, Object.assign({allowSubsetMatch: 'cfgAllowSubsetMatch'},fanoutSwitches), values);
      stageSelect(fanout, {redundantPolicy: 'cfgRedundantPolicy'}, values);
    }
    // 展开可能修改约束，必须使用新副本，避免失败时污染原配置。
    if (present(data, 'constraintSets') || present(data, 'sets') || present(values, 'cfgLayerCount')) rules.constraintSets = clone(rules.constraintSets);
    return { rules, values, layerRules };
  }
  function apply(data) {
    const next = prepare(data), priorRules = State.rules, priorRows = UnifiedDfmLayerRules.rows, priorCleared = State.fanoutExplicitlyCleared, oldValues = {};
    Object.keys(next.values).forEach(id => { oldValues[id] = $(id).type === 'checkbox' ? $(id).checked : $(id).value; });
    try {
      State.rules = next.rules;
      if (present(data, 'fanoutSchemes')) State.fanoutExplicitlyCleared = next.rules.fanoutSchemes.length === 0;
      Object.entries(next.values).forEach(([id, value]) => { if ($(id).type === 'checkbox') $(id).checked = value; else $(id).value = value; });
      if (next.layerRules) UnifiedDfmLayerRules.rows = next.layerRules;
      if (next.rules.constraintSets !== priorRules.constraintSets) reexpandAll();
      updateUnifiedLayerCountHint(); UnifiedDfmLayerRules.render(); renderRulesUI();
    } catch (error) {
      State.rules = priorRules; UnifiedDfmLayerRules.rows = priorRows; State.fanoutExplicitlyCleared = priorCleared;
      Object.entries(oldValues).forEach(([id, value]) => { if ($(id).type === 'checkbox') $(id).checked = value; else $(id).value = value; });
      try { updateUnifiedLayerCountHint(); UnifiedDfmLayerRules.render(); renderRulesUI(); } catch (_) {}
      throw error;
    }
    if (next.layerRules) UnifiedDfmLayerRules.save();
    if (data.dfm) UnifiedDfmLayerRules.saveDefaults();
  }
  function captureMap(map, checkbox) {
    return Object.fromEntries(Object.entries(map).map(([key, id]) => [key, checkbox ? $(id).checked : finite($(id).value, key)]));
  }
  function capture() {
    const layerCountRaw = $('cfgLayerCount').value;
    if (layerCountRaw !== '' && (!Number.isInteger(Number(layerCountRaw)) || Number(layerCountRaw) < 1 || Number(layerCountRaw) > 64)) throw new Error('总叠层数必须是 1 到 64 的整数');
    const data = Object.assign({ version: '2.2-unified', internalUnit: 'mil', hdiRadiusUnit: 'mm', exportTime: new Date().toISOString() },
      captureMap(numbers), captureMap(switches, true), {
        layerCount: unifiedLayerCount(), layerCountAuto: layerCountRaw === '',
        traceSuffixPairs:$('cfgTraceSuffixPairs').value, traceManualPairs:$('cfgTraceManualPairs').value,
        traceLayers: State.rules.traceLayers, traceSingle: State.rules.traceSingle || null, constraintSets: State.rules.constraintSets, fanoutSchemes: State.rules.fanoutSchemes,
        pourRule1: State.rules.pourRule1, specialShapeTemplates: State.rules.specialShapeTemplates, pourRule3: State.rules.pourRule3,
        dfm: Object.assign(captureMap(dfmNumbers), { padRotation: finite($('inpUnifiedPadRot').value, '焊盘旋转角', true),
          mode: $('selDfmMode').value, netScope: $('selDfmNetScope').value, padShape: $('selUnifiedPadShape').value, layerFilter:$('inpDfmTraceLayer').value.trim(), layerRules: UnifiedDfmLayerRules.rows, padstackRules: UnifiedDfmPadstack.capture() }),
        fanout: Object.assign(captureMap(fanoutNumbers), captureMap(fanoutSwitches,true), { allowSubsetMatch: $('cfgAllowSubsetMatch').checked, redundantPolicy: $('cfgRedundantPolicy').value })
      });
    prepare(data); return data;
  }
  return { prepare, apply, capture };
})();
