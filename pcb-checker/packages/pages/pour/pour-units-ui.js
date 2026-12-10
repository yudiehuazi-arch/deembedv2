/* 铜皮检查：输入与显示采用选定单位，内部规则及几何保持 mil / sq mil。 */
(function (root) {
  'use strict';
  var State = root.State;
  var labels = { mil: 'mil', inch: 'inch', micron: 'µm', mm: 'mm', cm: 'cm' };
  var historyKinds = { r1_dist: 1, r2_diff_dist: 1, r2_hdi_radius: 'mm', r2_tol: 2, r3_margin: 1, r4_area: 2, r5_radius: 1 };
  function scale(unit) { return root.PourChecker.pourUnitToMil(unit || State.dataUnit); }
  function label() { return labels[State.dataUnit] || 'mil'; }
  function unit(power) { return power === 2 ? 'sq ' + label() : label(); }
  function fromMil(value, power, target) { return Number(value) / Math.pow(scale(target), power || 1); }
  function toMil(value, power, source) { return Number(value) * Math.pow(scale(source), power || 1); }
  function inputNumber(value, power, target) {
    var result = fromMil(value, power, target);
    return isFinite(result) ? String(result) : '—';
  }
  function number(value, power, target) {
    var result = fromMil(value, power, target);
    return isFinite(result) ? String(Number(result.toPrecision(10))) : '—';
  }
  function text(value, power) { return number(value, power) + ' ' + unit(power); }
  function historyValue(key, value, toStored) {
    var kind = historyKinds[key];
    if (!kind || value === '' || !isFinite(Number(value))) return value;
    if (toStored) {
      var mil = toMil(value, kind === 2 ? 2 : 1);
      return String(kind === 'mm' ? mil * 0.0254 : mil);
    }
    return inputNumber(kind === 'mm' ? Number(value) / 0.0254 : value, kind === 2 ? 2 : 1);
  }
  function convertShapeText(text, from, to) {
    var ratio = scale(from) / scale(to);
    if (ratio === 1) return text;
    var n = '[-+]?(?:\\d+(?:\\.\\d*)?|\\.\\d+)(?:[eE][-+]?\\d+)?';
    function convert(value, factor) { var n = Number(value) * factor; if (!Number.isFinite(n)) throw new Error('模板数值超出单位转换范围'); return String(n); }
    return String(text).replace(new RegExp('(\\b(?:Origin-xy|Center-xy|xy|Location):?\\s*\\[\\s*)(' + n + ')(\\s*,\\s*)(' + n + ')(\\s*\\])', 'gi'),
      function (_, a, x, b, y, c) { return a + convert(x, ratio) + b + convert(y, ratio) + c; })
      .replace(new RegExp('(\\bArea:\\s*)(' + n + ')', 'gi'), function (_, prefix, value) { return prefix + convert(value, ratio * ratio); })
      .replace(new RegExp('(\\b(?:Radius|Width)\\s*\\(\\s*)(' + n + ')', 'gi'), function (_, prefix, value) { return prefix + convert(value, ratio); })
      .replace(/\(sq\s+(?:mil|mm|inch|µm|um|cm)\)/gi, '(sq ' + labels[to] + ')');
  }
  function formatEngineText(input) {
    var source = String(input == null ? '' : input);
    var num = '[-+]?(?:\\d+(?:\\.\\d*)?|\\.\\d+)';
    // Names enclosed by the engine in Chinese brackets are identifiers, not measurements.
    return source.split(/(【[^】]*】)/).map(function (part) {
      if (part.charAt(0) === '【') return part;
      part = part.replace(new RegExp('(^|[^\\w#])(' + num + '(?:\\s*/\\s*' + num + ')*)\\s*(sq mil|mm²|mil|mm)(?![\\w])', 'gi'), function (_, prefix, values, suffix) {
        var u = suffix.toLowerCase(), area = u === 'sq mil' || u === 'mm²';
        return prefix + values.split(/\s*\/\s*/).map(function (n) {
          var mil = Number(n) * (u === 'mm' ? 1 / 0.0254 : u === 'mm²' ? 1 / (0.0254 * 0.0254) : 1);
          return number(mil, area ? 2 : 1);
        }).join(' / ') + ' ' + unit(area ? 2 : 1);
      });
      return part.replace(new RegExp('\\[\\s*(' + num + ')\\s*,\\s*(' + num + ')\\s*\\]', 'g'),
        function (_, x, y) { return '[' + number(x) + ', ' + number(y) + '] ' + label(); });
    }).join('');
  }
  function updateLabels() {
    document.querySelectorAll('[data-pour-unit]').forEach(function (el) { el.textContent = unit(Number(el.dataset.pourUnit)); });
  }
  function onChange() {
    var sel = document.getElementById('selPourDataUnit');
    var next = sel.value, old = State.dataUnit;
    if (!labels[next] || next === old) return;
    var updates = [], shapeInput = document.getElementById('modalR2TxtShape');
    try {
      [['rule4InpArea', 2], ['rule5InpRadius', 1], ['modalR1InpDist', 1], ['modalR2InpDiffDist', 1],
        ['modalR2InpHdiRadius', 1], ['modalR2InpTol', 2], ['modalR3InpMargin', 1]].forEach(function (entry) {
        var el = document.getElementById(entry[0]);
        if (el && el.value !== '' && isFinite(Number(el.value))) {
          var mil = toMil(el.value, entry[1], old), converted = fromMil(mil, entry[1], next);
          if (!Number.isFinite(mil) || !Number.isFinite(converted)) throw new Error('规则数值超出单位转换范围');
          updates.push([el, String(converted)]);
        }
      });
      if (shapeInput && shapeInput.value) updates.push([shapeInput, convertShapeText(shapeInput.value, old, next)]);
    } catch (error) { sel.value = old; root.alert('单位未更改：' + error.message); return; }
    if (root.cancelCopperChecks) root.cancelCopperChecks();
    updates.forEach(function (item) { item[0].value = item[1]; });
    State.dataUnit = next;
    updateLabels();
    if (root.renderAllRuleTables) root.renderAllRuleTables();
    if (root.renderHistoryChips) root.renderHistoryChips();
    if (root.previewModalShape && document.getElementById('modalRule2').classList.contains('open')) root.previewModalShape();
    if (State.summary) {
      State.shapes = []; State.vias = []; State.traces = []; State.layers = [];
      State.rawResults = []; State.groupedResults = []; State.results = []; State.filteredResults = []; State.summary = null;
      State.canvas.activeProblem = null; State.canvas.hasInitialFit = false; State.canvas.returnPosition = null;
      State.reviewedItems.clear(); State.expandedRows.clear();
      if (root.updateTopKPIs) root.updateTopKPIs();
      if (root.applyFilters) root.applyFilters();
      if (root.renderAnalysisTab) root.renderAnalysisTab();
      if (root.renderCanvas) root.renderCanvas();
    }
    var hint = document.getElementById('pourUnitHint');
    if (hint) hint.textContent = '单位已更改；已载入的数据需按新单位重新运行检查。';
  }
  function select(unit) {
    var selector = document.getElementById('selPourDataUnit');
    if (selector && labels[unit]) { selector.value = unit; onChange(); }
  }
  root.PourUnits = { select: select, scale: scale, label: label, unit: unit, fromMil: fromMil, toMil: toMil,
    number: number, inputNumber: inputNumber, text: text, historyValue: historyValue, convertShapeText: convertShapeText, formatEngineText: formatEngineText, updateLabels: updateLabels };
  var selector = document.getElementById('selPourDataUnit');
  if (selector) selector.addEventListener('change', onChange);
  updateLabels();
})(typeof window !== 'undefined' ? window : globalThis);
