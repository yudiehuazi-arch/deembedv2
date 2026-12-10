/* ============================================================================
 * pour-rules-ui.js —— 铜皮检查模块：规则 1/2/3 表格渲染、弹窗编辑、异型铜皮预览与 JSON 快照读写
 * ========================================================================== */
(function (root) {
  "use strict";

  var esc = root.escHtml || function (str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  };
  var State = root.State;
  var U = root.PourUnits;
  var safeRAF = root.PourSafeRAF || function (fn) { setTimeout(fn, 0); };
  var recordHistory = function (k, v) { if (root.recordHistory) root.recordHistory(k, v); };
  var renderHistoryChips = function () { if (root.renderHistoryChips) root.renderHistoryChips(); };
  var switchTab = function (id) { if (root.switchTab) root.switchTab(id); };
  var showExportBox = function (f, t, h, m) { if (root.showExportBox) root.showExportBox(f, t, h, m); };
  function optionalPositive(value) {
    var number = parseFloat(value);
    return number > 0 ? number : null;
  }
  function normalizeRule2Set(value) {
    var PC = root.PourChecker;
    return PC && PC.normalizeSpecialShapeSet ? PC.normalizeSpecialShapeSet(value, 'Shape') :
      ({ 'route keepout': 'Route Keepout', 'board geometry': 'Board Geometry' }[String(value || '').trim().toLowerCase()] || 'Shape');
  }

  /* ---------- 规则 1 / 2 / 3 列表与缩略图 ---------- */
  function renderAllRuleTables() {
    renderRule1Table();
    renderRule2Table();
    renderRule3Table();
  }
  function renderRule1Table() {
    var tbody = document.getElementById('tblRule1Body');
    var countEl = document.getElementById('lblR1Count');
    if (countEl) countEl.textContent = State.viaCoverageRules.length + ' 条规则';
    if (!tbody) return;

    tbody.innerHTML = State.viaCoverageRules.map(function (r, idx) {
      return '<tr>' +
        '<td><strong>#' + (idx + 1) + '</strong></td>' +
        '<td><span class="badge-tag copper">' + esc(r.padstack || '全部过孔') + '</span></td>' +
        '<td><span class="badge-tag gray">' + esc(String(r.layers)) + '</span></td>' +
        '<td><strong>' + esc(U.text(r.coverageRadius)) + '</strong></td>' +
        '<td><div class="row" style="gap:4px">' +
          '<button type="button" class="btn sec small" onclick="openEditRule1Modal(' + idx + ')">编辑</button>' +
          '<button type="button" class="btn bad small" onclick="deleteRule1(' + idx + ')">删除</button>' +
        '</div></td>' +
      '</tr>';
    }).join('');
  }
  function drawShapeThumb(canvasId, template) {
    if (!root.drawShapePreviewCanvas) return;
    var shape = root.resolveShapePreview ? root.resolveShapePreview(template) : template.shape;
    root.drawShapePreviewCanvas(document.getElementById(canvasId), shape);
  }
  function renderRule2Table() {
    var tbody = document.getElementById('tblRule2Body');
    var countEl = document.getElementById('lblR2Count');
    if (countEl) countEl.textContent = State.specialShapeTemplates.length + ' 条规则';
    if (!tbody) return;

    var PC = root.PourChecker;
    tbody.innerHTML = State.specialShapeTemplates.map(function (t, idx) {
      var areaNum = U.number(t.expectedArea, 2);
      var centerText = optionalPositive(t.differentialCenterDistance);
      var radiusText = optionalPositive(t.hdiSearchRadiusMm);
      return '<tr>' +
        '<td><strong>#' + (idx + 1) + '</strong></td>' +
        '<td><div style="width:48px;height:48px;background:#0b1220;border-radius:4px;overflow:hidden">' +
          '<canvas id="r2Thumb_' + idx + '" width="48" height="48"></canvas>' +
        '</div></td>' +
        '<td><strong>' + esc(t.name) + '</strong></td>' +
        '<td><span class="badge-tag copper">' + esc(t.padstack) + '</span></td>' +
        '<td><strong>' + (centerText == null ? '<span class="hint">未启用</span>' : esc(U.text(centerText))) + '</strong></td>' +
        '<td><strong>' + (radiusText == null ? (centerText == null ? '<span class="hint">未启用</span>' : '<span class="badge-tag bad">需补充搜索距离</span>') : esc(U.text(radiusText / 0.0254))) + '</strong></td>' +
        '<td><span class="badge-tag gray">' + esc(t.layer) + '</span></td>' +
        '<td><span class="badge-tag gray">' + esc(normalizeRule2Set(t.set)) + '</span></td>' +
        '<td><strong>' + esc(areaNum) + ' ' + esc(U.unit(2)) + '</strong> ±' + esc(U.number(t.areaTolerance, 2)) + '</td>' +
        '<td><div class="row" style="gap:4px;flex-wrap:nowrap">' +
          '<button type="button" class="btn sec small" onclick="duplicateRule2ForLayer(' + idx + ')">复制加层</button>' +
          '<button type="button" class="btn sec small" onclick="openEditRule2Modal(' + idx + ')">编辑</button>' +
          '<button type="button" class="btn bad small" onclick="deleteRule2(' + idx + ')">删除</button>' +
        '</div></td>' +
      '</tr>';
    }).join('');

    safeRAF(function () {
      State.specialShapeTemplates.forEach(function (template, idx) {
        drawShapeThumb('r2Thumb_' + idx, template);
      });
    });
  }
  function renderRule3Table() {
    var tbody = document.getElementById('tblRule3Body');
    var countEl = document.getElementById('lblR3Count');
    if (countEl) countEl.textContent = State.traceMarginRules.length + ' 条规则';
    if (!tbody) return;

    tbody.innerHTML = State.traceMarginRules.map(function (r, idx) {
      return '<tr>' +
        '<td><strong>#' + (idx + 1) + '</strong></td>' +
        '<td><span class="badge-tag copper">' + esc(r.traceLayer) + '</span></td>' +
        '<td><span class="badge-tag gray">' + esc(r.upperRefLayer || '-') + '</span></td>' +
        '<td><span class="badge-tag gray">' + esc(r.lowerRefLayer || '-') + '</span></td>' +
        '<td><strong>' + esc(U.text(r.minMargin)) + '</strong></td>' +
        '<td><div class="row" style="gap:4px">' +
          '<button type="button" class="btn sec small" onclick="openEditRule3Modal(' + idx + ')">编辑</button>' +
          '<button type="button" class="btn bad small" onclick="deleteRule3(' + idx + ')">删除</button>' +
        '</div></td>' +
      '</tr>';
    }).join('');
  }

  /* ---------- 规则弹窗 CRUD ---------- */
  function openModal(id) {
    var m = document.getElementById(id);
    if (m) m.classList.add('open');
  }
  function closeModal(id) {
    var m = document.getElementById(id);
    if (m) m.classList.remove('open');
  }
  function openAddRule1Modal() {
    State.editingIndex = -1;
    document.getElementById('modalR1Title').textContent = '新增孔铺铜覆盖规则';
    document.getElementById('modalR1InpPadstack').value = 'HDI_045drill_ring3_1_4';
    document.getElementById('modalR1InpLayers').value = 'L1-L5';
    document.getElementById('modalR1InpDist').value = U.inputNumber(50);
    renderHistoryChips();
    openModal('modalRule1');
  }
  function openEditRule1Modal(idx) {
    State.editingIndex = idx;
    var r = State.viaCoverageRules[idx];
    if (!r) return;
    document.getElementById('modalR1Title').textContent = '编辑孔铺铜覆盖规则 #' + (idx + 1);
    document.getElementById('modalR1InpPadstack').value = r.padstack;
    document.getElementById('modalR1InpLayers').value = String(r.layers);
    document.getElementById('modalR1InpDist').value = U.inputNumber(r.coverageRadius);
    renderHistoryChips();
    openModal('modalRule1');
  }
  function saveRule1FromModal() {
    var pad = document.getElementById('modalR1InpPadstack').value.trim();
    var layers = document.getElementById('modalR1InpLayers').value.trim();
    var distInput; try { distInput = root.PourThresholds.read('modalR1InpDist', '孔铺铜距离'); } catch (e) { root.alert(e.message); return; }
    var dist; try { dist = root.PourThresholds.value(U.toMil(distInput), '孔铺铜距离'); } catch (e) { root.alert(e.message); return; }

    recordHistory('r1_padstack', pad);
    recordHistory('r1_layers', layers);
    recordHistory('r1_dist', String(distInput));

    var newRule = { id: 'cov_' + Date.now(), padstack: pad, layers: layers, coverageRadius: dist };
    if (State.editingIndex >= 0) {
      State.viaCoverageRules[State.editingIndex] = newRule;
    } else {
      State.viaCoverageRules.push(newRule);
    }
    if (root.clearPourResult) root.clearPourResult();
    renderRule1Table();
    closeModal('modalRule1');
  }
  function deleteRule1(idx) {
    if (root.clearPourResult) root.clearPourResult();
    State.viaCoverageRules.splice(idx, 1);
    renderRule1Table();
  }
  function enableRule2Inputs() {
    ['modalR2InpName', 'modalR2InpPadstack', 'modalR2InpDiffDist', 'modalR2InpHdiRadius',
      'modalR2InpLayer', 'modalR2InpSet', 'modalR2InpTol', 'modalR2TxtShape'].forEach(function (id) {
      var el = document.getElementById(id);
      if (!el) return;
      el.disabled = false;
      el.style.background = '#ffffff';
    });
  }
  function openAddRule2Modal() {
    State.editingIndex = -1;
    State.editingRule2Original = null;
    document.getElementById('modalR2Title').textContent = '新增特定异型铜皮模板';
    enableRule2Inputs();
    document.getElementById('modalR2InpName').value = 'L2特定异型铜皮_' + (State.specialShapeTemplates.length + 1);
    document.getElementById('modalR2InpPadstack').value = 'BGA_3510';
    document.getElementById('modalR2InpDiffDist').value = '';
    document.getElementById('modalR2InpHdiRadius').value = '';
    document.getElementById('modalR2InpLayer').value = '02G01P';
    document.getElementById('modalR2InpSet').value = 'Shape';
    document.getElementById('modalR2InpTol').value = U.inputNumber(30, 2);
    document.getElementById('modalR2TxtShape').value =
      'Item 2  < Shape >\n  Set: Shape\n  Subset: 02G01P\n  Area: 452.38934  (sq mil)\nExterior Boundary:\n  Arc seg: xy [23274.13, 27990.27]  xy [23274.13, 27990.27]\n    Center-xy: [23286.13, 27990.27] Radius (12.0000) CCW';
    document.getElementById('modalR2TxtShape').value = U.convertShapeText(document.getElementById('modalR2TxtShape').value, 'mil', State.dataUnit);
    previewModalShape();
    renderHistoryChips();
    openModal('modalRule2');
  }
  function openEditRule2Modal(idx) {
    State.editingIndex = idx;
    var t = State.specialShapeTemplates[idx];
    if (!t) return;
    State.editingRule2Original = t;
    document.getElementById('modalR2Title').textContent = '编辑特定异型铜皮模板';
    enableRule2Inputs();
    document.getElementById('modalR2InpName').value = t.name;
    document.getElementById('modalR2InpPadstack').value = t.padstack;
    document.getElementById('modalR2InpDiffDist').value = optionalPositive(t.differentialCenterDistance) ? U.inputNumber(t.differentialCenterDistance) : '';
    document.getElementById('modalR2InpHdiRadius').value = optionalPositive(t.hdiSearchRadiusMm) ? U.inputNumber(t.hdiSearchRadiusMm / 0.0254) : '';
    document.getElementById('modalR2InpLayer').value = t.layer;
    document.getElementById('modalR2InpSet').value = normalizeRule2Set(t.set);
    document.getElementById('modalR2InpTol').value = U.inputNumber(t.areaTolerance, 2);
    document.getElementById('modalR2TxtShape').value = typeof t.rawShapeText === 'string'
      ? U.convertShapeText(t.rawShapeText, t.rawShapeUnit || 'mil', State.dataUnit)
      : ('Item 1  < Shape >\n  Subset: ' + t.layer + '\n  Area: ' + U.inputNumber(t.expectedArea, 2) + ' (' + U.unit(2) + ')');
    previewModalShape();
    renderHistoryChips();
    openModal('modalRule2');
  }
  function previewModalShape() {
    var PC = root.PourChecker;
    if (!PC || !PC.parsePcbElements) return;
    var txt = document.getElementById('modalR2TxtShape').value;
    var parsed = PC.parsePcbElements(txt, State.dataUnit);
    var title = document.getElementById('modalR2PreviewTitle');
    var desc = document.getElementById('modalR2PreviewDesc');

    if (parsed.shapes.length > 0) {
      var s = PC.composeShapeItems ? PC.composeShapeItems(parsed.shapes) : parsed.shapes[0];
      State.modalShapeParsed = s;
      var lineCnt = s.boundary.filter(function (b) { return b.type === 'line'; }).length;
      var itemCount = s.itemCount || 1;
      title.textContent = '已解析 ' + itemCount + ' 个 Shape Item · Set ' + (s.set || '未提供') + ' · 层 ' + s.layer;
      desc.innerHTML =
        '<div>合计面积: <strong>' + U.text(s.area, 2) + '</strong></div>' +
        '<div>边界段数: ' + s.boundary.length + ' 段 · 直线 ' + lineCnt + ' / 圆弧 ' + s.arcs.length + '</div>';
      if (root.drawShapePreviewCanvas) {
        root.drawShapePreviewCanvas(document.getElementById('modalR2Canvas'), s);
      }
    } else {
      State.modalShapeParsed = null;
      if (root.drawShapePreviewCanvas) {
        root.drawShapePreviewCanvas(document.getElementById('modalR2Canvas'), null);
      }
      title.textContent = '未识别到有效 Shape 块';
      desc.textContent = '请粘贴包含 < Shape > 与 Area 字段的 EDA 报告片段。';
    }
  }
  function saveRule2FromModal() {
    var name = document.getElementById('modalR2InpName').value.trim();
    var pad = document.getElementById('modalR2InpPadstack').value.trim();
    var diffInput; try { var rawDiff = document.getElementById('modalR2InpDiffDist').value.trim(); diffInput = rawDiff ? optionalPositive(root.PourThresholds.value(rawDiff, '差分孔中心距')) : null; } catch (e) { root.alert(e.message); return; }
    var diffDist; try { diffDist = diffInput == null ? null : root.PourThresholds.value(U.toMil(diffInput), '差分孔中心距'); } catch (e) { root.alert(e.message); return; }
    var hdiInput; try { var rawHdi = document.getElementById('modalR2InpHdiRadius').value.trim(); hdiInput = rawHdi ? optionalPositive(root.PourThresholds.value(rawHdi, 'HDI 搜索距离')) : null; } catch (e) { root.alert(e.message); return; }
    var hdiSearchRadiusMm; try { hdiSearchRadiusMm = hdiInput == null ? null : root.PourThresholds.value(U.toMil(hdiInput) * 0.0254, 'HDI 搜索距离'); } catch (e) { root.alert(e.message); return; }
    if (diffDist != null && hdiSearchRadiusMm == null) { root.alert('配置差分孔中心距时必须同时配置 HDI/SLP 搜索距离；请补充搜索距离或删除中心距。'); return; }
    var layer = document.getElementById('modalR2InpLayer').value.trim();
    var set = normalizeRule2Set(document.getElementById('modalR2InpSet').value);
    var tolInput; try { tolInput = root.PourThresholds.read('modalR2InpTol', '面积容差'); } catch (e) { root.alert(e.message); return; }
    var tol; try { tol = root.PourThresholds.value(U.toMil(tolInput, 2), '面积容差'); } catch (e) { root.alert(e.message); return; }
    var rawTxt = document.getElementById('modalR2TxtShape').value;
    previewModalShape();
    if (rawTxt.trim() && !State.modalShapeParsed) { root.alert('Shape 文本无效，请修正后保存'); return; }

    recordHistory('r2_name', name);
    recordHistory('r2_padstack', pad);
    if (diffInput != null) recordHistory('r2_diff_dist', String(diffInput));
    if (hdiInput != null) recordHistory('r2_hdi_radius', String(hdiInput));
    recordHistory('r2_layer', layer);
    recordHistory('r2_tol', String(tolInput));

    var expectedArea = 0;
    var savedShape = State.modalShapeParsed;
    if (savedShape && savedShape.hasMixedSets) {
      root.alert('同一模板的多个 Shape Item 必须属于同一个 Set 类别');
      return;
    }
    if (savedShape && savedShape.area > 0) {
      expectedArea = savedShape.area;
    } else if (!rawTxt.trim() && State.editingRule2Original && !String(State.editingRule2Original.rawShapeText || '').trim()) {
      expectedArea = Number(State.editingRule2Original.expectedArea) || 0;
      savedShape = State.editingRule2Original.shape || null;
    }

    var newTmpl = {
      id: 'tmpl_' + Date.now(),
      name: name,
      padstack: pad,
      differentialCenterDistance: diffDist,
      hdiSearchRadiusMm: hdiSearchRadiusMm,
      layer: layer,
      set: set,
      expectedArea: expectedArea,
      areaTolerance: tol,
      rawShapeText: rawTxt, rawShapeUnit: State.dataUnit,
      shapeItemCount: savedShape ? (savedShape.itemCount || (State.editingRule2Original && State.editingRule2Original.shapeItemCount) || 1) : 0,
      shape: savedShape
    };

    if (State.editingIndex >= 0) {
      State.specialShapeTemplates[State.editingIndex] = newTmpl;
    } else {
      State.specialShapeTemplates.push(newTmpl);
    }

    if (root.clearPourResult) root.clearPourResult();
    renderRule2Table();
    closeModal('modalRule2');
    State.editingRule2Original = null;
  }
  function deleteRule2(idx) {
    if (root.clearPourResult) root.clearPourResult();
    State.specialShapeTemplates.splice(idx, 1);
    renderRule2Table();
  }
  function duplicateRule2ForLayer(idx) {
    var source = State.specialShapeTemplates[idx];
    if (!source) return;
    if (root.clearPourResult) root.clearPourResult();
    var copy = JSON.parse(JSON.stringify(source));
    copy.id = 'tmpl_' + Date.now() + '_' + (idx + 1);
    copy.name = (source.name || '异型铜皮模板') + '_新增层';
    State.specialShapeTemplates.splice(idx + 1, 0, copy);
    renderRule2Table();
    openEditRule2Modal(idx + 1);
  }
  function openAddRule3Modal() {
    State.editingIndex = -1;
    document.getElementById('modalR3Title').textContent = '新增走线参考层投影与邻近铜规则';
    document.getElementById('modalR3InpTraceLayer').value = '19IS08';
    document.getElementById('modalR3InpUpperRef').value = '08IS03';
    document.getElementById('modalR3InpLowerRef').value = 'Bottom';
    document.getElementById('modalR3InpMargin').value = U.inputNumber(50);
    renderHistoryChips();
    openModal('modalRule3');
  }
  function openEditRule3Modal(idx) {
    State.editingIndex = idx;
    var r = State.traceMarginRules[idx];
    if (!r) return;
    document.getElementById('modalR3Title').textContent = '编辑走线参考层规则 #' + (idx + 1);
    document.getElementById('modalR3InpTraceLayer').value = r.traceLayer;
    document.getElementById('modalR3InpUpperRef').value = r.upperRefLayer || '';
    document.getElementById('modalR3InpLowerRef').value = r.lowerRefLayer || '';
    document.getElementById('modalR3InpMargin').value = U.inputNumber(r.minMargin);
    renderHistoryChips();
    openModal('modalRule3');
  }
  function saveRule3FromModal() {
    var traceL = document.getElementById('modalR3InpTraceLayer').value.trim();
    var upper = document.getElementById('modalR3InpUpperRef').value.trim();
    var lower = document.getElementById('modalR3InpLowerRef').value.trim();
    var marginInput; try { marginInput = root.PourThresholds.read('modalR3InpMargin', '参考层邻近距离'); } catch (e) { root.alert(e.message); return; }
    var margin; try { margin = root.PourThresholds.value(U.toMil(marginInput), '参考层邻近距离'); } catch (e) { root.alert(e.message); return; }

    recordHistory('r3_tracelayer', traceL);
    recordHistory('r3_upperref', upper);
    recordHistory('r3_lowerref', lower);
    recordHistory('r3_margin', String(marginInput));

    var newRule = {
      id: 'margin_' + Date.now(),
      traceLayer: traceL,
      upperRefLayer: upper,
      lowerRefLayer: lower,
      minMargin: margin
    };

    if (State.editingIndex >= 0) {
      State.traceMarginRules[State.editingIndex] = newRule;
    } else {
      State.traceMarginRules.push(newRule);
    }

    if (root.clearPourResult) root.clearPourResult();
    renderRule3Table();
    closeModal('modalRule3');
  }
  function deleteRule3(idx) {
    if (root.clearPourResult) root.clearPourResult();
    State.traceMarginRules.splice(idx, 1);
    renderRule3Table();
  }
  /* ---------- 本地 JSON 规则快照读写 ---------- */
  function getRulesSnapshot() {
    var area = root.PourThresholds.read('rule4InpArea', '小铜皮面积阈值', function (n) { return U.toMil(n, 2); });
    var radius = root.PourThresholds.read('rule5InpRadius', '铜皮最小圆弧半径', function (n) { return U.toMil(n); });
    State.smallCopperAreaThreshold = area; State.minArcRadius = radius;

    return {
      version: '1.2', dataUnit: State.dataUnit, internalUnit: 'mil', hdiRadiusUnit: 'mm',
      tool: 'pcb_pour_checker',
      exportTime: new Date().toLocaleString(),
      viaCoverageRules: JSON.parse(JSON.stringify(State.viaCoverageRules)),
      specialShapeTemplates: JSON.parse(JSON.stringify(State.specialShapeTemplates)),
      traceMarginRules: JSON.parse(JSON.stringify(State.traceMarginRules)),
      smallCopperAreaThreshold: State.smallCopperAreaThreshold,
      minArcRadius: State.minArcRadius,
      history: JSON.parse(JSON.stringify(State.history))
    };
  }
  function exportRulesToLocalFile() {
    var snapshot; try { snapshot = getRulesSnapshot(); } catch (error) { root.alert(error.message); return; }
    var jsonText = JSON.stringify(snapshot, null, 2);
    try {
      localStorage.setItem('pcb_pour_saved_rules', JSON.stringify(snapshot));
    } catch (e) {}

    var counts = snapshot.viaCoverageRules.length + ' 条孔铺铜规则、' +
      snapshot.specialShapeTemplates.length + ' 条异型模板、' +
      snapshot.traceMarginRules.length + ' 条走线参考层规则';

    var statusEl = document.getElementById('lblRuleFileStatus');
    if (statusEl) {
      statusEl.style.display = 'block';
      statusEl.textContent = '已生成规则快照：' + counts + '。';
    }

    root.showExportBox('铜皮检查规则约束.json', jsonText, '包含 ' + counts + '。', 'application/json');
  }
  function applyRuleSnapshot(data, saveToStorage) {
    if (!data || typeof data !== 'object') return;
    data = root.PourRuleSafety.prepare(data);
    State.savedRulesInvalid = false;
    if (root.clearPourResult) root.clearPourResult();
    if (saveToStorage === undefined) saveToStorage = true;
    if (data.dataUnit) U.select(data.dataUnit);

    if (Array.isArray(data.viaCoverageRules)) {
      State.viaCoverageRules = data.viaCoverageRules;
    }
    if (Array.isArray(data.specialShapeTemplates)) {
      State.specialShapeTemplates = data.specialShapeTemplates;
      State.specialShapeTemplates.forEach(function (t) {
        t.differentialCenterDistance = optionalPositive(t.differentialCenterDistance);
        t.hdiSearchRadiusMm = optionalPositive(t.hdiSearchRadiusMm);
        t.set = normalizeRule2Set(t.set);
        if (t.rawShapeText && root.PourChecker && root.PourChecker.parsePcbElements) {
          try {
            var parsed = root.PourChecker.parsePcbElements(t.rawShapeText, t.rawShapeUnit || 'mil');
            if (parsed.shapes.length > 0) {
              t.shape = root.PourChecker.composeShapeItems
                ? root.PourChecker.composeShapeItems(parsed.shapes) : parsed.shapes[0];
              t.shapeItemCount = t.shape.itemCount || 1;
            }
          } catch (e) {}
        }
      });
    }
    if (Array.isArray(data.traceMarginRules)) {
      State.traceMarginRules = data.traceMarginRules;
    }
    if (typeof data.smallCopperAreaThreshold === 'number') {
      State.smallCopperAreaThreshold = data.smallCopperAreaThreshold;
      var inp4 = document.getElementById('rule4InpArea');
      if (inp4) inp4.value = U.inputNumber(State.smallCopperAreaThreshold, 2);
    }
    if (typeof data.minArcRadius === 'number') {
      State.minArcRadius = data.minArcRadius;
      var inp5 = document.getElementById('rule5InpRadius');
      if (inp5) inp5.value = U.inputNumber(State.minArcRadius);
    }
    if (data.history && typeof data.history === 'object') {
      State.history = Object.assign(State.history, data.history);
    }

    renderAllRuleTables();
    renderHistoryChips();

    if (saveToStorage) {
      try {
        localStorage.setItem('pcb_pour_saved_rules', JSON.stringify(data));
        localStorage.setItem('pcb_pour_unified_history', JSON.stringify(State.history));
      } catch (e) {}
    }
  }
  function importRulesFromLocalFile(event) {
    var file = event && event.target && event.target.files && event.target.files[0];
    if (!file) return;

    var reader = new root.FileReader();
    reader.onload = function (e) {
      try {
        var raw = String(e.target.result || '').replace(/^\uFEFF/, '').trim();
        var data = JSON.parse(raw);
        applyRuleSnapshot(data, true);
        var warning = '';
        try { root.PourChecker.validateTemplateDistances(State.specialShapeTemplates); } catch (error) { warning = error.message; root.alert(warning); }
        var statusEl = document.getElementById('lblRuleFileStatus');
        if (statusEl) {
          statusEl.style.display = 'block';
          statusEl.textContent = '已从「' + file.name + '」载入 ' +
            State.viaCoverageRules.length + ' 条孔铺铜规则、' +
            State.specialShapeTemplates.length + ' 条异型模板、' +
            State.traceMarginRules.length + ' 条走线参考层投影与邻近铜规则。' + (warning ? ' ' + warning : '');
        }
        event.target.value = '';
      } catch (err) {
        root.alert('规则 JSON 解析失败：' + (err && err.message ? err.message : '格式错误'));
      }
    };
    reader.onerror = function () {
      root.alert('无法读取选中的本地文件');
    };
    reader.readAsText(file, 'utf-8');
  }
  function loadSavedRules() {
    try {
      var raw = localStorage.getItem('pcb_pour_saved_rules');
      if (raw) {
        applyRuleSnapshot(JSON.parse(raw), false);
      }
    } catch (e) { State.savedRulesInvalid = true; root.alert('已保存的铜皮规则无法载入：' + e.message + '。请重新导入规则或恢复默认规则后再检查。'); }
  }
  function resetToDefaultRules() {
    var ok = true;
    try { ok = root.confirm('恢复内置默认规则配置？当前修改将被覆盖。'); } catch (e) { ok = true; }
    if (!ok) return;
    State.savedRulesInvalid = false;
    if (root.clearPourResult) root.clearPourResult();

    State.viaCoverageRules = [
      { id: 'cov_1', padstack: 'HDI_045drill_ring3_1_4', layers: 'L1-L5', coverageRadius: 50.0 },
      { id: 'cov_2', padstack: 'BGA_GND_pad1mil_0902', layers: '02G01P, 19IS08', coverageRadius: 30.0 }
    ];
    State.specialShapeTemplates = root.PourChecker.getDefaultSpecialShapeTemplates();
    State.traceMarginRules = [
      { id: 'margin_1', traceLayer: '19IS08', upperRefLayer: '08IS03', lowerRefLayer: 'Bottom', minMargin: 50.0 },
      { id: 'margin_2', traceLayer: '08IS03', upperRefLayer: '02G01P', lowerRefLayer: '19IS08', minMargin: 40.0 }
    ];
    State.smallCopperAreaThreshold = 500.0;
    State.minArcRadius = 10.0;

    var inp4 = document.getElementById('rule4InpArea');
    var inp5 = document.getElementById('rule5InpRadius');
    if (inp4) inp4.value = U.inputNumber(500, 2);
    if (inp5) inp5.value = U.inputNumber(10);

    try { localStorage.removeItem('pcb_pour_saved_rules'); } catch (e) {}

    renderAllRuleTables();
    renderHistoryChips();

    var statusEl = document.getElementById('lblRuleFileStatus');
    if (statusEl) {
      statusEl.style.display = 'block';
      statusEl.textContent = '已恢复默认规则配置。';
    }
  }
  function saveRulesAndJump() {
    try { getRulesSnapshot(); } catch (error) { root.alert(error.message); return; }
    recordHistory('r4_area', document.getElementById('rule4InpArea').value);
    recordHistory('r5_radius', document.getElementById('rule5InpRadius').value);
    switchTab('tabImport');
  }


  root.renderAllRuleTables = renderAllRuleTables;
  root.renderRule1Table = renderRule1Table;
  root.renderRule2Table = renderRule2Table;
  root.renderRule3Table = renderRule3Table;
  root.openModal = openModal;
  root.closeModal = closeModal;
  root.openAddRule1Modal = openAddRule1Modal;
  root.openEditRule1Modal = openEditRule1Modal;
  root.saveRule1FromModal = saveRule1FromModal;
  root.deleteRule1 = deleteRule1;
  root.openAddRule2Modal = openAddRule2Modal;
  root.openEditRule2Modal = openEditRule2Modal;
  root.previewModalShape = previewModalShape;
  root.saveRule2FromModal = saveRule2FromModal;
  root.deleteRule2 = deleteRule2;
  root.duplicateRule2ForLayer = duplicateRule2ForLayer;
  root.openAddRule3Modal = openAddRule3Modal;
  root.openEditRule3Modal = openEditRule3Modal;
  root.saveRule3FromModal = saveRule3FromModal;
  root.deleteRule3 = deleteRule3;
  root.getRulesSnapshot = getRulesSnapshot;
  root.exportRulesToLocalFile = exportRulesToLocalFile;
  root.importRulesFromLocalFile = importRulesFromLocalFile;
  root.applyRuleSnapshot = applyRuleSnapshot;
  root.loadSavedRules = loadSavedRules;
  root.resetToDefaultRules = resetToDefaultRules;
  root.saveRulesAndJump = saveRulesAndJump;
})(typeof window !== "undefined" ? window : globalThis);
