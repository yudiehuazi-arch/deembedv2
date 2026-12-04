/* ============================================================================
 * copper-engine.js —— 铜皮 × 过孔空间配对、Padstack 关键字推算与逐层半径核对引擎
 * ========================================================================== */
(function (root) {
  'use strict';
  var VI = root && root.CopperViaInference;
  var KS = root && root.CopperKeepoutShape;
  if (!VI && typeof require === 'function') VI = require('./via-constraint-inference.js');
  if (!KS && typeof require === 'function') KS = require('./route-keepout-shape.js');
  var FIELD_RE = {};
  function fieldRe(name) {
    if (!FIELD_RE[name]) FIELD_RE[name] = new RegExp('(?:^|\\n)\\s*' + name + '\\s*:\\s*([^\\n]+)', 'i');
    return FIELD_RE[name];
  }
  var HEAD_RE = /Item\s+(\d+)\s*<\s*(Shape|Via|Trace)\s*>/i;
  var XY_RE = /xy\s*\[\s*([+-]?[0-9.]+)\s*,\s*([+-]?[0-9.]+)\s*\]/gi;
  function parseBoardItems(text, requestedUnit) {
    var raw = String(text || '').replace(/\u0000/g, ''), detectedUnit = VI.coordinateUnitOf(raw), sourceUnit = requestedUnit && requestedUnit !== 'auto' ? requestedUnit : detectedUnit, coordScale = VI.coordinateScaleToMil(sourceUnit);
    var chunks = raw.split(/~{8,}/);
    var items = [];
    chunks.forEach(function (chunk) {
      var head = chunk.match(HEAD_RE);
      if (!head) return;
      var body = chunk;
      function field(name) {
        var m = body.match(fieldRe(name));
        return m ? m[1].trim() : '';
      }
      var item = {
        id: +head[1],
        type: head[2].toLowerCase(),
        set: field('Set'),
        subset: field('Subset'),
        net: /Not on a Net/i.test(body) ? '' : field('Net'),
        padstack: field('Padstack Name'),
        usage: field('Usage'), coordUnit: 'mil', sourceCoordUnit: sourceUnit, detectedCoordUnit: detectedUnit,
        radius: null,
        center: null,
        origin: null,
        connections: '',
        traceLayers: [],
        circle: false,
        pts: null,
        head: body.slice(0, 200)
      };
      var origin = body.match(/Origin-xy:\s*\[\s*([+-]?[0-9.]+)\s*,\s*([+-]?[0-9.]+)\s*\]/i);
      if (origin) item.origin = [+origin[1] * coordScale, +origin[2] * coordScale];
      if (item.type === 'shape') KS.applyGeometry(item, KS.analyzeBoundary(body, coordScale));
      if (item.type === 'trace') {
        var pts = [];
        XY_RE.lastIndex = 0;
        var pm;
        while ((pm = XY_RE.exec(body))) pts.push(+pm[1] * coordScale, +pm[2] * coordScale);
        item.pts = pts;
      }
      var conn = body.match(/Connections:\s*([\s\S]*?)(?:\n\s*Backdrill:|\n\s*BackDrill|$)/i);
      if (conn) item.connections = conn[1].replace(/\s+/g, ' ').trim();
      var traceLayers = [], traceRe = /Trace:\s*\d+\s*\(([^)]+)\)/gi, tm;
      while ((tm = traceRe.exec(conn ? conn[1] : ''))) {
        var parts = tm[1].trim().split(/\s+/).filter(Boolean);
        parts.forEach(function (p) { if (traceLayers.indexOf(p) < 0) traceLayers.push(p); });
      }
      item.traceLayers = traceLayers;
      item.traceConnected = traceLayers.length > 0;
      var defined = body.match(/Padstack\s+Defined\s*(?:from|:)?\s*<?([^>\s\r\n~-]+)>?\s*(?:to|[-~])\s*<?([^>\s\r\n]+)>?/i);
      if (defined) { item.padstackStart = defined[1]; item.padstackEnd = defined[2]; }
      items.push(item);
    });
    return items;
  }
  function subsetToLayer(subset, n) {
    var s = String(subset || '').trim();
    if (!s) return 0;
    if (/^top$/i.test(s) || s === '表层') return 1;
    if (/^bottom$/i.test(s) || s === '底层') return n || 0;
    var m = s.match(/^(\d{1,2})/);
    if (m) return +m[1];
    var l = s.match(/L\s*(\d+)/i);
    return l ? +l[1] : 0;
  }
  function isPadWord(str, from) {
    return /^pad/i.test(String(str).slice(from, from + 3));
  }
  function fanCandsOfName(raw) {
    var s = String(raw || '');
    var out = [], seen = {};
    var push = function (n) { if (!seen[n]) { seen[n] = 1; out.push(n); } };
    var re = /(^|[^A-Za-z0-9])[Ll](\d{1,2})(?![0-9])/g;
    var m;
    while ((m = re.exec(s))) {
      if (isPadWord(s, re.lastIndex)) continue;
      push(+m[2]);
    }
    if (!out.length) {
      var loose = s.match(/L(\d{1,2})(?![0-9])/gi) || [];
      loose.forEach(function (x) {
        var at = s.toUpperCase().indexOf(x.toUpperCase());
        if (isPadWord(s, at + x.length)) return;
        push(+x.replace(/\D/g, ''));
      });
    }
    return out;
  }

  function sideOfName(raw) {
    var s = String(raw || '');
    if (/(?:^|[^A-Za-z])(?:BOT|BOTTOM)(?![A-Za-z])/i.test(s) || /(?:BOT|BOTTOM)(?=L\d|SMA|BGA)/i.test(s) || /底层/.test(s)) return 'Bot';
    if (/(?:^|[^A-Za-z])TOP(?![A-Za-z])/i.test(s) || /TOP(?=L\d|SMA|BGA)/i.test(s) || /表层/.test(s)) return 'Top';
    return '';
  }

  function layersOfPadstack(raw, n) {
    var s = String(raw || '');
    var out = [], seen = {};
    var push = function (num) {
      if (num > 0 && num <= 64 && !seen[num]) { seen[num] = 1; out.push(num); }
    };
    var re = /(?:^|[^A-Za-z0-9])[Ll](\d{1,2})(?![0-9])/g;
    var m;
    while ((m = re.exec(s))) {
      if (isPadWord(s, re.lastIndex)) continue;
      push(+m[1]);
    }
    var subRe = /(?:^|[^A-Za-z0-9])(\d{2})[A-Za-z][A-Za-z0-9]*(?![0-9])/g;
    while ((m = subRe.exec(s))) push(+m[1]);
    if (/(?:^|[^A-Za-z])TOP(?![A-Za-z])/i.test(s) || /TOP(?=L\d|SMA|BGA)/i.test(s) || /表层/.test(s)) push(1);
    if (/(?:^|[^A-Za-z])(?:BOT|BOTTOM)(?![A-Za-z])/i.test(s) || /(?:BOT|BOTTOM)(?=L\d|SMA|BGA)/i.test(s) || /底层/.test(s)) {
      if (n) push(n);
    }
    return out.sort(function (a, b) { return a - b; });
  }

  function padKeys(name) {
    var raw = String(name || '');
    var kind = /BGA/i.test(raw) ? 'BGA' : (/SMA/i.test(raw) ? 'SMA' : '');
    var fans = fanCandsOfName(raw);
    var fan = fans.length ? fans[fans.length - 1] : 0;
    var d2m = raw.match(/D2M\s*([0-9.]+)/i);
    var ring = raw.match(/ring\s*([0-9.]+)\s*mil/i);
    var side = sideOfName(raw);
    return { kind: kind, fan: fan, fans: fans, d2m: d2m ? d2m[1] : '', ring: ring ? ring[1] : '', side: side, raw: raw };
  }

  function ruleFan(set) {
    if (set && set.fanLayer) return set.fanLayer;
    var title = String(set && set.title || '');
    var head = String(set && (set.txtHead || set.item) || '');
    var m = title.match(/FanL\s*(\d+)/i);
    if (m) return +m[1];
    m = title.match(/-L(\d+)(?:-|$)/i);
    if (m) return +m[1];
    m = (head + ' ' + title).match(/L\s*(\d+)\s*层?\s*扇出/i);
    if (m) return +m[1];
    m = title.match(/\bL(\d+)\b/i);
    return m ? +m[1] : 0;
  }

  function scoreRule(set, keys, strict) {
    var title = set.title || '';
    var kind = set.kind || '';
    if (keys.kind && kind !== keys.kind && title.toUpperCase().indexOf(keys.kind) < 0) return -1;
    var fan = ruleFan(set);
    if (strict) {
      if (keys.fan) { if (fan !== keys.fan) return -1; }
      else if (fan) return -1;
      if (keys.side && /^(Bot|Top)-/.test(title) && title.indexOf(keys.side + '-') !== 0) return -1;
    }
    var score = 0;
    if (keys.kind) score += 10;
    if (keys.fan && fan === keys.fan) score += 20;
    if (keys.side && title.indexOf(keys.side + '-') === 0) score += 5;
    if (keys.d2m && new RegExp('D2M' + keys.d2m, 'i').test(title)) score += 8;
    if (keys.ring && new RegExp('ring' + keys.ring, 'i').test(title)) score += 4;
    return score;
  }

  function selectRule(sets, keys) {
    var fans = (keys.fans && keys.fans.length) ? keys.fans : (keys.fan ? [keys.fan] : []);
    var best = null;
    fans.forEach(function (f) {
      var kk = Object.assign({}, keys, { fan: f });
      var cands = [];
      (sets || []).forEach(function (set) {
        var score = scoreRule(set, kk, true);
        if (score >= 0) cands.push({ set: set, score: score });
      });
      cands.sort(function (a, b) { return b.score - a.score; });
      if (cands.length && (!best || cands[0].score >= best.score)) {
        best = { fan: f, set: cands[0].set, score: cands[0].score, cands: cands };
      }
    });
    if (best) {
      return {
        rule: best.set,
        fan: best.fan,
        candidates: best.cands.slice(0, 5).map(function (c) { return c.set.title; })
      };
    }
    var relaxed = [];
    (sets || []).forEach(function (set) {
      var score = scoreRule(set, keys, false);
      if (score >= 0) relaxed.push({ set: set, score: score });
    });
    relaxed.sort(function (a, b) { return b.score - a.score; });
    return { rule: null, fan: 0, candidates: relaxed.slice(0, 5).map(function (c) { return c.set.title; }) };
  }

  function checkTypeOf(shape) {
    var set = String(shape.set || '').trim().toLowerCase();
    var blob = ((shape.set || '') + ' ' + (shape.head || '')).toLowerCase();
    if (set === 'shape') return '非功能焊盘尺寸';
    if (set === 'route keepout') return '反焊盘尺寸';
    if (/非功能|non-?func|unused|nfp/.test(blob)) return '非功能焊盘尺寸';
    if (/keepout|anti-?pad|反焊盘|antipad/.test(blob)) return '反焊盘尺寸';
    if (/焊盘|etch|regular/.test(blob)) return '焊盘尺寸';
    return '反焊盘尺寸';
  }

  function constraintCheckType(c) {
    var blob = ((c && c.cat || '') + ' ' + (c && c.name || '')).toLowerCase();
    if (/反焊盘形状/.test(blob)) return '';
    if (/非功能/.test(blob)) return '非功能焊盘尺寸';
    if (/反焊盘/.test(blob)) return '反焊盘尺寸';
    if (/焊盘/.test(blob)) return '焊盘尺寸';
    return '';
  }

  function ruleValue(set, checkType, layer, padstacks) {
    var cons = (set && set.constraints) || [];
    var hit = cons.find(function (c) {
      var blob = (c.cat || '') + ' ' + (c.name || '');
      if (checkType === '非功能焊盘尺寸') return /焊盘/.test(blob) && !/反焊盘|非功能|形状/.test(blob);
      if (checkType === '反焊盘尺寸') return /反焊盘/.test(blob) && !/非功能|形状/.test(blob);
      if (checkType === '焊盘尺寸') return /焊盘/.test(blob) && !/反焊盘|非功能|形状/.test(blob);
      return false;
    });
    if (!hit) return { missing: '规则里没有这项' };
    var v = hit.values && hit.values['L' + layer];
    if (v == null || v === '' || v === '无') return { missing: '该层无约束', constraint: hit.name };
    var selected = KS.padstackRuleValue(v, padstacks);
    if (selected.missing) return { missing: selected.missing, constraint: hit.name, conditional: selected.conditional };
    return { value: selected.value, text: selected.text, unit: hit.unit || 'mil', constraint: hit.name, conditional: selected.conditional };
  }

  var BUCKET = 5;
  function cellKey(x, y) {
    return Math.floor(x / BUCKET) + ',' + Math.floor(y / BUCKET);
  }
  function neighborBounds(x, y, tol) {
    var r = Math.max(1, Math.ceil(tol / BUCKET));
    var cx = Math.floor(x / BUCKET), cy = Math.floor(y / BUCKET);
    return { x0: cx - r, x1: cx + r, y0: cy - r, y1: cy + r };
  }

  function runCopperCheck(items, sets, opts) {
    opts = opts || {};
    var n = opts.layerCount || 18;
    var posTol = opts.posTol == null ? 0.05 : opts.posTol;
    var valTol = opts.valTol == null ? 0.01 : opts.valTol;
    var enabled = opts.enabled || { '反焊盘尺寸': true, '焊盘尺寸': true, '非功能焊盘尺寸': true, 'Padstack层名': true };
    var productMode = opts.productMode == null ? (sets || []).some(function (set) { return set && set.matchMode === 'connections-trace-layers'; }) : !!opts.productMode;
    var vias = items.filter(function (it) { return it.type === 'via' && it.origin; });
    var circles = items.filter(function (it) { return KS.isEligible(it) || (productMode && KS.isNonFunctionalPad(it)); });
    var polygons = items.filter(function (it) { return it.type === 'shape' && !KS.isEligible(it) && !(productMode && KS.isNonFunctionalPad(it)); });
    var viaUnits = VI.groupVias(vias, n);
    VI.attachDifferentialPitch(viaUnits);

    var circleGrid = {}, traceGrid = {};
    circles.forEach(function (sh) {
      KS.centersOf(sh).forEach(function (center) {
        var k = cellKey(center[0], center[1]);
        (circleGrid[k] || (circleGrid[k] = [])).push(sh);
      });
    });

    items.forEach(function (tr) {
      if (tr.type !== 'trace' || !tr.pts || !tr.pts.length) return;
      var layer = subsetToLayer(tr.subset, n);
      if (!layer) return;
      var seen = {};
      for (var i = 0; i < tr.pts.length; i += 2) {
        var k = cellKey(tr.pts[i], tr.pts[i + 1]);
        if (seen[k]) continue;
        seen[k] = 1;
        (traceGrid[k] || (traceGrid[k] = [])).push({ layer: layer, subset: tr.subset });
      }
    });

    var used = {};
    var groups = viaUnits.map(function (unit) {
      var via = unit.via, near = [], nearSeen = {}, nearOwners = {}, traceNums = {};
      unit.vias.forEach(function (part) {
        (part.traceLayers || []).forEach(function (name) {
          var ln = subsetToLayer(name, n);
          if (ln) traceNums[ln] = name;
        });
        var b = neighborBounds(part.origin[0], part.origin[1], posTol);
        for (var cx = b.x0; cx <= b.x1; cx++) {
          for (var cy = b.y0; cy <= b.y1; cy++) {
            var list = circleGrid[cx + ',' + cy];
            if (list) list.forEach(function (sh) {
              var sourceLayer = subsetToLayer(sh.subset, n);
              if (!sourceLayer || KS.distanceTo(sh, part.origin) > posTol) return;
              if (!nearSeen[sh.id]) { nearSeen[sh.id] = 1; near.push(sh); }
              var owners = nearOwners[sh.id] || (nearOwners[sh.id] = []);
              if (!owners.some(function (v) { return String(v.id) === String(part.id); })) owners.push(part);
            });
            var tlist = traceGrid[cx + ',' + cy];
            if (tlist) tlist.forEach(function (tk) {
              if (!traceNums[tk.layer]) traceNums[tk.layer] = tk.subset;
            });
          }
        }
      });
      var keys = padKeys(via.padstack);
      keys.signal = unit.signal;
      keys.kind = unit.kind || keys.kind;
      keys.startLayer = unit.startLayer;
      keys.endLayer = unit.endLayer;
      keys.fan = unit.endLayer;
      keys.fans = unit.segmentLayers.slice();
      keys.pitchMm = unit.pitchMm;
      keys.pitchMode = unit.pitchMode;
      keys.mateNet = unit.mateNet;
      var sel = VI.selectConstraint(sets, unit, n);
      var groundNet = String(unit.via.net || '').trim().toUpperCase() === 'GND';
      var traceSignal = sel.mode === 'connections-trace-layers' && unit.traceConnected && !!String(unit.via.net || '').trim() && !groundNet;
      var effectiveSignal = unit.signal || traceSignal, inspectSignal = effectiveSignal && !sel.excluded; keys.signal = effectiveSignal;
      var traceList = sel.mode === 'connections-trace-layers' ? sel.traceLayers : Object.keys(traceNums).map(function (k) { return +k; });
      var spanText = unit.startLayer && unit.endLayer ? ('L' + unit.startLayer + '-L' + unit.endLayer) : '层跨未识别';
      var pitchMembers = unit.pitchMode === 'HDI' ? ('，参与 Via ' + unit.pitchViaIds.join('、') + ' ↔ Via ' + unit.matePitchViaIds.join('、')) : '';
      var namingIssues = sel.excluded || sel.mode === 'connections-trace-layers' ? [] : VI.padstackNamingIssues(unit.vias);
      var namingReason = namingIssues.map(function (x) { return 'Via ' + x.via.id + '：' + x.reason; }).join('；');
      var traceNote = sel.rule
        ? ('Connections Trace 走线层 ' + (sel.traceLayers || []).map(function (l) { return 'L' + l; }).join('、') + '，匹配约束 ' + sel.rule.title + '，按该约束执行检查')
        : (sel.targetTitle ? ('Connections Trace 走线层对应 ' + sel.targetTitle + '，未找到同名约束，不进行检查') : 'Connections 中未提取到两个不同的 Trace 走线层，不进行检查');
      var legacyNote = 'SIG 完整孔组 ' + unit.memberIds.length + ' 段（Via ' + unit.memberIds.join('、') + '），连接 ' + spanText +
        (unit.pitchMm != null ? ('，' + (unit.pitchMode === 'HDI' ? 'HDI/SLP 激光孔中心距 ' : '差分孔中心距 ') + unit.pitchMm.toFixed(3) + ' mm' + pitchMembers + '，匹配最近约束值') : '，未找到差分配对孔');
      var note = effectiveSignal ? (sel.mode === 'connections-trace-layers' ? traceNote : legacyNote)
        : (groundNet ? 'GND 网络：仅显示，不推算信号约束，不执行核查' : '没有可用的 Connections Trace 或 SIG 完整孔：不执行核查');
      if (namingReason) note += '；Padstack 信号命名不符合：' + namingReason;
      var checkedShapes = near.filter(function (sh) { return KS.isEligible(sh) || (sel.mode === 'connections-trace-layers' && KS.isNonFunctionalPad(sh)); });
      checkedShapes.forEach(function (sh) { used[sh.id] = 1; });
      var rows = KS.collapseCoincident(checkedShapes, function (sh) { return subsetToLayer(sh.subset, n); }, posTol, checkTypeOf).map(function (bundle) {
        var sh = bundle.shape, mergedIds = bundle.members.map(function (item) { return item.id; }).sort(function (a, b) { return +a - +b; });
        var ctype = checkTypeOf(sh);
        var layer = subsetToLayer(sh.subset, n);
        var shapeOwners = [];
        bundle.members.forEach(function (member) { shapeOwners = shapeOwners.concat(nearOwners[member.id] || []); });
        shapeOwners = VI.sourceOwnersForShape(shapeOwners.length ? shapeOwners : unit.vias, layer, n);
        var ownerPadstacks = shapeOwners.map(function (owner) { return owner.padstack || ''; });
        var on = inspectSignal && enabled[ctype] !== false;
        var status = '未检查', expect = '', expectMil = null, expectUnit = '', constraint = '', reason = '';
        var expectedShape = ctype === '反焊盘尺寸' && sel.rule && layer ? KS.ruleShape(sel.rule, layer, ownerPadstacks) : '';
        var actualText = (sh.shapeKind || '无法识别') + ' · 圆弧半径 ' + (sh.arcRadii || [sh.radius]).join(' / ') + ' mil';
        if (!inspectSignal || !on) status = '未检查';
        else if (!sel.rule) status = '未选规则';
        else if (!layer) status = '层未识别';
        else {
          var rv = ruleValue(sel.rule, ctype, layer, ownerPadstacks);
          constraint = rv.constraint || '';
          if (rv.missing) { status = '无约束'; expect = rv.missing; }
          else {
            var rvScale = VI.coordinateScaleToMil(rv.unit), shapeEval = KS.evaluate(sh, rv.value * rvScale, expectedShape || sh.shapeKind, valTol);
            expect = rv.text; expectMil = rv.value * rvScale; expectUnit = rv.unit; status = shapeEval.status; reason = shapeEval.reason; actualText = rvScale === 1 ? shapeEval.actualText : ((sh.shapeKind || '无法识别') + ' · 圆弧半径 ' + shapeEval.actualRadii.map(function (r) { return +(r / rvScale).toFixed(6); }).join(' / ') + ' ' + rv.unit);
          }
        }
        if (mergedIds.length > 1) actualText += '（同层同心合并 ' + mergedIds.length + ' 个 ' + (ctype === '非功能焊盘尺寸' ? 'Set=Shape' : 'Route Keepout') + '，取最大半径）';
        return {
          shapeId: sh.id, mergedShapeIds: mergedIds, ownerViaIds: shapeOwners.map(function (owner) { return owner.id; }), subset: sh.subset, layer: layer, checkType: ctype,
          actual: sh.radius, actualText: actualText, shapeKind: sh.shapeKind, expectedShape: expectedShape,
          expect: expect, expectMil: expectMil, expectUnit: expectUnit, status: status, constraint: constraint, reason: reason, enabled: on
        };
      });
      if (namingIssues.length) rows = namingIssues.map(function (issue) {
        var part = issue.via, partPad = String(part.padstack || '').trim();
        return {
          shapeId: 'via-' + part.id, namingViaId: part.id, subset: '—', layer: '—', checkType: 'Padstack信号命名',
          actual: partPad || '无 Padstack', expect: '包含 SIG 且不包含 GND', status: '不符合',
          constraint: '非 GND 网络命名规则', reason: '网络 ' + (part.net || '') + ' 不是 GND，Padstack Name ' + issue.reason,
          enabled: true, isPadstackCheck: true
        };
      }).concat(rows);
      if (sel.rule && sel.rule.constraints) {
        var present = {};
        rows.forEach(function (r) {
          if (r.layer && r.checkType) present[r.layer + ':' + r.checkType] = 1;
        });
        sel.rule.constraints.forEach(function (c) {
          var ctype = constraintCheckType(c);
          if (ctype === '非功能焊盘尺寸') return;
          if (ctype === '焊盘尺寸' && sel.mode === 'connections-trace-layers') ctype = '非功能焊盘尺寸';
          if ((ctype !== '反焊盘尺寸' && ctype !== '非功能焊盘尺寸') || enabled[ctype] === false) return;
          var vals = c.values || {};
          Object.keys(vals).forEach(function (k) {
            var lm = k.match(/^L(\d+)$/i);
            if (!lm) return;
            var ln = +lm[1];
            if (ln < 1 || ln > n) return;
            var v = vals[k];
            if (v == null || v === '' || v === '无') return;
            var num = parseFloat(v);
            if (isNaN(num)) return;
            if (!present[ln + ':' + ctype]) {
              present[ln + ':' + ctype] = 1;
              rows.push({
                shapeId: 'none', subset: '—', layer: ln, checkType: ctype,
                actual: ctype === '反焊盘尺寸' ? '无铜皮' : '无非功能焊盘', expect: String(v), expectMil: num * VI.coordinateScaleToMil(c.unit), expectUnit: c.unit || 'mil', expectedShape: ctype === '反焊盘尺寸' ? KS.ruleShape(sel.rule, ln) : '', status: '不符合',
                constraint: c.name || '', reason: ctype === '反焊盘尺寸' ? '规则要求检查该层，但没有匹配到同心 Route Keepout' : '规则配置了焊盘尺寸，但没有匹配到同层同心的 Set=Shape 非功能焊盘',
                missing: true, enabled: true
              });
            }
          });
        });
      }
      // 匹配规则后显示 L1-Ln；同心 Shape 全部读取，来源优先取覆盖层、否则取最近孔段。
      if (inspectSignal && unit.startLayer && unit.endLayer) {
        var spanTypes = {}, spanPresent = {};
        rows.forEach(function (r) {
          if (r.isPadstackCheck || !r.checkType || typeof r.layer !== 'number' || r.layer <= 0) return;
          spanPresent[r.layer + ':' + r.checkType] = 1;
          if (enabled[r.checkType] !== false) spanTypes[r.checkType] = 1;
        });
        if (sel.rule && sel.rule.constraints) {
          sel.rule.constraints.forEach(function (c) {
            var ctype = constraintCheckType(c);
            if (ctype === '非功能焊盘尺寸') return;
            if (ctype === '焊盘尺寸' && sel.mode === 'connections-trace-layers') ctype = '非功能焊盘尺寸';
            if ((ctype === '反焊盘尺寸' || ctype === '非功能焊盘尺寸') && enabled[ctype] !== false) spanTypes[ctype] = 1;
          });
        }
        for (var spanLayer = sel.rule ? 1 : unit.startLayer; spanLayer <= (sel.rule ? n : unit.endLayer); spanLayer++) {
          Object.keys(spanTypes).forEach(function (ctype) {
            var spanKey = spanLayer + ':' + ctype;
            if (spanPresent[spanKey]) return;
            var rv = sel.rule ? ruleValue(sel.rule, ctype, spanLayer) : { missing: '未推算到约束' };
            var checked = !rv.missing;
            rows.push({
              shapeId: 'span-' + spanLayer + '-' + ctype,
              subset: '—',
              layer: spanLayer,
              checkType: ctype,
              actual: ctype === '反焊盘尺寸' ? '无铜皮' : '无非功能焊盘',
              expect: checked ? rv.text : rv.missing,
              expectedShape: ctype === '反焊盘尺寸' && sel.rule ? KS.ruleShape(sel.rule, spanLayer) : '', status: checked ? '不符合' : '未检查',
              constraint: rv.constraint || '',
              reason: checked ? (ctype === '反焊盘尺寸' ? '完整孔经过该层，但没有匹配到铜皮数据' : '规则配置了焊盘尺寸，但该层没有匹配到 Set=Shape 非功能焊盘') : rv.missing,
              missing: true,
              spanPlaceholder: true,
              enabled: true
            });
            spanPresent[spanKey] = 1;
          });
        }
      }
      if (inspectSignal && sel.mode !== 'connections-trace-layers') {
      var padOn = enabled['Padstack层名'] !== false;
      var connLayerNums = [];
      var connLayerSeen = {};
      (via.traceLayers || []).forEach(function (name) {
        var ln = subsetToLayer(name, n);
        if (ln > 0 && !connLayerSeen[ln]) { connLayerSeen[ln] = 1; connLayerNums.push(ln); }
      });
      connLayerNums.sort(function (a, b) { return a - b; });

      var padLayers = layersOfPadstack(via.padstack, n);
      var missingLayers = connLayerNums.filter(function (l) {
        if (unit.startLayer && unit.endLayer && l >= unit.startLayer && l <= unit.endLayer) return false;
        if (padLayers.indexOf(l) >= 0) return false;
        if (new RegExp('\\bL0*' + l + '\\b', 'i').test(via.padstack || '')) return false;
        var subsets = (via.traceLayers || []).filter(function (sub) { return subsetToLayer(sub, n) === l; });
        if (subsets.some(function (sub) { return (via.padstack || '').indexOf(sub) >= 0; })) return false;
        return true;
      });

      var padStatus = '未检查', padActual = '', padExpect = '', padReason = '';
      if (!padOn) {
        padStatus = '未检查';
        padActual = padLayers.length ? padLayers.map(function (l) { return 'L' + l; }).join('、') : (via.padstack || '无层号');
        padExpect = connLayerNums.length ? connLayerNums.map(function (l) { return 'L' + l; }).join('、') : '无连接层';
        padReason = '未启用检查';
      } else if (!connLayerNums.length) {
        padStatus = '符合';
        padActual = padLayers.length ? padLayers.map(function (l) { return 'L' + l; }).join('、') : (via.padstack || '—');
        padExpect = '无连接层';
        padReason = '无连接记录';
      } else if (missingLayers.length === 0) {
        padStatus = '符合';
        padActual = padLayers.map(function (l) { return 'L' + l; }).join('、');
        padExpect = connLayerNums.map(function (l) { return 'L' + l; }).join('、');
        padReason = '吻合';
      } else {
        padStatus = '不符合';
        padActual = padLayers.length ? padLayers.map(function (l) { return 'L' + l; }).join('、') : '无层号';
        padExpect = connLayerNums.map(function (l) { return 'L' + l; }).join('、');
        padReason = '缺少连接层 ' + missingLayers.map(function (l) { return 'L' + l; }).join('、');
      }

      rows.unshift({
        shapeId: 'via',
        subset: (via.traceLayers && via.traceLayers.length) ? via.traceLayers.join(' ') : (via.connections || '—'),
        layer: connLayerNums.length ? (connLayerNums.length === 1 ? connLayerNums[0] : connLayerNums.map(function (l) { return 'L' + l; }).join('、')) : '—',
        checkType: 'Padstack层名',
        actual: padActual,
        expect: padExpect,
        status: padStatus,
        constraint: 'Connections连接层',
        reason: padReason,
        missingLayers: missingLayers,
        padLayers: padLayers,
        connLayers: connLayerNums,
        enabled: padOn,
        isPadstackCheck: true
      });
      }

      rows.forEach(function (row) {
        var owners = row.ownerViaIds ? unit.vias.filter(function (part) { return row.ownerViaIds.map(String).indexOf(String(part.id)) >= 0; }) : (nearOwners[row.shapeId] || unit.vias);
        if (row.namingViaId != null) owners = unit.vias.filter(function (part) { return String(part.id) === String(row.namingViaId); });
        else if (!row.isPadstackCheck) owners = nearOwners[row.shapeId] ? VI.sourceOwnersForShape(owners, row.layer, n) : VI.sourceOwnersForLayer(owners, row.layer, n);
        var sourceSegments = VI.sourceSegments(owners, n);
        row.sourceViaIds = sourceSegments.map(function (part) { return part.viaId; });
        row.sourceViaSpans = sourceSegments.map(function (part) { return 'Via ' + part.viaId + ' · ' + part.spanText; }).join(' / ') || '无孔段覆盖该层';
        row.sourcePadstack = sourceSegments.map(function (part) { return part.padstack; })
          .filter(function (name, idx, all) { return all.indexOf(name) === idx; }).join(' + ') || '无覆盖 Padstack';
      });

      rows.sort(function (a, b) {
        if (a.isPadstackCheck) return -1;
        if (b.isPadstackCheck) return 1;
        var la = typeof a.layer === 'number' ? a.layer : 999;
        var lb = typeof b.layer === 'number' ? b.layer : 999;
        return la - lb || (a.checkType || '').localeCompare(b.checkType || '') || (String(a.shapeId)).localeCompare(String(b.shapeId));
      });

      var failRows = [];
      for (var fi = 0; fi < rows.length; fi++) if (rows[fi].status === '不符合') failRows.push(rows[fi]);
      return {
        via: via, vias: unit.vias, sourceSegments: VI.sourceSegments(unit.vias, n), signal: effectiveSignal, keys: keys,
        rule: sel.rule, candidates: sel.candidates, note: note, namingError: namingReason,
        matchMode: sel.mode || '', matchTraceLayers: sel.traceLayers || [], excludedByConstraint: !!sel.excluded,
        startLayer: unit.startLayer, endLayer: unit.endLayer,
        pitchMm: unit.pitchMm, pitchMode: unit.pitchMode, pitchViaIds: unit.pitchViaIds,
        matePitchViaIds: unit.matePitchViaIds, mateNet: unit.mateNet,
        traceLayers: traceList, rows: rows, failRows: failRows, failCount: failRows.length
      };
    });

    function nearestVia(sh) {
      var best = null;
      vias.forEach(function (via) {
        var d = KS.distanceTo(sh, via.origin);
        if (!best || d < best.dist) best = { viaId: via.id, dist: d, padstack: via.padstack || '' };
      });
      return best;
    }

    var unmatchedCircles = circles.filter(function (sh) { return !used[sh.id]; });
    unmatchedCircles.slice(0, 60).forEach(function (sh) { sh.nearest = nearestVia(sh); });
    var nearestViaOf = function (sh) {
      if (sh.nearest === undefined || sh.nearest === null) sh.nearest = nearestVia(sh);
      return sh.nearest;
    };

    var hi = 0;
    items.forEach(function (it) {
      hi = Math.max(hi, subsetToLayer(it.subset, n));
      (it.traceLayers || []).forEach(function (name) { hi = Math.max(hi, subsetToLayer(name, n)); });
    });

    return {
      groups: groups,
      signalGroupCount: groups.filter(function (g) { return g.signal; }).length,
      unmatchedCircles: unmatchedCircles,
      nearestViaOf: nearestViaOf,
      polygons: polygons,
      viaCount: vias.length,
      circleCount: circles.length,
      routeKeepoutCount: circles.filter(function (sh) { return KS.isEligible(sh); }).length,
      nonFunctionalPadCount: circles.filter(function (sh) { return KS.isNonFunctionalPad(sh); }).length,
      productMode: productMode,
      maxLayer: hi
    };
  }

  var api = {
    parseBoardItems: parseBoardItems,
    fanCandsOfName: fanCandsOfName,
    layersOfPadstack: layersOfPadstack,
    nearestViaOf: function (res, sh) { return res && res.nearestViaOf ? res.nearestViaOf(sh) : null; },
    subsetToLayer: subsetToLayer,
    padKeys: padKeys,
    selectRule: selectRule,
    checkTypeOf: checkTypeOf,
    runCopperCheck: runCopperCheck
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.CopperCheck = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
