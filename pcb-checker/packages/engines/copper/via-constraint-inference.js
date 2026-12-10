/* ============================================================================
 * via-constraint-inference.js —— SIG 盲埋孔段分组、差分孔距与约束名称推算
 * ========================================================================== */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.CopperViaInference = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var MM_PER_MIL = 0.0254;
  var SEGMENT_DISTANCES_MM = [0, 0.025, 0.075, 0.125, 0.175];
  var SEGMENT_DISTANCE_TOL_MM = 0.005;

  function coordinateUnitOf(text) {
    var s = String(text || '');
    if (/\(\s*sq\s*(?:um|μm|µm|micron|micrometer)s?\s*\)/i.test(s)) return 'um';
    if (/\(\s*sq\s*mm\s*\)/i.test(s)) return 'mm';
    return 'mil';
  }

  function coordinateScaleToMil(unit) {
    var normalized = String(unit || 'mil').trim().toLowerCase();
    if (/^(?:um|μm|µm|microns?|micrometers?)$/.test(normalized)) return 1 / 25.4;
    if (/^(?:mm|millimeters?)$/.test(normalized)) return 1 / MM_PER_MIL;
    return 1;
  }

  function uniq(list) {
    var seen = {};
    return (list || []).filter(function (x) {
      var k = String(x);
      if (seen[k]) return false;
      seen[k] = 1;
      return true;
    });
  }

  function isSignalPadstack(name) {
    return /SIG/i.test(String(name || ''));
  }

  function isGroundNet(net) {
    return String(net || '').trim().toUpperCase() === 'GND';
  }

  function padstackNamingIssues(vias) {
    var out = [];
    (vias || []).forEach(function (via) {
      var net = String(via.net || '').trim(), pad = String(via.padstack || '').trim();
      if (!net || isGroundNet(net)) return;
      var missingSig = !isSignalPadstack(pad), containsGnd = /GND/i.test(pad);
      if (missingSig || containsGnd) out.push({
        via: via, reason: [missingSig ? '未包含 SIG' : '', containsGnd ? '包含 GND' : ''].filter(Boolean).join('；')
      });
    });
    return out;
  }

  function layerNum(token, n) {
    var s = String(token || '').replace(/[<>]/g, '').trim();
    if (/^(top|表层|顶层)$/i.test(s)) return 1;
    if (/^(bot|bottom|底层)$/i.test(s)) return n || 0;
    var lm = s.match(/^L\s*0*(\d{1,2})$/i);
    if (lm) return +lm[1];
    var sm = s.match(/^0*(\d{1,2})[A-Za-z]/);
    return sm ? +sm[1] : 0;
  }

  function layerTokens(text, n) {
    var s = String(text || ''), out = [], re = /(^|[^A-Za-z0-9])(TOP|BOT(?:TOM)?|L\s*0*\d{1,2})(?![A-Za-z0-9])/gi, m;
    while ((m = re.exec(s))) {
      var num = layerNum(m[2], n);
      if (num > 0) out.push(num);
    }
    return uniq(out);
  }

  function spanOfVia(via, n) {
    var nums = layerTokens(via && via.padstack, n);
    if (nums.length < 2 && via) {
      var a = layerNum(via.padstackStart, n), b = layerNum(via.padstackEnd, n);
      if (a) nums.push(a);
      if (b) nums.push(b);
      nums = uniq(nums);
    }
    nums.sort(function (a, b) { return a - b; });
    return {
      start: nums.length ? nums[0] : 0,
      end: nums.length ? nums[nums.length - 1] : 0,
      layers: nums
    };
  }

  function viaCoversLayer(via, layer, n) {
    var span = spanOfVia(via, n);
    return !!(span.start && span.end && layer >= span.start && layer <= span.end);
  }

  function sourceOwnersForLayer(owners, layer, n) {
    var seen = {}, list = (owners || []).filter(function (via) {
      var key = String(via && via.id);
      if (!via || seen[key]) return false;
      seen[key] = 1;
      return true;
    });
    if (!(typeof layer === 'number' && layer > 0)) return list;
    return list.filter(function (via) { return viaCoversLayer(via, layer, n); });
  }

  function sourceOwnersForShape(owners, layer, n) {
    var list = sourceOwnersForLayer(owners, 0, n);
    var covering = sourceOwnersForLayer(list, layer, n);
    if (covering.length || !(typeof layer === 'number' && layer > 0)) return covering.length ? covering : list;
    var ranked = list.map(function (via) {
      var span = spanOfVia(via, n);
      var distance = span.start && span.end ? (layer < span.start ? span.start - layer : layer - span.end) : Infinity;
      return { via: via, distance: distance };
    });
    var nearest = Math.min.apply(null, ranked.map(function (item) { return item.distance; }));
    return isFinite(nearest) ? ranked.filter(function (item) { return item.distance === nearest; }).map(function (item) { return item.via; }) : list;
  }

  function sourceSegments(vias, n) {
    return sourceOwnersForLayer(vias, 0, n).map(function (via) {
      var span = spanOfVia(via, n);
      return {
        viaId: via.id, padstack: via.padstack || '无 Padstack', startLayer: span.start, endLayer: span.end,
        spanText: span.start && span.end ? ('L' + span.start + '-L' + span.end) : '层跨未识别'
      };
    });
  }

  function familyOf(padstacks) {
    var blob = (padstacks || []).join(' ');
    if (/BGA/i.test(blob)) return 'BGA';
    if (/SMA/i.test(blob)) return 'SMA';
    return '其他';
  }

  function rawDistance(a, b) {
    var dx = a[0] - b[0], dy = a[1] - b[1];
    return Math.sqrt(dx * dx + dy * dy);
  }

  function distanceMm(a, b, unit) {
    var value = rawDistance(a, b);
    if (unit === 'um') return value / 1000;
    if (unit === 'mm') return value;
    return value * MM_PER_MIL;
  }

  function unitOf(viaOrUnit) {
    return String(viaOrUnit && (viaOrUnit.coordUnit || (viaOrUnit.via && viaOrUnit.via.coordUnit)) || 'mil').toLowerCase();
  }

  function meanCenter(vias, fallback) {
    if (!vias || !vias.length) return fallback;
    var sum = vias.reduce(function (acc, via) {
      acc[0] += via.origin[0]; acc[1] += via.origin[1]; return acc;
    }, [0, 0]);
    return [sum[0] / vias.length, sum[1] / vias.length];
  }

  function pitchMetric(a, b) {
    var aLaser = a.vias.filter(function (via) { return /(?:HDI|SLP)/i.test(via.padstack || ''); });
    var bLaser = b.vias.filter(function (via) { return /(?:HDI|SLP)/i.test(via.padstack || ''); });
    var useLaser = aLaser.length > 0 && bLaser.length > 0;
    var aVias = useLaser ? aLaser : a.vias, bVias = useLaser ? bLaser : b.vias;
    var aCenter = meanCenter(aVias, a.center), bCenter = meanCenter(bVias, b.center);
    return {
      distanceMm: distanceMm(aCenter, bCenter, unitOf(a)),
      mode: useLaser ? 'HDI' : 'group',
      ownIds: aVias.map(function (via) { return via.id; }),
      mateIds: bVias.map(function (via) { return via.id; })
    };
  }

  function isSegmentDistance(a, b, unit) {
    var mm = distanceMm(a, b, String(unit || 'mil').toLowerCase());
    return SEGMENT_DISTANCES_MM.some(function (target) {
      return Math.abs(mm - target) <= SEGMENT_DISTANCE_TOL_MM + 1e-9;
    });
  }

  function buildUnit(members, n, signal, order) {
    var xs = 0, ys = 0, layers = [], traces = [], conns = [], traceConnected = false;
    var ids = members.map(function (v) { return v.id; });
    var pads = uniq(members.map(function (v) { return v.padstack || ''; }).filter(Boolean));
    members.forEach(function (v) {
      xs += v.origin[0]; ys += v.origin[1];
      var sp = spanOfVia(v, n);
      layers = layers.concat(sp.layers);
      traces = traces.concat(v.traceLayers || []);
      if (v.traceConnected || /(?:^|\s)Trace\s*:/i.test(v.connections || '')) traceConnected = true;
      if (v.connections) conns.push(v.connections);
    });
    layers = uniq(layers).sort(function (a, b) { return a - b; });
    traces = uniq(traces);
    var center = [xs / members.length, ys / members.length];
    var display = Object.assign({}, members[0], {
      id: ids.join('/'),
      origin: center,
      padstack: pads.join(' + '),
      traceLayers: traces,
      connections: uniq(conns).join(' | ')
    });
    return {
      order: order,
      signal: signal,
      coordUnit: unitOf(members[0]),
      via: display,
      vias: members,
      memberIds: ids,
      padstacks: pads,
      center: center,
      kind: familyOf(pads),
      startLayer: layers.length ? layers[0] : 0,
      endLayer: layers.length ? layers[layers.length - 1] : 0,
      segmentLayers: layers,
      traceLayers: traces,
      traceConnected: traceConnected,
      mateNet: '',
      mateGroupId: '',
      pitchMm: null,
      pitchMode: '',
      pitchViaIds: [],
      matePitchViaIds: []
    };
  }

  function connectedUnits(list, n, firstOrder) {
    var parent = list.map(function (_, i) { return i; });
    function find(i) { while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i]; } return i; }
    function join(a, b) { var ra = find(a), rb = find(b); if (ra !== rb) parent[rb] = ra; }
    for (var i = 0; i < list.length; i++) {
      for (var j = i + 1; j < list.length; j++) {
        if (isSegmentDistance(list[i].origin, list[j].origin, unitOf(list[i]))) join(i, j);
      }
    }
    var comps = {};
    list.forEach(function (v, idx) {
      var r = find(idx);
      (comps[r] || (comps[r] = [])).push(v);
    });
    var out = [];
    Object.keys(comps).forEach(function (k) {
      var members = comps[k];
      if (members.some(function (v) { return isSignalPadstack(v.padstack); })) {
        var order = Math.min.apply(null, members.map(function (v) { return firstOrder[v.id]; }));
        out.push(buildUnit(members, n, true, order));
      } else members.forEach(function (v) { out.push(buildUnit([v], n, false, firstOrder[v.id])); });
    });
    return out;
  }

  function groupVias(vias, n) {
    var byNet = {}, out = [], order = {};
    (vias || []).forEach(function (v, i) {
      order[v.id] = i;
      var key = String(v.net || '');
      (byNet[key] || (byNet[key] = [])).push(v);
    });
    Object.keys(byNet).forEach(function (net) {
      var members = byNet[net];
      var signal = isGroundNet(net) ? [] : members.filter(function (v) { return isSignalPadstack(v.padstack); });
      var absorbable = members.filter(function (v) { return !isSignalPadstack(v.padstack) && /GND/i.test(v.padstack || ''); });
      var other = members.filter(function (v) { return signal.indexOf(v) < 0 && absorbable.indexOf(v) < 0; });
      if (mateName(net)) {
        out = out.concat(connectedUnits(signal.concat(absorbable), n, order));
        other.forEach(function (v) { out.push(buildUnit([v], n, false, order[v.id])); });
      } else {
        if (signal.length) out = out.concat(connectedUnits(signal, n, order));
        absorbable.concat(other).forEach(function (v) { out.push(buildUnit([v], n, false, order[v.id])); });
      }
    });
    return out.sort(function (a, b) { return a.order - b.order; });
  }

  function mateName(net) {
    var s = String(net || ''), pairs = [
      [/_P$/i, '_N'], [/_N$/i, '_P'], [/_\+$/i, '_-'], [/_-$/i, '_+'],
      [/\.P$/i, '.N'], [/\.N$/i, '.P'], [/\+$/i, '-'], [/-$/i, '+'], [/P$/i, 'N'], [/N$/i, 'P']
    ];
    for (var i = 0; i < pairs.length; i++) if (pairs[i][0].test(s)) return s.replace(pairs[i][0], pairs[i][1]);
    return '';
  }

  function attachDifferentialPitch(units) {
    var byNet = {};
    (units || []).forEach(function (u) {
      if (!u.signal) return;
      var key = String(u.via.net || '').toLowerCase();
      (byNet[key] || (byNet[key] = [])).push(u);
    });
    (units || []).forEach(function (u) {
      if (!u.signal) return;
      var mate = mateName(u.via.net);
      if (!mate) return;
      var cands = byNet[mate.toLowerCase()] || [];
      var sameSpan = cands.filter(function (x) { return x.startLayer === u.startLayer && x.endLayer === u.endLayer; });
      if (sameSpan.length) cands = sameSpan;
      var best = null, bestMetric = null, bestD = Infinity;
      cands.forEach(function (x) {
        var metric = pitchMetric(u, x);
        if (metric.distanceMm < bestD) { best = x; bestMetric = metric; bestD = metric.distanceMm; }
      });
      if (!best) return;
      u.mateNet = best.via.net || mate;
      u.mateGroupId = best.via.id;
      u.pitchMm = bestD;
      u.pitchMode = bestMetric.mode;
      u.pitchViaIds = bestMetric.ownIds;
      u.matePitchViaIds = bestMetric.mateIds;
    });
    return units;
  }

  function ruleMeta(set, n) {
    var title = String(set && set.title || '');
    var layers = layerTokens(title, n).sort(function (a, b) { return a - b; });
    var pm = title.match(/([0-9]+(?:\.[0-9]+)?)\s*mm/i);
    return {
      kind: (set && set.kind) || familyOf([title]),
      startLayer: layers.length ? layers[0] : 0,
      endLayer: layers.length ? layers[layers.length - 1] : 0,
      pitchMm: pm ? parseFloat(pm[1]) : null
    };
  }

  function traceLayerSelection(sets, unit, n) {
    var special = (sets || []).filter(function (set) { return set && set.matchMode === 'connections-trace-layers'; });
    if (!special.length || !unit || !String(unit.via && unit.via.net || '').trim() || isGroundNet(unit.via && unit.via.net)) return null;
    if (!unit.traceConnected) return special.length === (sets || []).length ? {
      rule: null, candidates: special.map(function (set) { return set.title; }).slice(0, 6),
      mode: 'connections-trace-layers', traceLayers: [], targetTitle: '', excluded: true
    } : null;
    var seen = {}, layers = [];
    (unit.traceLayers || []).forEach(function (name) {
      var layer = layerNum(name, n);
      if (layer > 0 && !seen[layer]) { seen[layer] = 1; layers.push(layer); }
    });
    layers.sort(function (a, b) { return a - b; });
    var target = layers.length === 2 ? ('L' + layers[0] + '-L' + layers[1]) : '';
    var rule = null;
    if (target) rule = special.find(function (set) {
      return String(set.title || '').replace(/\s+/g, '').toUpperCase() === target.toUpperCase();
    }) || null;
    return {
      rule: rule,
      candidates: special.map(function (set) { return set.title; }).slice(0, 6),
      mode: 'connections-trace-layers', traceLayers: layers, targetTitle: target, excluded: !rule
    };
  }

  function selectConstraint(sets, unit, n) {
    if (!unit) return { rule: null, candidates: [] };
    var traceSelected = traceLayerSelection(sets, unit, n);
    if (traceSelected) return traceSelected;
    if (!unit.signal) return { rule: null, candidates: [] };
    if (!unit.kind || !unit.startLayer || !unit.endLayer) return { rule: null, candidates: [] };
    var sameKind = [], exact = [];
    (sets || []).filter(function (set) { return !set.matchMode; }).forEach(function (set) {
      var meta = ruleMeta(set, n);
      if (meta.kind !== unit.kind) return;
      var item = { set: set, meta: meta };
      sameKind.push(item);
      if (meta.startLayer === unit.startLayer && meta.endLayer === unit.endLayer) exact.push(item);
    });
    var matched = exact;
    var picked = null;
    if (unit.pitchMm != null) {
      var pitched = matched.filter(function (x) { return x.meta.pitchMm != null; });
      var pool = pitched.length ? pitched : matched.filter(function (x) { return x.meta.pitchMm == null; });
      pool.forEach(function (x) {
        var delta = x.meta.pitchMm == null ? 0 : Math.abs(x.meta.pitchMm - unit.pitchMm);
        if (!picked || delta < picked.delta) picked = { set: x.set, delta: delta };
      });
    } else {
      var noPitch = matched.filter(function (x) { return x.meta.pitchMm == null; });
      if (noPitch.length) picked = { set: noPitch[0].set, delta: 0 };
    }
    var candPool = matched.length ? matched : sameKind;
    return {
      rule: picked ? picked.set : null,
      pitchDeltaMm: picked ? picked.delta : null,
      inferredFromAntiPad: false,
      observedAntiLayers: [],
      candidates: candPool.slice(0, 5).map(function (x) { return x.set.title; })
    };
  }

  return {
    MM_PER_MIL: MM_PER_MIL,
    SEGMENT_DISTANCES_MM: SEGMENT_DISTANCES_MM,
    SEGMENT_DISTANCE_TOL_MM: SEGMENT_DISTANCE_TOL_MM,
    coordinateUnitOf: coordinateUnitOf,
    coordinateScaleToMil: coordinateScaleToMil,
    isSignalPadstack: isSignalPadstack,
    padstackNamingIssues: padstackNamingIssues,
    layerTokens: layerTokens,
    spanOfVia: spanOfVia,
    viaCoversLayer: viaCoversLayer,
    sourceOwnersForLayer: sourceOwnersForLayer,
    sourceOwnersForShape: sourceOwnersForShape,
    sourceSegments: sourceSegments,
    isSegmentDistance: isSegmentDistance,
    groupVias: groupVias,
    mateName: mateName,
    attachDifferentialPitch: attachDifferentialPitch,
    ruleMeta: ruleMeta,
    selectConstraint: selectConstraint
  };
});
