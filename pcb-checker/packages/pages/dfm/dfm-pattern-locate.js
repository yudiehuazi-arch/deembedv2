/* 规律分组的实际缺陷明细与逐项定位；不以代表项代替整组。 */
(function (root) {
  'use strict';
  if (typeof document === 'undefined') return;
  var App = root.DfmApp, State = App.State, Units = App.Units, esc = App.escHtml;
  var PAGE_SIZE = 25, current = null, modal = null;

  function endpoints(pair, mode) {
    return mode === 'line' ? [pair.via, pair.trace] :
      [pair.viaA || pair.gndVia || pair.v1, pair.viaB || pair.sigVia || pair.v2];
  }

  function label(item, kind) {
    if (!item) return '未识别对象';
    return kind + ' #' + item.id + ' · ' + (item.net || '未命名网络');
  }

  function filtered() {
    var query = modal.querySelector('.dfm-pattern-locate-search').value.trim().toLowerCase();
    return current.group.defects.map(function (pair, index) {
      var ends = endpoints(pair, current.mode);
      return { pair: pair, index: index, text: label(ends[0], 'Via') + ' ' + label(ends[1], current.mode === 'line' ? 'Trace' : 'Via') };
    }).filter(function (entry) { return !query || entry.text.toLowerCase().indexOf(query) >= 0; });
  }

  function render() {
    var items = filtered(), pages = Math.max(1, Math.ceil(items.length / PAGE_SIZE));
    current.page = Math.max(1, Math.min(current.page, pages));
    var start = (current.page - 1) * PAGE_SIZE;
    modal.querySelector('.dfm-pattern-locate-count').textContent = '共 ' + current.group.defects.length + ' 项，筛选 ' + items.length + ' 项 · 第 ' + current.page + ' / ' + pages + ' 页';
    modal.querySelector('.dfm-pattern-locate-prev').disabled = current.page <= 1;
    modal.querySelector('.dfm-pattern-locate-next').disabled = current.page >= pages;
    modal.querySelector('tbody').innerHTML = items.slice(start, start + PAGE_SIZE).map(function (entry) {
      var pair = entry.pair, ends = endpoints(pair, current.mode);
      var measured = Number.isFinite(Number(pair.evalDist)) ? pair.evalDist : pair.padAirgap;
      return '<tr><td>' + (entry.index + 1) + '</td><td>' + esc(label(ends[0], 'Via')) + '</td><td>' +
        esc(label(ends[1], current.mode === 'line' ? 'Trace' : 'Via')) + '</td><td>' + esc(pair.targetType || pair.mode || '间距') +
        '</td><td>' + esc(Units.text(measured, 3)) + '</td><td>≥ ' + esc(Units.text(pair.threshold, 3)) +
        '</td><td><button type="button" class="btn pri small dfm-pattern-locate-item" data-index="' + entry.index + '">定位</button></td></tr>';
    }).join('') || '<tr><td colspan="7" class="hint">没有匹配的缺陷</td></tr>';
  }

  function close(restoreFocus) {
    if (!modal) return;
    modal.classList.remove('open');
    if (restoreFocus && current && current.source && current.source.isConnected) current.source.focus();
    current = null;
  }

  function locate(index) {
    if (!current || State.checkResult !== current.result || !current.source.isConnected) {
      close(false); root.alert('检查结果已变化，请重新打开规律分析明细。'); return;
    }
    var pair = current.group.defects[index], ends = pair && endpoints(pair, current.mode);
    var hasVia = function (item) { return item && State.vias.some(function (v) { return v.id === item.id; }); };
    var valid = ends && hasVia(ends[0]) && (current.mode === 'pad' ? hasVia(ends[1]) :
      ends[1] && State.traces.some(function (t) { return t.id === ends[1].id; }));
    if (!valid) { root.alert('找不到该缺陷对应的板上对象，请重新检查数据。'); return; }
    var mode = current.mode, source = current.source;
    root.rememberDfmResultPosition(source);
    close(false);
    if (mode === 'pad') root.locateViaPairInCanvas(ends[0].id, ends[1].id);
    else root.locateInCanvas(ends[0].id, ends[1].id);
  }

  function ensureModal() {
    if (modal) return;
    modal = document.createElement('div'); modal.className = 'modal-mask'; modal.id = 'dfmPatternLocateModal';
    modal.innerHTML = '<div class="modal-box dfm-pattern-locate-dialog" role="dialog" aria-modal="true" aria-labelledby="dfmPatternLocateTitle">' +
      '<div class="modal-header"><h3 id="dfmPatternLocateTitle">缺陷明细定位</h3><button type="button" class="btn sec small dfm-pattern-locate-close">关闭</button></div>' +
      '<div class="hint">每行对应一项实际缺陷；选择具体对象后定位到几何视口。</div>' +
      '<div class="row dfm-pattern-locate-tools"><input type="search" class="dfm-pattern-locate-search" placeholder="搜索孔号、走线号或网络" data-no-persist><span class="dfm-pattern-locate-count"></span></div>' +
      '<div class="tbl-wrap"><table><thead><tr><th>序号</th><th>对象一</th><th>对象二</th><th>类型</th><th>实测间距</th><th>规则阈值</th><th>操作</th></tr></thead><tbody></tbody></table></div>' +
      '<div class="row dfm-pattern-locate-pager"><button type="button" class="btn sec small dfm-pattern-locate-prev">上一页</button><button type="button" class="btn sec small dfm-pattern-locate-next">下一页</button></div></div>';
    document.body.appendChild(modal);
    modal.querySelector('.dfm-pattern-locate-close').addEventListener('click', function () { close(true); });
    modal.querySelector('.dfm-pattern-locate-search').addEventListener('input', function () { current.page = 1; render(); });
    modal.querySelector('.dfm-pattern-locate-prev').addEventListener('click', function () { current.page--; render(); });
    modal.querySelector('.dfm-pattern-locate-next').addEventListener('click', function () { current.page++; render(); });
    modal.querySelector('tbody').addEventListener('click', function (event) {
      var button = event.target.closest('.dfm-pattern-locate-item');
      if (button) locate(Number(button.dataset.index));
    });
    modal.addEventListener('click', function (event) { if (event.target === modal) close(true); });
    document.addEventListener('keydown', function (event) { if (event.key === 'Escape' && current) close(true); });
  }

  function open(group, mode, source) {
    if (!group || !Array.isArray(group.defects) || !group.defects.length || !source) return;
    ensureModal();
    current = { group: group, mode: mode, source: source, result: State.checkResult, page: 1 };
    modal.querySelector('#dfmPatternLocateTitle').textContent = mode === 'pad' ? '孔到孔缺陷明细定位' : '线到孔缺陷明细定位';
    modal.querySelector('.dfm-pattern-locate-search').value = '';
    render(); modal.classList.add('open'); modal.querySelector('.dfm-pattern-locate-search').focus();
  }

  App.PatternLocate = { open: open, close: close };
  root.DfmPatternLocate = App.PatternLocate;
})(typeof window !== 'undefined' ? window : globalThis);
