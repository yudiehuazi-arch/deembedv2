/* ============================================================================
 * dfm-pattern-board.js —— 规律分析孔到孔模式的板上位置缩略图与放大查看
 * 全板底图只绘制一次；缩略图进入可视区后再绘制，避免大结果表一次创建大量画布工作。
 * ========================================================================== */
(function (root) {
  'use strict';
  if (typeof document === 'undefined') return;

  var App = root.DfmApp;
  var State = App.State;
  var escHtml = App.escHtml;
  var cache = { source: null, length: -1, geometry: null, smallBase: null, largeBase: null };
  var activeObserver = null;

  function canvasContext(canvas) {
    try { return canvas && canvas.getContext ? canvas.getContext('2d') : null; }
    catch (error) { return null; }
  }

  function boardGeometry() {
    var vias = State.vias || [];
    if (cache.source === vias && cache.length === vias.length && cache.geometry) return cache.geometry;
    var points = [], byId = new Map(), minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    vias.forEach(function (via) {
      if (!via || !via.origin || !isFinite(via.origin[0]) || !isFinite(via.origin[1])) return;
      var point = { id: String(via.id), x: Number(via.origin[0]), y: Number(via.origin[1]), isGnd: !!via.isGnd };
      points.push(point); byId.set(point.id, point);
      minX = Math.min(minX, point.x); maxX = Math.max(maxX, point.x);
      minY = Math.min(minY, point.y); maxY = Math.max(maxY, point.y);
    });
    if (!isFinite(minX)) { minX = 0; maxX = 100; minY = 0; maxY = 100; }
    if (minX === maxX) { minX -= 50; maxX += 50; }
    if (minY === maxY) { minY -= 50; maxY += 50; }
    cache = {
      source: vias, length: vias.length,
      geometry: { points: points, byId: byId, minX: minX, maxX: maxX, minY: minY, maxY: maxY },
      smallBase: null, largeBase: null
    };
    return cache.geometry;
  }

  function boardTransform(geometry, width, height, pad) {
    var dx = geometry.maxX - geometry.minX, dy = geometry.maxY - geometry.minY;
    var scale = Math.min((width - pad * 2) / dx, (height - pad * 2) / dy);
    var offsetX = (width - dx * scale) / 2, offsetY = (height - dy * scale) / 2;
    return function (point) {
      return [offsetX + (point.x - geometry.minX) * scale, height - offsetY - (point.y - geometry.minY) * scale];
    };
  }

  function drawBoardBase(canvas, large) {
    var ctx = canvasContext(canvas);
    if (!ctx) return;
    var width = canvas.width, height = canvas.height, geometry = boardGeometry();
    var xy = boardTransform(geometry, width, height, large ? 28 : 10);
    ctx.fillStyle = '#07111f'; ctx.fillRect(0, 0, width, height);
    ctx.strokeStyle = 'rgba(148,163,184,.18)'; ctx.lineWidth = 1;
    for (var gx = 1; gx < 4; gx++) {
      var x = width * gx / 4; ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, height); ctx.stroke();
    }
    for (var gy = 1; gy < 3; gy++) {
      var y = height * gy / 3; ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(width, y); ctx.stroke();
    }
    var step = Math.max(1, Math.ceil(geometry.points.length / (large ? 8000 : 4000)));
    for (var i = 0; i < geometry.points.length; i += step) {
      var via = geometry.points[i], p = xy(via);
      ctx.fillStyle = via.isGnd ? 'rgba(148,163,184,.68)' : 'rgba(96,165,250,.7)';
      ctx.fillRect(p[0] - 1, p[1] - 1, 2, 2);
    }
    ctx.strokeStyle = '#64748b'; ctx.strokeRect(1, 1, width - 2, height - 2);
  }

  function baseCanvas(large) {
    var key = large ? 'largeBase' : 'smallBase';
    if (cache[key]) return cache[key];
    var canvas = document.createElement('canvas');
    canvas.width = large ? 960 : 240; canvas.height = large ? 570 : 135;
    drawBoardBase(canvas, large); cache[key] = canvas;
    return canvas;
  }

  function markerVias(group) {
    var geometry = boardGeometry(), found = [];
    Array.from(group && group.vias || []).forEach(function (id) {
      var point = geometry.byId.get(String(id));
      if (point) found.push(point);
    });
    return found;
  }

  function drawMarkers(ctx, canvas, markers, large) {
    var xy = boardTransform(boardGeometry(), canvas.width, canvas.height, large ? 28 : 10);
    var limit = large ? 4000 : 600;
    var step = Math.max(1, Math.ceil(markers.length / limit));
    var radius = large ? 7 : 4;
    ctx.fillStyle = '#ef4444'; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = large ? 1.4 : 1;
    for (var i = 0; i < markers.length; i += step) {
      var p = xy(markers[i]);
      ctx.beginPath(); ctx.moveTo(p[0], p[1] - radius); ctx.lineTo(p[0] + radius, p[1]);
      ctx.lineTo(p[0], p[1] + radius); ctx.lineTo(p[0] - radius, p[1]); ctx.closePath();
      ctx.fill(); ctx.stroke();
    }
    if (large) {
      ctx.fillStyle = '#f8fafc'; ctx.font = 'bold 22px ui-monospace, sans-serif';
      ctx.fillText('问题孔 ' + markers.length.toLocaleString() + ' 个', 24, 36);
    }
  }

  function drawBoard(canvas, group, large) {
    var markers = markerVias(group);
    canvas.dataset.markerCount = String(markers.length);
    var ctx = canvasContext(canvas);
    if (!ctx) return;
    var base = baseCanvas(large);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(base, 0, 0, canvas.width, canvas.height);
    drawMarkers(ctx, canvas, markers, large);
  }

  function pairLabel(group) {
    var pairs = group && group.pairs;
    if (!pairs || !pairs.size) return '';
    var labels = [], iterator = pairs.values(), next;
    while (labels.length < 4 && !(next = iterator.next()).done) labels.push(next.value);
    return labels.join('、') + (pairs.size > 4 ? ' 等 ' + pairs.size + ' 对' : '');
  }

  function cellHtml(group, index) {
    var label = pairLabel(group) || '孔到孔问题位置';
    return '<td class="dfm-pattern-board-cell"><button type="button" class="dfm-pattern-board-open" data-pattern-index="' + index + '" ' +
      'aria-label="' + escHtml('放大查看板上位置：' + label) + '">' +
      '<canvas class="dfm-pattern-board" width="240" height="135"></canvas><span>放大查看</span></button>' +
      '<button type="button" class="btn pri small dfm-pattern-locate-group" data-pat-table="pad" data-pattern-index="' + index + '">查看并定位</button></td>';
  }

  function ensureZoom() {
    var mask = document.getElementById('dfmPatternBoardZoom');
    if (mask) return mask;
    mask = document.createElement('div'); mask.id = 'dfmPatternBoardZoom'; mask.className = 'dfm-pattern-board-zoom'; mask.hidden = true;
    mask.innerHTML = '<div class="dfm-pattern-board-zoom-dialog" role="dialog" aria-modal="true" aria-labelledby="dfmPatternBoardZoomTitle">' +
      '<div class="dfm-pattern-board-zoom-head"><b id="dfmPatternBoardZoomTitle"></b><button type="button" class="btn sec dfm-pattern-board-close">关闭</button></div>' +
      '<canvas width="960" height="570"></canvas></div>';
    document.body.appendChild(mask);
    function close() { mask.hidden = true; }
    mask.querySelector('.dfm-pattern-board-close').onclick = close;
    mask.onclick = function (event) { if (event.target === mask) close(); };
    document.addEventListener('keydown', function (event) { if (event.key === 'Escape') close(); });
    return mask;
  }

  function openZoom(group) {
    var mask = ensureZoom();
    mask.querySelector('#dfmPatternBoardZoomTitle').textContent = '孔到孔板上位置 · ' + (pairLabel(group) || '暂无孔对编号');
    drawBoard(mask.querySelector('canvas'), group, true);
    mask.hidden = false;
    mask.querySelector('.dfm-pattern-board-close').focus();
  }

  function mount(tbody, rows) {
    if (!tbody) return;
    if (activeObserver) { activeObserver.disconnect(); activeObserver = null; }
    var buttons = tbody.querySelectorAll('.dfm-pattern-board-open');
    function drawButton(button) {
      if (button.dataset.drawn) return;
      var group = rows[Number(button.dataset.patternIndex)];
      if (!group) return;
      drawBoard(button.querySelector('canvas'), group, false); button.dataset.drawn = '1';
    }
    Array.prototype.forEach.call(buttons, function (button) {
      var group = rows[Number(button.dataset.patternIndex)];
      button.onclick = function () { if (group) openZoom(group); };
    });
    if (root.IntersectionObserver) {
      activeObserver = new root.IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) { drawButton(entry.target); activeObserver.unobserve(entry.target); }
        });
      }, { rootMargin: '240px' });
      Array.prototype.forEach.call(buttons, function (button) { activeObserver.observe(button); });
    } else Array.prototype.forEach.call(buttons, drawButton);
  }

  App.PatternBoard = { cellHtml: cellHtml, mount: mount, drawBoard: drawBoard, markerVias: markerVias, openZoom: openZoom };
  root.DfmPatternBoard = App.PatternBoard;
})(typeof window !== 'undefined' ? window : globalThis);
