/* ============================================================================
 * unified-runner.js —— 综合检查调度：数据汇总与五大引擎逐个执行
 * 综合一体化工作台的页面包，经典脚本，函数与状态挂在全局作用域
 * ========================================================================== */
function unifiedNonnegativeOrDefault(id, fallback) {
  const n = unifiedFanoutTolerance($(id)?.value);
  return n == null ? fallback : n;
}

function parsePcbElementsSafe(txt, unit) {
  if (!txt || !txt.trim()) return { vias: [], traces: [], shapes: [], layers: [] };
  if (typeof PourChecker !== 'undefined' && PourChecker.parsePcbElements) {
    return PourChecker.parsePcbElements(txt, unit);
  }
  return { vias: [], traces: [], shapes: [], layers: [] };
}

function mergeUniquePcbElements(parsedList) {
  const vias = [], traces = [], shapes = [];
  const layerSet = new Set();
  const seenVias = new Set(), seenTraces = new Set(), seenShapes = new Set();

  (parsedList || []).forEach(p => {
    if (!p) return;
    (p.layers || []).forEach(l => layerSet.add(l));
    // 只合并完整解析对象一致的重复项。Item 编号在不同文件中可能重复，
    // 坐标取整或仅比较首段会丢失近邻孔和后续几何不同的走线/铜皮。
    [[p.vias, vias, seenVias], [p.traces, traces, seenTraces], [p.shapes, shapes, seenShapes]].forEach(([items, out, seen]) => {
      (items || []).forEach(item => {
        const key = JSON.stringify(item);
        if (!seen.has(key)) { seen.add(key); out.push(item); }
      });
    });
  });

  return { vias, traces, shapes, layers: Array.from(layerSet) };
}

/**
 * 读取四类数据框文本并解析、去重汇总。无任何数据时返回 null。
 */
function buildInspectionContext() {
  const tTrace = (State.dataInputs.trace.text || '').trim();
  const tConstraint = (State.dataInputs.constraint.text || '').trim();
  const tDfmFanout = (State.dataInputs.dfmFanout.text || '').trim();
  const tPour = (State.dataInputs.pour.text || '').trim();

  const nonEmptyTexts = [tTrace, tConstraint, tDfmFanout, tPour].filter(Boolean);
  if (nonEmptyTexts.length === 0) return null;

  State.rawText = nonEmptyTexts.join('\n');

  const parsedTrace = unifiedDataUnit('trace') ? parsePcbElementsSafe(tTrace, unifiedDataUnit('trace')) : parsePcbElementsSafe('');
  const parsedConstraint = unifiedDataUnit('constraint') ? parsePcbElementsSafe(tConstraint, unifiedDataUnit('constraint')) : parsePcbElementsSafe('');
  const parsedDfmFanout = unifiedDataUnit('dfmFanout') ? parsePcbElementsSafe(tDfmFanout, unifiedDataUnit('dfmFanout')) : parsePcbElementsSafe('');
  const parsedPour = unifiedDataUnit('pour') ? parsePcbElementsSafe(tPour, unifiedDataUnit('pour')) : parsePcbElementsSafe('');

  State.elements = mergeUniquePcbElements([parsedTrace, parsedConstraint, parsedDfmFanout, parsedPour]);

  return { tTrace, tConstraint, tDfmFanout, tPour, parsedTrace, parsedConstraint, parsedDfmFanout, parsedPour };
}

