/* ============================================================================
 * unified-rules-io.js —— 导出弹窗与五大引擎规则文件导入导出
 * 综合一体化工作台的页面包，经典脚本，函数与状态挂在全局作用域
 * ========================================================================== */
let _currentModalDownloadName = 'export.txt';
function downloadModalContent() {
  const content = $('txtModalExportContent') ? $('txtModalExportContent').value : '';
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = _currentModalDownloadName || 'export.txt';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function openModal(title, content, downloadName) {
  _currentModalDownloadName = downloadName || 'export.txt';
  $('lblModalExportTitle').textContent = title;
  $('txtModalExportContent').value = content;
  $('modalExport').style.display = 'flex';
}

function closeModal() {
  $('modalExport').style.display = 'none';
}

function copyModalContent() {
  const content = $('txtModalExportContent').value;
  copyTextToClipboard(content, '已复制到剪贴板');
}

function copyTextToClipboard(text, successMsg) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(() => {
      showToast(successMsg || '已复制到剪贴板');
    }).catch(() => {
      fallbackCopy(text, successMsg);
    });
  } else {
    fallbackCopy(text, successMsg);
  }
}

function fallbackCopy(text, successMsg) {
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.position = 'fixed';
  ta.style.left = '-9999px';
  document.body.appendChild(ta);
  ta.select();
  try {
    document.execCommand('copy');
    showToast(successMsg || '已复制到剪贴板');
  } catch (err) {
    alert('复制失败，请手动在文本框中全选复制。');
  }
  document.body.removeChild(ta);
}

// 不推断单位：覆盖标记或与数据单位不同都须人工确认，取消时不修改配置。
function confirmTraceImportUnits(snapshot, choice, dataUnit, master) {
  const single = UnifiedTraceSingleImport.isSnapshot(snapshot) ? snapshot : snapshot && snapshot.traceSingle;
  if (!single) return true;
  const fileUnit = single.unit, effective = !master && UnifiedTraceSingleImport.isSnapshot(snapshot) && choice !== 'file' ? choice : fileUnit;
  const label = unit => unit === 'micron' ? 'µm' : String(unit);
  const notes = [];
  if (effective !== fileUnit) notes.push(`文件标记 ${label(fileUnit)}，选择按 ${label(effective)} 解释规则数值（不转换原文件数值）`);
  if (dataUnit && dataUnit !== effective) notes.push(`走线数据选择 ${label(dataUnit)}，规则按 ${label(effective)} 解释；两者可不同，但须确认各自源单位`);
  if (!notes.length) return true;
  return confirm(notes.join('\n') + (master ? '\n全套导入使用文件标记；如标记错误，请取消并先在分项导入中修正。' : '') + '\n确认继续导入？取消将保留原配置。');
}

// 导出与导入全套五大规则 JSON
function exportMasterRules() {
  try { openModal('导出全套规则 JSON', JSON.stringify(UnifiedMasterRules.capture(), null, 2), 'PCB_全套综合检查规则约束.json'); }
  catch (error) { alert('全套规则导出失败: ' + error.message); }
}

function importMasterRulesPrompt() {
  const input = $('fileRulesInput');
  if (input) input.click();
}

function handleRulesFile(e) {
  const file = e.target.files[0];
  if (!file) return;
  const job = UnifiedRuleReadSafety.begin('master');
  const dataUnit = $('dataUnit_trace')?.value || '';
  const reader = new FileReader();
  reader.onerror = reader.onabort = () => UnifiedRuleReadSafety.fail(job);
  reader.onload = ev => {
    if (!UnifiedRuleReadSafety.accept(job)) return;
    try {
      const decoded = decodeTxt(ev.target.result);
      const rules = JSON.parse(decoded.text);
      if (($('dataUnit_trace')?.value || '') !== dataUnit) { showToast('走线数据单位已变更，已忽略旧文件', false); return; }
      UnifiedMasterRules.prepare(rules);
      if (!confirmTraceImportUnits(rules, 'file', dataUnit, true)) return;
      if (!UnifiedRuleReadSafety.accept(job) || ($('dataUnit_trace')?.value || '') !== dataUnit) return;
      UnifiedMasterRules.apply(rules);
    } catch (err) {
      alert('全套规则未导入，原配置保持不变: ' + err.message); return;
    }
    try { if (State.rawText) runMasterInspection(); }
    catch (err) { alert('规则已导入，但重新检查失败: ' + err.message); return; }
    showToast('已从本地文件载入全套综合约束规则');
  };
  reader.readAsArrayBuffer(file);
  e.target.value = '';
}

