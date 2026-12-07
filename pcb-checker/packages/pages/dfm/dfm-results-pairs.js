/* ============================================================================
 * dfm-results-pairs.js —— DFM 检查结果：孔对明细与走线对象间距汇总
 * 孔到孔：每行一组物理孔对，合并展示该孔对的全部孔盘/孔中心规则；孔到线：
 * 每行一条走线，汇总它与周围孔的间距。结果行可定位到空间视口。
 * ========================================================================== */
(function (root) {
  'use strict';
  if (typeof document === 'undefined') return;

  var App = root.DfmApp;
  var $ = App.$;
  var escHtml = App.escHtml;
  var State = App.State;
  var Units = App.Units;
  var BIG_OBJECT_LIMIT = 1000;
  var BIG_OBJECT_PAGE = '200';
  var DETAIL_LIMIT = 500;
  var COLS = 9;
  var viaPairRowsCache = new WeakMap();

  function lineKey(p) { return p.via.id + '_' + p.trace.id; }
  function pairVias(p) { return root.DfmCheck.viaPairVias(p); }
  function compareViaIds(a, b) {
    var aId = a.id, bId = b.id;
    var aNum = Number(aId), bNum = Number(bId);
    if (isFinite(aNum) && isFinite(bNum) && aNum !== bNum) return aNum - bNum;
    aId = String(aId); bId = String(bId);
    return aId < bId ? -1 : (aId > bId ? 1 : 0);
  }
  function orderedVias(p) {
    var vias = pairVias(p);
    return compareViaIds(vias[0], vias[1]) <= 0 ? vias : [vias[1], vias[0]];
  }
  function physicalPairKey(p) { var v = orderedVias(p); return String(v[0].id) + '|' + String(v[1].id); }
  function padKey(p) { return (p.type || 'padpair') + '_' + physicalPairKey(p); }
  function reviewKey(mode, p) { return mode === 'via' ? padKey(p) : lineKey(p); }
  function isBad(p) { return p.status === '不满足'; }
  function deficitOf(p) { return Math.max(0, Number(p.threshold) - Number(p.evalDist)); }
  function pairDiff(p) { return Number(p.diff != null ? p.diff : Number(p.evalDist) - Number(p.threshold)); }

  function tracePairs(result) {
    var out = [], seen = new Set();
    function add(p) {
      if (!p || !p.via || !p.trace) return;
      var key = p.via.id + '|' + p.trace.id;
      if (seen.has(key)) return;
      seen.add(key); out.push(p);
    }
    (result.netLayerAnalysis || []).forEach(function (group) { (group.allPairs || []).forEach(add); });
    if (!out.length) (result.pairs || []).forEach(add);
    return out;
  }

  function viaPairRows(result, defectsOnly) {
    var cache = viaPairRowsCache.get(result);
    var cacheKey = defectsOnly ? 'defects' : 'all';
    if (cache && cache[cacheKey]) return cache[cacheKey];
    var map = new Map();
    var hasSeparateChecks = Array.isArray(result.padPairs) || Array.isArray(result.viaCenterPairs);
    var separateLength = (result.padPairs || []).length + (result.viaCenterPairs || []).length;
    var checks = Array.isArray(result.viaPairs) && (!hasSeparateChecks || result.viaPairs.length === separateLength)
      ? result.viaPairs
      : (hasSeparateChecks
        ? (result.padPairs || []).concat(result.viaCenterPairs || [])
        : (result.viaPairDefects || result.padPairDefects || []));
    var defectKeys = null;
    if (defectsOnly) {
      defectKeys = new Set();
      checks.forEach(function (p) { if (isBad(p)) defectKeys.add(physicalPairKey(p)); });
    }
    checks.forEach(function (p) {
      var ends = pairVias(p);
      if (!ends[0] || !ends[1]) return;
      var ordered = orderedVias(p);
      var key = String(ordered[0].id) + '|' + String(ordered[1].id);
      if (defectKeys && !defectKeys.has(key)) return;
      var item = map.get(key);
      if (!item) {
        item = { key: key, viaA: ordered[0], viaB: ordered[1], checks: [], defects: [], minDist: Infinity, maxDeficit: 0 };
        map.set(key, item);
      }
      item.checks.push(p);
      if (isBad(p)) item.defects.push(p);
      item.minDist = Math.min(item.minDist, Number(p.evalDist));
      item.maxDeficit = Math.max(item.maxDeficit, deficitOf(p));
    });
    var rows = Array.from(map.values()).map(function (item) {
      if (item.checks.length > 1) {
        item.checks.sort(function (a, b) {
          return (isBad(b) - isBad(a)) || String(a.targetType || '').localeCompare(String(b.targetType || '')) || a.evalDist - b.evalDist;
        });
      }
      item.status = item.defects.length ? '不满足' : '满足';
      return item;
    }).sort(objectSort);
    if (!cache) { cache = {}; viaPairRowsCache.set(result, cache); }
    cache[cacheKey] = rows;
    return rows;
  }

  function traceObjects(result) {
    var map = new Map();
    tracePairs(result).forEach(function (p) {
      var trace = p.trace;
      var logicalId = trace.parentTraceId != null ? trace.parentTraceId : trace.id;
      var key = [trace.subset, trace.net, logicalId].join('|');
      var item = map.get(key);
      if (!item) {
        item = { key: key, traceId: logicalId, trace: trace, traces: new Map(), links: [], defects: [], neighbors: new Set(), widths: new Set(), minDist: Infinity, maxDeficit: 0 };
        map.set(key, item);
      }
      item.traces.set(trace.id, trace);
      item.widths.add(Number(trace.width));
      item.links.push({ pair: p, other: p.via });
      if (isBad(p)) item.defects.push(p);
      item.neighbors.add(p.via.id);
      item.minDist = Math.min(item.minDist, Number(p.evalDist));
      item.maxDeficit = Math.max(item.maxDeficit, deficitOf(p));
    });
    return Array.from(map.values()).map(function (item) {
      item.links.sort(function (a, b) { return (isBad(b.pair) - isBad(a.pair)) || a.pair.evalDist - b.pair.evalDist; });
      item.status = item.defects.length ? '不满足' : '满足';
      return item;
    }).sort(objectSort);
  }

  function objectSort(a, b) {
    if (b.defects.length !== a.defects.length) return b.defects.length - a.defects.length;
    if (a.minDist !== b.minDist) return a.minDist - b.minDist;
    if (a.viaA && b.viaA) {
      var first = compareViaIds(a.viaA, b.viaA);
      return first || compareViaIds(a.viaB, b.viaB);
    }
    return String(a.key).localeCompare(String(b.key), undefined, { numeric: true });
  }

  function reviewed(item, mode) {
    return item.defects.length > 0 && item.defects.every(function (p) { return !!State.reviewedKeys[reviewKey(mode, p)]; });
  }

  function searchText(item, mode) {
    var parts = [mode === 'via' ? '孔到孔 孔对 定位孔对' : '孔到线 走线对象 查看明细 定位走线', item.status,
      item.defects.length ? item.defects.length + ' 项不满足' : '全部满足', Units.text(item.minDist, 3), Units.text(item.maxDeficit, 3)];
    if (mode === 'via') {
      [item.viaA, item.viaB].forEach(function (via) {
        parts.push('Via ' + via.id, via.net, via.padstack, via.spanLabel, via.isGnd ? 'GND 孔' : '信号孔');
      });
      item.checks.forEach(function (p) {
        parts.push(p.targetType, Units.text(p.evalDist, 3), Units.text(p.threshold, 3), Units.text(pairDiff(p), 3), p.status,
          State.reviewedKeys[reviewKey(mode, p)] ? '已复核' : '');
      });
    } else {
      parts.push(item.links.length + ' 项', 'Trace ' + item.traceId, item.trace.subset, item.trace.net);
      item.widths.forEach(function (width) { parts.push('线宽 ' + Units.text(width, 2)); });
      item.links.forEach(function (link) {
        var p = link.pair;
        parts.push('Via ' + link.other.id, link.other.net, link.other.padstack,
          Units.text(p.evalDist, 3), Units.text(p.threshold, 3), Units.text(pairDiff(p), 3), p.status,
          State.reviewedKeys[reviewKey(mode, p)] ? '已复核' : '');
      });
    }
    if (reviewed(item, mode)) parts.push('已复核');
    return parts.join(' ').toLowerCase();
  }

  function filterObjects(items, mode) {
    var filter = State.activeFilter, query = String(State.searchQuery || '').trim().toLowerCase();
    return items.filter(function (item) {
      if (filter === 'bad' && !item.defects.length) return false;
      if (filter === 'bad_unreviewed' && (!item.defects.length || reviewed(item, mode))) return false;
      if (filter === 'ok' && item.defects.length) return false;
      if (filter === 'gnd') {
        if (mode === 'via' && ((!item.viaA.isGnd && !item.viaB.isGnd) || !item.defects.length)) return false;
        if (mode === 'trace' && !item.defects.some(function (p) { return p.via.isGnd; })) return false;
      }
      if (filter === 'signal') {
        if (mode === 'via' && ((item.viaA.isGnd && item.viaB.isGnd) || !item.defects.length)) return false;
        if (mode === 'trace' && !item.defects.some(function (p) { return !p.via.isGnd; })) return false;
      }
      return !query || searchText(item, mode).indexOf(query) >= 0;
    });
  }

  function pageWindow(total) {
    if (State.pageSize === 'all' && total > BIG_OBJECT_LIMIT) {
      State.pageSize = BIG_OBJECT_PAGE;
      if ($('selPageSize')) $('selPageSize').value = BIG_OBJECT_PAGE;
    }
    var size = State.pageSize === 'all' ? Math.max(total, 1) : (parseInt(State.pageSize, 10) || 50);
    var pages = Math.max(1, Math.ceil(total / size));
    State.currentPage = Math.max(1, Math.min(State.currentPage, pages));
    return { size: size, pages: pages, start: (State.currentPage - 1) * size };
  }

  function updatePager(mode, win, shown, total) {
    if ($('pageInfo')) $('pageInfo').textContent = (mode === 'via' ? '孔对' : '走线对象') + ' 本页 ' + shown + ' 条，共 ' + total.toLocaleString() + ' 条';
    if ($('pageCurrent')) $('pageCurrent').textContent = '第 ' + State.currentPage + ' / ' + win.pages + ' 页';
    var first = State.currentPage <= 1, last = State.currentPage >= win.pages;
    if ($('btnFirstPage')) $('btnFirstPage').disabled = first;
    if ($('btnPrevPage')) $('btnPrevPage').disabled = first;
    if ($('btnNextPage')) $('btnNextPage').disabled = last;
    if ($('btnLastPage')) $('btnLastPage').disabled = last;
  }

  function headHtml(mode) {
    var reviewId = mode === 'via' ? 'ckReviewViaVisible' : 'ckReviewVisible';
    if (mode === 'via') {
      return '<tr><th style="width:52px">序号</th><th style="width:82px">总体 / 复核<br><label class="dfm-review-all"><input type="checkbox" id="' + reviewId + '" data-no-persist aria-label="总复核当前显示孔对">总复核</label></th>' +
        '<th style="min-width:190px">孔 A</th><th style="min-width:190px">孔 B</th><th style="min-width:150px">检查项目</th>' +
        '<th style="width:125px">实测间距</th><th style="width:125px">规则阈值</th><th style="width:115px">偏差值</th><th style="width:110px">操作</th></tr>';
    }
    return '<tr><th style="width:52px">序号</th><th style="width:82px">复核状态<br><label class="dfm-review-all"><input type="checkbox" id="' + reviewId + '" data-no-persist aria-label="总复核当前显示对象">总复核</label></th>' +
      '<th style="min-width:170px">走线对象</th><th style="min-width:150px">出线层与网络</th><th style="min-width:180px">周围过孔</th>' +
      '<th style="width:135px">核对汇总</th><th style="width:125px">最小孔线间距</th><th style="width:115px">最大亏欠</th><th style="width:150px">操作</th></tr>';
  }

  function setHeads() {
    var viaHead = document.querySelector('#netGroupTable thead');
    var traceHead = document.querySelector('#resTable thead');
    if (viaHead) viaHead.innerHTML = headHtml('via');
    if (traceHead) traceHead.innerHTML = headHtml('trace');
  }

  function neighborHtml(item) {
    var ids = Array.from(item.neighbors);
    var shown = ids.slice(0, 8).map(function (id) { return '<span class="tag-badge">Via ' + escHtml(id) + '</span>'; }).join(' ');
    return shown + (ids.length > 8 ? '<div class="hint">另有 ' + (ids.length - 8) + ' 个孔</div>' : '');
  }

  function reviewCell(item, mode) {
    if (!item.defects.length) return '<td><span class="tag-badge ok">无需复核</span></td>';
    var done = reviewed(item, mode);
    return '<td><label><input type="checkbox" class="ck-object-review" data-no-persist data-object="' + escHtml(item.key) + '" ' + (done ? 'checked' : '') + '> ' + (done ? '已复核' : '待复核') + '</label></td>';
  }

  function objectRowId(mode, key) {
    var text = mode + ':' + key, hash = 2166136261;
    for (var i = 0; i < text.length; i++) {
      hash ^= text.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    return 'row-' + mode + '-' + (hash >>> 0).toString(36);
  }

  function viaCell(via) {
    var origin = via.origin || [via.x, via.y];
    var kind = via.isGnd ? 'GND 孔' : '信号孔';
    var span = via.spanLabel || via.spanShort || via.viaTypeLabel || '通孔';
    return '<b>Via ' + escHtml(via.id) + '</b> <span class="tag-badge">' + kind + '</span>' +
      '<div><b>' + escHtml(via.net || '未命名网络') + '</b></div>' +
      '<div class="hint">' + escHtml(via.padstack || '未标注 Padstack') + ' · ' + escHtml(span) + '</div>' +
      '<div class="hint">X ' + Units.text(origin[0], 3) + ' · Y ' + Units.text(origin[1], 3) + '</div>';
  }

  function checkLines(item, render) {
    return item.checks.map(function (p) {
      return '<div class="dfm-pair-check-line">' + render(p) + '</div>';
    }).join('');
  }

  function viaReviewCell(item) {
    var bad = item.defects.length > 0;
    var overall = bad
      ? '<span class="tag-badge bad">不满足 · ' + item.defects.length + ' / ' + item.checks.length + ' 项</span>'
      : '<span class="tag-badge ok">全部满足 · ' + item.checks.length + ' 项</span>';
    if (!bad) return '<td>' + overall + '<div class="hint">无需复核</div></td>';
    var done = reviewed(item, 'via');
    return '<td>' + overall + '<label class="dfm-pair-review"><input type="checkbox" class="ck-object-review" data-no-persist data-object="' + escHtml(item.key) + '" ' + (done ? 'checked' : '') + '> ' + (done ? '已复核' : '待复核') + '</label></td>';
  }

  function viaPairRow(item, seq) {
    var bad = item.defects.length > 0;
    var checks = checkLines(item, function (p) {
      return '<b>' + escHtml(p.targetType || '孔到孔') + '</b> <span class="tag-badge ' + (isBad(p) ? 'bad' : 'ok') + '">' + escHtml(p.status) + '</span>';
    });
    var measured = checkLines(item, function (p) { return '<b>' + Units.text(p.evalDist, 3) + '</b>'; });
    var thresholds = checkLines(item, function (p) { return '≥ ' + Units.text(p.threshold, 3); });
    var differences = checkLines(item, function (p) {
      var diff = pairDiff(p);
      return '<b class="' + (diff < 0 ? 'bad' : 'ok') + '">' + (diff > 0 ? '+' : '') + Units.text(diff, 3) + '</b>';
    });
    return '<tr class="dfm-object-row ' + (bad ? 'fail-row' : '') + '" id="' + objectRowId('via', item.key) + '"><td>' + seq + '</td>' +
      viaReviewCell(item) + '<td>' + viaCell(item.viaA) + '</td><td>' + viaCell(item.viaB) + '</td><td>' + checks + '</td>' +
      '<td>' + measured + '</td><td>' + thresholds + '</td><td>' + differences + '</td>' +
      '<td><button type="button" class="btn pri small btn-locate-object" data-object="' + escHtml(item.key) + '">定位孔对</button></td></tr>';
  }

  function traceObjectRow(item, seq) {
    var bad = item.defects.length > 0;
    var expandKey = 'trace:' + item.key;
    var expanded = !!State.expandedNetKeys[expandKey];
    var objectHtml = '<b>Trace ' + escHtml(item.traceId) + '</b><div class="hint">' + item.traces.size + ' 段 · 线宽 ' + Array.from(item.widths).map(function (w) { return Units.text(w, 2); }).join(' / ') + '</div>';
    var attrHtml = '<span class="tag-badge">' + escHtml(item.trace.subset || '未知层') + '</span><div><b>' + escHtml(item.trace.net || '未命名网络') + '</b></div>';
    var summary = bad ? '<span class="tag-badge bad">' + item.defects.length + ' 项不满足</span>' : '<span class="tag-badge ok">全部满足</span>';
    summary += '<div class="hint">共核对 ' + item.links.length + ' 项</div>';
    var max = item.maxDeficit > 0 ? '<b class="bad">' + Units.text(item.maxDeficit, 3) + '</b>' : Units.text(0, 3);
    return '<tr class="dfm-object-row ' + (bad ? 'fail-row' : '') + '" id="' + objectRowId('trace', item.key) + '"><td>' + seq + '</td>' +
      reviewCell(item, 'trace') + '<td>' + objectHtml + '</td><td>' + attrHtml + '</td><td>' + neighborHtml(item) + '</td><td>' + summary + '</td>' +
      '<td><b>' + Units.text(item.minDist, 3) + '</b></td><td>' + max + '</td><td><div class="row" style="gap:4px">' +
      '<button type="button" class="btn sec small btn-toggle-object" data-object="' + escHtml(item.key) + '">' + (expanded ? '收起明细' : '查看明细') + '</button>' +
      '<button type="button" class="btn pri small btn-locate-object" data-object="' + escHtml(item.key) + '">定位走线</button></div></td></tr>' +
      (expanded ? traceDetailRow(item) : '');
  }

  function traceDetailRow(item) {
    var links = item.links.slice(0, DETAIL_LIMIT);
    var rows = links.map(function (link, index) {
      var p = link.pair, bad = isBad(p);
      var peer = '<b>Via ' + escHtml(link.other.id) + '</b><div class="hint">' + escHtml(link.other.net || '') + ' · ' + escHtml(link.other.padstack || '') + '</div>';
      var note = 'Trace ' + escHtml(p.trace.id) + ' · ' + escHtml(p.targetType || '孔到线');
      return '<tr class="' + (bad ? 'fail-row' : '') + '"><td>' + (index + 1) + '</td><td>' + peer + '</td><td>' + note + '</td>' +
        '<td><b class="tag-badge ' + (bad ? 'bad' : 'ok') + '">' + Units.text(p.evalDist, 3) + '</b></td><td>≥ ' + Units.text(p.threshold, 3) + '</td>' +
        '<td class="' + (bad ? 'bad' : 'ok') + '">' + Units.text(pairDiff(p), 3) + '</td><td>' + (State.reviewedKeys[reviewKey('trace', p)] ? '已复核' : (bad ? '待复核' : '—')) + '</td>' +
        '<td><button type="button" class="btn sec small btn-locate-link" data-object="' + escHtml(item.key) + '" data-link="' + index + '">定位</button></td></tr>';
    }).join('');
    var more = item.links.length > DETAIL_LIMIT ? '<div class="hint">明细仅显示前 ' + DETAIL_LIMIT + ' 项，共 ' + item.links.length + ' 项。</div>' : '';
    return '<tr class="dfm-object-detail"><td colspan="' + COLS + '"><div class="tbl-wrap"><table><thead><tr><th>#</th><th>周围孔</th><th>对象关系</th><th>实测间距</th><th>规则阈值</th><th>偏差值</th><th>复核状态</th><th>操作</th></tr></thead><tbody>' + rows + '</tbody></table></div>' + more + '</td></tr>';
  }

  function locate(item, mode, linkIndex, button) {
    if (!item) return;
    if (root.rememberDfmResultPosition) root.rememberDfmResultPosition(button);
    if (mode === 'via') {
      root.locateViaPairInCanvas(item.viaA.id, item.viaB.id);
      return;
    }
    var link = item.links[linkIndex == null ? 0 : linkIndex];
    if (link) root.locateInCanvas(link.pair.via.id, link.pair.trace.id);
  }

  function bindRows(body, items, mode) {
    var map = new Map(items.map(function (item) { return [item.key, item]; }));
    body.querySelectorAll('.btn-toggle-object').forEach(function (button) {
      button.addEventListener('click', function () {
        var key = mode + ':' + button.dataset.object;
        State.expandedNetKeys[key] = !State.expandedNetKeys[key];
        render(mode);
      });
    });
    body.querySelectorAll('.btn-locate-object').forEach(function (button) {
      button.addEventListener('click', function () { locate(map.get(button.dataset.object), mode, 0, button); });
    });
    body.querySelectorAll('.btn-locate-link').forEach(function (button) {
      button.addEventListener('click', function () { locate(map.get(button.dataset.object), mode, Number(button.dataset.link), button); });
    });
    body.querySelectorAll('.ck-object-review').forEach(function (checkbox) {
      checkbox.addEventListener('change', function () {
        var item = map.get(checkbox.dataset.object);
        item.defects.forEach(function (p) { State.reviewedKeys[reviewKey(mode, p)] = checkbox.checked; });
        if (root.renderResults) root.renderResults();
      });
    });
  }

  function syncReviewAll(page, mode) {
    var checkbox = $(mode === 'via' ? 'ckReviewViaVisible' : 'ckReviewVisible');
    if (!checkbox) return;
    var defects = [];
    page.forEach(function (item) { item.defects.forEach(function (p) { defects.push(p); }); });
    var done = defects.filter(function (p) { return !!State.reviewedKeys[reviewKey(mode, p)]; }).length;
    checkbox.disabled = defects.length === 0;
    checkbox.checked = defects.length > 0 && done === defects.length;
    checkbox.indeterminate = done > 0 && done < defects.length;
    checkbox.onchange = function () {
      defects.forEach(function (p) { State.reviewedKeys[reviewKey(mode, p)] = checkbox.checked; });
      if (root.renderResults) root.renderResults();
    };
  }

  function render(mode) {
    setHeads();
    var result = State.checkResult;
    var body = $(mode === 'via' ? 'netGroupTableBody' : 'resTableBody');
    if (!body) return;
    var defectFilter = State.activeFilter === 'bad' || State.activeFilter === 'bad_unreviewed' || State.activeFilter === 'gnd' || State.activeFilter === 'signal';
    var all = result ? (mode === 'via' ? viaPairRows(result, defectFilter) : traceObjects(result)) : [];
    var items = filterObjects(all, mode);
    var win = pageWindow(items.length), page = items.slice(win.start, win.start + win.size);
    updatePager(mode, win, page.length, items.length);
    if (!page.length) {
      var viaEnabled = mode !== 'via' || !result || [result.viaPairStats, result.padPairStats, result.sameNetCenterStats, result.diffNetCenterStats]
        .some(function (stats) { return stats && stats.enabled; });
      body.innerHTML = '<tr><td colspan="' + COLS + '" class="empty-cell">' + (!viaEnabled ? '孔到孔规则未启用，请设置孔盘间距或孔中心距阈值。' : '未找到符合当前筛选条件的' + (mode === 'via' ? '孔对' : '对象')) + '</td></tr>';
      syncReviewAll([], mode); return;
    }
    body.innerHTML = page.map(function (item, index) {
      return mode === 'via' ? viaPairRow(item, win.start + index + 1) : traceObjectRow(item, win.start + index + 1);
    }).join('');
    bindRows(body, page, mode);
    syncReviewAll(page, mode);
  }

  function moveSharedPager() {
    var pager = $('paginationBar'), via = $('netGroupViewContainer');
    if (pager && via && via.parentNode) via.parentNode.insertBefore(pager, via);
  }

  var ObjectViews = {
    render: render, renderVia: function () { render('via'); }, renderTrace: function () { render('trace'); },
    viaPairRows: viaPairRows, traceObjects: traceObjects, tracePairs: tracePairs,
    reviewKey: reviewKey, BIG_OBJECT_LIMIT: BIG_OBJECT_LIMIT
  };
  App.ObjectViews = ObjectViews;
  App.PairList = ObjectViews;
  root.DfmObjectViews = ObjectViews;
  root.DfmPairList = ObjectViews;
  moveSharedPager();
  setHeads();
})(typeof window !== 'undefined' ? window : globalThis);
