/* ============================================================================
 * dfm-result-nav.js —— DFM 结果明细与 2D 视口之间的往返定位
 * 点击明细行的定位按钮前记录完整对象卡片与中栏滚动位置；从视口返回时切回结果页，
 * 恢复定位前的位置并用短动画标出原卡片。
 * ========================================================================== */
(function (root) {
  'use strict';
  if (typeof document === 'undefined') return;

  var App = root.DfmApp;
  var $ = App.$;
  var State = App.State;
  var RESTORE_FRAMES = 3;   // 返回后行高可能还在重排，连续对齐几帧
  var PULSE_MS = 1400;

  function scrollXY() {
    var de = document.documentElement;
    return {
      x: root.scrollX || de.scrollLeft || 0,
      y: root.scrollY || de.scrollTop || (document.body && document.body.scrollTop) || 0
    };
  }

  function mainScroller() { return document.querySelector('.eda-center-col > main'); }

  /** 明细子行中的定位按钮也回到所属的完整走线对象卡片，而不是只记住嵌套表格行。 */
  function resultCardFor(element) {
    if (!element || !element.closest) return null;
    var detail = element.closest('tr.dfm-object-detail');
    if (detail && detail.previousElementSibling && detail.previousElementSibling.classList.contains('dfm-object-row')) {
      return detail.previousElementSibling;
    }
    return element.closest('tr.dfm-object-row') || element.closest('tr');
  }

  /** 记录定位按钮所属完整卡片、卡片在视口内的位置，以及中栏和页面的滚动位置。 */
  function rememberDfmResultPosition(button) {
    var row = resultCardFor(button);
    if (!row) return;
    if (!row.id) row.id = 'dfmReturnRow_' + Date.now();
    var sc = scrollXY(), main = mainScroller(), table = row.closest('.tbl-wrap');
    State.resultReturnPosition = {
      sourceTab: row.closest('#tab-analysis') ? 'analysis' : 'result',
      result: State.checkResult, rowId: row.id,
      rowTop: row.getBoundingClientRect().top,
      mainScrollTop: main ? main.scrollTop : 0,
      tableScrollLeft: table ? table.scrollLeft : 0,
      scrollX: sc.x,
      scrollY: sc.y
    };
    var returnButton = $('btnReturnDfmResults');
    if (returnButton) {
      returnButton.textContent = getDfmReturnLabel();
      returnButton.setAttribute('data-tip', returnButton.textContent + '并恢复定位前的行');
      returnButton.style.display = '';
    }
  }

  function getDfmReturnLabel() {
    return State.resultReturnPosition && State.resultReturnPosition.sourceTab === 'analysis' ? '返回规律分析' : '返回检查结果明细';
  }

  function restoreOnce(saved) {
    var main = mainScroller();
    if (root.scrollTo) root.scrollTo(saved.scrollX, saved.scrollY);
    if (main && typeof saved.mainScrollTop === 'number') main.scrollTop = saved.mainScrollTop;
    var row = saved.result === State.checkResult && saved.rowId && document.getElementById(saved.rowId);
    if (!row) return null;
    var table = row.closest('.tbl-wrap');
    if (table && typeof saved.tableScrollLeft === 'number') table.scrollLeft = saved.tableScrollLeft;
    var delta = row.getBoundingClientRect().top - saved.rowTop;
    if (main && Math.abs(delta) > 0.5) main.scrollTop += delta;
    else if (!main && root.scrollTo) root.scrollTo(saved.scrollX, saved.scrollY + delta);
    return row;
  }

  function pulseCard(row) {
    if (!row) return;
    var targets = [row];
    if (row.nextElementSibling && row.nextElementSibling.classList.contains('dfm-object-detail')) targets.push(row.nextElementSibling);
    targets.forEach(function (target) {
      target.classList.remove('dfm-return-pulse');
      void target.offsetWidth;
      target.classList.add('dfm-return-pulse');
      setTimeout(function () { target.classList.remove('dfm-return-pulse'); }, PULSE_MS);
    });
  }

  /** 切回结果页，恢复完整对象卡片与中栏滚动，并短暂标记返回目标。 */
  function returnToDfmResults() {
    var saved = State.resultReturnPosition;
    var tab = saved && saved.sourceTab === 'analysis' ? 'analysis' : 'result';
    var tabBtn = document.querySelector('nav#tabs button[data-tab="' + tab + '"]');
    if (tabBtn) tabBtn.click();
    if (!saved) return;
    var attempts = 0, row = null;
    var step = function () {
      attempts++;
      row = restoreOnce(saved) || row;
      if (attempts < RESTORE_FRAMES && root.requestAnimationFrame) root.requestAnimationFrame(step);
      else pulseCard(row);
    };
    if (root.requestAnimationFrame) root.requestAnimationFrame(step); else step();
  }

  root.rememberDfmResultPosition = rememberDfmResultPosition;
  root.getDfmReturnLabel = getDfmReturnLabel;
  root.returnToDfmResults = returnToDfmResults;
  App.ResultNav = { remember: rememberDfmResultPosition, back: returnToDfmResults, cardFor: resultCardFor };
})(typeof window !== 'undefined' ? window : globalThis);