// Sub Rules Import Helpers
function importTraceRulesPrompt() { const input = $('fileTraceRules'); if (input) input.click(); }
function exportTraceRulesPrompt() {
  const layerTol = unifiedFanoutTolerance($('cfgDiffLayerTol')?.value);
  const totalTol = unifiedFanoutTolerance($('cfgDiffTol')?.value);
  const traceTol = unifiedFanoutTolerance($('cfgTraceTol')?.value);
  if (traceTol === null || layerTol === null || totalTol === null || State.rules.traceLayers.some(r => r.diffLayerTol != null && unifiedFanoutTolerance(r.diffLayerTol) === null)) { alert('走线数值和差分容差必须是有限非负数，单位 mil'); return; }
  try { UnifiedTraceDiff.validate($('cfgTraceSuffixPairs').value,$('cfgTraceManualPairs').value); }
  catch (error) { alert('差分配置无效: ' + error.message); return; }
  const data = {
    traceSuffixPairs:$('cfgTraceSuffixPairs').value, traceManualPairs:$('cfgTraceManualPairs').value,
    traceSingle:State.rules.traceSingle || null,
    kind: 'pcb-trace-rules',
    version: 5,
    tol: traceTol,
    diffLayerTol: layerTol,
    diffTotalTol: totalTol,
    checkLayerDiff: $('cfgCheckLayerDiff')?.checked !== false,
    checkTotalDiff: $('cfgCheckTotalDiff')?.checked !== false,
    rules: State.rules.traceLayers.map(r => ({
      layer: r.layer,
      widthsText: r.combos,
      combos: r.combos,
      lenRange: r.lenRange,
      lenText: r.lenRange,
      diffLayerTol: r.diffLayerTol,
      widthLensText: r.specificRule,
      specificRule: r.specificRule,
      radText: r.minArc == null ? '' : String(r.minArc),
      minArc: r.minArc == null ? null : r.minArc,
      ...(r.source ? {source:r.source} : {})
    })),
    traceLayers: State.rules.traceLayers
  };
  openModal('导出走线规则 JSON', JSON.stringify(data, null, 2), 'PCB_走线检查规则.json');
}

