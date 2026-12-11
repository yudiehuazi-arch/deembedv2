/* ============================================================================
 * unified-runner.js —— 综合检查调度：数据汇总与五大引擎逐个执行
 * 综合一体化工作台的页面包，经典脚本，函数与状态挂在全局作用域
 * ========================================================================== */
function unifiedNonnegativeOrDefault(id, fallback) {
  const n = unifiedFanoutTolerance($(id)?.value);
  return n == null ? fallback : n;
}

function parsePcbElementsSafe(txt) {
  if (!txt || !txt.trim()) return { vias: [], traces: [], shapes: [], layers: [] };
  if (typeof PourChecker !== 'undefined' && PourChecker.parsePcbElements) {
    return PourChecker.parsePcbElements(txt);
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

  const parsedTrace = parsePcbElementsSafe(tTrace);
  const parsedConstraint = parsePcbElementsSafe(tConstraint);
  const parsedDfmFanout = parsePcbElementsSafe(tDfmFanout);
  const parsedPour = parsePcbElementsSafe(tPour);

  State.elements = mergeUniquePcbElements([parsedTrace, parsedConstraint, parsedDfmFanout, parsedPour]);

  return { tTrace, tConstraint, tDfmFanout, tPour, parsedTrace, parsedConstraint, parsedDfmFanout, parsedPour };
}

/** 走线检查：出线层线宽组合与差分线长差。结果写入 State.results 并返回缺陷条目。 */
function runTraceEngine(ctx) {
  const { tTrace, parsedTrace } = ctx;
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

  // 1.1 Line width combinations & length ranges (Grouped by Net & Layer for complete trace line evaluation)
  const netLayerTraces = new Map();
  if (tTrace) parsedTrace.traces.forEach(t => {
    const k = JSON.stringify([t.net || 'UNKNOWN',t.layer || 'UNKNOWN']);
    if (!netLayerTraces.has(k)) {
      netLayerTraces.set(k, {
        net: t.net || 'UNKNOWN',
        layer: t.layer || '未知层',
        traces: [],
        allWidths: [],
        firstId: t.id
      });
    }
    const entry = netLayerTraces.get(k);
    entry.traces.push(t);
    if (t.segments && t.segments.length > 0) {
      t.segments.forEach(s => {
        if (Number.isFinite(s.width)) entry.allWidths.push(s.width);
      });
    } else if (Number.isFinite(t.width)) {
      entry.allWidths.push(t.width);
    }
  });

  netLayerTraces.forEach(group => {
    const layerRule = findUnifiedTraceLayerRule(group.layer, State.rules.traceLayers);
    const compWidths = compressWidthSequence(group.allWidths);
    if (layerRule && (String(layerRule.lenRange || '').trim() || String(layerRule.specificRule || '').trim() || layerRule.minArc != null)) unsupportedGroups++;
    if (!layerRule || !unifiedValidWidthCombos(layerRule.combos) || !compWidths.length || ['enabled','checkWidth','lenMode','radMode','checkLen','checkWidthLen','checkRad'].some(k => Object.prototype.hasOwnProperty.call(layerRule,k))) { uncheckedGroups++; return; }
    const seqStr = compWidths.length > 0 ? compWidths.map(fmt).join('-') : '无走线';
    
    const evalResult = analyzeTraceWidthDiscrepancy(compWidths, layerRule.combos);

    traceChecks.push({
      id: JSON.stringify(['trace-width',group.net,group.layer]),
      category: 'trace',
      categoryName: '走线检查',
      target: `${group.net}`,
      targetType: '走线网络',
      layer: group.layer,
      item: '出线层线宽组合顺序',
      actual: seqStr,
      rule: layerRule.combos || '符合阻抗规范',
      pass: evalResult.pass,
      deviation: evalResult.pass ? '0 mil' : '组合不符',
      reason: evalResult.reason,
      objId: group.firstId
    });
  });

  const metrics = UnifiedTraceMetrics.run(tTrace, parsedTrace.traces);
  if (metrics.recognized) { traceChecks.push(...metrics.checks); unsupportedGroups = metrics.pending; }

  // 1.2 差分配对和逐层检查；缺失或含糊的输入不得按零参与比较。
  const diff = UnifiedTraceDiff.run(tTrace ? parsedTrace.traces : [], metrics, tTrace, {
    layer:checkLayerDiff,total:checkTotalDiff,layerTol:globalDiffLayerTol,totalTol:globalDiffTol
  });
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

/** 约束检查：过孔反焊盘、产品板非功能焊盘与 Padstack 层名。结果写入 State.results 并返回缺陷条目。 */
function runCopperEngine(ctx) {
  const { tConstraint } = ctx;
  // ==========================================
  // ENGINE 2: 约束检查 (仅使用 ② 约束检查数据框 tConstraint)
  // ==========================================
  const copperChecks = [];
  if (tConstraint && unifiedFanoutTolerance($('cfgAntiPadTol')?.value) === null) {
    State.results.copper = {hasData:true, unchecked:true, uncheckedReason:'约束数值容差必须是有限非负数，单位 mil', pass:null, checks:[], score:null};
    return copperChecks;
  }
  let noConnectionCount = 0;
  const chkAnti = $('cfgCheckAntiPad') ? $('cfgCheckAntiPad').checked : true;
  const chkNfp = $('cfgCheckNfp') ? $('cfgCheckNfp').checked : true;
  const chkPadstack = $('cfgCheckPadstackLayers') ? $('cfgCheckPadstackLayers').checked : true;
  const antiTol = unifiedNonnegativeOrDefault('cfgAntiPadTol', 0.5);
  const layerN = unifiedLayerCount();
  const sets = State.rules.constraintSets || [];
  const productMode = sets.some(set => set && set.matchMode === 'connections-trace-layers');

  if (tConstraint && typeof CopperCheck !== 'undefined' && CopperCheck.runCopperCheck) {
    const boardItems = CopperCheck.parseBoardItems(tConstraint);
    const checkRes = CopperCheck.runCopperCheck(boardItems, sets, {
      layerCount: layerN,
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
        if (r.status === '未检查') return;
        if (r.checkType === 'Padstack层名' && r.reason === '无连接记录') { noConnectionCount++; return; }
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
    hasData: Boolean(tConstraint), unchecked, uncheckedCount: noConnectionCount,
    uncheckedReason: unchecked ? (noConnectionCount ? `${noConnectionCount} 个信号孔无连接记录` : '没有可判定的约束检查项') : '',
    pass: unchecked ? null : (copperChecks.some(c => !c.pass) ? false : (noConnectionCount ? null : true)), checks: copperChecks,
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
  let parsedDfmObjects = false;
  State.dfmSkippedPairs = 0;
  if (tDfmFanout && typeof DfmCheck !== 'undefined' && DfmCheck.parseDfmItems) {
    const dfmData = DfmCheck.parseDfmItems(tDfmFanout, {
      gndPadDiameter: Number($('inpGndPadDiam').value),
      signalPadDiameter: Number($('inpSignalPadDiam').value),
      gndFirstDrill: Number($('inpGndDrillDiam').value),
      signalFirstDrill: Number($('inpSignalDrillDiam').value),
      padstackRules: UnifiedDfmPadstack.capture(),
      ...readUnifiedPadShapes()
    });
    parsedDfmObjects = Boolean(dfmData.vias.length || dfmData.traces.length);
    const padPairThreshold = Number($('inpThresholdPadPair')?.value ?? 6);
    const dfmRun = DfmCheck.runDfmCheck(dfmData.vias, dfmData.traces, {
      minClearanceGnd: unifiedNonnegativeOrDefault('inpThresholdGnd', 4.01575),
      minClearanceSignal: unifiedNonnegativeOrDefault('inpThresholdSignal', 5.04725),
      minClearancePadPair: Number.isFinite(padPairThreshold) ? padPairThreshold : 6,
      minCenterDistanceSameNet: Number($('inpUnifiedSameNetCenter').value),
      minCenterDistanceDiffNet: Number($('inpUnifiedDiffNetCenter').value),
      mode: $('selDfmMode')?.value || 'pad_to_trace',
      diffNetOnly: $('selDfmNetScope')?.value !== 'all_net',
      layerRules: UnifiedDfmLayerRules.read()
    });

    const mode = $('selDfmMode').value;
    (dfmRun.defectPairs || []).forEach(d => dfmChecks.push(unifiedDfmTraceResult(d, mode)));
    (dfmRun.padPairDefects || []).forEach(d => dfmChecks.push(unifiedDfmPadPairResult(d)));
    (dfmRun.viaCenterDefects || []).forEach(d => dfmChecks.push(unifiedDfmCenterResult(d)));
    State.dfmSkippedPairs = dfmRun.skippedNonSpanningPairs || 0;
  }
  const unchecked = Boolean(tDfmFanout) && !parsedDfmObjects;
  State.results.dfm = {
    hasData: Boolean(tDfmFanout), unchecked, uncheckedReason: unchecked ? '未解析到 DFM 过孔或走线' : '',
    pass: unchecked ? null : dfmChecks.length === 0, checks: dfmChecks,
    score: unchecked ? null : (dfmChecks.length === 0 ? 100 : Math.max(40, 100 - dfmChecks.length * 2))
  };
  return dfmChecks;
}

function runDfmEngine(ctx) {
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
    const fRes = fanoutEngine.runFanoutInspection(tDfmFanout, fanoutLib, {
      distanceTolerance: centerDistTolMil,
      allowRotation: true,
      allowMirror: true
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
  let run = null, checks = [], uncheckedReferences = 0;
  if (tPour) {
    UnifiedPourResults.clearReviews();
    run = PourChecker.runAllCopperChecks(tPour, {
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

