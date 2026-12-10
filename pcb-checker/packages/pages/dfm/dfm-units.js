/* ============================================================================
 * dfm-units.js —— 加工能力检查统一数据单位与显示格式
 * 内部几何固定使用 mil；导入、规则输入、结果、视口和导出统一采用用户选择的单位。
 * ========================================================================== */
(function (root) {
  'use strict';
  if (typeof document === 'undefined') return;

  var LABELS = { mil: 'mil', um: 'µm', mm: 'mm' };
  var SCALES = { mil: 1, um: 1 / 25.4, mm: 1 / 0.0254 };
  var current = 'mil';
  var DIMENSION_INPUTS = [
    '#inpGndPadDiam', '#inpSignalPadDiam', '#inpGndFirstDrill', '#inpSignalFirstDrill',
    '#inpGndPadW', '#inpGndPadH', '#inpSigPadW', '#inpSigPadH', '#inpPadCorner',
    '#inpBulkPadDiameter', '#inpBulkFirstDrill', '#inpThresholdGnd', '#inpThresholdSignal',
    '#inpThresholdPadPair', '#inpThresholdViaCenterSameNet', '#inpThresholdViaCenterDiffNet',
    '.lrGnd', '.lrSig', '.lrPad', '.ps-pad-diameter', '.ps-first-drill'
  ].join(',');

  function selector() { return document.getElementById('dfmDataUnit'); }
  function selected() {
    var value = selector() && selector().value;
    return LABELS[value] ? value : current;
  }
  function hasSelection() { return !!(selector() && LABELS[selector().value]); }
  function scale(unit) { return SCALES[unit || selected()] || 1; }
  function label() { return LABELS[selected()] || 'mil'; }
  function toMil(value, unit) { return Number(value) * scale(unit); }
  function fromMil(value, unit) { return Number(value) / scale(unit); }
  function decimals(base) {
    var n = base == null ? 2 : base;
    if (selected() === 'mm') return Math.max(4, n + 2);
    if (selected() === 'um') return Math.max(2, n);
    return n;
  }
  function number(valueMil, base) {
    var value = fromMil(valueMil), places = decimals(base);
    if (!isFinite(value)) return '—';
    if (Math.abs(value) < Math.pow(10, -places) / 2) value = 0;
    return value.toFixed(places);
  }
  function compact(valueMil, base) {
    var text = number(valueMil, base);
    return text === '—' ? text : String(+text);
  }
  function text(valueMil, base) { return number(valueMil, base) + ' ' + label(); }
  function inputMil(id, fallbackMil) {
    var el = document.getElementById(id), value = el ? Number(el.value) : NaN;
    return isFinite(value) ? toMil(value) : fallbackMil;
  }
  function setInputMil(id, valueMil) {
    var el = document.getElementById(id);
    if (el) el.value = compact(valueMil, 5);
  }
  function rulesToMil(rules) {
    var out = {};
    Object.keys(rules || {}).forEach(function (name) {
      var rule = rules[name] || {}, next = {};
      if (Number(rule.padDiameter) > 0) next.padDiameter = toMil(rule.padDiameter);
      if (Number(rule.firstDrill) > 0) next.firstDrill = toMil(rule.firstDrill);
      out[name] = next;
    });
    return out;
  }
  function convertRules(rules, oldUnit, newUnit) {
    var out = {};
    Object.keys(rules || {}).forEach(function (name) {
      var rule = rules[name] || {}, next = {};
      if (Number(rule.padDiameter) > 0) next.padDiameter = Number(rule.padDiameter) * scale(oldUnit) / scale(newUnit);
      if (Number(rule.firstDrill) > 0) next.firstDrill = Number(rule.firstDrill) * scale(oldUnit) / scale(newUnit);
      out[name] = next;
    });
    return out;
  }
  function convertInput(el, oldUnit, newUnit) {
    var value = Number(el.value);
    if (!isFinite(value)) return;
    var mil = value * scale(oldUnit);
    el.value = String(+((mil / scale(newUnit)).toFixed(newUnit === 'mm' ? 7 : 5)));
  }
  function convertInputs(oldUnit, newUnit) {
    Array.prototype.forEach.call(document.querySelectorAll(DIMENSION_INPUTS), function (el) {
      convertInput(el, oldUnit, newUnit);
    });
  }
  function syncLabels() {
    Array.prototype.forEach.call(document.querySelectorAll('.dfm-unit-label'), function (el) { el.textContent = label(); });
    Array.prototype.forEach.call(document.querySelectorAll('[data-dfm-length-mil]'), function (el) {
      el.textContent = compact(Number(el.dataset.dfmLengthMil), 4) + ' ' + label();
    });
    var std = document.getElementById('btnDfmPreset6'), dense = document.getElementById('btnDfmPreset5');
    if (std) std.textContent = compact(6, 3) + ' ' + label() + ' 预设';
    if (dense) dense.textContent = compact(5, 3) + ' ' + label() + ' 高密预设';
  }
  function requireSelection() {
    if (hasSelection()) return true;
    var status = document.getElementById('fileStatus');
    if (status) status.textContent = '请先选择数据单位，再选择或拖入坐标数据。';
    return false;
  }
  function adopt(unit, convert) {
    if (!LABELS[unit]) return false;
    var old = current;
    if (convert !== false && old !== unit) convertInputs(old, unit);
    current = unit;
    syncLabels();
    return true;
  }
  function onChange() {
    var next = selector() && selector().value;
    if (!LABELS[next]) { requireSelection(); return; }
    var old = current;
    adopt(next, true);
    if (root.State) {
      var hasRows = !!document.querySelector('#padstackRuleBody tr[data-padstack]');
      root.State.padstackRules = hasRows && root.readPadstackRulesFromTable
        ? root.readPadstackRulesFromTable()
        : convertRules(root.State.padstackRules, old, next);
    }
    if (root.LayerRules && root.LayerRules.save) root.LayerRules.save();
    if (root.HistoryManager) root.HistoryManager.renderAll();
    if (root.State && root.State.rawText && root.loadTextData) {
      root.loadTextData(root.State.rawText, root.State.sourceName || '已导入数据');
    } else {
      var status = document.getElementById('fileStatus');
      if (status) status.textContent = '已选择数据单位 ' + label() + '，请导入坐标数据。';
    }
  }

  function validateThresholds() {
    var fields = [['inpThresholdGnd', '线到 GND 孔阈值'], ['inpThresholdSignal', '线到信号孔阈值'],
      ['inpThresholdPadPair', '孔盘间距阈值'], ['inpThresholdViaCenterSameNet', '同网孔中心距阈值'],
      ['inpThresholdViaCenterDiffNet', '异网孔中心距阈值']];
    fields.forEach(function (entry) {
      var el = document.getElementById(entry[0]), raw = el && el.value.trim();
      if (!raw || !Number.isFinite(Number(raw)) || Number(raw) < 0 || !Number.isFinite(toMil(Number(raw)))) {
        throw new Error(entry[1] + '必须是有限非负数');
      }
    });
    document.querySelectorAll('.lrGnd, .lrSig, .lrPad').forEach(function (el) {
      var raw = el.value.trim();
      if (raw && (!Number.isFinite(Number(raw)) || Number(raw) < 0 || !Number.isFinite(toMil(Number(raw))))) {
        throw new Error('分层间距阈值必须是有限非负数或留空');
      }
    });
  }

  var api = {
    validateThresholds: validateThresholds, selected: selected, hasSelection: hasSelection, scale: scale, label: label,
    toMil: toMil, fromMil: fromMil, decimals: decimals, number: number, compact: compact,
    text: text, inputMil: inputMil, setInputMil: setInputMil, rulesToMil: rulesToMil, convertRules: convertRules, convertInputs: convertInputs,
    syncLabels: syncLabels, requireSelection: requireSelection, adopt: adopt
  };
  root.DfmUnits = api;
  var el = selector();
  if (el) el.addEventListener('change', onChange);
  syncLabels();
})(typeof window !== 'undefined' ? window : globalThis);