function handleTraceRulesFile(e) {
  const file = e.target.files[0];
  if (!file) return;
  const job = UnifiedRuleReadSafety.begin('trace');
  const unitChoice = $('cfgTraceImportUnit')?.value || 'file';
  const dataUnit = $('dataUnit_trace')?.value || '';
  const reader = new FileReader();
  reader.onerror = reader.onabort = () => UnifiedRuleReadSafety.fail(job);
  reader.onload = ev => {
    if (!UnifiedRuleReadSafety.accept(job) || ($('cfgTraceImportUnit')?.value || 'file') !== unitChoice || ($('dataUnit_trace')?.value || '') !== dataUnit) return;
    let applied = false;
    try {
      const decoded = decodeTxt(ev.target.result);
      let r = JSON.parse(decoded.text);
      const original = r;
      if (UnifiedTraceSingleImport.isSnapshot(r) && unitChoice !== 'file') r = Object.assign({}, r, {unit:unitChoice});
      ['tol','diffLayerTol','diffTotalTol','diffTol'].forEach(key => { if (Object.prototype.hasOwnProperty.call(r,key) && unifiedFanoutTolerance(r[key]) === null) throw new Error(key + '必须是有限非负数'); });
      ['checkLayerDiff','checkTotalDiff'].forEach(key => { if (Object.prototype.hasOwnProperty.call(r,key) && typeof r[key] !== 'boolean') throw new Error(key + '必须是布尔值'); });
      let newRules = parseTraceRulesJson(r), nextSingle = null;
      if (UnifiedTraceSingleImport.isSnapshot(r)) {
        const prepared = UnifiedTraceSingleImport.prepare(r); newRules = prepared.rules; nextSingle = prepared.single;
      } else if (r.kind === 'pcb-trace-rules' && r.version === 5 && r.traceSingle != null) {
        nextSingle = UnifiedTraceSingleImport.fullSnapshot(r.traceSingle);
        if (!Array.isArray(r.traceLayers)) throw new Error('缺少差分分层表');
        newRules = JSON.parse(JSON.stringify(r.traceLayers));
        if (newRules.length !== nextSingle.rules.length || newRules.some((row,i)=>row.layer !== nextSingle.rules[i].layer)) throw new Error('单项走线规则与差分分层表不一致');
      }
      let pairing;
      if (r.kind === 'pcb-trace-rules' && r.version === 5) {
        pairing = {suffixes:r.traceSuffixPairs ?? UnifiedTraceDiff.defaultSuffixes, manual:r.traceManualPairs ?? ''};
        UnifiedTraceDiff.validate(pairing.suffixes,pairing.manual);
      }
      if (newRules.some(rule => rule.diffLayerTol != null && unifiedFanoutTolerance(rule.diffLayerTol) === null)) throw new Error('分层差分容差必须是有限非负数');
      const explicitRules = Array.isArray(r) || ['rules','traceLayers','layers','layerRules'].some(key => Object.prototype.hasOwnProperty.call(r,key));
      if (!explicitRules && !newRules.length) throw new Error('未找到走线分层规则');
      if (!confirmTraceImportUnits(original, unitChoice, dataUnit, false)) return;
      if (!UnifiedRuleReadSafety.accept(job) || ($('cfgTraceImportUnit')?.value || 'file') !== unitChoice || ($('dataUnit_trace')?.value || '') !== dataUnit) return;
      State.rules.traceLayers = newRules; State.rules.traceSingle = nextSingle;
      applied = true; UnifiedRunSafety.invalidate('走线规则已导入，请重新检查');

      // 单项快照的数值容差必须与分项判定一起恢复。
      if (r.tol != null && $('cfgTraceTol')) $('cfgTraceTol').value = UnifiedTraceSingleImport.isSnapshot(r) ? UnifiedTraceSingleImport.tolerance(r) : r.tol;
      // Check global parameters
      if (r.diffLayerTol != null && $('cfgDiffLayerTol')) $('cfgDiffLayerTol').value = r.diffLayerTol;
      if (r.diffTotalTol != null && $('cfgDiffTol')) $('cfgDiffTol').value = r.diffTotalTol;
      if (r.diffTol != null && $('cfgDiffTol')) $('cfgDiffTol').value = r.diffTol;
      if (r.checkLayerDiff != null && $('cfgCheckLayerDiff')) $('cfgCheckLayerDiff').checked = !!r.checkLayerDiff;
      if (r.checkTotalDiff != null && $('cfgCheckTotalDiff')) $('cfgCheckTotalDiff').checked = !!r.checkTotalDiff;
      if (pairing) { $('cfgTraceSuffixPairs').value = pairing.suffixes; $('cfgTraceManualPairs').value = pairing.manual; }

      renderRulesUI();
      if (State.rawText) runMasterInspection();
      showToast(`已导入走线规则 JSON：已更新 ${newRules.length} 条层规则`);
    } catch (err) {
      alert((applied ? '走线规则已导入，但刷新或重新检查失败: ' : '走线规则未导入: ') + err.message);
    }
  };
  reader.readAsArrayBuffer(file);
  e.target.value = '';
}

