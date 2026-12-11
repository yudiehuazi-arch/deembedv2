/* ============================================================================
 * unified-fanout-io.js —— 扇出方案库预设加载、清空、JSON 导入导出与容错修复
 * ========================================================================== */
function loadFanoutPresets() {
  UnifiedRuleReadSafety.cancel('fanout');
  State.fanoutExplicitlyCleared = false;
  State.rules.fanoutSchemes = getDefaultFanoutPresets();
  renderFanoutSchemesGrid();
  showToast("已恢复 6 套标准扇出方案预设");
}

function clearFanoutLibrary() {
  if (!State.rules.fanoutSchemes || State.rules.fanoutSchemes.length === 0) {
    UnifiedRuleReadSafety.cancel('fanout');
    showToast("当前方案库已为空");
    return;
  }
  const ok = (typeof confirm === "function")
    ? confirm("确定要清空当前所有 " + State.rules.fanoutSchemes.length + " 套扇出方案吗？")
    : true;
  if (ok) {
    UnifiedRuleReadSafety.cancel('fanout');
    State.fanoutExplicitlyCleared = true;
    State.rules.fanoutSchemes = [];
    renderFanoutSchemesGrid();
    showToast("已清空扇出方案库");
  }
}

function exportFanoutLibraryJSON() {
  const data = {
    version: "2.0",
    exportedAt: new Date().toISOString(),
    schemes: State.rules.fanoutSchemes || []
  };
  openModal("导出扇出方案库 JSON", JSON.stringify(data, null, 2), "Fanout_Schemes_Library.json");
}

function parseAndRepairFanoutJson(input) {
  // 空方案库是显式配置，不能导入失败后悄悄沿用旧方案或恢复预设。
  try {
    const data = JSON.parse(String(input || '').replace(/^\uFEFF/, ''));
    const list = Array.isArray(data) ? data : data && (data.schemes ?? data.fanoutSchemes ?? data.data);
    if (Array.isArray(list) && list.length === 0) return {success:true, schemes:[], meta:Array.isArray(data) ? {} : data, recovered:false};
  } catch (_) { /* 保留原有截断 JSON 修复路径 */ }
  return FanoutChecker.parseAndRepairFanoutJson(input);
}

function confirmRecoveredFanout(res) {
  return !res.recovered || (typeof confirm === 'function' && confirm('文件不完整，可能遗漏方案或孔。请核对原文件；是否仍导入恢复出的部分数据？'));
}

function importFanoutLibraryJSON(event) {
  const file = event.target.files && event.target.files[0];
  if (!file) return;
  const job = UnifiedRuleReadSafety.begin('fanout');
  const reader = new FileReader();
  reader.onerror = reader.onabort = () => UnifiedRuleReadSafety.fail(job);
  reader.onload = function (e) {
    if (!UnifiedRuleReadSafety.accept(job)) return;
    const res = parseAndRepairFanoutJson(e.target.result);
    const list = Array.isArray(res) ? res : (res && Array.isArray(res.schemes) ? res.schemes : []);
    if (res && res.success && Array.isArray(res.schemes)) {
      if (!confirmRecoveredFanout(res)) return;
      let normalized;
      try { normalized = list.map(UnifiedFanoutSafety.normalize); }
      catch (error) { alert("扇出方案未导入，原配置保持不变: " + error.message); return; }
      State.fanoutExplicitlyCleared = normalized.length === 0;
      State.rules.fanoutSchemes = normalized.map((s, idx) => ({
        unit: "mil",
        id: s.id || ("sc_" + idx),
        name: s.name || ("方案_" + (idx + 1)),
        tag: s.tag || s.category || "导入方案",
        desc: s.desc || s.description || "",
        viaCount: (s.vias || []).length,
        vias: s.vias || []
      }));
      renderFanoutSchemesGrid();
      UnifiedRunSafety.verify();
      showToast("已导入 " + State.rules.fanoutSchemes.length + " 套扇出方案");
    } else {
      alert("未能从该 JSON 文件中识别出扇出方案数据");
    }
  };
  reader.readAsText(file);
  event.target.value = "";
}