/** 走线检查：出线层线宽组合与差分线长差。结果写入 State.results 并返回缺陷条目。 */
function runTraceEngine(ctx) {
  const { tTrace, parsedTrace } = ctx;
  if (tTrace && !unifiedDataUnit('trace')) return unifiedUnitUnchecked('trace', tTrace);
  // ==========================================
  // ENGINE 1: 走线检查 (仅使用 ① 走线检查数据框 tTrace)
  // ==========================================
  const traceChecks = [];
  const toleranceError = unifiedTraceToleranceError(tTrace);
  if (toleranceError) {
    State.results.trace = {hasData:true, unchecked:true, uncheckedReason:toleranceError, pass:null, checks:[], score:null};
    return traceChecks;
  }
  let uncheckedGroups = 0, unsupportedGroups = 0;
  const checkLayerDiff = $('cfgCheckLayerDiff') ? $('cfgCheckLayerDiff').checked : true;
  const checkTotalDiff = $('cfgCheckTotalDiff') ? $('cfgCheckTotalDiff').checked : true;
  const globalDiffTol = unifiedNonnegativeOrDefault('cfgDiffTol', 1.0);
  const globalDiffLayerTol = unifiedNonnegativeOrDefault('cfgDiffLayerTol', 0.5);

  // 单项页以 Item 为单位检查，不能把同网同层的不同 Item 拼接。
  const table = tTrace && UnifiedTraceTable.looksLike(tTrace) ? UnifiedTraceTable.read(tTrace) : null;
  const scale = PourChecker.pourUnitToMil(unifiedDataUnit('trace'));
  const metrics = table ? UnifiedTraceMetrics.runTable(table,scale) : UnifiedTraceMetrics.run(tTrace, parsedTrace.traces, scale);
  traceChecks.push(...metrics.checks);
  unsupportedGroups = metrics.pending;
  if (!table && !metrics.recognized && tTrace) {
    unsupportedGroups = 0;
    // 非 Item 格式仅在记录与线宽完整时逐条检查。
    parsedTrace.traces.forEach((t,index) => {
      if (unifiedDataUnit('trace') !== 'mil') { uncheckedGroups++; return; }
      const rule = findUnifiedTraceLayerRule(t.layer, State.rules.traceLayers);
      if (rule && (String(rule.lenRange || '').trim() || String(rule.specificRule || '').trim() || rule.minArc != null)) unsupportedGroups++;
      const widths = t.segments && t.segments.length ? t.segments.map(s => s.width) : [t.width];
      if (!rule || !unifiedValidWidthCombos(rule.combos) ||
          ['enabled','checkWidth','lenMode','radMode','checkLen','checkWidthLen','checkRad'].some(k => Object.prototype.hasOwnProperty.call(rule,k)) ||
          !widths.length || widths.some(w => !Number.isFinite(w) || w <= 0)) { uncheckedGroups++; return; }
      const checked = TraceEngine.checkWidthCombos(widths, TraceEngine.parseWidthCombos(rule.combos), Number($('cfgTraceTol').value));
      traceChecks.push({id:JSON.stringify(['trace-width',index,t.id,t.net,t.layer]),category:'trace',categoryName:'走线检查',
        target:t.net,targetType:'走线 Item',layer:t.layer,item:'出线层线宽组合顺序',actual:widths.map(fmt).join('-'),
        rule:rule.combos,pass:checked.pass,deviation:checked.pass ? '0 mil' : '组合不符',
        reason:checked.pass ? '符合当前规则' : checked.mutationReason,objId:t.id});
    });
  }

  // 1.2 差分配对和逐层检查；缺失或含糊的输入不得按零参与比较。
  const diff = UnifiedTraceDiff.run(tTrace ? (table ? table.traces : parsedTrace.traces) : [], metrics, tTrace, {
    layer:checkLayerDiff,total:checkTotalDiff,layerTol:globalDiffLayerTol,totalTol:globalDiffTol
  });
  if (table) diff.checks.forEach(row => { row.noGeometry=true; });
  traceChecks.push(...diff.checks);

  const unchecked = Boolean(tTrace) && traceChecks.length === 0;
  State.results.trace = {
    hasData: Boolean(tTrace), unchecked, uncheckedCount: uncheckedGroups + unsupportedGroups + diff.pending,
    uncheckedReason: [uncheckedGroups ? `${uncheckedGroups} 组走线缺少唯一层规则、线宽规则或线宽数据` : '',
      unsupportedGroups ? `${unsupportedGroups} 项走线规则或数据不完整，尚未检查` : '',
      diff.pending ? `${diff.pending} 项差分配对、层规则或线长不完整，尚未检查` : '',
      unchecked && !uncheckedGroups && !unsupportedGroups && !diff.pending ? '未解析到可检查的走线' : ''].filter(Boolean).join('；'),
    pass: unchecked ? null : (traceChecks.some(c => !c.pass) ? false : (uncheckedGroups || unsupportedGroups || diff.pending) ? null : true), checks: traceChecks,
    score: unchecked ? null : (traceChecks.length ? Math.round((traceChecks.filter(c => c.pass).length / traceChecks.length) * 100) : 100)
  };
  return traceChecks;
}