function importConstraintTxtPrompt() { const input = $('fileConstraintTxt'); if (input) input.click(); }
function handleConstraintTxtFile(e) {
  const file = e.target.files[0];
  if (!file) return;
  const job = UnifiedRuleReadSafety.begin('constraint');
  const reader = new FileReader();
  reader.onerror = reader.onabort = () => UnifiedRuleReadSafety.fail(job);
  reader.onload = ev => {
    if (!UnifiedRuleReadSafety.accept(job)) return;
    let applied = false;
    try {
      const decoded = decodeTxt(ev.target.result);
      const text = decoded.text;
      const parsedSets = parseConstraintText(text, file.name);
      if (parsedSets && parsedSets.length) {
        State.rules.constraintSets = parsedSets;
        applied = true; UnifiedRunSafety.invalidate('约束规则已导入，请重新检查');
        updateUnifiedLayerCountHint();
        reexpandAll();
        renderRulesUI();
        if (State.rawText) runMasterInspection();
        showToast(`已从约束 TXT 文件 ${file.name} 解析出 ${parsedSets.length} 套约束，编码 ${decoded.enc}`);
        return;
      }
      showToast(`约束文件 ${file.name} 已读取`);
    } catch (err) { alert((applied ? '约束 TXT 已导入，但刷新或重新检查失败: ' : '约束 TXT 未导入: ') + err.message); }
  };
  reader.readAsArrayBuffer(file);
  e.target.value = '';
}

function importConstraintJsonPrompt() { const input = $('fileConstraintJson'); if (input) input.click(); }
function handleConstraintJsonFile(e) {
  const file = e.target.files[0];
  if (!file) return;
  const job = UnifiedRuleReadSafety.begin('constraint');
  const reader = new FileReader();
  reader.onerror = reader.onabort = () => UnifiedRuleReadSafety.fail(job);
  reader.onload = ev => {
    if (!UnifiedRuleReadSafety.accept(job)) return;
    let applied = false;
    try {
      const decoded = decodeTxt(ev.target.result);
      const r = JSON.parse(decoded.text);
      if (!r || typeof r !== 'object') throw new Error('约束文件必须是对象或数组');
      const present = key => r != null && Object.prototype.hasOwnProperty.call(r,key);
      ['antiPadTol','valTol','posTol'].forEach(key => { if (present(key) && unifiedFanoutTolerance(r[key]) === null) throw new Error(key + '必须是有限非负数'); });
      ['layerCount','stack'].forEach(key => {
        if (present(key) && (String(r[key] ?? '').trim() === '' || !Number.isInteger(Number(r[key])) || Number(r[key]) < 1 || Number(r[key]) > 64)) throw new Error(key + '必须是 1 到 64 的整数');
      });
      const hasSets = Array.isArray(r) || ['sets','constraintSets','rules'].some(present);
      if (!hasSets && !['antiPadTol','valTol','posTol','layerCount','stack'].some(present)) throw new Error('未找到约束规则或参数');
      ['sets','constraintSets','rules'].forEach(key => { if (present(key) && !Array.isArray(r[key])) throw new Error(key + '必须是数组'); });
      let sets = [];
      if (Array.isArray(r)) sets = r;
      else if (r.sets && Array.isArray(r.sets)) sets = r.sets;
      else if (r.constraintSets && Array.isArray(r.constraintSets)) sets = r.constraintSets;
      else if (r.rules && Array.isArray(r.rules)) sets = r.rules;

      if (hasSets) {
        if (sets.some(s => !s || typeof s !== 'object' || Array.isArray(s))) throw new Error('约束规则必须是对象数组');
        sets.forEach(s => {
          if (!s.constraints || !s.constraints.length) {
            s.constraints = buildConstraints(s.rules || []);
          }
          if (!s.fanLayer) s.fanLayer = fanLayerOf(s);
        });
        State.rules.constraintSets = sets;
        applied = true;
      }

      if (!applied) applied = true;
      UnifiedRunSafety.invalidate('约束规则已导入，请重新检查');
      if (present('layerCount') && $('cfgLayerCount')) $('cfgLayerCount').value = r.layerCount;
      if (present('stack') && $('cfgLayerCount')) $('cfgLayerCount').value = r.stack;
      if (present('antiPadTol') && $('cfgAntiPadTol')) $('cfgAntiPadTol').value = r.antiPadTol;
      if (present('valTol') && $('cfgAntiPadTol')) $('cfgAntiPadTol').value = r.valTol;
      if (present('posTol')) $('cfgConstraintPosTol').value = r.posTol;
      else if (r.kind === 'pcb-copper-rules' && r.version === 3) $('cfgConstraintPosTol').value = '0.05';

      reexpandAll();
      renderRulesUI();
      if (State.rawText) runMasterInspection();
      showToast(`已导入约束规则 JSON：已更新 ${State.rules.constraintSets.length} 套约束`);
    } catch (err) { alert((applied ? '约束 JSON 已导入，但刷新或重新检查失败: ' : '约束 JSON 未导入: ') + err.message); }
  };
  reader.readAsArrayBuffer(file);
  e.target.value = '';
}

