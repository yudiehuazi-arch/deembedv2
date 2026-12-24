/* ============================================================================
 * fanout-canvas-review.js —— 扇出问题点标记与结果定位往返
 * ========================================================================== */
(function (root) {
  'use strict';
  if (typeof document === 'undefined') return;

  var State = root.State;

  function getFanoutSignalMismatchRecords(cluster) {
    var details = root.FanoutResultDetails;
    var library = State.inspectionLibrarySnapshot || State.library;
    if (!details || !details.closestSignalScheme || !details.signalPairMismatch || !library) return [];
    var closest = details.closestSignalScheme(cluster, library);
    if (!closest) return [];
    return closest.pairs.map(function (pair) {
      var item = details.signalPairMismatch(pair);
      item.roleMismatch = Boolean(closest.enforceRole && item.roleMismatch);
      return item;
    }).filter(function (item) { return item.padMismatch || item.roleMismatch; });
  }

  function getFanoutClusterIssueMarkers(cluster) {
    if (!cluster || !cluster.matchResult || cluster.matchResult.pass) return [];
    var result = cluster.matchResult, markers = [], seen = new Set();
    function viaById(id) {
      return (cluster.vias || []).find(function (via) { return String(via.id) === String(id); });
    }
    function add(kind, x, y, label, viaId) {
      if (x == null || y == null || !isFinite(x) || !isFinite(y)) return;
      x = Number(x); y = Number(y);
      var key = kind === 'missing' ? kind + ':' + x.toFixed(4) + ':' + y.toFixed(4) : kind + ':' + String(viaId != null ? viaId : '') + ':' + x.toFixed(4) + ':' + y.toFixed(4);
      if (seen.has(key)) return;
      seen.add(key);
      markers.push({ kind: kind, x: Number(x), y: Number(y), label: label, viaId: viaId });
    }

    (result.padstackMismatches || result.padMismatchList || []).forEach(function (issue) {
      var via = viaById(issue.viaId), x = issue.x != null ? issue.x : via && via.x, y = issue.y != null ? issue.y : via && via.y;
      add('padstack', x, y, 'Padstack 不符' + (issue.viaId != null ? ' #' + issue.viaId : ''), issue.viaId);
    });
    (result.viaAudit || []).forEach(function (audit) {
      if (audit.isMatch !== false) return;
      var via = viaById(audit.viaId), x = audit.x != null ? audit.x : via && via.x, y = audit.y != null ? audit.y : via && via.y;
      add('padstack', x, y, 'Padstack 不符' + (audit.viaId != null ? ' #' + audit.viaId : ''), audit.viaId);
    });
    (result.missingVias || []).forEach(function (issue) {
      add('missing', issue.expectedX, issue.expectedY, '缺失孔建议位置');
    });
    function addExtra(issue) {
      var id = issue.viaId != null ? issue.viaId : issue.id;
      var via = viaById(id);
      var x = via && via.x != null ? via.x : issue.x;
      var y = via && via.y != null ? via.y : issue.y;
      add('extra', x, y, '多出孔' + (id != null ? ' #' + id : ''), id);
    }
    (result.extraVias || []).forEach(addExtra);
    (result.redundantViaIds || []).forEach(function (id) { addExtra({ id: id }); });
    if (!markers.length) {
      getFanoutSignalMismatchRecords(cluster).forEach(function (issue) {
        var actual = issue.actual || {};
        var reason = issue.padMismatch ? 'Padstack 不符' : 'P/N 角色不符';
        add(issue.padMismatch ? 'padstack' : 'net', actual.x, actual.y,
          '孔 #' + actual.id + ' ' + reason, actual.id);
      });
    }

    if (!markers.length) {
      var targets = cluster.signalVias && cluster.signalVias.length ? cluster.signalVias : [];
      if (!targets.length && cluster.centroid) targets = [cluster.centroid];
      targets.forEach(function (via) {
        add('cluster', via.x, via.y, '孔群匹配异常' + (via.id != null ? ' #' + via.id : ''), via.id);
      });
    }
    return markers;
  }

  function drawFanoutClusterIssueMarkers(ctx, cluster, worldToScreen, padRadius) {
    var markers = getFanoutClusterIssueMarkers(cluster);
    markers.forEach(function (marker, index) {
      var point = worldToScreen(marker.x, marker.y);
      var missing = marker.kind === 'missing';
      var extra = marker.kind === 'extra';
      var color = missing ? '#f59e0b' : (extra ? '#fb7185' : '#ef4444');
      var radius = Math.max(13, padRadius + 8);
      ctx.save();
      ctx.strokeStyle = color;
      ctx.fillStyle = missing ? 'rgba(245,158,11,.18)' : (extra ? 'rgba(251,113,133,.28)' : 'rgba(239,68,68,.2)');
      ctx.lineWidth = 3;
      ctx.setLineDash(missing ? [6, 4] : []);
      ctx.beginPath(); ctx.arc(point.x, point.y, radius, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.moveTo(point.x - radius - 4, point.y); ctx.lineTo(point.x + radius + 4, point.y);
      ctx.moveTo(point.x, point.y - radius - 4); ctx.lineTo(point.x, point.y + radius + 4);
      ctx.stroke();
      ctx.beginPath(); ctx.arc(point.x + radius, point.y - radius, 10, 0, Math.PI * 2);
      ctx.fillStyle = color; ctx.fill();
      ctx.fillStyle = '#fff'; ctx.font = '700 11px Segoe UI'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(String(index + 1), point.x + radius, point.y - radius);
      var markerLabel = String(marker.label || '问题孔');
      ctx.font = '700 12px Segoe UI';
      var labelWidth = ctx.measureText(markerLabel).width + 14, labelY = point.y + radius + 17;
      ctx.fillStyle = 'rgba(15,23,42,.92)'; ctx.fillRect(point.x - labelWidth / 2, labelY - 10, labelWidth, 20);
      ctx.strokeStyle = color; ctx.lineWidth = 1; ctx.strokeRect(point.x - labelWidth / 2, labelY - 10, labelWidth, 20);
      ctx.fillStyle = '#fff'; ctx.fillText(markerLabel, point.x, labelY);
      ctx.restore();
    });
    return markers;
  }

  function getFanoutReturnLabel() {
    var saved = State.canvas.returnPosition;
    return saved && saved.sourceTab === 'tabAnalysis' ? '返回规律分析' : '返回检查结果明细';
  }

  function rememberFanoutResultPosition(sourceElement, clusterId) {
    var row = sourceElement && sourceElement.closest ? sourceElement.closest('tr') : null;
    var sourceTab = State.activeTab;
    if (!row || (sourceTab !== 'tabResults' && sourceTab !== 'tabAnalysis')) return;
    var main = document.querySelector('.eda-center-col > main');
    var table = row.closest('.table-wrap');
    var search = document.getElementById('inpAnaSearch');
    State.canvas.returnPosition = {
      sourceTab: sourceTab, clusterId: clusterId, rowId: row.id,
      rowTop: row.getBoundingClientRect().top,
      mainScrollTop: main ? main.scrollTop : 0,
      tableScrollTop: table ? table.scrollTop : 0, tableScrollLeft: table ? table.scrollLeft : 0,
      scrollX: root.scrollX || 0, scrollY: root.scrollY || 0,
      page: sourceTab === 'tabAnalysis' ? State.analysisPage : State.page,
      analysisFilter: State.analysisFilter, analysisSearch: State.analysisSearch,
      analysisSearchText: search ? search.value : ''
    };
    var button = document.getElementById('btnReturnFanoutResults');
    if (button) {
      button.textContent = getFanoutReturnLabel();
      button.setAttribute('data-tip', button.textContent + '，恢复定位前的条目位置');
      button.style.display = '';
    }
  }

  function returnToFanoutResults() {
    var saved = State.canvas.returnPosition;
    var sourceTab = saved && saved.sourceTab === 'tabAnalysis' ? 'tabAnalysis' : 'tabResults';
    if (sourceTab === 'tabAnalysis') {
      var search = document.getElementById('inpAnaSearch');
      if (search) search.value = saved.analysisSearchText;
      State.analysisSearch = saved.analysisSearch;
      if (root.setAnalysisFilter) root.setAnalysisFilter(saved.analysisFilter);
      State.analysisPage = saved.page || 1;
    } else {
      if (saved && saved.page) State.page = saved.page;
      if (typeof root.renderResultsTable === 'function') root.renderResultsTable();
    }
    root.switchTab(sourceTab);
    if (!saved) return;
    var row = sourceTab === 'tabAnalysis'
      ? Array.prototype.find.call(document.querySelectorAll('#tblDiffAnalysisBody tr[data-fanout-cluster-id]'), function (item) {
        return item.getAttribute('data-fanout-cluster-id') === String(saved.clusterId);
      })
      : saved.rowId && document.getElementById(saved.rowId);
    var main = document.querySelector('.eda-center-col > main');
    var table = row && row.closest('.table-wrap');
    if (main && typeof saved.mainScrollTop === 'number') main.scrollTop = saved.mainScrollTop;
    if (table) { table.scrollTop = saved.tableScrollTop || 0; table.scrollLeft = saved.tableScrollLeft || 0; }
    if (typeof root.scrollTo === 'function') root.scrollTo(saved.scrollX, saved.scrollY);
    if (!row) return;
    var delta = row.getBoundingClientRect().top - saved.rowTop;
    if (Math.abs(delta) > 4) {
      if (table && table.scrollHeight > table.clientHeight) table.scrollTop += delta;
      else if (main) main.scrollTop += delta;
    }
    row.classList.add('fanout-located-flash');
    setTimeout(function () { row.classList.remove('fanout-located-flash'); }, 1800);
  }

  root.getFanoutSignalMismatchRecords = getFanoutSignalMismatchRecords;
  root.getFanoutClusterIssueMarkers = getFanoutClusterIssueMarkers;
  root.drawFanoutClusterIssueMarkers = drawFanoutClusterIssueMarkers;
  root.rememberFanoutResultPosition = rememberFanoutResultPosition;
  root.getFanoutReturnLabel = getFanoutReturnLabel;
  root.returnToFanoutResults = returnToFanoutResults;
})(typeof window !== 'undefined' ? window : globalThis);
