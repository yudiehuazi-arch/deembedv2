/* 检查结果只对应运行时的规则快照；更改配置后清除结果与复核。 */
const UnifiedRunSafety = (() => {
  let snapshot = null;
  function fingerprint() {
    const controls = [...document.querySelectorAll('#tabRules input:not([type=file]), #tabRules select, #tabRules textarea')]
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