function exportConstraintJsonPrompt() {
  const tolerance = unifiedFanoutTolerance($('cfgAntiPadTol')?.value);
  const posTolerance = unifiedFanoutTolerance($('cfgConstraintPosTol')?.value);
  if (tolerance === null || posTolerance === null) { alert('约束位置及数值容差必须是有限非负数，单位 mil'); return; }
  const data = {
    kind: 'pcb-copper-rules',
    version: 3,
    layerCount: unifiedLayerCount(),
    antiPadTol: tolerance,
    posTol: posTolerance,
    sets: State.rules.constraintSets
  };
  openModal('导出约束规则 JSON', JSON.stringify(data, null, 2), 'PCB_叠层约束规则.json');
}

function importDfmRulesPrompt() { const input = $('fileDfmRules'); if (input) input.click(); }
function exportDfmRulesPrompt() {
  try {
    const dfm = UnifiedDfmSafety.capture();
    openModal('导出 DFM 规则 JSON', JSON.stringify(Object.assign({kind:'pcb-dfm-rules', version:4, internalUnit:'mil'}, dfm), null, 2), 'PCB_DFM制造能力规则.json');
  } catch (error) { alert('DFM 规则导出失败: ' + error.message); }
}

function handleDfmRulesFile(e) {
  const file = e.target.files[0];
  if (!file) return;
  const job = UnifiedRuleReadSafety.begin('dfm');
  const reader = new FileReader();
  reader.onerror = reader.onabort = () => UnifiedRuleReadSafety.fail(job);
  reader.onload = ev => {
    if (!UnifiedRuleReadSafety.accept(job)) return;
    try {
      const dfm = UnifiedDfmSafety.prepareImport(JSON.parse(decodeTxt(ev.target.result).text));
      UnifiedMasterRules.apply({dfm});
    } catch (err) { alert('DFM 规则未导入，原配置保持不变: ' + err.message); return; }
    try { if (State.rawText) runMasterInspection(); }
    catch (err) { alert('DFM 规则已导入，但重新检查失败: ' + err.message); return; }
    showToast('已导入 DFM 制造能力规则 JSON 并更新参数');
  };
  reader.readAsArrayBuffer(file);
  e.target.value = '';
}

