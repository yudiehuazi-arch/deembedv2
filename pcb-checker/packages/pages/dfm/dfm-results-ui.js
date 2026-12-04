/* ============================================================================
 * dfm-results-ui.js —— DFM 加工能力检查：结果聚合/对偶表、孔盘间距表、规律分析与 CSV 导出
 * ========================================================================== */
(function (root) {
  'use strict';
  if (typeof document === 'undefined') return;

  var App = root.DfmApp;
  var $ = App.$;
  var escHtml = App.escHtml;
  var State = App.State;
  var Units = App.Units;
  var NET_COLORS = App.NET_COLORS;

  /** 统计卡：孔到孔超标数 / 检查数。缺陷行统一显示在视图二明细表，这里不再有独立卡片。 */
  function renderPadPairResults() {
    var r = State.checkResult;
    var pp = (r && r.padPairStats) || { enabled: false, total: 0, fail: 0 };
    if ($('statPadPairBadCount')) {
      $('statPadPairBadCount').textContent = pp.enabled
        ? (pp.fail.toLocaleString() + ' / ' + pp.total.toLocaleString())
        : '未启用';
    }
  }

  /** 生成视图一整条聚合明细的全文索引，范围与行内可见汇总、孔号和展开明细一致。 */
  function netGroupSearchText(item) {
    var isBad = item.failCount > 0;
    var vias = (item.uniqueViaIds || []).map(function (id) { return 'Via ' + id; }).join(' ');
    var detail = (item.defects || []).map(function (p) {
      return ['Via ' + p.via.id, p.via.net, p.via.spanLabel || '通孔', p.targetType,
        'Trace ' + p.trace.id, Units.text(p.trace.width, 2), p.proj && p.proj.map(function (v) { return Units.number(v, 2); }).join(' '),
        Units.text(p.evalDist, 2), '≥ ' + Units.text(p.threshold, 2),
        Units.text(p.diff, 2)].join(' ');
    }).join(' ');
    return ['出线层', item.layer, '走线目标网络', item.net,
      item.traceSegments + ' 段', Units.text(item.totalLength, 1), item.status,
      isBad ? '存在 ' + item.failCount + ' 处不满足' : '全部满足',
      '到GND孔 ' + item.gndFailCount + ' 处', '到信号孔 ' + item.signalFailCount + ' 处',
      '涉及 ' + item.uniqueViaCount + ' 孔', Units.text(item.minDist, 2),
      '-' + Units.text(item.maxDeviation, 2), vias, detail,
      isBad ? '展开明细 收起明细' : '', '画布高亮'].join(' ');
  }

  function matchesNetGroupKeyword(item, query) {
    if (!query) return true;
    var text = netGroupSearchText(item).toLowerCase();
    if (/^via\s*/i.test(query)) {
      var viaId = query.replace(/^via\s*/i, '').trim();
      return text.indexOf(query) >= 0 || (!!viaId && text.indexOf('via ' + viaId) >= 0);
    }
    return text.indexOf(query) >= 0;
  }

  function renderNetGroupView() {
    var r = State.checkResult;
    var tbody = $('netGroupTableBody');
    if (!tbody) return;
    if (!r || !r.netLayerAnalysis || !r.netLayerAnalysis.length) {
      tbody.innerHTML = '<tr><td colspan="9" style="text-align:center;color:var(--sub);padding:24px">暂无走线网络聚合结果</td></tr>';
      return;
    }

    var query = (State.searchQuery || '').toLowerCase().trim();
    var filter = State.activeFilter;
    var filteredNets = r.netLayerAnalysis.filter(function (item) {
      if (filter === 'bad' && item.failCount === 0) return false;
      if (filter === 'bad_unreviewed' && (item.failCount === 0 || (item.defects || []).every(function (p) { return State.reviewedKeys[p.via.id + '_' + p.trace.id]; }))) return false;
      if (filter === 'ok' && item.failCount > 0) return false;
      if (filter === 'gnd' && item.gndFailCount === 0) return false;
      if (filter === 'signal' && item.signalFailCount === 0) return false;
      return matchesNetGroupKeyword(item, query);
    });

    if (!filteredNets.length) {
      tbody.innerHTML = '<tr><td colspan="9" style="text-align:center;color:var(--sub);padding:24px">未找到符合当前筛选条件的走线网络</td></tr>';
      return;
    }

    var html = '';
    filteredNets.forEach(function (item, idx) {
      var isBad = item.failCount > 0;
      var rowKey = item.layer + '___' + item.net;
      var isExpanded = !!State.expandedNetKeys[rowKey];
      var netColor = NET_COLORS[item.net] || '#38bdf8';

      var failSummaryBadge = isBad
        ? ('<span class="tag-badge bad">存在 <b>' + item.failCount + '</b> 处不满足</span>' +
           '<div style="font-size:11px;color:var(--sub);margin-top:4px">到GND孔: <b>' + item.gndFailCount + '</b> 处 | 到信号孔: <b>' + item.signalFailCount + '</b> 处 · 涉及 <b>' + item.uniqueViaCount + '</b> 孔</div>')
        : '<span class="tag-badge ok">全部满足</span>';

      var viasSnippet = '<span style="color:var(--sub)">无冲突过孔</span>';
      if (item.uniqueViaIds && item.uniqueViaIds.length > 0) {
        var visibleIds = item.uniqueViaIds.slice(0, 6).map(function (id) {
          return '<span class="tag-badge" style="background:#f1f5f9;color:#374151;margin:1px 2px">Via ' + id + '</span>';
        }).join('');
        var moreCount = item.uniqueViaIds.length - 6;
        viasSnippet = visibleIds + (moreCount > 0 ? ('<span style="font-size:11px;color:var(--sub)"> 等共' + item.uniqueViaIds.length + '个</span>') : '');
      }

      var minClearanceHtml = item.minDist === Infinity ? '-' :
        ('<b style="color:' + (isBad ? 'var(--bad)' : 'var(--ok)') + ';font-size:13px;font-family:var(--mono)">' + Units.text(item.minDist, 2) + '</b>');
      var maxDevHtml = item.maxDeviation > 0
        ? ('<b style="color:var(--bad);font-family:var(--mono)">-' + Units.text(item.maxDeviation, 2) + '</b>')
        : '<span style="color:var(--ok);font-family:var(--mono)">' + Units.text(0, 2) + '</span>';

      html += '<tr class="' + (isBad ? 'fail-row' : '') + '">' +
        '<td style="font-weight:700">' + (idx + 1) + '</td>' +
        '<td><span class="tag-badge">' + escHtml(item.layer) + '</span></td>' +
        '<td><div style="display:flex;align-items:center;gap:6px"><span style="display:inline-block;width:10px;height:10px;border-radius:2px;background:' + netColor + '"></span><b>' + escHtml(item.net) + '</b></div></td>' +
        '<td style="font-family:var(--mono);font-size:11px"><b>' + item.traceSegments + '</b> 段 · ' + Units.text(item.totalLength, 1) + '</td>' +
        '<td>' + failSummaryBadge + '</td>' +
        '<td>' + minClearanceHtml + '</td>' +
        '<td>' + maxDevHtml + '</td>' +
        '<td>' + viasSnippet + '</td>' +
        '<td><div style="display:flex;gap:4px;flex-direction:column">' +
          (isBad ? ('<button type="button" class="btn sec small btn-toggle-net-defects" data-key="' + escHtml(rowKey) + '">' + (isExpanded ? '▲ 收起明细' : ('展开明细 · ' + item.failCount)) + '</button>') : '') +
          '<button type="button" class="btn pri small btn-locate-net-route" data-layer="' + escHtml(item.layer) + '" data-net="' + escHtml(item.net) + '">画布高亮</button>' +
        '</div></td></tr>';

      if (isBad && isExpanded) {
        var defectRows = item.defects.map(function (p, dIdx) {
          var pKey = p.via.id + '_' + p.trace.id;
          var isRev = !!State.reviewedKeys[pKey];
          return '<tr class="' + (isRev ? 'reviewed' : '') + '" style="background:#fff">' +
            '<td>' + (dIdx + 1) + '</td>' +
            '<td><b>Via ' + p.via.id + '</b> · ' + escHtml(p.via.net) + ' · ' + escHtml(p.via.spanLabel || '通孔') + '</td>' +
            '<td>' + escHtml(p.targetType) + '</td>' +
            '<td>Trace ' + p.trace.id + ' · ' + Units.text(p.trace.width, 2) + '</td>' +
            '<td style="font-family:var(--mono)">[' + Units.number(p.proj[0], 1) + ', ' + Units.number(p.proj[1], 1) + '] ' + Units.label() + '</td>' +
            '<td><b class="tag-badge bad">' + Units.text(p.evalDist, 2) + '</b></td>' +
            '<td>≥ ' + Units.text(p.threshold, 2) + '</td>' +
            '<td style="color:var(--bad);font-weight:700">' + Units.text(p.diff, 2) + '</td>' +
            '<td><button type="button" class="btn sec small btn-locate" data-via="' + p.via.id + '" data-trace="' + p.trace.id + '">定位图</button></td></tr>';
        }).join('');

        html += '<tr style="background:#f8fafc"><td colspan="9" style="padding:10px 16px">' +
          '<div style="background:#fff;border:1px solid #cbd5e1;border-radius:6px;padding:8px 12px">' +
            '<table class="net-defects-table"><thead><tr><th>序号</th><th>冲突过孔</th><th>判定类型</th><th>走线段</th><th>最近点坐标</th><th>实测间距</th><th>规则阈值</th><th>偏差值</th><th>操作</th></tr></thead>' +
            '<tbody>' + defectRows + '</tbody></table></div></td></tr>';
      }
    });

    tbody.innerHTML = html;

    tbody.querySelectorAll('.btn-toggle-net-defects').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var k = btn.dataset.key;
        State.expandedNetKeys[k] = !State.expandedNetKeys[k];
        renderNetGroupView();
      });
    });
    tbody.querySelectorAll('.btn-locate-net-route').forEach(function (btn) {
      btn.addEventListener('click', function () {
        root.rememberDfmResultPosition(btn);
        if (root.locateNetRoute) root.locateNetRoute(btn.dataset.layer, btn.dataset.net);
      });
    });
    tbody.querySelectorAll('.btn-locate').forEach(function (b) {
      b.addEventListener('click', function () {
        root.rememberDfmResultPosition(b);
        if (root.locateInCanvas) root.locateInCanvas(parseInt(b.dataset.via, 10), parseInt(b.dataset.trace, 10));
      });
    });
  }

  function renderPairListView() {
    App.PairList.render();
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
      if ($('netGroupTableBody')) $('netGroupTableBody').innerHTML = '<tr><td colspan="9" style="text-align:center;color:var(--sub);padding:24px">暂无走线网络聚合结果</td></tr>';
      if ($('resTableBody')) $('resTableBody').innerHTML = '<tr><td colspan="9" class="empty-cell">暂无检查结果</td></tr>';
      if ($('pageInfo')) $('pageInfo').textContent = '显示 0 / 0 条记录';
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

    renderNetGroupView();
    renderPairListView();
    renderPadPairResults();
  }

  function renderPatternAnalysis() {
    if (typeof root.renderPatternAnalysis === "function") root.renderPatternAnalysis();
  }

  function exportDfmCsv() {
    if (!State.checkResult || !State.checkResult.pairs.length) { alert('暂无检查数据'); return; }
    var unit = Units.label();
    var headers = ['序号,状态,判定类型,过孔编号,过孔网络,过孔跨层类型,过孔连接起止层,过孔X(' + unit + '),过孔Y(' + unit + '),走线编号,走线层,走线网络,走线线宽(' + unit + '),走线最近点X(' + unit + '),走线最近点Y(' + unit + '),实测间距(' + unit + '),规则要求(' + unit + '),偏差(' + unit + '),一钻孔径(' + unit + '),焊盘直径(' + unit + ')'];
    var rows = State.checkResult.pairs.map(function (p, idx) {
      return [
        idx + 1, p.status, '"' + p.targetType + '"', p.via.id, '"' + p.via.net + '"',
        '"' + (p.via.viaTypeLabel || '通孔') + '"', '"' + (p.via.definedRaw || 'Top to Bottom') + '"',
        Units.number(p.via.origin[0], 4), Units.number(p.via.origin[1], 4), p.trace.id, '"' + p.trace.subset + '"', '"' + p.trace.net + '"',
        Units.number(p.trace.width, 4), Units.number(p.proj[0], 4), Units.number(p.proj[1], 4), Units.number(p.evalDist, 4),
        Units.number(p.threshold, 4), Units.number(p.diff, 4), Units.number(p.via.firstDrill, 4),
        Units.number(p.via.padDiameter || p.via.padRadius * 2, 4)
      ].join(',');
    });
    var ppDefects = State.checkResult.padPairDefects || [];
    var ppStats = State.checkResult.padPairStats || { enabled: false };
    if (ppStats.enabled && ppDefects.length) {
      rows.push('');
      rows.push('"GND 孔盘到信号孔盘间距（阈值 ' + Units.text(ppStats.threshold, 4) + '，共 ' + ppDefects.length + ' 对不满足）"');
      rows.push('序号,GND孔号,GND网络,GND跨层,信号孔号,信号网络,信号跨层,中心距(' + unit + '),孔盘间距实测(' + unit + '),规则阈值(' + unit + '),亏欠(' + unit + '),GND焊盘直径(' + unit + '),信号焊盘直径(' + unit + ')');
      ppDefects.forEach(function (d, i) {
        rows.push([
          i + 1, d.gndVia.id, '"' + d.gndVia.net + '"', '"' + (d.spanGnd || d.gndVia.viaTypeLabel || '通孔') + '"',
          d.sigVia.id, '"' + d.sigVia.net + '"', '"' + (d.spanSig || d.sigVia.viaTypeLabel || '通孔') + '"',
          Units.number(d.centerDist, 4), Units.number(d.padAirgap, 4), Units.number(d.threshold, 4), Units.number(d.diff, 4),
          Units.number(d.gndPadDiameter, 4), Units.number(d.sigPadDiameter, 4)
        ].join(','));
      });
    }
    var blob = new Blob(['\uFEFF' + headers.concat(rows).join('\n')], { type: 'text/csv;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'PCB_加工能力间距检查报告_' + new Date().toISOString().slice(0, 10) + '.csv';
    a.click();
  }

  function bindResultsEvents() {
    if ($('btnViewNetGroup')) {
      $('btnViewNetGroup').addEventListener('click', function () {
        State.resViewMode = 'net_group';
        $('btnViewNetGroup').className = 'btn pri';
        $('btnViewPairList').className = 'btn sec';
        $('netGroupViewContainer').style.display = 'block';
        $('pairListViewContainer').style.display = 'none';
        if ($('viewModeHint')) $('viewModeHint').textContent = '以出线层走线网络为目标汇总超标处数';
        renderNetGroupView();
      });
    }
    if ($('btnViewPairList')) {
      $('btnViewPairList').addEventListener('click', function () {
        State.resViewMode = 'pair_list';
        $('btnViewNetGroup').className = 'btn sec';
        $('btnViewPairList').className = 'btn pri';
        $('netGroupViewContainer').style.display = 'none';
        $('pairListViewContainer').style.display = 'block';
        if ($('viewModeHint')) $('viewModeHint').textContent = '逐条查看过孔与走线对偶坐标、实测间距与偏差';
        renderPairListView();
      });
    }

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
    document.querySelectorAll('#resStatsGrid .stat-box').forEach(function (b) {
      b.addEventListener('click', function () {
        if (b.dataset.filter) { State.activeFilter = b.dataset.filter; renderResults(); }
      });
    });
    if ($('inpSearch')) {
      $('inpSearch').addEventListener('input', function (e) {
        State.searchQuery = e.target.value;
        renderResults();
      });
    }
    if ($('btnExportCsv')) $('btnExportCsv').addEventListener('click', exportDfmCsv);
    if ($('dockDfmExport')) $('dockDfmExport').addEventListener('click', exportDfmCsv);
  }

  root.renderResults = renderResults;
  root.renderNetGroupView = renderNetGroupView;
  root.renderPairListView = renderPairListView;
  root.renderPadPairResults = renderPadPairResults;
  root.exportDfmCsv = exportDfmCsv;

  bindResultsEvents();
})(typeof window !== "undefined" ? window : globalThis);
