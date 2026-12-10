/* 扇出待检数据导入与预览；检查仅由用户手动启动。 */
(function (root) {
  'use strict';
  if (typeof document === 'undefined') return;
  var State = root.State;
  var FC = root.FanoutChecker;
  var previewTimer = null;
  var loadVersion = 0;

  function setFanoutRunHint(message) {
    var hint = document.getElementById('fanoutRunHint');
    if (hint) hint.textContent = message;
  }

  function cancelFanoutImportPreview() {
    if (previewTimer) clearTimeout(previewTimer);
    previewTimer = null;
  }

  function clearResults() {
    State.vias = [];
    State.traces = [];
    State.previewTraces = [];
    State.traceSummary = null;
    State.clusters = [];
    State.filteredClusters = [];
    State.summary = null;
    State.inspectionLibrarySnapshot = null;
    State.inspectionLibrarySignature = '';
    State.resultsStale = false;
    State.inspectionDataUnit = '';
    State.inspectionDistToleranceMil = null;
    State.unitResultsStale = false;
    State.reviewedClusters.clear();
    State.selectedClusterId = null;
    State.selectedTraceId = null;
    State.canvas.returnPosition = null;
    State.canvas.hasInitialFit = false;
    ['fanoutLibraryStaleNotice', 'fanoutUnitStaleNotice', 'fanoutToleranceStaleNotice'].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.hidden = true;
    });
    var button = document.getElementById('btnReturnFanoutResults');
    if (button) button.style.display = 'none';
    if (root.closeInfoBox) root.closeInfoBox();
    root.renderImportedTraceOverview([], [], null);
    root.updateTopKPIs();
    root.renderResultsTable();
    if (root.renderAnalysisTab) root.renderAnalysisTab();
    if (root.buildCanvasSpatialGrid) root.buildCanvasSpatialGrid();
    if (root.renderCanvas) root.renderCanvas();
  }

  function stageFanoutInput(txt, sourceName) {
    cancelFanoutImportPreview();
    clearResults();
    if (txt) {
      var parsed = FC.parseFanoutInputData(txt, root.fanoutUnitToMil(1));
      State.vias = parsed.vias;
      State.traces = parsed.traces;
      State.previewTraces = parsed.traces;
      State.traceSummary = parsed.traceSummary;
      root.renderImportedTraceOverview(parsed.vias, parsed.traces, parsed.traceSummary);
      root.updateTopKPIs();
      if (root.buildCanvasSpatialGrid) root.buildCanvasSpatialGrid();
      if (root.renderCanvas) root.renderCanvas();
    }
    setFanoutRunHint(txt
      ? ('已导入' + (sourceName ? '：' + sourceName : '待检数据') + '，请手动点击“立即运行扇出方案检查”。')
      : '载入数据后点击运行');
  }

  function handleViaFileUpload(event) {
    var file = event.target.files && event.target.files[0];
    if (!file) return;
    var version = ++loadVersion;
    var reader = new FileReader();
    reader.onload = function (e) {
      if (version !== loadVersion) return;
      var raw = e.target.result;
      State.rawText = raw;
      var ta = document.getElementById('txtViaInput');
      ta.value = raw.length > 100000
        ? '[ 已加载大型文件: ' + file.name + ' ]\n' + raw.split(/\r?\n/).slice(0, 15).join('\n') : raw;
      stageFanoutInput(raw, file.name);
    };
    reader.readAsText(file);
    event.target.value = '';
  }

  function loadSample(path, name, error) {
    if (typeof root.fetch !== 'function') return;
    var version = ++loadVersion;
    root.fetch(path).then(function (r) { return r.text(); }).then(function (txt) {
      if (version !== loadVersion) return;
      State.rawText = '';
      document.getElementById('txtViaInput').value = txt;
      stageFanoutInput(txt, name);
    }).catch(function () { if (version === loadVersion) alert(error); });
  }

  function loadSample26Vias() {
    loadSample('sample/via_trace_airgap_sample.txt', '26 孔 + 71 段走线样本', '无法载入示例文件');
  }

  function loadSampleTraceOnly() {
    loadSample('sample/走线示例.txt', '纯走线样本', '无法载入走线示例文件');
  }

  function scheduleImportPreviewUpdate(invalidateResults) {
    cancelFanoutImportPreview();
    if (invalidateResults) {
      ++loadVersion;
      State.rawText = '';
      clearResults();
      setFanoutRunHint('数据已更改，请手动点击“立即运行扇出方案检查”。');
    }
    previewTimer = setTimeout(function () {
      previewTimer = null;
      var ta = document.getElementById('txtViaInput');
      var taVal = ta ? ta.value.trim() : '';
      var txt = (State.rawText && taVal.indexOf('[ 已加载大型文件:') === 0) ? State.rawText : taVal;
      if (invalidateResults || !State.summary) {
        stageFanoutInput(txt, '粘贴数据');
      } else if (txt && txt.length <= 350000) {
        var parsed = FC.parseFanoutInputData(txt, root.fanoutUnitToMil(1));
        State.previewTraces = parsed.traces;
        root.renderImportedTraceOverview(parsed.vias, parsed.traces, parsed.traceSummary);
      }
    }, 150);
  }

  root.setFanoutRunHint = setFanoutRunHint;
  root.cancelFanoutImportPreview = cancelFanoutImportPreview;
  root.handleViaFileUpload = handleViaFileUpload;
  root.loadSample26Vias = loadSample26Vias;
  root.loadSampleTraceOnly = loadSampleTraceOnly;
  root.scheduleImportPreviewUpdate = scheduleImportPreviewUpdate;
})(typeof window !== 'undefined' ? window : globalThis);
