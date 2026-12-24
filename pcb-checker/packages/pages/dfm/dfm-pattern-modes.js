/* ============================================================================
 * dfm-pattern-modes.js —— 规律分析：线到孔 / 孔到孔重复模式表与列筛选
 * 归并计算在引擎 DfmCheck.buildDfmDefectPatternAnalysis，这里只负责渲染与筛选。
 * 筛选状态在 PatternState.defectModeFilters：{ line:{列:Set}, pad:{列:Set} }。
 * ========================================================================== */
(function (root) {
  'use strict';
  if (typeof document === 'undefined') return;

  var App = root.DfmApp;
  var $ = App.$;
  var escHtml = App.escHtml;
  var State = App.State;
  var Units = App.Units;
  var Popover = App.PatternFilterPopover;
  var PatternBoard = App.PatternBoard;

  var TABLES = { line: 'tblPatViaTraceModes', pad: 'tblPatViaViaModes' };
  var EMPTY_LINE = '<tr><td colspan="7" class="hint empty-cell">暂无线到孔不满足项</td></tr>';
  var EMPTY_PAD = '<tr><td colspan="7" class="hint empty-cell">暂无孔到孔不满足项</td></tr>';

  function PS() { return root.PatternState; }
  function fmt(n) { return Number.isFinite(Number(n)) ? Units.number(Number(n), 2) : '未知'; }
  function ids(set, n) { return Array.from(set).slice(0, n || 5).map(escHtml).join(', '); }
  var MODE_LABELS = {
    pad_to_trace: '孔盘-线边',
    drill_to_trace: '钻孔-线边',
    center_to_trace: '孔心-线边',
    center_to_center: '孔心-线心'
  };

  function reviewState(group, key) {
    var defects = group.defects || [], mode = key === 'line' ? 'trace' : 'via', done = 0;
    defects.forEach(function (p) { if (State.reviewedKeys[root.DfmObjectViews.reviewKey(mode, p)]) done++; });
    return { all: defects.length > 0 && done === defects.length, partial: done > 0 && done < defects.length };
  }

  function reviewCell(group, key, index, state) {
    var text = state.all ? '已复核' : (state.partial ? '部分复核' : '待复核');
    return '<td class="dfm-pattern-review-cell"><label><input type="checkbox" class="dfm-pattern-review" data-no-persist data-pat-table="' + key +
      '" data-pattern-index="' + index + '" ' + (state.all ? 'checked' : '') + '> <span>' + text + '</span></label></td>';
  }

  function lineRowHtml(g, index) {
    var modeText = MODE_LABELS[g.mode] || g.mode;
    var desc = g.viaKind + ' · ' + g.padstack + ' · 焊盘 ' + fmt(g.padDiameter) + ' / 一钻 ' + fmt(g.firstDrill) +
      ' ' + Units.label() + ' · ' + g.layer + ' · 线宽 ' + Units.text(g.width, 2) + ' · ' + modeText;
    var state = reviewState(g, 'line');
    var representatives = 'Via ' + ids(g.vias) + ' / Trace ' + ids(g.traces);
    return '<tr id="dfmPattern_line_' + index + '" class="' + (state.all ? 'reviewed' : '') + '"><td>' + escHtml(desc) + '</td><td>≥ ' + Units.text(g.threshold, 2) + '</td><td>' + Units.text(g.measured, 2) + '</td><td>' +
      Units.text(g.maxDeficit, 2) + '</td><td><b>' + g.count.toLocaleString() + '</b></td><td><span class="dfm-pattern-filter-value">' + representatives + '</span>' +
      '<div><button type="button" class="btn pri small dfm-pattern-locate-group" data-pat-table="line" data-pattern-index="' + index + '">查看并定位</button></div></td>' +
      reviewCell(g, 'line', index, state) + '</tr>';
  }

  function padRowHtml(g, index) {
    var desc = (g.relation ? g.relation + ' · ' : '') + g.gndStack + ' ' + Units.text(g.gndDia, 2) + ' × ' + g.sigStack + ' ' + Units.text(g.sigDia, 2);
    var boardCell = PatternBoard ? PatternBoard.cellHtml(g, index) : '<td>' + ids(g.pairs) + '</td>';
    var state = reviewState(g, 'pad');
    return '<tr id="dfmPattern_pad_' + index + '" class="' + (state.all ? 'reviewed' : '') + '"><td>' + escHtml(desc) + '</td><td>≥ ' + Units.text(g.threshold, 2) + '</td><td>' + Units.text(g.measured, 2) + '</td><td>' +
      Units.text(g.maxDeficit, 2) + '</td><td><b>' + g.count.toLocaleString() + '</b></td>' + boardCell + reviewCell(g, 'pad', index, state) + '</tr>';
  }

  function cellValue(cell) {
    if (!cell) return '';
    var value = cell.querySelector('.dfm-pattern-filter-value');
    return (value || cell).textContent.trim();
  }

  /** 隐藏不在已选值内的行，并按是否有筛选点亮表头按钮。 */
  function applyFilters(key) {
    var table = $(TABLES[key]);
    if (!table) return;
    var filters = PS().defectModeFilters[key] || {};
    Array.prototype.forEach.call(table.querySelectorAll('tbody tr'), function (row) {
      var show = Object.keys(filters).every(function (col) {
        var values = filters[col];
        if (!(values instanceof Set)) return true;
        var cell = row.cells[Number(col)];
        return !!cell && values.has(cellValue(cell));
      });
      row.style.display = show ? '' : 'none';
    });
    table.querySelectorAll('.pat-filter-btn').forEach(function (btn) {
      btn.classList.toggle('active', filters[btn.dataset.patCol] instanceof Set);
    });
  }

  function columnValues(key, col) {
    var rows = $(TABLES[key]).querySelectorAll('tbody tr');
    var set = new Set();
    Array.prototype.forEach.call(rows, function (r) {
      var c = r.cells[col];
      var t = cellValue(c);
      if (t && !c.classList.contains('empty-cell')) set.add(t);
    });
    return Array.from(set).sort(function (a, b) { return a.localeCompare(b); });
  }

  function openFilter(button) {
    var key = button.dataset.patTable, col = Number(button.dataset.patCol);
    var filters = PS().defectModeFilters[key];
    Popover.open(button, {
      values: columnValues(key, col),
      current: filters[col] instanceof Set ? filters[col] : null,
      onApply: function (set) { if (set) filters[col] = set; else delete filters[col]; applyFilters(key); },
      onClear: function () { delete filters[col]; applyFilters(key); }
    });
  }

  function bindFilterButtons() {
    document.querySelectorAll('.pat-filter-btn').forEach(function (btn) {
      if (btn.dataset.bound) return;
      btn.dataset.bound = '1';
      btn.addEventListener('click', function (e) {
        e.stopPropagation();
        if (Popover.isOpenFor(btn)) Popover.close(); else openFilter(btn);
      });
    });
  }

  function bindReviewBoxes(key, rows) {
    var body = $(key === 'line' ? 'patViaTraceModes' : 'patViaViaModes');
    if (!body) return;
    body.querySelectorAll('.dfm-pattern-review').forEach(function (checkbox) {
      var group = rows[Number(checkbox.dataset.patternIndex)];
      if (!group) return;
      checkbox.indeterminate = reviewState(group, key).partial;
      checkbox.addEventListener('change', function () {
        var mode = key === 'line' ? 'trace' : 'via';
        group.defects.forEach(function (p) { State.reviewedKeys[root.DfmObjectViews.reviewKey(mode, p)] = checkbox.checked; });
        checkbox.indeterminate = false;
        checkbox.parentNode.querySelector('span').textContent = checkbox.checked ? '已复核' : '待复核';
        checkbox.closest('tr').classList.toggle('reviewed', checkbox.checked);
        if (root.renderResults) root.renderResults();
      });
    });
  }

  function bindLocateButtons(key, rows) {
    var body = $(key === 'line' ? 'patViaTraceModes' : 'patViaViaModes');
    if (!body || !App.PatternLocate) return;
    body.querySelectorAll('.dfm-pattern-locate-group').forEach(function (button) {
      button.addEventListener('click', function () {
        var group = rows[Number(button.dataset.patternIndex)];
        if (group) App.PatternLocate.open(group, key, button);
      });
    });
  }

  /** 按 PatternState.defectMode 切换两张表的显示。 */
  function syncSections() {
    var mode = PS().defectMode;
    if ($('patLineModeSection')) $('patLineModeSection').hidden = mode !== 'line';
    if ($('patPadModeSection')) $('patPadModeSection').hidden = mode !== 'pad';
  }

  function renderModes() {
    var a = root.DfmCheck.buildDfmDefectPatternAnalysis(State.checkResult);
    if ($('patDefectModesHint')) {
      $('patDefectModesHint').textContent = '线到孔 ' + a.lineDefectCount.toLocaleString() + ' 处，归并为 ' + a.lineGroupCount.toLocaleString() +
        ' 种尺寸、规则、实测组合；孔到孔 ' + a.padDefectCount.toLocaleString() + ' 对，归并为 ' + a.padGroupCount.toLocaleString() +
        ' 种。相同组合反复出现可能是重复使用的设计单元，需结合 Padstack、线宽与层确认，不能只凭间距数值断定同一根因。';
    }
    if ($('patViaTraceModes')) $('patViaTraceModes').innerHTML = a.lineRows.length ? a.lineRows.map(lineRowHtml).join('') : EMPTY_LINE;
    if ($('patViaViaModes')) $('patViaViaModes').innerHTML = a.padRows.length ? a.padRows.map(padRowHtml).join('') : EMPTY_PAD;
    bindReviewBoxes('line', a.lineRows); bindReviewBoxes('pad', a.padRows);
    bindLocateButtons('line', a.lineRows); bindLocateButtons('pad', a.padRows);
    if (PatternBoard) PatternBoard.mount($('patViaViaModes'), a.padRows);
    applyFilters('line');
    applyFilters('pad');
    bindFilterButtons();
    return a;
  }

  App.PatternModes = { render: renderModes, applyFilters: applyFilters, syncSections: syncSections, openFilter: openFilter };
  root.renderDfmDefectPatternAnalysis = renderModes;
  root.applyDfmPatternTableFilters = applyFilters;
  root.openDfmPatternFilter = openFilter;
  root.closeDfmPatternFilter = Popover.close;
  root.buildDfmDefectPatternAnalysis = root.DfmCheck.buildDfmDefectPatternAnalysis;
  bindFilterButtons();
})(typeof window !== 'undefined' ? window : globalThis);