// 源单位未知时不可调用默认按 mil 的解析器，也不影响其他数据框。
function unifiedUnitUnchecked(category, input) {
  State.results[category] = {hasData:Boolean(input),unchecked:Boolean(input),uncheckedReason:input ? '请先确认源数据单位' : '',pass:null,checks:[],score:null};
  return [];
}

/** 约束检查：过孔反焊盘、产品板非功能焊盘与 Padstack 层名。结果写入 State.results 并返回缺陷条目。 */
function runCopperEngine(ctx) {
  const { tConstraint } = ctx;
  if (tConstraint && !unifiedDataUnit('constraint')) return unifiedUnitUnchecked('copper', tConstraint);
  // ==========================================
  // ENGINE 2: 约束检查 (仅使用 ② 约束检查数据框 tConstraint)
  // ==========================================
  const copperChecks = [];
  if (tConstraint && (unifiedFanoutTolerance($('cfgAntiPadTol')?.value) === null || unifiedFanoutTolerance($('cfgConstraintPosTol')?.value) === null)) {
    State.results.copper = {hasData:true, unchecked:true, uncheckedReason:'约束位置及数值容差必须是有限非负数，单位 mil', pass:null, checks:[], score:null};
    return copperChecks;
  }
  let noConnectionCount = 0, pendingCopperCount = 0;
  const chkAnti = $('cfgCheckAntiPad') ? $('cfgCheckAntiPad').checked : true;
  const chkNfp = $('cfgCheckNfp') ? $('cfgCheckNfp').checked : true;
  const chkPadstack = $('cfgCheckPadstackLayers') ? $('cfgCheckPadstackLayers').checked : true;
  const antiTol = unifiedNonnegativeOrDefault('cfgAntiPadTol', 0.5);
  const layerN = unifiedLayerCount();
  const sets = State.rules.constraintSets || [];
  const productMode = sets.some(set => set && set.matchMode === 'connections-trace-layers');

  if (tConstraint && typeof CopperCheck !== 'undefined' && CopperCheck.runCopperCheck) {
    const boardItems = CopperCheck.parseBoardItems(tConstraint, unifiedDataUnit('constraint'));
    const checkRes = CopperCheck.runCopperCheck(boardItems, sets, {
      layerCount: layerN,
      posTol: unifiedNonnegativeOrDefault('cfgConstraintPosTol', 0.05),
      valTol: antiTol,
      productMode,
      enabled: {
        '反焊盘尺寸': chkAnti,
        '焊盘尺寸': false,
        '非功能焊盘尺寸': productMode && chkNfp,
        'Padstack层名': !productMode && chkPadstack
      }
    });

    (checkRes.groups || []).forEach(g => {
      const via = g.via;
      const ruleTitle = g.rule ? g.rule.title : '未推算到约束';
      (g.rows || []).forEach((r, rIdx) => {
        if (r.checkType === 'Padstack层名' && r.reason === '无连接记录' && r.enabled !== false) { noConnectionCount++; return; }
        if (r.status !== '符合' && r.status !== '不符合') { if (r.enabled) pendingCopperCount++; return; }
        const isPass = r.status === '符合';
        const layerStr = (typeof r.layer === 'number' && r.layer > 0) ? `L${r.layer}` : (String(r.layer).startsWith('L') ? r.layer : `L${r.layer}`);
        
        let reasonStr = isPass ? '符合设计约束要求' : (r.reason || `实测值 ${r.actual} 与规则设定值 ${r.expect} 偏差超出容差 ${antiTol} mil`);
        if (r.checkType === 'Padstack层名' && !isPass) {
          reasonStr = `Padstack 命名【${via.padstack}】缺少连接层【${r.expect}】`;
        }

        copperChecks.push({
          id: `copper_${via.id}_${r.checkType}_${r.layer}_${rIdx}`,
          category: 'copper',
          categoryName: '约束检查',
          target: `Via #${via.id} (${via.net || 'GND'})`,
          targetType: '过孔',
          layer: layerStr,
          item: r.checkType,
          actual: r.actual || '无',
          rule: r.expect || '无',
          pass: isPass,
          deviation: isPass ? '0' : (r.actual && r.expect ? `偏差: ${r.actual} vs ${r.expect}` : '不符'),
          reason: reasonStr,
          objId: via.id,
          viaCoord: via.origin
        });
      });
    });
  }

  const unchecked = Boolean(tConstraint) && copperChecks.length === 0;
  State.results.copper = {
    hasData: Boolean(tConstraint), unchecked, uncheckedCount: noConnectionCount + pendingCopperCount, noConnectionCount, pendingCopperCount,
    uncheckedReason: [noConnectionCount ? `${noConnectionCount} 个信号孔无连接记录` : '', pendingCopperCount ? `${pendingCopperCount} 项约束或层信息不完整` : '', unchecked && !noConnectionCount && !pendingCopperCount ? '没有可判定的约束检查项' : ''].filter(Boolean).join('；'),
    pass: unchecked ? null : (copperChecks.some(c => !c.pass) ? false : (noConnectionCount || pendingCopperCount ? null : true)), checks: copperChecks,
    score: unchecked ? null : (copperChecks.length ? Math.round((copperChecks.filter(c => c.pass).length / copperChecks.length) * 100) : 100)
  };
  return copperChecks;
}