function importFanoutRulesPrompt() { const input = $('fileFanoutRules'); if (input) input.click(); }
function exportFanoutRulesPrompt() {
  const tol = unifiedFanoutTolerance($('cfgCenterDistTol')?.value);
  if (tol === null) { alert('扇出中心距容差必须是有限非负数，单位 mil'); return; }
  const data = {kind:'pcb-unified-fanout-rules',version:1,centerDistTolMil:tol,
    allowRotation:$('cfgFanoutRotation').checked,allowMirror:$('cfgFanoutMirror').checked,
    allowArbitraryRotation:$('cfgFanoutArbitrary').checked,schemes:State.rules.fanoutSchemes || []};
  openModal('导出扇出规则 JSON', JSON.stringify(data, null, 2), 'PCB_扇出方案库规则.json');
}

function handleFanoutRulesFile(e) {
  const file = e.target.files && e.target.files[0];
  if (!file) return;
  const job = UnifiedRuleReadSafety.begin('fanout');
  const reader = new FileReader();
  reader.onerror = reader.onabort = () => UnifiedRuleReadSafety.fail(job);
  reader.onload = ev => {
    if (!UnifiedRuleReadSafety.accept(job)) return;
    let applied = false;
    try {
      const decoded = decodeTxt(ev.target.result);
      const res = parseAndRepairFanoutJson(decoded.text);
      if (res.success && Array.isArray(res.schemes)) {
        if (!confirmRecoveredFanout(res)) return;
        const meta = res.meta || {};
        if (meta.geomTolMil != null && unifiedFanoutTolerance(meta.geomTolMil) === null) throw new Error('扇出刚体容差必须是有限非负数，单位 mil');
        if (meta.centerDistTolMil != null && unifiedFanoutTolerance(meta.centerDistTolMil) === null) throw new Error('扇出中心距容差必须是有限非负数，单位 mil');
        const options = {allowRotation:'cfgFanoutRotation',allowMirror:'cfgFanoutMirror',allowArbitraryRotation:'cfgFanoutArbitrary'};
        Object.keys(options).forEach(k => { if (Object.prototype.hasOwnProperty.call(meta,k) && typeof meta[k] !== 'boolean') throw new Error(k + '必须是布尔值'); });
        State.rules.fanoutSchemes = res.schemes.map(UnifiedFanoutSafety.normalize);
        applied = true; UnifiedRunSafety.invalidate('扇出规则已导入，请重新检查');
        State.fanoutExplicitlyCleared = res.schemes.length === 0;
        if (meta.geomTolMil != null && $('cfgGeomTol')) $('cfgGeomTol').value = meta.geomTolMil;
        if (meta.centerDistTolMil != null && $('cfgCenterDistTol')) $('cfgCenterDistTol').value = meta.centerDistTolMil;
        Object.entries(options).forEach(([k,id]) => { if (Object.prototype.hasOwnProperty.call(meta,k)) $(id).checked = meta[k]; });
        renderFanoutSchemesGrid();
        if (State.rawText) runMasterInspection();
        if (res.recovered) {
          showToast(res.message);
        } else {
          showToast(`已导入 ${res.schemes.length} 套扇出方案`);
        }
      } else {
        alert('未在文件中找到有效的扇出方案数据');
      }
    } catch (err) { alert((applied ? '扇出规则已导入，但刷新或重新检查失败: ' : '扇出规则未导入: ') + err.message); }
  };
  reader.readAsArrayBuffer(file);
  e.target.value = '';
}

function importPourRulesPrompt() { const input = $('filePourRules'); if (input) input.click(); }
function exportPourRulesPrompt() {
  try { PourThresholds.read('cfgPourSmallArea', '小铜皮面积阈值'); PourThresholds.read('cfgPourMinArc', '铜皮最小圆弧半径'); } catch (error) { alert(error.message); return; }
  const data = {
    kind: 'pcb-pour-rules',
    version: 2, internalUnit: 'mil', hdiRadiusUnit: 'mm',
    viaCoverageRules: State.rules.pourRule1.map(r => ({
      id: r.id,
      padstack: r.padstack,
      layers: r.layers.split(/[,;\s]+/).filter(Boolean),
      coverageRadius: r.radius
    })),
    specialShapeTemplates: State.rules.specialShapeTemplates || [],
    traceMarginRules: State.rules.pourRule3.map(r => ({
      id: r.id,
      traceLayer: r.traceLayer,
      upperRefLayer: r.upperRef,
      lowerRefLayer: r.lowerRef,
      minMargin: r.margin
    })),
    smallCopperAreaThreshold: PourThresholds.read('cfgPourSmallArea', '小铜皮面积阈值'),
    minArcRadius: PourThresholds.read('cfgPourMinArc', '铜皮最小圆弧半径')
  };
  openModal('导出铜皮规则 JSON', JSON.stringify(data, null, 2), 'PCB_铜皮检查规则.json');
}

