/* ============================================================================
 * dfm-results-ui.js —— DFM 检查结果统计、孔对/走线对象视图切换与 CSV 导出
 * ========================================================================== */
(function (root) {
  'use strict';
  if (typeof document === 'undefined') return;

  var App = root.DfmApp;
  var $ = App.$;
  var State = App.State;
  var Units = App.Units;

  function statText(value) {
    return value && value.enabled ? (value.fail.toLocaleString() + ' / ' + value.total.toLocaleString()) : '未启用';
  }

  function renderPadPairResults() {
    var r = State.checkResult || {};
    if ($('statPadPairBadCount')) $('statPadPairBadCount').textContent = statText(r.padPairStats);
    if ($('statSameNetCenterBadCount')) $('statSameNetCenterBadCount').textContent = statText(r.sameNetCenterStats);
    if ($('statDiffNetCenterBadCount')) $('statDiffNetCenterBadCount').textContent = statText(r.diffNetCenterStats);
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
      if ($('pageInfo')) $('pageInfo').textContent = '显示 0 / 0 条结果记录';
      if ($('pageCurrent')) $('pageCurrent').textContent = '第 1 / 1 页';
      renderPadPairResults();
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
    var padDefects = result && (Array.isArray(result.padPairDefects) || Array.isArray(result.viaCenterDefects))
      ? (result.padPairDefects || []).concat(result.viaCenterDefects || []) : ((result && result.viaPairDefects) || []);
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
    var viaStats = result.viaPairStats || result.padPairStats || { enabled: false };
    if (viaStats.enabled && padDefects.length) {
      rows.push('');
      rows.push('"孔到孔间距不满足（共 ' + padDefects.length + ' 对规则记录）"');
      rows.push('序号,规则类型,孔A编号,孔A网络,孔A跨层,孔B编号,孔B网络,孔B跨层,中心距(' + unit + '),实测间距(' + unit + '),规则阈值(' + unit + '),偏差(' + unit + '),孔A焊盘直径(' + unit + '),孔B焊盘直径(' + unit + ')');
      padDefects.forEach(function (item, i) {
        var vias = root.DfmCheck.viaPairVias(item), a = vias[0], b = vias[1];
        rows.push([
          i + 1, '"' + (item.targetType || '孔到孔') + '"', a.id, '"' + a.net + '"', '"' + (a.spanShort || a.viaTypeLabel || '通孔') + '"',
          b.id, '"' + b.net + '"', '"' + (b.spanShort || b.viaTypeLabel || '通孔') + '"', Units.number(item.centerDist, 4),
          Units.number(item.evalDist, 4), Units.number(item.threshold, 4), Units.number(item.diff, 4),
          Units.number(a.padDiameter || a.padRadius * 2, 4), Units.number(b.padDiameter || b.padRadius * 2, 4)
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
      ? '每行一组孔对，直接展示两孔属性及这组孔对的全部规则检查情况'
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