/** 加工能力检查：孔-孔、线-孔间距。结果写入 State.results 并返回缺陷条目。 */
function runDfmEngineValidated(ctx) {
  const { tDfmFanout } = ctx;
  // ==========================================
  // ENGINE 3: DFM 制造能力检查 (使用 ③ DFM 与扇出方案数据框 tDfmFanout)
  // ==========================================
  const dfmChecks = [];
  let parsedDfmObjects = false, missingDfmLayer = false;
  State.dfmSkippedPairs = 0;
  if (tDfmFanout && typeof DfmCheck !== 'undefined' && DfmCheck.parseDfmItems) {
    const dfmData = DfmCheck.parseDfmItems(tDfmFanout, {
      sourceScale: PourChecker.pourUnitToMil(unifiedDataUnit('dfmFanout')),
      gndPadDiameter: Number($('inpGndPadDiam').value),
      signalPadDiameter: Number($('inpSignalPadDiam').value),
      gndFirstDrill: Number($('inpGndDrillDiam').value),
      signalFirstDrill: Number($('inpSignalDrillDiam').value),
      padstackRules: UnifiedDfmPadstack.capture(),
      ...readUnifiedPadShapes()
    });
    const inputError = UnifiedDfmSafety.viaInputError(tDfmFanout, dfmData.vias, PourChecker.pourUnitToMil(unifiedDataUnit('dfmFanout'))) || UnifiedDfmSafety.traceInputError(tDfmFanout, dfmData.traces, PourChecker.pourUnitToMil(unifiedDataUnit('dfmFanout')));
    if (inputError) {
      State.results.dfm = {hasData:true, unchecked:true, uncheckedReason:inputError, pass:null, checks:[], score:null};
      return [];
    }
    parsedDfmObjects = Boolean(dfmData.vias.length || dfmData.traces.length);
    const layerFilter=$('inpDfmTraceLayer').value.trim();
    missingDfmLayer = Boolean(layerFilter && !dfmData.traces.some(trace=>trace.subset === layerFilter));
    const padPairThreshold = Number($('inpThresholdPadPair')?.value ?? 6);
    const dfmRun = DfmCheck.runDfmCheck(dfmData.vias, dfmData.traces, {
      minClearanceGnd: unifiedNonnegativeOrDefault('inpThresholdGnd', 4.01575),
      minClearanceSignal: unifiedNonnegativeOrDefault('inpThresholdSignal', 5.04725),
      minClearancePadPair: Number.isFinite(padPairThreshold) ? padPairThreshold : 6,
      minCenterDistanceSameNet: Number($('inpUnifiedSameNetCenter').value),
      minCenterDistanceDiffNet: Number($('inpUnifiedDiffNetCenter').value),
      mode: $('selDfmMode')?.value || 'pad_to_trace', layerFilter,
      diffNetOnly: $('selDfmNetScope')?.value !== 'all_net',
      layerRules: UnifiedDfmLayerRules.read()
    });

    const mode = $('selDfmMode').value;
    (dfmRun.defectPairs || []).forEach(d => dfmChecks.push(unifiedDfmTraceResult(d, mode)));
    (dfmRun.padPairDefects || []).forEach(d => dfmChecks.push(unifiedDfmPadPairResult(d)));
    (dfmRun.viaCenterDefects || []).forEach(d => dfmChecks.push(unifiedDfmCenterResult(d)));
    State.dfmSkippedPairs = dfmRun.skippedNonSpanningPairs || 0;
  }
  const unchecked = Boolean(tDfmFanout) && (!parsedDfmObjects || (missingDfmLayer && !dfmChecks.length));
  State.results.dfm = {
    hasData: Boolean(tDfmFanout), unchecked, uncheckedCount:missingDfmLayer ? 1 : 0,
    uncheckedReason: missingDfmLayer ? '指定走线层没有可检查的走线，线到孔未检查' : unchecked ? '未解析到 DFM 过孔或走线' : '',
    pass: dfmChecks.length ? false : unchecked ? null : true, checks: dfmChecks,
    score: unchecked ? null : (dfmChecks.length === 0 ? 100 : Math.max(40, 100 - dfmChecks.length * 2))
  };
  return dfmChecks;
}