function handlePourRulesFile(e) {
  const file = e.target.files[0];
  if (!file) return;
  const job = UnifiedRuleReadSafety.begin('pour');
  const reader = new FileReader();
  reader.onerror = reader.onabort = () => UnifiedRuleReadSafety.fail(job);
  reader.onload = ev => {
    if (!UnifiedRuleReadSafety.accept(job)) return;
    try {
      const decoded = decodeTxt(ev.target.result);
      UnifiedPourImport.apply(JSON.parse(decoded.text));
    } catch (err) { alert('铜皮规则未导入，原配置保持不变: ' + err.message); return; }
    try { if (State.rawText) runMasterInspection(); }
    catch (err) { alert('铜皮规则已导入，但重新检查失败: ' + err.message); return; }
    showToast('已导入铜皮检查规则 JSON 并即时刷新配置表');
  };
  reader.readAsArrayBuffer(file);
  e.target.value = '';
}

function handlePourShapeTxtFile(e) {
  const file = e.target.files[0];
  if (!file) return;
  const job = UnifiedRuleReadSafety.begin('pour');
  const reader = new FileReader();
  reader.onerror = reader.onabort = () => UnifiedRuleReadSafety.fail(job);
  reader.onload = ev => {
    if (!UnifiedRuleReadSafety.accept(job)) return;
    let applied = false;
    try {
      const decoded = decodeTxt(ev.target.result);
      const text = decoded.text;
      const parsed = (typeof PourChecker !== 'undefined' && PourChecker.parsePcbElements) ?
        PourChecker.parsePcbElements(text) : { shapes: [] };
      
      if (!parsed.shapes.length) throw new Error('未识别到 Shape Item，未导入任何模板');
      if (parsed.shapes.some(sh => !sh.boundary.length || !Number.isFinite(sh.area) || sh.area <= 0)) {
        throw new Error('存在无有效外轮廓或面积的 Shape Item，未导入任何模板');
      }
      const templates = parsed.shapes.map((sh, idx) => ({
        id: `tmpl_txt_${Date.now()}_${idx}`, name: `${sh.layer || 'L2'}导入异型铜皮_${idx + 1}`,
        padstack: 'BGA_3510', differentialCenterDistance: null, hdiSearchRadiusMm: null,
        layer: sh.layer || '02G01P', set: PourChecker.normalizeSpecialShapeSet(sh.set, 'Shape'),
        expectedArea: sh.area, areaTolerance: 30.0, rawTxt: sh.rawText, rawShapeUnit: 'mil', shape: sh
      }));
      State.rules.specialShapeTemplates = (State.rules.specialShapeTemplates || []).concat(templates);
      applied = true; UnifiedRunSafety.invalidate('异型铜皮模板已导入，请重新检查');
      renderRulesUI();
      if (State.rawText) runMasterInspection();
      showToast(`已从 TXT 解析出 ${parsed.shapes.length} 个异型铜皮模板并已填入规则二表格`);
    } catch (err) {
      alert((applied ? '异型铜皮模板已导入，但刷新或重新检查失败: ' : '异型铜皮 TXT 未导入: ') + err.message);
    }
  };
  reader.readAsArrayBuffer(file);
  e.target.value = '';
}

