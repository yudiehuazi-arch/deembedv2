/* ============================================================================
 * dfm-config.js —— DFM 加工能力检查：状态管理、历史预设、分层规则、文件导入与引擎调度
 * ========================================================================== */
(function (root) {
  'use strict';
  if (typeof document === 'undefined') return;

  var $ = function (id) { return document.getElementById(id); };
  var escHtml = root.escHtml || function (v) {
    return String(v == null ? '' : v)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  };
  root.escHtml = escHtml;
  var Units = root.DfmUnits;

  var NET_COLORS = {
    'GND': '#475569',
    '25_N': '#c084fc',
    '25_P': '#84cc16',
    '26_N': '#22c55e',
    '26_P': '#06b6d4'
  };

  var State = {
    rawText: '',
    sourceName: '',
    vias: [],
    traces: [],
    layers: [],
    checkResult: null,
    activeFilter: 'bad',
    searchQuery: '',
    reviewedKeys: {},
    padstackRules: {},
    currentPage: 1,
    pageSize: 50,
    measureMode: false,
    measureSelection: [],
    measurements: [],
    resViewMode: 'via_object',
    expandedNetKeys: {},
    highlightNetRoute: null,
    activeLocatedPair: null,
    activeLocatedViaPair: null,
    resultReturnPosition: null,
    defectDisplayMode: 'all',
    lineDefectKinds: { gnd: true, signal: true },
    viaPairSearch: '',
    viewport: {
      zoom: 1.0,
      panX: 0,
      panY: 0,
      isDragging: false,
      dragStartX: 0,
      dragStartY: 0,
      minX: 0, maxX: 100, minY: 0, maxY: 100
    }
  };

  function invalidateCheckResult(message) {
    State.checkResult = null; State.reviewedKeys = {}; State.expandedNetKeys = {};
    State.activeLocatedPair = null; State.activeLocatedViaPair = null;
    if ($('runHint')) $('runHint').textContent = message || '参数已变化，请手动点击“运行空间几何间距检查”。';
    if (root.renderResults) root.renderResults(); if (root.renderCanvas) root.renderCanvas();
    try { if (root.invalidateDfmPatternAnalysis) root.invalidateDfmPatternAnalysis(); } catch (e) {}
  }

  function refreshLoadedGeometry(message, preservePadstackTable) {
    if (State.rawText) loadTextData(State.rawText, State.sourceName || '已导入数据', preservePadstackTable);
    else invalidateCheckResult(message);
  }

  var HistoryManager = {
    keys: {
      thresh_gnd: 'dfm_hist_thresh_gnd',
      thresh_sig: 'dfm_hist_thresh_sig',
      pad_gnd: 'dfm_hist_pad_gnd',
      pad_sig: 'dfm_hist_pad_sig',
      drill_gnd: 'dfm_hist_drill_gnd',
      drill_sig: 'dfm_hist_drill_sig',
      thresh_padpair: 'dfm_hist_thresh_padpair'
    },
    defaults: {
      thresh_gnd: [4.01575, 5.0, 6.0, 8.0],
      thresh_sig: [5.04725, 5.0, 6.0, 8.0, 10.0],
      pad_gnd: [7.906, 5.94, 8.0],
      pad_sig: [12.0, 9.94, 7.906, 10.0],
      drill_gnd: [6.0, 5.54],
      drill_sig: [6.0, 5.54],
      thresh_padpair: [6.0, 5.0, 8.0, 10.0]
    },
    get: function (metric) {
      try {
        if (typeof localStorage !== 'undefined') {
          var stored = localStorage.getItem(this.keys[metric] + '_' + Units.selected());
          if (!stored && Units.selected() === 'mil') stored = localStorage.getItem(this.keys[metric]);
          if (stored) {
            var arr = JSON.parse(stored);
            if (Array.isArray(arr) && arr.length > 0) return arr;
          }
        }
      } catch (e) {}
      return (this.defaults[metric] || []).map(function (value) { return +Units.fromMil(value).toFixed(7); });
    },
    add: function (metric, value) {
      if (typeof value !== 'number' || isNaN(value) || value <= 0) return;
      var cur = this.get(metric);
      var valClean = parseFloat(value.toFixed(5));
      var next = [valClean].concat(cur.filter(function (x) { return Math.abs(x - valClean) > 1e-4; })).slice(0, 6);
      try {
        if (typeof localStorage !== 'undefined') {
          localStorage.setItem(this.keys[metric] + '_' + Units.selected(), JSON.stringify(next));
        }
      } catch (e) {}
      this.renderBar(metric);
    },
    renderBar: function (metric) {
      var barEl = $('hist_' + metric);
      if (!barEl) return;
      var inputEl = this.getInputEl(metric);
      var curVal = inputEl ? parseFloat(inputEl.value) : null;
      var list = this.get(metric);
      barEl.innerHTML = list.map(function (val) {
        var isAct = curVal !== null && Math.abs(curVal - val) < 1e-4;
        return '<button type="button" class="hist-chip ' + (isAct ? 'active' : '') + '" data-metric="' + metric + '" data-val="' + val + '">' + val + '</button>';
      }).join('');

      barEl.querySelectorAll('.hist-chip').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var m = btn.dataset.metric;
          var v = btn.dataset.val;
          var inp = HistoryManager.getInputEl(m);
          if (inp) {
            inp.value = v;
            HistoryManager.renderBar(m);
            invalidateCheckResult();
          }
        });
      });
    },
    renderAll: function () {
      var self = this;
      Object.keys(this.keys).forEach(function (k) { self.renderBar(k); });
    },
    getInputEl: function (metric) {
      switch (metric) {
        case 'thresh_gnd': return $('inpThresholdGnd');
        case 'thresh_sig': return $('inpThresholdSignal');
        case 'pad_gnd': return $('inpGndPadDiam');
        case 'pad_sig': return $('inpSignalPadDiam');
        case 'drill_gnd': return $('inpGndFirstDrill');
        case 'drill_sig': return $('inpSignalFirstDrill');
        case 'thresh_padpair': return $('inpThresholdPadPair');
        default: return null;
      }
    }
  };

  function applyPresetScheme(schemeName) {
    var values = schemeName === 'eda_project'
      ? [4.01575, 5.04725, 7.906, 12, 6, 6, 6]
      : (schemeName === 'std_6mil' ? [6, 6, 7.906, 9.94, 5.54, 5.54, 6] : [5, 5, 7, 9, 5, 5, 5]);
    ['inpThresholdGnd', 'inpThresholdSignal', 'inpGndPadDiam', 'inpSignalPadDiam', 'inpGndFirstDrill', 'inpSignalFirstDrill', 'inpThresholdPadPair']
      .forEach(function (id, index) { Units.setInputMil(id, values[index]); });
    if ($('selMode')) $('selMode').value = 'pad_to_trace';
    HistoryManager.renderAll();
    refreshLoadedGeometry('预设已更新，请导入数据后手动运行检查。');
  }


  /* LayerRules 与 DfmRuleConfig 实现在 dfm-rules-io.js（后加载），这里按需转发全部成员，避免手写代理漏方法 */
  function lazyForward(name) {
    return new Proxy({}, {
      get: function (_, key) {
        var target = root[name];
        var value = target[key];
        return typeof value === 'function' ? value.bind(target) : value;
      },
      set: function (_, key, value) { root[name][key] = value; return true; }
    });
  }
  var LayerRules = lazyForward('LayerRules');
  var DfmRuleConfig = lazyForward('DfmRuleConfig');

  function readPadShapes() {
    var kind = ($('selPadShape') && $('selPadShape').value) || 'circle';
    var gndD = Units.inputMil('inpGndPadDiam', 7.906) || 7.906;
    var sigD = Units.inputMil('inpSignalPadDiam', 9.94) || 9.94;
    if (kind === 'circle') {
      return { gndPad: { kind: 'circle', w: gndD }, signalPad: { kind: 'circle', w: sigD } };
    }
    var corner = Units.inputMil('inpPadCorner', 0) || 0;
    var rot = parseFloat($('inpPadRot') ? $('inpPadRot').value : 0) || 0;
    var gndW = Units.inputMil('inpGndPadW', gndD) || gndD;
    var gndH = Units.inputMil('inpGndPadH', gndD) || gndD;
    var sigW = Units.inputMil('inpSigPadW', sigD) || sigD;
    var sigH = Units.inputMil('inpSigPadH', sigD) || sigD;
    return {
      gndPad: { kind: kind, w: gndW, h: gndH, corner: corner, rot: rot },
      signalPad: { kind: kind, w: sigW, h: sigH, corner: corner, rot: rot }
    };
  }

  function computeBoundingBox() {
    var minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    State.vias.forEach(function (v) {
      minX = Math.min(minX, v.origin[0]); maxX = Math.max(maxX, v.origin[0]);
      minY = Math.min(minY, v.origin[1]); maxY = Math.max(maxY, v.origin[1]);
    });
    State.traces.forEach(function (t) {
      minX = Math.min(minX, t.p1[0], t.p2[0]); maxX = Math.max(maxX, t.p1[0], t.p2[0]);
      minY = Math.min(minY, t.p1[1], t.p2[1]); maxY = Math.max(maxY, t.p1[1], t.p2[1]);
    });
    if (minX === Infinity) {
      minX = 0; maxX = 1000; minY = 0; maxY = 1000;
    } else {
      var pad = Math.max(50, (maxX - minX) * 0.1);
      minX -= pad; maxX += pad; minY -= pad; maxY += pad;
    }
    State.viewport.minX = minX;
    State.viewport.maxX = maxX;
    State.viewport.minY = minY;
    State.viewport.maxY = maxY;
    if (root.fitCanvasView) root.fitCanvasView();
  }

  function loadTextData(text, sourceName, preservePadstackTable) {
    State.checkResult = null;
    State.rawText = text;
    State.sourceName = sourceName || '已导入数据';
    var gndPadDiam = Units.inputMil('inpGndPadDiam', 7.906) || 7.906;
    var sigPadDiam = Units.inputMil('inpSignalPadDiam', 9.94) || 9.94;
    var gndFirstDrill = Units.inputMil('inpGndFirstDrill', 5.54) || 5.54;
    var sigFirstDrill = Units.inputMil('inpSignalFirstDrill', 5.54) || 5.54;

    var parsed = root.DfmCheck.parseDfmItems(text, Object.assign({
      sourceScale: Units.scale(),
      gndPadDiameter: gndPadDiam,
      signalPadDiameter: sigPadDiam,
      gndFirstDrill: gndFirstDrill,
      signalFirstDrill: sigFirstDrill,
      padstackRules: Units.rulesToMil(State.padstackRules)
    }, readPadShapes()));
    State.vias = parsed.vias;
    State.traces = parsed.traces;
    if (!preservePadstackTable && root.renderPadstackRuleTable) root.renderPadstackRuleTable();

    var layerSet = new Set();
    State.traces.forEach(function (t) { layerSet.add(t.subset); });
    State.layers = Array.from(layerSet).sort();

    var selLayer = $('selLayerFilter');
    if (selLayer) {
      selLayer.innerHTML = '<option value="">全部层</option>' +
        State.layers.map(function (l) { return '<option value="' + escHtml(l) + '">' + escHtml(l) + '</option>'; }).join('');
    }

    if ($('fileStatus')) {
      $('fileStatus').textContent = '已加载: ' + sourceName + ' · 数据单位 ' + Units.label() + ' · ' + State.vias.length + ' 个过孔 / ' + State.traces.length + ' 段走线';
    }

    var thruCount = State.vias.filter(function (v) { return (v.viaSpanType || 'thru') === 'thru'; }).length;
    var blindCount = State.vias.filter(function (v) { return v.viaSpanType === 'blind'; }).length;
    var buriedCount = State.vias.filter(function (v) { return v.viaSpanType === 'buried'; }).length;
    var surfaceCount = State.vias.filter(function (v) { return v.viaSpanType === 'surface'; }).length;
    var uniqueSpans = Array.from(new Set(State.vias.map(function (v) { return v.spanLabel || '通孔'; })));

    var summaryCard = $('dataSummaryCard');
    if (summaryCard) summaryCard.style.display = 'block';
    if ($('dataSummaryContent')) {
      $('dataSummaryContent').innerHTML =
        '<div style="display:flex;gap:14px;flex-wrap:wrap;font-size:13px;align-items:center">' +
          '<div><b>过孔：</b><span class="tag-badge ok">' + State.vias.length + ' · GND ' + State.vias.filter(function (v) { return v.isGnd; }).length + ' / 信号 ' + State.vias.filter(function (v) { return !v.isGnd; }).length + '</span></div>' +
          '<div><b>孔型：</b><span class="tag-badge info">通孔 ' + thruCount + ' | 盲孔 ' + blindCount + ' | 埋孔 ' + buriedCount + ' | 单层焊盘 ' + surfaceCount + '</span></div>' +
          '<div><b>走线段：</b><span class="tag-badge ok">' + State.traces.length + ' 段</span></div>' +
          '<div><b>层数：</b><span class="tag-badge ok">' + State.layers.length + ' 层</span></div>' +
        '</div>' +
        '<div style="margin-top:8px;padding-top:8px;border-top:1px dashed var(--line);font-size:12px;color:var(--sub)">' +
          '<b>跨层定义：</b>' + uniqueSpans.map(function (s) { return '<code>' + escHtml(s) + '</code>'; }).join(' ') +
        '</div>';
    }

    computeBoundingBox();
    invalidateCheckResult('数据已加载，请手动点击“运行空间几何间距检查”。');
  }

  function runCheck(sync) {
    if (!State.vias.length && !State.traces.length) {
      alert('请先导入或加载 PCB 坐标数据');
      return;
    }
    try { Units.validateThresholds(); } catch (error) { invalidateCheckResult(error.message); alert(error.message); return; }
    var btn = $('btnRunCheck');
    var origBtnText = btn ? btn.innerHTML : '';
    if (btn) {
      btn.disabled = true;
      btn.innerHTML = '计算中...';
    }
    if ($('runHint')) $('runHint').textContent = '正在执行空间网格索引与几何求距...';

    var doCheck = function () {
      var threshGnd = Units.inputMil('inpThresholdGnd', 6);
      var threshSig = Units.inputMil('inpThresholdSignal', 6);
      var mode = $('selMode').value;
      var gndPadDiam = Units.inputMil('inpGndPadDiam', 7.906) || 7.906;
      var sigPadDiam = Units.inputMil('inpSignalPadDiam', 9.94) || 9.94;
      var gndFirstDrill = Units.inputMil('inpGndFirstDrill', 5.54) || 5.54;
      var sigFirstDrill = Units.inputMil('inpSignalFirstDrill', 5.54) || 5.54;
      var threshPadPair = Units.inputMil('inpThresholdPadPair', 0);
      var centerSameNet = Units.inputMil('inpThresholdViaCenterSameNet', 0);
      var centerDiffNet = Units.inputMil('inpThresholdViaCenterDiffNet', 0);
      var diffNetOnly = $('selNetFilter').value === 'diff_only';
      var layerFilter = $('selLayerFilter') ? $('selLayerFilter').value : '';

      if (root.readPadstackRulesFromTable) State.padstackRules = root.readPadstackRulesFromTable();
      if (State.rawText) {
        var parsed = root.DfmCheck.parseDfmItems(State.rawText, Object.assign({
          sourceScale: Units.scale(),
          gndPadDiameter: gndPadDiam,
          signalPadDiameter: sigPadDiam,
          gndFirstDrill: gndFirstDrill,
          signalFirstDrill: sigFirstDrill,
          padstackRules: Units.rulesToMil(State.padstackRules)
        }, readPadShapes()));
        State.vias = parsed.vias;
        State.traces = parsed.traces;
        if (root.PadstackRules && root.PadstackRules.syncDefaults) root.PadstackRules.syncDefaults();
      }

      HistoryManager.add('thresh_gnd', Units.fromMil(threshGnd));
      HistoryManager.add('thresh_sig', Units.fromMil(threshSig));
      HistoryManager.add('pad_gnd', Units.fromMil(gndPadDiam));
      HistoryManager.add('pad_sig', Units.fromMil(sigPadDiam));
      HistoryManager.add('drill_gnd', Units.fromMil(gndFirstDrill));
      HistoryManager.add('drill_sig', Units.fromMil(sigFirstDrill));
      if (!isNaN(threshPadPair)) HistoryManager.add('thresh_padpair', Units.fromMil(threshPadPair));
      HistoryManager.renderAll();

      var t0 = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
      var result = root.DfmCheck.runDfmCheck(State.vias, State.traces, {
        minClearanceGnd: threshGnd,
        minClearanceSignal: threshSig,
        minClearance: threshGnd,
        mode: mode,
        diffNetOnly: diffNetOnly,
        layerFilter: layerFilter,
        gndPadDiameter: gndPadDiam,
        signalPadDiameter: sigPadDiam,
        gndFirstDrill: gndFirstDrill,
        signalFirstDrill: sigFirstDrill,
        minClearancePadPair: isNaN(threshPadPair) ? 0 : threshPadPair,
        minCenterDistanceSameNet: isNaN(centerSameNet) ? 0 : centerSameNet,
        minCenterDistanceDiffNet: isNaN(centerDiffNet) ? 0 : centerDiffNet,
        layerRules: LayerRules.read().map(function (r) {
          return {
            layers: r.layers,
            minClearanceGnd: isFinite(r.gnd) ? Units.toMil(r.gnd) : undefined,
            minClearanceSignal: isFinite(r.sig) ? Units.toMil(r.sig) : undefined,
            minClearancePadPair: isFinite(r.pad) ? Units.toMil(r.pad) : undefined
          };
        })
      });
      var t1 = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
      var duration = (t1 - t0).toFixed(0);

      State.checkResult = result;
      State.currentPage = 1;

      var skipNote = result.skippedNonSpanningPairs > 0
        ? (' · 已排除未穿层对偶 ' + result.skippedNonSpanningPairs.toLocaleString() + ' 处')
        : '';
      var unknownNote = result.undeterminedSpanPairs > 0
        ? (' · 另有 ' + result.undeterminedSpanPairs.toLocaleString() + ' 处对偶层名无法解析为层号，已按全部检查处理')
        : '';
      LayerRules.renderStats(result);
      var lrNote = (result.layerRuleStats && result.layerRuleStats.length)
        ? (' 分层规则 ' + result.layerRuleStats.length + ' 条：' + result.layerRuleStats.map(function (r) { return r.layers + ' 命中 ' + (r.checked + r.padPairChecked) + ' 处/超标 ' + (r.fail + r.padPairFail); }).join('，') + '。')
        : ' 未设分层规则，使用默认阈值。';
      var pp = result.padPairStats || { enabled: false, total: 0, fail: 0 };
      var ppNote = pp.enabled
        ? (' GND孔盘↔信号孔盘另查 ' + pp.total.toLocaleString() + ' 对，超标 ' + pp.fail + ' 对，阈值 ' + Units.text(pp.threshold, 3) + '。')
        : ' 孔盘到孔盘阈值填 0 未启用。';
      var cs = result.sameNetCenterStats, cd = result.diffNetCenterStats;
      var centerNote = (cs.enabled ? (' 同网络孔中心距核对 ' + cs.total + ' 对/不满足 ' + cs.fail + ' 对，阈值 ' + Units.text(cs.threshold, 3) + '。') : ' 同网络孔中心距未启用。') +
        (cd.enabled ? (' 不同网络孔中心距核对 ' + cd.total + ' 对/不满足 ' + cd.fail + ' 对，阈值 ' + Units.text(cd.threshold, 3) + '。') : ' 不同网络孔中心距未启用。');
      if ((cs.enabled || cd.enabled) && result.viaTypeCounts && result.viaTypeCounts.surface) centerNote += ' 中心距检查已排除单层铜皮焊盘 ' + result.viaTypeCounts.surface.toLocaleString() + ' 个。';
      if ($('runHint')) {
        $('runHint').textContent = '检查完成 ' + duration + ' ms：共核对 ' + result.totalChecked.toLocaleString() + ' 处对偶' + skipNote +
          '，检出 ' + result.failCount + ' 处超标，' + result.passCount.toLocaleString() + ' 处合格。' + ppNote + centerNote + lrNote + unknownNote;
      }

      if (btn) {
        btn.disabled = false;
        btn.innerHTML = origBtnText;
      }

      if (root.renderResults) root.renderResults();
      if (root.renderCanvas) root.renderCanvas();
      try { if (root.invalidateDfmPatternAnalysis) root.invalidateDfmPatternAnalysis(); } catch (e) {}
      if (root.EdaShell && typeof root.EdaShell.syncTelemetry === 'function') {
        root.EdaShell.syncTelemetry();
      }
    };

    if (sync || root.__SYNC_CHECK__) doCheck();
    else setTimeout(doCheck, 10);
  }

  function setGndThreshold(val) {
    if ($('inpThresholdGnd')) $('inpThresholdGnd').value = val;
    HistoryManager.renderBar('thresh_gnd');
    invalidateCheckResult();
  }

  function setSignalThreshold(val) {
    if ($('inpThresholdSignal')) $('inpThresholdSignal').value = val;
    HistoryManager.renderBar('thresh_sig');
    invalidateCheckResult();
  }

  function setThreshold(val) {
    if ($('inpThresholdGnd')) $('inpThresholdGnd').value = val;
    if ($('inpThresholdSignal')) $('inpThresholdSignal').value = val;
    HistoryManager.renderAll();
    invalidateCheckResult();
  }

  function bindConfigEvents() {
    ['selMode', 'selNetFilter', 'selPadShape', 'inpPadRot', 'inpPadCorner', 'inpGndPadW', 'inpGndPadH', 'inpSigPadW', 'inpSigPadH', 'inpThresholdGnd', 'inpThresholdSignal', 'inpThresholdPadPair', 'inpThresholdViaCenterSameNet', 'inpThresholdViaCenterDiffNet', 'inpGndPadDiam', 'inpSignalPadDiam', 'inpGndFirstDrill', 'inpSignalFirstDrill'].forEach(function (id) {
      var el = $(id);
      if (el) el.addEventListener('input', function () { HistoryManager.renderAll(); invalidateCheckResult(); });
    });

    var savedRules = LayerRules.load();
    LayerRules.render(savedRules || []);
    var lrBody = $('layerRuleBody');
    if (lrBody) {
      lrBody.addEventListener('input', function (e) {
        var tr = e.target.closest('tr[data-row]');
        if (tr && e.target.classList.contains('lrLayers')) {
          var p = tr.querySelector('.lrPreview');
          if (p) p.textContent = LayerRules.previewOf(e.target.value);
        }
        LayerRules.syncHint();
        LayerRules.save();
        invalidateCheckResult();
      });
      lrBody.addEventListener('click', function (e) {
        if (!e.target.classList.contains('lrDel')) return;
        var tr = e.target.closest('tr[data-row]');
        var list = LayerRules.read();
        var idx = Array.prototype.slice.call(lrBody.querySelectorAll('tr[data-row]')).indexOf(tr);
        if (idx >= 0) list.splice(idx, 1);
        LayerRules.render(list);
        LayerRules.save();
        invalidateCheckResult();
      });
    }
    if ($('btnAddLayerRule')) $('btnAddLayerRule').addEventListener('click', function () { LayerRules.add(); });
    if ($('btnLayerRuleTemplate')) {
      $('btnLayerRuleTemplate').addEventListener('click', function () {
        LayerRules.render(LayerRules.defaults());
        LayerRules.save();
        invalidateCheckResult();
      });
    }

    if ($('btnSaveDfmRules')) $('btnSaveDfmRules').addEventListener('click', function () { DfmRuleConfig.saveToFile(); });
    if ($('btnLoadDfmRules')) $('btnLoadDfmRules').addEventListener('click', function () { $('fileDfmRules').click(); });
    if ($('fileDfmRules')) {
      $('fileDfmRules').addEventListener('change', function (e) {
        var file = e.target.files && e.target.files[0];
        if (!file) return;
        var reader = new FileReader();
        reader.onload = function () {
          try { DfmRuleConfig.loadFromObject(JSON.parse(String(reader.result || '').replace(/^\uFEFF/, ''))); }
          catch (err) { alert('读取加工能力规则失败：' + err.message); }
          e.target.value = '';
        };
        reader.readAsText(file, 'utf-8');
      });
    }

    document.querySelectorAll('nav#tabs button').forEach(function (btn) {
      btn.addEventListener('click', function () {
        document.querySelectorAll('nav#tabs button').forEach(function (b) { b.classList.remove('active'); });
        document.querySelectorAll('main .tab').forEach(function (t) { t.classList.remove('active'); });
        btn.classList.add('active');
        var tabEl = $('tab-' + btn.dataset.tab);
        if (tabEl) tabEl.classList.add('active');
        if (btn.dataset.tab === 'canvas') setTimeout(function () { if (root.renderCanvas) root.renderCanvas(); }, 30);
        else if (btn.dataset.tab === 'analysis' && root.renderPatternAnalysis) root.renderPatternAnalysis();
        if (root.EdaShell && typeof root.EdaShell.syncStageBar === 'function') {
          root.EdaShell.syncStageBar();
          root.EdaShell.syncTelemetry();
        }
      });
    });

    var loadSampleNow = function (silent) {
      if (!Units.requireSelection()) return;
      if (typeof root.fetch !== 'function') return;
      root.fetch('sample/via_trace_airgap_sample.txt')
        .then(function (res) {
          if (!res.ok) throw new Error('HTTP ' + res.status);
          return res.text();
        })
        .then(function (txt) {
          loadTextData(txt, 'via_trace_airgap_sample.txt');
        })
        .catch(function (err) {
          if (!silent) alert('加载示例文件失败：' + err.message);
        });
    };

    if ($('btnLoadSample')) {
      $('btnLoadSample').addEventListener('click', function () { loadSampleNow(false); });
    }

    if ($('btnClearData')) {
      $('btnClearData').addEventListener('click', function () {
        State.rawText = '';
        State.sourceName = '';
        State.vias = [];
        State.traces = [];
        State.checkResult = null;
        State.measureSelection = [];
        State.measurements = [];
        if ($('fileStatus')) $('fileStatus').textContent = '已清空数据';
        if ($('dataSummaryCard')) $('dataSummaryCard').style.display = 'none';
        if ($('measureCard')) $('measureCard').style.display = 'none';
        if (root.renderResults) root.renderResults();
        if (root.renderCanvas) root.renderCanvas();
      });
    }

    var dropArea = $('dropArea');
    if (dropArea) {
      dropArea.addEventListener('click', function () { if (Units.requireSelection()) $('fileInput').click(); });
      dropArea.addEventListener('dragover', function (e) { e.preventDefault(); dropArea.classList.add('dragover'); });
      dropArea.addEventListener('dragleave', function () { dropArea.classList.remove('dragover'); });
      dropArea.addEventListener('drop', function (e) {
        e.preventDefault();
        dropArea.classList.remove('dragover');
        var file = e.dataTransfer && e.dataTransfer.files[0];
        if (file && Units.requireSelection()) readFile(file);
      });
    }
    if ($('fileInput')) {
      $('fileInput').addEventListener('change', function (e) {
        if (e.target.files && e.target.files[0] && Units.requireSelection()) readFile(e.target.files[0]);
      });
    }
    function readFile(file) {
      var reader = new FileReader();
      reader.onload = function (ev) {
        loadTextData(ev.target.result, file.name);
      };
      reader.readAsText(file);
    }

    if ($('btnRunCheck')) $('btnRunCheck').addEventListener('click', function () { runCheck(); });
    if ($('dockDfmRun')) $('dockDfmRun').addEventListener('click', function () { runCheck(); });
    if ($('dockDfmSample')) $('dockDfmSample').addEventListener('click', function () { loadSampleNow(false); });
    if ($('dockDfmCanvas')) {
      $('dockDfmCanvas').addEventListener('click', function () {
        var b = document.querySelector('nav#tabs button[data-tab="canvas"]');
        if (b) b.click();
      });
    }

    HistoryManager.renderAll();

    root.addEventListener('DOMContentLoaded', function () { Units.syncLabels(); });
  }

  root.State = State; root.NET_COLORS = NET_COLORS;
  root.HistoryManager = HistoryManager;
  root.applyPresetScheme = applyPresetScheme;
  root.loadTextData = loadTextData;
  root.invalidateDfmCheck = invalidateCheckResult;
  root.refreshDfmLoadedGeometry = refreshLoadedGeometry;
  root.runCheck = runCheck;
  root.setGndThreshold = setGndThreshold;
  root.setSignalThreshold = setSignalThreshold;
  root.setThreshold = setThreshold;
  root.bindDfmConfigEvents = bindConfigEvents;
  root.DfmApp = {
    $: $,
    escHtml: escHtml,
    State: State,
    Units: Units,
    NET_COLORS: NET_COLORS,
    HistoryManager: HistoryManager,
    readPadShapes: readPadShapes,
    loadTextData: loadTextData,
    runCheck: runCheck
  };
})(typeof window !== "undefined" ? window : globalThis);
