/* ============================================================================
 * dfm-results-ui.js —— DFM 检查结果统计、孔/走线对象视图切换与 CSV 导出
 * ========================================================================== */
(function (root) {
  'use strict';
  if (typeof document === 'undefined') return;

  var App = root.DfmApp;
  var $ = App.$;
  var State = App.State;
  var Units = App.Units;

  function renderPadPairResults() {
    var r = State.checkResult;
    var pp = (r && r.padPairStats) || { enabled: false, total: 0, fail: 0 };
    if ($('statPadPairBadCount')) $('statPadPairBadCount').textContent = pp.enabled
      ? (pp.fail.toLocaleString() + ' / ' + pp.total.toLocaleString()) : '未启用';
  }

  function renderNetGroupView() {
    if (App.ObjectViews) App.ObjectViews.renderVia();
  }

  function renderPairListView() {
    if (App.ObjectViews) App.ObjectViews.renderTrace();
  }

  function renderActiveView() {
    if (State.resViewMode === 'trace_object') renderPairListView();
    else renderNetGroupView();
  }

  function renderResults() {
    var r = State.checkResult;
    if (!r) {
      if ($('statBadCount')) $('statBadCount').textContent = '0';
      if ($('statGndBadCount')) $('statGndBadCount').textContent = '0 / 0';
      if ($('statSigBadCount')) $('statSigBadCount').textContent = '0 / 0';
      if ($('statPassCount')) $('statPassCount').textContent = '0';
      if ($('statTotalCount')) $('statTotalCount').textContent = '0';
      if ($('statMinDist')) $('statMinDist').textContent = '0.00';
      if ($('netGroupTableBody')) $('netGroupTableBody').innerHTML = '<tr><td colspan="9" class="empty-cell">暂无孔到孔检查结果</td></tr>';
      if ($('resTableBody')) $('resTableBody').innerHTML = '<tr><td colspan="9" class="empty-cell">暂无孔到线检查结果</td></tr>';
      if ($('pageInfo')) $('pageInfo').textContent = '显示 0 / 0 条对象记录';
      if ($('pageCurrent')) $('pageCurrent').textContent = '第 1 / 1 页';
      if ($('statPadPairBadCount')) $('statPadPairBadCount').textContent = '未启用';
      return;
    }
    $('statBadCount').textContent = r.failCount.toLocaleString();
    if ($('statGndBadCount')) $('statGndBadCount').textContent = r.gndStats.fail.toLocaleString() + ' / ' + r.gndStats.total.toLocaleString();
    if ($('statSigBadCount')) $('statSigBadCount').textContent = r.signalStats.fail.toLocaleString() + ' / ' + r.signalStats.total.toLocaleString();
    $('statPassCount').textContent = r.passCount.toLocaleString();
    $('statTotalCount').textContent = r.totalChecked.toLocaleString();
    $('statMinDist').textContent = Units.number(r.minObservedDist, 2);
    renderPadPairResults();
    renderActiveView();
  }

  function exportDfmCsv() {
    var result = State.checkResult;
    var linePairs = (result && result.pairs) || [];
    var padDefects = (result && result.padPairDefects) || [];
    if (!linePairs.length && !padDefects.length) { alert('暂无检查数据'); return; }
    var unit = Units.label();
    var headers = ['序号,状态,判定类型,过孔编号,过孔网络,过孔跨层类型,过孔连接起止层,过孔X(' + unit + '),过孔Y(' + unit + '),走线编号,走线层,走线网络,走线线宽(' + unit + '),走线最近点X(' + unit + '),走线最近点Y(' + unit + '),实测间距(' + unit + '),规则要求(' + unit + '),偏差(' + unit + '),一钻孔径(' + unit + '),焊盘直径(' + unit + ')'];
    var rows = linePairs.map(function (p, idx) {
      return [
        idx + 1, p.status, '"' + p.targetType + '"', p.via.id, '"' + p.via.net + '"',
        '"' + (p.via.viaTypeLabel || '通孔') + '"', '"' + (p.via.definedRaw || 'Top to Bottom') + '"',
        Units.number(p.via.origin[0], 4), Units.number(p.via.origin[1], 4), p.trace.id, '"' + p.trace.subset + '"', '"' + p.trace.net + '"',
        Units.number(p.trace.width, 4), Units.number(p.proj[0], 4), Units.number(p.proj[1], 4), Units.number(p.evalDist, 4),
        Units.number(p.threshold, 4), Units.number(p.diff, 4), Units.number(p.via.firstDrill, 4),
        Units.number(p.via.padDiameter || p.via.padRadius * 2, 4)
      ].join(',');
    });
    var ppStats = result.padPairStats || { enabled: false };
    if (ppStats.enabled && padDefects.length) {
      rows.push('');
      rows.push('"GND 孔盘到信号孔盘间距（阈值 ' + Units.text(ppStats.threshold, 4) + '，共 ' + padDefects.length + ' 对不满足）"');
      rows.push('序号,GND孔号,GND网络,GND跨层,信号孔号,信号网络,信号跨层,中心距(' + unit + '),孔盘间距实测(' + unit + '),规则阈值(' + unit + '),亏欠(' + unit + '),GND焊盘直径(' + unit + '),信号焊盘直径(' + unit + ')');
      padDefects.forEach(function (d, i) {
        rows.push([
          i + 1, d.gndVia.id, '"' + d.gndVia.net + '"', '"' + (d.spanGnd || d.gndVia.viaTypeLabel || '通孔') + '"',
          d.sigVia.id, '"' + d.sigVia.net + '"', '"' + (d.spanSig || d.sigVia.viaTypeLabel || '通孔') + '"',
          Units.number(d.centerDist, 4), Units.number(d.padAirgap, 4), Units.number(d.threshold, 4), Units.number(d.diff, 4),
          Units.number(d.gndPadDiameter, 4), Units.number(d.sigPadDiameter, 4)
        ].join(','));
      });
    }
    var blob = new Blob(['\uFEFF' + headers.concat(rows).join('\n')], { type: 'text/csv;charset=utf-8' });
    var link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = 'PCB_加工能力间距检查报告_' + new Date().toISOString().slice(0, 10) + '.csv';
    link.click();
  }

  function showView(mode) {
    var viaMode = mode === 'via_object';
    State.resViewMode = mode;
    State.currentPage = 1;
    $('btnViewNetGroup').className = viaMode ? 'btn pri' : 'btn sec';
    $('btnViewPairList').className = viaMode ? 'btn sec' : 'btn pri';
    $('netGroupViewContainer').style.display = viaMode ? 'block' : 'none';
    $('pairListViewContainer').style.display = viaMode ? 'none' : 'block';
    if ($('viewModeHint')) $('viewModeHint').textContent = viaMode
      ? '以孔为对象，汇总这个孔与周围孔的间距情况'
      : '以一条走线为对象，汇总这条走线与周围孔的间距情况';
    renderActiveView();
  }

  function bindResultsEvents() {
    if ($('btnViewNetGroup')) $('btnViewNetGroup').addEventListener('click', function () { showView('via_object'); });
    if ($('btnViewPairList')) $('btnViewPairList').addEventListener('click', function () { showView('trace_object'); });
    if ($('selPageSize')) $('selPageSize').addEventListener('change', function (e) { State.pageSize = e.target.value; State.currentPage = 1; renderResults(); });
    if ($('btnFirstPage')) $('btnFirstPage').addEventListener('click', function () { State.currentPage = 1; renderResults(); });
    if ($('btnPrevPage')) $('btnPrevPage').addEventListener('click', function () { if (State.currentPage > 1) { State.currentPage--; renderResults(); } });
    if ($('btnNextPage')) $('btnNextPage').addEventListener('click', function () { State.currentPage++; renderResults(); });
    if ($('btnLastPage')) $('btnLastPage').addEventListener('click', function () { State.currentPage = 999999; renderResults(); });
    if ($('btnFilterAll')) $('btnFilterAll').addEventListener('click', function () { State.activeFilter = 'all'; renderResults(); });
    if ($('btnFilterBad')) $('btnFilterBad').addEventListener('click', function () { State.activeFilter = 'bad'; renderResults(); });
    if ($('btnFilterBadUnreviewed')) $('btnFilterBadUnreviewed').addEventListener('click', function () { State.activeFilter = 'bad_unreviewed'; renderResults(); });
    if ($('btnFilterGnd')) $('btnFilterGnd').addEventListener('click', function () { State.activeFilter = 'gnd'; renderResults(); });
    if ($('btnFilterSig')) $('btnFilterSig').addEventListener('click', function () { State.activeFilter = 'signal'; renderResults(); });
    if ($('btnFilterOk')) $('btnFilterOk').addEventListener('click', function () { State.activeFilter = 'ok'; renderResults(); });
    document.querySelectorAll('#resStatsGrid .stat-box').forEach(function (box) {
      box.addEventListener('click', function () { if (box.dataset.filter) { State.activeFilter = box.dataset.filter; renderResults(); } });
    });
    if ($('inpSearch')) $('inpSearch').addEventListener('input', function (e) { State.searchQuery = e.target.value; State.currentPage = 1; renderResults(); });
    if ($('btnExportCsv')) $('btnExportCsv').addEventListener('click', exportDfmCsv);
    if ($('dockDfmExport')) $('dockDfmExport').addEventListener('click', exportDfmCsv);
  }

  root.renderResults = renderResults;
  root.renderNetGroupView = renderNetGroupView;
  root.renderPairListView = renderPairListView;
  root.renderPadPairResults = renderPadPairResults;
  root.exportDfmCsv = exportDfmCsv;
  root.showDfmResultView = showView;
  bindResultsEvents();
})(typeof window !== 'undefined' ? window : globalThis);