function runDfmEngine(ctx) {
  if (ctx.tDfmFanout && !unifiedDataUnit('dfmFanout')) return unifiedUnitUnchecked('dfm', ctx.tDfmFanout);
  if (ctx.tDfmFanout) {
    try { UnifiedDfmSafety.capture(); }
    catch (error) {
      State.dfmSkippedPairs = 0;
      State.results.dfm = { hasData:true, unchecked:true, uncheckedReason:error.message, pass:null, checks:[], score:null };
      return [];
    }
  }
  return runDfmEngineValidated(ctx);
}

function unifiedFanoutTolerance(raw) {
  if (raw == null || String(raw).trim() === '') return null;
  const value = Number(raw);
  return Number.isFinite(value) && value >= 0 ? value : null;
}
/** 扇出方案检查：出线信号孔触发与方案拓扑匹配。结果写入 State.results 并返回缺陷条目。 */
function runFanoutEngine(ctx) {
  const { tDfmFanout } = ctx;
  if (tDfmFanout && !unifiedDataUnit('dfmFanout')) return unifiedUnitUnchecked('fanout', tDfmFanout);
  // ==========================================
  // ENGINE 4: 扇出方案检查 (共用 ③ DFM 与扇出方案数据框 tDfmFanout)
  // ==========================================
  const fanoutChecks = [];
  for (const id of State.reviewedSet) if (String(id).startsWith('fanout_unit_')) State.reviewedSet.delete(id);
  const fanoutEngine = (typeof FanoutChecker !== 'undefined') ? FanoutChecker : null;
  const centerDistTolMil = unifiedFanoutTolerance($('cfgCenterDistTol')?.value);
  const emptyLibrary = State.fanoutExplicitlyCleared && !(State.rules.fanoutSchemes || []).length;
  let uncheckedReason = centerDistTolMil === null ? '扇出中心距容差必须是有限非负数，单位 mil' : emptyLibrary ? '扇出方案库为空' : !fanoutEngine ? '扇出检查引擎不可用' : '';
  if (tDfmFanout && !uncheckedReason) {

    const fanoutLib = new fanoutEngine.FanoutLibrary();
    if (State.rules.fanoutSchemes && State.rules.fanoutSchemes.length > 0) {
      fanoutLib.loadFromJSON(State.rules.fanoutSchemes);
    } else {
      fanoutLib.loadStandardPresets();
    }

    // 保留原始 Item 的 Connections 信息，确保仅有实际出线连接的信号孔参与扇出检查。
    const sourceScale = PourChecker.pourUnitToMil(unifiedDataUnit('dfmFanout'));
    const fanoutData = fanoutEngine.parseFanoutInputData(tDfmFanout, sourceScale);
    const inputError = UnifiedFanoutSafety.inspectionError(tDfmFanout, fanoutData, sourceScale);
    if (inputError) { State.results.fanout = {hasData:true,unchecked:true,uncheckedReason:inputError,pass:null,checks:[],score:null}; return []; }
    const fRes = fanoutEngine.runFanoutInspection(fanoutData, fanoutLib, {
      distanceTolerance: centerDistTolMil,
      allowRotation: $('cfgFanoutRotation').checked,
      allowMirror: $('cfgFanoutMirror').checked,
      allowArbitraryRotation: $('cfgFanoutArbitrary').checked
    });

    const clusters = fRes.clusters || [];
    if (!clusters.length) uncheckedReason = fRes.error || '没有满足出线连接条件的信号孔群';
    clusters.forEach((cl, idx) => {
      const match = cl.result || cl.matchResult || {};
      const isPass = !!match.pass;

      const sigVias = cl.signalVias || cl.vias.filter(v => v.net && !v.net.toUpperCase().includes('GND'));
      const sigStr = sigVias.map(v => '#' + v.id).join(', ');

      let actualText = match.statusText || '未匹配预设拓扑';
      if (isPass) {
        actualText = `匹配【${match.schemeName || '方案'}】`;
      } else if (match.schemeName && match.schemeName !== '无') {
        actualText = `${match.statusText || '未匹配'} [最接近: ${match.schemeName}]`;
      }

      let reasonText = match.message || (isPass ? '信号孔与周围伴随地孔完全匹配扇出方案' : '孔拓扑或 Padstack 与方案库不匹配');
      if (match.advice && !isPass) {
        reasonText += ` | ${match.advice}`;
      }

      fanoutChecks.push({
        id: `fanout_unit_${idx + 1}`,
        category: 'fanout',
        categoryName: '扇出方案检查',
        target: `信号孔群 (${cl.signalNet || '信号'}) [孔 ${sigStr}]`,
        targetType: '扇出信号单元',
        layer: 'TOP/BOT',
        item: '信号孔及伴随地孔方案适配',
        actual: actualText,
        rule: match.schemeName && match.schemeName !== '无' ? `符合【${match.schemeName}】扇出拓扑与 Padstack` : '符合预设扇出方案拓扑',
        pass: isPass,
        deviation: isPass ? '0 mil' : `${(match.maxDeviation || 0).toFixed(2)} mil`,
        reason: reasonText,
        objId: idx + 1,
        viaCoord: cl.centroid ? [cl.centroid.x, cl.centroid.y] : null
      });
    });
  }
  const unchecked = Boolean(tDfmFanout) && Boolean(uncheckedReason);
  State.results.fanout = {
    hasData: Boolean(tDfmFanout),
    pass: unchecked ? null : fanoutChecks.every(c => c.pass),
    checks: fanoutChecks, unchecked, uncheckedReason: unchecked ? uncheckedReason : '',
    score: unchecked ? null : (fanoutChecks.length === 0 ? 100 : Math.round((fanoutChecks.filter(c => c.pass).length / fanoutChecks.length) * 100))
  };
  return fanoutChecks;
}

