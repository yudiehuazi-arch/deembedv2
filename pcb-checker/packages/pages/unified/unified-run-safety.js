/* 检查结果只对应运行时的规则快照；更改配置后清除结果与复核。 */
const UnifiedRunSafety = (() => {
  let snapshot = null;
  function fingerprint() {
    const controls = [...document.querySelectorAll('#tabRules input:not([type=file]), #tabRules select, #tabRules textarea, #gridCategorizedDataBoxes select, #traceTableHeader')]
      .map(el => [el.id, el.type === 'checkbox' || el.type === 'radio' ? el.checked : el.value]);
    return JSON.stringify([State.rules, UnifiedDfmLayerRules.rows, controls]);
  }
  function invalidate(reason = '规则已更改，请重新检查') {
    snapshot = null;
    State.allChecks = []; State.reviewedSet.clear();
    State.canvas.activeReviewCheckId = null; State.canvas.highlightTarget = null;
    if ($('unifiedCanvasReviewBox')) $('unifiedCanvasReviewBox').style.display = 'none';
    const cats = {trace:'trace', copper:'constraint', dfm:'dfmFanout', fanout:'dfmFanout', pour:'pour'};
    Object.entries(cats).forEach(([key, input]) => {
      const hasData = Boolean(State.dataInputs[input].text.trim());
      State.results[key] = {hasData, unchecked:hasData, uncheckedReason:hasData ? reason : '', pass:null, checks:[], score:null};
    });
    updateMasterKPIs(); renderDashboard(); renderMasterDefectsTable(); renderModularViews();
    updateFilterCounters(); renderCanvas();
  }
  function verify() {
    if (snapshot !== null && fingerprint() !== snapshot) { invalidate(); return false; }
    return true;
  }
  function mark() { snapshot = fingerprint(); }
  function init() {
    ['input','change','click'].forEach(type => document.addEventListener(type, () => {
      if (snapshot !== null) queueMicrotask(verify);
    }));
  }
  return {invalidate, verify, mark, init};
})();

/* 按规则类别保护异步导入；全套快照与任何分项导入互斥。 */
const UnifiedRuleReadSafety = (() => {
  const revisions = Object.create(null);
  const sections = {trace:'fileTraceRules', constraint:'fileConstraintJson', dfm:'fileDfmRules', fanout:'fileFanoutRules', pour:'filePourRules'};
  function fingerprint(group) {
    if (group === 'master') return JSON.stringify([State.rules, State.fanoutExplicitlyCleared, UnifiedDfmLayerRules.rows, controls(document.getElementById('tabRules'))]);
    const rules = {
      trace: () => [State.rules.traceLayers, State.rules.traceSingle],
      constraint: () => State.rules.constraintSets,
      dfm: () => [State.rules.dfm, State.rules.dfmPadstackRules, UnifiedDfmLayerRules.rows],
      fanout: () => [State.rules.fanoutSchemes, State.fanoutExplicitlyCleared],
      pour: () => [State.rules.pourRule1, State.rules.specialShapeTemplates, State.rules.pourRule3]
    };
    const node = $(sections[group]);
    return JSON.stringify([rules[group](), controls(node && node.closest('.rule-acc'))]);
  }
  function controls(root) {
    return root ? [...root.querySelectorAll('input:not([type=file]),select,textarea')]
      .map(el => [el.id, el.type === 'checkbox' || el.type === 'radio' ? el.checked : el.value]) : [];
  }
  function begin(group) {
    if (group === 'master') Object.keys(sections).forEach(key => { revisions[key] = (revisions[key] || 0) + 1; });
    else revisions.master = (revisions.master || 0) + 1;
    revisions[group] = (revisions[group] || 0) + 1;
    return { group, revision: revisions[group], snapshot: fingerprint(group) };
  }
  function accept(job) {
    if (revisions[job.group] === job.revision && fingerprint(job.group) === job.snapshot) return true;
    showToast('规则已变更或有更新的导入，已忽略旧文件', false); return false;
  }
  function cancel(group) { revisions[group] = (revisions[group] || 0) + 1; revisions.master = (revisions.master || 0) + 1; }
  function fail(job) { if (revisions[job.group] === job.revision) alert('规则文件读取失败或已取消，原配置保持不变'); }
  return {begin, accept, cancel, fail};
})();
