/* ============================================================================
 * pour-results-ui.js —— 铜皮检查模块：指标统计、聚合结果明细、复核联动与规律分析
 * ========================================================================== */
(function (root) {
  'use strict';
  if (typeof document === 'undefined') return;
  var esc = root.escHtml || function (str) {
    if (!str) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  };
  var cleanMsg = root.PourCleanMsg || function (s) {
    return String(s == null ? '' : s).replace(/^[\s✅❌⚠️]+/u, '').trim();
  };
  var U = root.PourUnits;
  function updateResultStatusCounts() {
    var State = root.State;
    var source = State.viewMode === 'flat' ? (State.rawResults || []) : (State.groupedResults || []);
    if (State.categoryFilter && State.categoryFilter !== 'all') {
      source = source.filter(function (record) { return record.checkCategory === State.categoryFilter; });
    }
    var total = source.length;
    var defects = source.filter(function (record) { return !record.pass; }).length;
    var elFilterAll = document.getElementById('cntFilterAll');
    var elFilterDefects = document.getElementById('cntFilterDefects');
    var elFilterPass = document.getElementById('cntFilterPass');
    if (elFilterAll) elFilterAll.textContent = String(total);
    if (elFilterDefects) elFilterDefects.textContent = String(defects);
    if (elFilterPass) elFilterPass.textContent = String(total - defects);
  }
  function updateTopKPIs() {
    var State = root.State;
    var s = State.summary;
    var elShapes = document.getElementById('statTotalShapes');
    var elViasTraces = document.getElementById('statViasTraces');
    var elDefects = document.getElementById('statTotalDefects');
    var elPass = document.getElementById('statTotalPass');
    var elBadgeDefects = document.getElementById('badgeDefectCount');
    updateResultStatusCounts();

    if (!s) {
      if (elShapes) elShapes.textContent = '0';
      if (elViasTraces) elViasTraces.textContent = '0 / 0';
      if (elDefects) elDefects.textContent = '0';
      if (elPass) elPass.textContent = '0';
      if (elBadgeDefects) elBadgeDefects.textContent = '0';
      return;
    }

    var defVal = String(s.totalGroupedDefects != null ? s.totalGroupedDefects : s.totalDefects);
    if (elShapes) elShapes.textContent = String(s.totalShapes);
    if (elViasTraces) elViasTraces.textContent = s.totalVias + ' / ' + s.totalTraces;
    if (elDefects) elDefects.textContent = defVal;
    if (elPass) elPass.textContent = String(s.passCount);
    if (elBadgeDefects) elBadgeDefects.textContent = defVal;
  }
  function setViewMode(mode) {
    var State = root.State;
    State.viewMode = mode;
    var btnG = document.getElementById('btnViewModeGrouped');
    var btnF = document.getElementById('btnViewModeFlat');
    if (btnG) btnG.className = 'btn small ' + (mode === 'grouped' ? 'pri' : 'sec');
    if (btnF) btnF.className = 'btn small ' + (mode === 'flat' ? 'pri' : 'sec');
    applyFilters();
  }
  function applyFilters() {
    var State = root.State;
    (State.rawResults || []).forEach(function (r, rawIdx) {
      if (!r._rawKey) r._rawKey = r.checkCategory + '_' + (r.viaId || r.traceId || r.shapeId) + '_' + r.layer + '_' + rawIdx;
    });
    var inp = document.getElementById('inpSearch');
    var query = (inp && inp.value ? inp.value : '').trim().toLowerCase();
    var source = State.viewMode === 'grouped' ? (State.groupedResults || []) : (State.rawResults || []);
    updateResultStatusCounts();

    var list = source.filter(function (r) {
      if (State.resultStatusFilter === 'defects' && r.pass) return false;
      if (State.resultStatusFilter === 'pass' && !r.pass) return false;
      if (State.categoryFilter !== 'all' && r.checkCategory !== State.categoryFilter) return false;
      if (query) {
        var str = [
          r.checkCategoryName || '',
          r.targetLabel || '',
          r.viaId || '',
          r.viaPadstack || '',
          r.viaNet || '',
          r.traceNet || '',
          r.layer || '',
          r.layerListStr || '',
          r.shapeId || '',
          r.message || ''
        ].join(' ').toLowerCase();
        if (str.indexOf(query) < 0) return false;
      }
      return true;
    });

    State.resultColumnFilterSource = list.slice();
    if (typeof root.filterPourResultsByColumns === 'function') {
      list = root.filterPourResultsByColumns(list);
    }
    State.filteredResults = list;
    State.page = 1;
    renderResultsTable();
  }

  function toggleRowExpand(groupKey) {
    var State = root.State;
    if (State.expandedRows.has(groupKey)) {
      State.expandedRows.delete(groupKey);
    } else {
      State.expandedRows.add(groupKey);
    }
    renderResultsTable();
  }

  function buildItemKey(r, idx) {
    return r.groupKey || r._rawKey || (r.checkCategory + '_' + (r.viaId || r.traceId || r.shapeId) + '_' + r.layer + '_' + idx);
  }

  function formatTargetIdentity(r) {
    if (r.targetLabel && String(r.targetLabel).split('/').length >= 3) return String(r.targetLabel);
    var padstack = r.viaPadstack || '-';
    var network = r.viaNet || r.traceNet || '-';
    var target = r.viaId != null
      ? ('孔 #' + r.viaId)
      : (r.traceId != null ? ('走线 #' + r.traceId) : (r.shapeId != null ? ('铜皮 Shape #' + r.shapeId) : '-'));
    return padstack + ' / ' + network + ' / ' + target;
  }

  // 异型铜皮异常汇总只展示失败项所在层；明细仍保留全部检查项。
  function formatResultLayers(r) {
    if (r.checkCategory === 'special_shape' && !r.pass && r.subRecords && r.subRecords.length) {
      var seen = new Set();
      var layers = r.subRecords.filter(function (sub) { return !sub.pass && sub.layer; }).map(function (sub) { return sub.layer; })
        .filter(function (layer) {
          var key = root.PourChecker.physicalLayerAlias(layer);
          if (seen.has(key)) return false;
          seen.add(key); return true;
        });
      if (layers.length) return layers.join(', ');
    }
    return r.layerListStr || r.layer || r.traceLayer || '-';
  }
  function formatResultStatus(r) {
    return r.pass ? '符合' : ('不符合' + (r.failCount ? ' · ' + r.failCount + (r.checkCategory === 'special_shape' ? ' 项未通过' : ' 层未检出') : ''));
  }
  function formatTraceReferenceIssue(record) {
    var issues = [], distance = record.minMargin != null ? U.text(record.minMargin) : '规则距离';
    var missingAt = record.missingPoint ? '（首个缺铜点 [' + U.number(record.missingPoint.x) + ', ' + U.number(record.missingPoint.y) + '] ' + U.label() + '）' : '';
    if (record.footprintCovered === false) issues.push('完整走线投影缺铜' + missingAt + (record.missingReason ? '；原因：' + U.formatEngineText(record.missingReason) : ''));
    if (record.leftSideCopper === false) issues.push('走线左侧 ' + distance + ' 内无铜');
    if (record.rightSideCopper === false) issues.push('走线右侧 ' + distance + ' 内无铜');
    return issues.join('、') || '参考铜不符合要求';
  }
  function formatComparisonDescription(r) {
    var records = r.subRecords && r.subRecords.length ? r.subRecords : [r];
    var failed = records.filter(function (record) { return !record.pass; });
    var selected = failed.length ? failed : records;
    var layers = [];
    selected.forEach(function (record) {
      var category = record.checkCategory || r.checkCategory;
      var layer = category === 'trace_ref_margin'
        ? (record.refLayer || record.layer)
        : (record.layer || record.layerListStr);
      if (layer && layers.indexOf(String(layer)) < 0) layers.push(String(layer));
    });
    var layerText = layers.length ? layers.join('、') + ' 层' : '目标层';
    var hasProblem = failed.length > 0;
    if (r.checkCategory === 'via_coverage') return layerText + (hasProblem ? '缺铜皮' : '铜皮覆盖符合要求');
    if (r.checkCategory === 'special_shape') return root.formatPourSpecialShapeIssues(selected);
    if (r.checkCategory === 'trace_ref_margin') {
      if (!hasProblem) {
        var margin = r.minMargin != null ? r.minMargin : (selected[0] && selected[0].minMargin);
        var sideText = margin == null ? '规则距离内' : U.text(margin) + ' 内';
        return layerText + '完整覆盖走线投影，且左右两侧 ' + sideText + '均有铜';
      }
      return selected.map(function (record) {
        var layer = record.refLayer || record.layer || '目标';
        return layer + ' 层' + formatTraceReferenceIssue(record);
      }).filter(function (value, index, values) { return values.indexOf(value) === index; }).join('；');
    }
    if (r.checkCategory === 'isolated_copper') return layerText + (hasProblem ? '存在孤立小铜皮' : '未发现孤立小铜皮');
    if (r.checkCategory === 'arc_radius') return layerText + (hasProblem ? '铜皮圆弧半径过小' : '铜皮圆弧半径符合要求');
    return U.formatEngineText(cleanMsg(r.message));
  }

  function renderResultsTable() {
    var State = root.State;
    var tbody = document.getElementById('tblResultsBody');
    if (!tbody) return;

    var list = State.filteredResults || [];
    var total = list.length;
    var lblTotal = document.getElementById('lblTotalCount');
    if (lblTotal) lblTotal.textContent = String(total);

    if (total === 0) {
      tbody.innerHTML = '<tr><td colspan="8" style="text-align:center;padding:28px;color:var(--sub)">' +
        (State.rawResults.length === 0 ? '请先在工序 ② 导入数据并执行检查' : '无符合当前筛选条件的检查记录') +
        '</td></tr>';
      document.getElementById('lblPageStart').textContent = '0';
      document.getElementById('lblPageEnd').textContent = '0';
      document.getElementById('lblCurrentPage').textContent = '1 / 1';
      return;
    }

    var pageSize = State.pageSize;
    var totalPages = Math.ceil(total / pageSize);
    if (State.page > totalPages) State.page = totalPages;
    if (State.page < 1) State.page = 1;

    var startIdx = (State.page - 1) * pageSize;
    var endIdx = Math.min(startIdx + pageSize, total);
    var slice = list.slice(startIdx, endIdx);

    document.getElementById('lblPageStart').textContent = String(startIdx + 1);
    document.getElementById('lblPageEnd').textContent = String(endIdx);
    document.getElementById('lblCurrentPage').textContent = State.page + ' / ' + totalPages;

    var htmlRows = '';
    slice.forEach(function (r, idx) {
      var itemKey = buildItemKey(r, startIdx + idx);
      var safeKey = esc(itemKey);
      var isReviewed = State.reviewedItems.has(itemKey);
      var rowClass = isReviewed ? 'reviewed' : (r.pass ? 'row-pass' : 'row-fail');
      var isExpanded = State.expandedRows.has(itemKey);

      var targetStr = formatTargetIdentity(r);
      var hasSub = r.subRecords && r.subRecords.length > 1;
      var targetId = r.viaId || r.traceId || r.shapeId || '';
      var statusText = formatResultStatus(r);

      htmlRows += '<tr class="' + rowClass + '" data-result-key="' + safeKey + '">' +
        '<td><input type="checkbox" data-no-persist ' + (isReviewed ? 'checked' : '') + ' onchange="toggleReviewItem(\'' + safeKey + '\', this.checked)"></td>' +
        '<td><span class="badge-tag copper">' + esc(r.checkCategoryName) + '</span></td>' +
        '<td><strong>' + esc(targetStr) + '</strong></td>' +
        '<td><span class="badge-tag gray">' + esc(formatResultLayers(r)) + '</span></td>' +
        '<td><span class="badge-tag ' + (r.pass ? 'ok' : 'bad') + '">' + esc(statusText) + '</span></td>' +
        '<td style="font-size:12px;line-height:1.45">' + esc(formatComparisonDescription(r)) + '</td>' +
        '<td><label style="font-size:12px;display:inline-flex;align-items:center;gap:4px;cursor:pointer">' +
          '<input type="checkbox" data-no-persist ' + (isReviewed ? 'checked' : '') + ' onchange="toggleReviewItem(\'' + safeKey + '\', this.checked)">' +
          '<span>' + (isReviewed ? '已复核' : '待复核') + '</span>' +
        '</label></td>' +
        '<td><div class="row" style="gap:4px;flex-wrap:nowrap">' +
          '<button type="button" class="btn small sec" data-tip="在 2D 视口中居中定位并同步复核" onclick="locateElementInCanvas(\'' + esc(r.checkCategory) + '\', \'' + esc(targetId) + '\', \'' + safeKey + '\')">定位</button>' +
          (hasSub
            ? '<button type="button" class="btn small ' + (isExpanded ? 'pri' : 'sec') + '" onclick="toggleRowExpand(\'' + safeKey + '\')">' +
                (isExpanded ? '▼ 收起' : ('▶ 明细 ' + r.subRecords.length)) +
              '</button>'
            : '') +
        '</div></td>' +
      '</tr>';

      if (hasSub && isExpanded) {
        htmlRows += '<tr class="subrow"><td></td><td colspan="7" style="padding:10px 14px">' +
          '<div style="font-weight:700;font-size:12px;margin-bottom:6px;color:var(--pri-d)">' +
            esc(targetStr) + ' · 逐层检查拆解 · 共 ' + r.subRecords.length + ' 项' +
          '</div>' +
          '<div class="tbl-wrap">' +
            '<table style="font-size:12px"><thead><tr>' +
              '<th>层别 / 参考层</th><th>结论</th><th>问题点</th>' +
            '</tr></thead><tbody>' +
            r.subRecords.map(function (sub) {
              return '<tr>' +
                '<td><span class="badge-tag gray">' + esc(sub.layer || sub.refLayer || '-') + '</span></td>' +
                '<td><span class="badge-tag ' + (sub.pass ? 'ok' : 'bad') + '">' + (sub.pass ? '符合' : '不符合') + '</span></td>' +
                '<td class="hint">' + esc(formatComparisonDescription(sub)) + '</td>' +
              '</tr>';
            }).join('') +
            '</tbody></table>' +
          '</div>' +
        '</td></tr>';
      }
    });

    tbody.innerHTML = htmlRows;
  }

  function changePage(delta) {
    root.State.page += delta;
    renderResultsTable();
  }

  function toggleReviewItem(key, reviewed) {
    var State = root.State;
    var nextVal = reviewed !== undefined ? Boolean(reviewed) : !State.reviewedItems.has(key);
    if (nextVal) State.reviewedItems.add(key);
    else State.reviewedItems.delete(key);
    var reviewFilter = State.resultColumnFilters && State.resultColumnFilters.review;
    if (reviewFilter && reviewFilter.length) applyFilters();
    else renderResultsTable();
    if (State.activeReviewKey === key && typeof root.renderPourCanvasReviewBox === 'function') {
      root.renderPourCanvasReviewBox(key);
    }
    if (typeof root.renderCanvas === 'function') {
      root.renderCanvas();
    }
  }

  function toggleSelectAll(masterChk) {
    var State = root.State;
    (State.filteredResults || []).forEach(function (r, idx) {
      var key = buildItemKey(r, idx);
      if (masterChk && masterChk.checked) State.reviewedItems.add(key);
      else State.reviewedItems.delete(key);
    });
    var reviewFilter = State.resultColumnFilters && State.resultColumnFilters.review;
    if (reviewFilter && reviewFilter.length) applyFilters();
    else renderResultsTable();
  }

  function exportResultsCSV() {
    var State = root.State;
    var source = State.viewMode === 'grouped' ? (State.groupedResults || []) : (State.rawResults || []);
    if (!source.length) {
      root.alert('暂无检查结果可导出');
      return;
    }

    var csv = '\uFEFF检查分类,Padstack/网络/目标对象,涉及层别,判定结果,问题点,复核状态\n';
    source.forEach(function (r, idx) {
      var key = buildItemKey(r, idx);
      var isRev = State.reviewedItems.has(key) ? '已复核' : '待复核';
      var target = formatTargetIdentity(r);
      csv += [
        '"' + String(r.checkCategoryName || '').replace(/"/g, '""') + '"',
        '"' + String(target).replace(/"/g, '""') + '"',
        '"' + String(formatResultLayers(r)).replace(/"/g, '""') + '"',
        '"' + (r.pass ? '符合' : '不符合') + '"',
        '"' + formatComparisonDescription(r).replace(/"/g, '""') + '"',
        '"' + isRev + '"'
      ].join(',') + '\n';
    });

    var filename = 'copper_pour_inspection_' + State.viewMode + '_' + Date.now() + '.csv';
    var modeTxt = State.viewMode === 'grouped' ? '按目标对象汇总' : '逐层明细平铺';
    root.showExportBox(filename, csv, '共导出 ' + source.length + ' 项铜皮检查记录 · ' + modeTxt + '。', 'text/csv');
  }

  /* ---------- 工序 ⑤：缺陷规律与工程分析 ---------- */
  function renderReasonNetBadges(byNet) {
    var keys = Object.keys(byNet || {});
    if (!keys.length) return '<span class="hint">无网络</span>';
    keys.sort(function (a, b) {
      var lenA = (byNet[a] || []).length;
      var lenB = (byNet[b] || []).length;
      return lenB - lenA || a.localeCompare(b);
    });
    return '<div style="display:flex;flex-wrap:wrap;gap:4px;margin-top:4px">' +
      keys.map(function (netName) {
        var list = byNet[netName] || [];
        var itemStr = list.slice(0, 5).map(function (id) { return '#' + id; }).join('、') +
          (list.length > 5 ? (' 等' + list.length + '个') : '');
        return '<span style="display:inline-flex;align-items:center;background:#ffffff;border:1px solid var(--line-strong);border-radius:4px;padding:2px 6px;font-size:11px;font-family:var(--mono)">' +
          '<code>' + esc(netName) + '</code>' +
          '<span style="color:var(--sub);margin-left:4px;font-size:11px">' + list.length + ' 个对象: ' + esc(itemStr) + '</span>' +
        '</span>';
      }).join('') +
    '</div>';
  }

  function renderAnalysisTab() {
    var State = root.State;
    var container = document.getElementById('pnlAnalysisContainer');
    if (!container) return; if (root.syncAnalysisCategoryButtons) root.syncAnalysisCategoryButtons();
    if (!State.summary || !State.rawResults || !State.rawResults.length) {
      container.innerHTML = '<div style="text-align:center;padding:36px;color:var(--sub)">尚无检查数据，请先在工序 ② 导入数据并执行检查。</div>';
      return;
    }

    var selectedCategory = State.analysisCategoryFilter || 'via_coverage';
    var stats = typeof root.getPourAnalysisDefectStats === 'function' ? root.getPourAnalysisDefectStats() : null;
    var allDefects = stats ? stats.rawDefects : State.rawResults.filter(function (r) { return !r.pass; });
    var defects = allDefects.filter(function (r) { return r.checkCategory === selectedCategory; });
    var objectCounts = stats ? stats.objectCounts : {};
    var rawCounts = stats ? stats.rawCounts : {};
    var badTotal = stats ? (objectCounts[selectedCategory] || 0) : defects.length;
    var rawBadTotal = stats ? (rawCounts[selectedCategory] || 0) : defects.length;

    var layerBadMap = {};
    defects.forEach(function (r) {
      var lk = r.layer || r.traceLayer || '未知层';
      layerBadMap[lk] = (layerBadMap[lk] || 0) + 1;
    });

    var badMap = {};
    defects.forEach(function (r) {
      var ruleTitle = '铜皮规则约束';
      var padName = '-';
      if (r.checkCategory === 'via_coverage') {
        ruleTitle = r.viaPadstack || '孔铺铜覆盖规则';
        padName = r.viaPadstack || 'HDI过孔';
      } else if (r.checkCategory === 'special_shape') {
        ruleTitle = r.templateName || ((r.viaPadstack || '过孔') + '·异型模板');
        padName = r.viaPadstack || 'BGA过孔';
      } else if (r.checkCategory === 'trace_ref_margin') {
        ruleTitle = (r.traceLayer || '信号层') + '·走线参考层覆盖与邻近铜';
        padName = '走线层: ' + (r.traceLayer || '-');
      } else if (r.checkCategory === 'isolated_copper') {
        ruleTitle = '全板孤立小铜皮 < ' + U.text(r.areaThreshold || 500, 2);
        padName = '铜皮 Shape';
      } else if (r.checkCategory === 'arc_radius') {
        ruleTitle = '全板铜皮圆弧半径 < ' + U.text(r.requiredRadius || 10);
        padName = '铜皮 Shape';
      }

      var bKey = ruleTitle + ' · ' + r.checkCategoryName;
      if (!badMap[bKey]) {
        badMap[bKey] = { title: ruleTitle, checkType: r.checkCategoryName, n: 0, padstacks: {}, reasons: {} };
      }
      badMap[bKey].n++;
      badMap[bKey].padstacks[padName] = 1;

      var lk = r.layer || r.traceLayer || r.refLayer || '通用层';
      var netName = r.viaNet || r.traceNet || '无网络';
      var targetId = r.viaId || r.traceId || r.shapeId || 0;
      var reasonHtml = '';

      if (r.checkCategory === 'via_coverage') {
        reasonHtml = '<b style="color:var(--bad)">搜索范围内未检出铜皮</b> · 孔心 ' + esc(U.text(r.requiredDist || 50)) + ' 范围内无铜皮';
      } else if (r.checkCategory === 'special_shape') {
        reasonHtml = r.associationFailed ? '<b style="color:var(--bad)">模板关联条件未命中</b> · ' + esc(U.formatEngineText(r.associationSummary)) : '<b style="color:var(--bad)">异型面积超差</b> · 期望 ' + esc(U.number(r.expectedArea, 2)) + ' ± ' + esc(U.text(r.areaTolerance, 2));
      } else if (r.checkCategory === 'trace_ref_margin') {
        reasonHtml = '<b style="color:var(--bad)">参考层铺铜不符合</b> · ' + esc(r.refType) + ' ' + esc(r.refLayer) + '：' + esc(formatTraceReferenceIssue(r));
      } else if (r.checkCategory === 'isolated_copper') {
        reasonHtml = '<b style="color:var(--bad)">无连接孤立碎铜</b> · 面积低于 ' + esc(U.text(r.areaThreshold, 2));
      } else if (r.checkCategory === 'arc_radius') {
        reasonHtml = '<b style="color:var(--bad)">圆弧半径过小</b> · 半径低于 ' + esc(U.text(r.requiredRadius));
      }

      var subKey = lk + '|' + reasonHtml;
      if (!badMap[bKey].reasons[subKey]) {
        badMap[bKey].reasons[subKey] = { layer: lk, reason: reasonHtml, n: 0, targets: {}, byNet: {} };
      }
      badMap[bKey].reasons[subKey].n++;
      badMap[bKey].reasons[subKey].targets[targetId] = 1;
      if (!badMap[bKey].reasons[subKey].byNet[netName]) badMap[bKey].reasons[subKey].byNet[netName] = [];
      if (badMap[bKey].reasons[subKey].byNet[netName].indexOf(targetId) < 0) {
        badMap[bKey].reasons[subKey].byNet[netName].push(targetId);
      }
    });

    var h = root.PourDefectSummary ? root.PourDefectSummary.render(defects, State) : '';
    h += '<div class="card">';
    h += '<h3 style="margin-top:0;color:var(--heading)">各规则不符合原因与目标网络映射明细' +
      (badTotal ? (' · <span style="color:var(--bad)">' + badTotal + '</span> 个异常目标对象 / ' + rawBadTotal + ' 条失败明细') : '') + '</h3>';
    h += '<div class="hint" style="margin:-4px 0 10px">异常目标对象与检查明细的“按目标对象汇总”口径一致；同一对象命中的多个模板或层别失败保留为下方原因明细，不重复增加对象数。</div>';

    if (!badTotal) {
      h += '<div class="hint" style="color:var(--ok);font-weight:600">当前检查全部符合规则约束，无异常目标对象或失败明细。</div>';
    } else {
      var layerKeys = Object.keys(layerBadMap).sort(function (a, b) { return layerBadMap[b] - layerBadMap[a]; });
      h += '<div style="margin:8px 0 14px 0"><span class="hint" style="font-weight:600">失败明细按层分布：</span>' +
        '<div class="row" style="gap:6px;margin-top:4px">' +
        layerKeys.map(function (lk) {
          return '<span style="padding:2px 8px;border-radius:4px;background:var(--surface-subtle);border:1px solid var(--line);font-size:12px">' +
            esc(lk) + '：<b style="color:var(--bad)">' + layerBadMap[lk] + '</b> 条</span>';
        }).join('') +
        '</div></div>';

      var badKeys = Object.keys(badMap).sort(function (a, b) { return badMap[b].n - badMap[a].n; });
      h += '<div class="tbl-wrap"><table class="pour-analysis-detail-table"><thead><tr>' +
        '<th style="width:200px">规则 · 检查项</th>' +
        '<th style="width:88px">失败明细数</th>' +
        '<th>具体原因与对应过孔/走线网络</th>' +
        '<th style="width:170px">Padstack / 目标层</th>' +
      '</tr></thead><tbody>';

      badKeys.forEach(function (k) {
        var v = badMap[k];
        var subReasons = Object.keys(v.reasons).map(function (srk) { return v.reasons[srk]; }).sort(function (a, b) { return b.n - a.n; });
        var detailHtml = '<div style="display:flex;flex-direction:column;gap:8px">';
        subReasons.forEach(function (sr) {
          var netCount = Object.keys(sr.byNet).length;
          var targetCount = Object.keys(sr.targets).length;
          detailHtml += '<div style="padding:8px 10px;border-radius:6px;background:var(--surface-subtle);border:1px solid var(--line)">' +
            '<div style="font-size:12px;display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:4px">' +
              '<div><b>' + esc(sr.layer) + '</b>：' + sr.reason + '</div>' +
              '<div style="color:var(--bad);font-weight:700;white-space:nowrap">' + sr.n + ' 条 · ' + targetCount + ' 对象</div>' +
            '</div>' +
            '<div style="margin-top:4px;font-size:11px;color:var(--sub)">' +
              '<span style="font-weight:600">关联网络 ' + netCount + ' 个：</span>' +
              renderReasonNetBadges(sr.byNet) +
            '</div>' +
          '</div>';
        });
        detailHtml += '</div>';

        h += '<tr>' +
          '<td style="vertical-align:top"><b>' + esc(k) + '</b></td>' +
          '<td style="color:var(--bad);font-size:15px;font-weight:700;vertical-align:top;font-family:var(--mono)">' + v.n + '</td>' +
          '<td>' + detailHtml + '</td>' +
          '<td class="hint" style="font-size:11px;vertical-align:top">' + esc(Object.keys(v.padstacks).join('、')) + '</td>' +
        '</tr>';
      });
      h += '</tbody></table></div>';
    }
    h += '</div>';

    var topLayersText = Object.keys(layerBadMap).map(function (l) {
      return esc(l) + ' ' + layerBadMap[l] + ' 条';
    }).join('、') || '各内层';

    h += '<div class="pattern-card" data-analysis-category="via_coverage">' +
      '<h3><span>① 孔经过层铺铜覆盖检查 — 缺陷规律与工程分析</span>' +
      '<span class="badge-tag ' + ((objectCounts.via_coverage || 0) > 0 ? 'bad' : 'ok') + '">' + (objectCounts.via_coverage || 0) + ' 个异常对象 / ' + (rawCounts.via_coverage || 0) + ' 条失败明细</span></h3>' +
      '<div class="pattern-box">' +
        '<strong>高发分布与 SI 影响：</strong>异常集中在 <strong>' + topLayersText + '</strong>。过孔穿越层缺失参考铜箔或反焊盘避让过大，导致寄生电感上升、特征阻抗突跳与回流路径拉长。' +
      '</div>' +
      '<div class="hint"><strong>整改措施：</strong>在对应内层补充接地铜皮，高速差分过孔周边 ' + U.number(30) + '–' + U.text(50) + ' 增设 GND 回流伴随孔。</div>' +
    '</div>';

    h += '<div class="pattern-card" data-analysis-category="special_shape">' +
      '<h3><span>② 特定异型铜皮比对检查 — 缺陷规律与工程分析</span>' +
      '<span class="badge-tag ' + ((objectCounts.special_shape || 0) > 0 ? 'bad' : 'ok') + '">' + (objectCounts.special_shape || 0) + ' 个异常对象 / ' + (rawCounts.special_shape || 0) + ' 条失败明细</span></h3>' +
      '<div class="pattern-box">' +
        '<strong>偏差成因：</strong>指定层过孔周围未生成异型泪滴铜皮，或铜皮被邻近网络反焊盘切割导致面积超出容差。' +
      '</div>' +
      '<div class="hint"><strong>整改措施：</strong>核查 EDA 泪滴与异型铜皮脚本层映射规则，修复相邻反焊盘侵占区域后重新铺铜。</div>' +
    '</div>';

    h += '<div class="pattern-card" data-analysis-category="trace_ref_margin">' +
      '<h3><span>③ 走线参考层投影覆盖与两侧邻近铜 — 缺陷规律与工程分析</span>' +
      '<span class="badge-tag ' + ((objectCounts.trace_ref_margin || 0) > 0 ? 'bad' : 'ok') + '">' + (objectCounts.trace_ref_margin || 0) + ' 个异常对象 / ' + (rawCounts.trace_ref_margin || 0) + ' 条失败明细</span></h3>' +
      '<div class="pattern-box">' +
        '<strong>投影缺铜与回流风险：</strong>除走线首尾端在所有被检查参考层上的反焊盘外，走线完整线宽投影未被参考铜覆盖，或整条走线任一侧在规则距离内完全无铜时，回流路径会被拉长并增加阻抗突变与边缘辐射风险。' +
        '</div>' +
      '<div class="hint"><strong>整改措施：</strong>补齐首尾端所有被检查层反焊盘豁免区以外走线完整投影范围的上下参考铜，并确保整条走线左右两侧各有铜皮落在设定搜索距离内，避免跨越平面分割。</div>' +
    '</div>';

    h += '<div class="pattern-card" data-analysis-category="isolated_copper">' +
      '<h3><span>④ 孤立小铜皮检查 — 缺陷规律与工程分析</span>' +
      '<span class="badge-tag ' + ((objectCounts.isolated_copper || 0) > 0 ? 'bad' : 'ok') + '">' + (objectCounts.isolated_copper || 0) + ' 个异常对象 / ' + (rawCounts.isolated_copper || 0) + ' 条失败明细</span></h3>' +
      '<div class="pattern-box">' +
        '<strong>浮空碎铜风险：</strong>密集过孔阵列间隙残留无网络过孔连接的浮空铜岛，高频下形成耦合辐射单元并在回流焊受热时增加起泡风险。' +
      '</div>' +
      '<div class="hint"><strong>整改措施：</strong>在 EDA 铺铜管理器启用孤立铜岛自动清理，删除面积低于阈值的无连接碎铜。</div>' +
    '</div>';

    h += '<div class="pattern-card" data-analysis-category="arc_radius">' +
      '<h3><span>⑤ 铜皮最小圆弧半径检查 — 缺陷规律与工程分析</span>' +
      '<span class="badge-tag ' + ((objectCounts.arc_radius || 0) > 0 ? 'bad' : 'ok') + '">' + (objectCounts.arc_radius || 0) + ' 个异常对象 / ' + (rawCounts.arc_radius || 0) + ' 条失败明细</span></h3>' +
      '<div class="pattern-box">' +
        '<strong>制程蚀刻隐患：</strong>铜皮避让密集孔群拐角处圆弧半径过小，湿法蚀刻易滞留药液产生侧蚀酸角。' +
      '</div>' +
      '<div class="hint"><strong>整改措施：</strong>将动态铜皮平滑圆角半径统一设为 ≥ ' + esc(U.text(State.minArcRadius)) + '。</div>' +
    '</div>';

    container.innerHTML = h; if (root.applyAnalysisCategoryVisibility) root.applyAnalysisCategoryVisibility(container); if (root.PourDefectSummary && root.PourDefectSummary.mount) root.PourDefectSummary.mount(container);
  }

  root.updateTopKPIs = updateTopKPIs;
  root.updateResultStatusCounts = updateResultStatusCounts;
  root.formatPourResultTarget = formatTargetIdentity;
  root.formatPourResultStatus = formatResultStatus;
  root.formatPourResultLayers = formatResultLayers;
  root.formatPourResultProblem = formatComparisonDescription;
  root.setViewMode = setViewMode;
  root.applyFilters = applyFilters;
  root.toggleRowExpand = toggleRowExpand;
  root.renderResultsTable = renderResultsTable;
  root.changePage = changePage;
  root.toggleReviewItem = toggleReviewItem;
  root.toggleSelectAll = toggleSelectAll;
  root.exportResultsCSV = exportResultsCSV;
  root.renderAnalysisTab = renderAnalysisTab;
})(typeof window !== 'undefined' ? window : globalThis);