/** 铜皮检查：五项几何规则。结果写入 State.results 并返回缺陷条目。 */
function runPourEngine(ctx) {
  const { tPour } = ctx;
  if (tPour && !unifiedDataUnit('pour')) return unifiedUnitUnchecked('pour', tPour);
  let run = null, checks = [], uncheckedReferences = 0;
  if (tPour) {
    UnifiedPourResults.clearReviews();
    run = PourChecker.runAllCopperChecks(tPour, {
      dataUnit: unifiedDataUnit('pour'),
      viaCoverageRules: State.rules.pourRule1.map(r => ({ id: r.id, padstack: r.padstack, layers: r.layers, coverageRadius: r.radius })),
      specialShapeTemplates: State.rules.specialShapeTemplates || [],
      traceMarginRules: State.rules.pourRule3.map(r => ({ id: r.id, traceLayer: r.traceLayer, upperRefLayer: r.upperRef, lowerRefLayer: r.lowerRef, minMargin: r.margin })),
      smallCopperAreaThreshold: PourThresholds.read('cfgPourSmallArea', '小铜皮面积阈值'),
      minArcRadius: PourThresholds.read('cfgPourMinArc', '铜皮最小圆弧半径')
    });
    checks = run.results.all.map((r, i) => UnifiedPourResults.map(r, i));
    uncheckedReferences = UnifiedPourResults.uncheckedReferences(run, State.rules.pourRule3);
  }
  const failures = checks.filter(c => !c.pass).length;
  State.results.pour = { hasData: Boolean(tPour), pass: failures ? false : (checks.length && !uncheckedReferences ? true : null), checks,
    unchecked: Boolean(tPour) && !checks.length, uncheckedReferences, engineResult: run,
    score: checks.length ? Math.round((checks.length - failures) * 100 / checks.length) : null };
  return checks;
}

function validateUnifiedPourRules() {
  PourThresholds.read('cfgPourSmallArea', '小铜皮面积阈值');
  PourThresholds.read('cfgPourMinArc', '铜皮最小圆弧半径');
  UnifiedPourImport.prepare({ internalUnit: 'mil', hdiRadiusUnit: 'mm', pourRule1: State.rules.pourRule1,
    specialShapeTemplates: State.rules.specialShapeTemplates, pourRule3: State.rules.pourRule3 });
}

function runMasterInspection() {
  UnifiedRunSafety.invalidate('正在重新检查');
  const ctx = buildInspectionContext();
  if (!ctx) {
    alert('请先在数据导入区选择或拖入至少一个 .txt 数据文件');
    return;
  }

  // 复核属于上一次检查快照，重新检查后不得继承到相同 ID 的新结果。
  State.reviewedSet.clear();
  State.canvas.activeReviewCheckId = null;
  State.canvas.highlightTarget = null;
  if ($('unifiedCanvasReviewBox')) $('unifiedCanvasReviewBox').style.display = 'none';
  $('kpiViaCount').textContent = State.elements.vias.length;
  $('kpiTraceCount').textContent = State.elements.traces.length;
  $('kpiShapeCount').textContent = State.elements.shapes.length;
  renderDataIngestionBoxes();

  let pourError = null;
  try { if (ctx.tPour) validateUnifiedPourRules(); } catch (error) {
    pourError = error;
    UnifiedPourResults.invalidate(Boolean(ctx.tPour));
    State.results.pour.uncheckedReason = error.message;
  }

  State.allChecks = [
    ...runTraceEngine(ctx),
    ...runCopperEngine(ctx),
    ...runDfmEngine(ctx),
    ...runFanoutEngine(ctx),
    ...(pourError ? [] : runPourEngine(ctx))
  ];

  UnifiedRunSafety.mark();
  // Update UI Panels
  updateMasterKPIs();
  renderDashboard();
  renderMasterDefectsTable();
  renderModularViews();
  updateFilterCounters();
  if (pourError) alert(pourError.message + '；旧铜皮检查结果已清除，其他模块已重新检查');

  safeRAF(() => {
    fitCanvasToLayout();
    renderCanvas();
  });
}

