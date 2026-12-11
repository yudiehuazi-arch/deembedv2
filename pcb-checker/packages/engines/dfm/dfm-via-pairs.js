/* ============================================================================
 * dfm-via-pairs.js —— DFM 孔到孔候选索引与孔盘 / 孔中心双规则判定
 * ========================================================================== */
(function (root, factory) {
  var PG = (typeof module === 'object' && module.exports) ? require('../../geometry') : root.PadGeom;
  var api = factory(PG);
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.DfmCheck = Object.assign(root.DfmCheck || {}, api);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (PG) {
  'use strict';

  function viaPairVias(pair) {
    if (!pair) return [null, null];
    return [pair.viaA || pair.gndVia || pair.v1 || null, pair.viaB || pair.sigVia || pair.v2 || null];
  }

  function spanOverlap(a, b) {
    if (!a.hasDefinedSpan || !b.hasDefinedSpan) return true;
    if (!(a.minLayerNum > 0 && a.maxLayerNum > 0 && b.minLayerNum > 0 && b.maxLayerNum > 0)) return true;
    return Math.min(a.maxLayerNum, b.maxLayerNum) >= Math.max(a.minLayerNum, b.minLayerNum);
  }

  function sameConnectionLayers(a, b) {
    // `Padstack Defined only on Top/Bot` describes a single-layer copper pad,
    // not a drilled via. Surface pads never participate in via center-distance rules.
    if (a.viaSpanType === 'surface' || b.viaSpanType === 'surface') return false;
    // Explicitly zero/negative finished drill cannot identify a drilled via, even with a multi-layer span.
    if ([a, b].some(v => v.finishDrill != null && Number.isFinite(Number(v.finishDrill)) && Number(v.finishDrill) <= 0)) return false;
    if (!a.hasDefinedSpan || !b.hasDefinedSpan) return false;
    var aMin = Number(a.minLayerNum), aMax = Number(a.maxLayerNum);
    var bMin = Number(b.minLayerNum), bMax = Number(b.maxLayerNum);
    if (aMin > 0 && aMax > 0 && bMin > 0 && bMax > 0) return aMin === bMin && aMax === bMax;
    var endpoints = function (via) {
      return [String(via.startLayer || '').trim().toUpperCase(), String(via.endLayer || '').trim().toUpperCase()].sort().join('~');
    };
    return endpoints(a) !== '~' && endpoints(a) === endpoints(b);
  }

  function overlapRange(a, b) {
    if (a.hasDefinedSpan && b.hasDefinedSpan && a.minLayerNum > 0 && b.minLayerNum > 0) {
      return [Math.max(a.minLayerNum, b.minLayerNum), Math.min(a.maxLayerNum, b.maxLayerNum)];
    }
    return [-Infinity, Infinity];
  }

  function strictPadRule(layerRules, lo, hi) {
    var chosen = null;
    layerRules.forEach(function (rule) {
      if (rule.padPair == null) return;
      var hit = rule.ranges.some(function (range) { return range[0] <= hi && range[1] >= lo; });
      if (hit && (!chosen || rule.padPair > chosen.padPair)) chosen = rule;
    });
    return chosen;
  }

  function stats(enabled, threshold) {
    return { enabled: enabled, total: 0, fail: 0, pass: 0, minDist: Infinity, threshold: threshold };
  }

  function finishStats(value) {
    value.pass = value.total - value.fail;
    if (value.minDist === Infinity) value.minDist = 0;
    return value;
  }

  function centerPair(v1, v2, metrics, threshold, sameNet) {
    var fail = metrics.centerDist < threshold - 1e-4;
    return {
      type: sameNet ? 'via_center_same_net' : 'via_center_diff_net',
      viaA: v1, viaB: v2, v1: v1, v2: v2, sameNet: sameNet,
      centerDist: metrics.centerDist, padAirgap: metrics.padAirgap,
      evalDist: metrics.centerDist, threshold: threshold, diff: metrics.centerDist - threshold,
      ruleName: sameNet ? '同网络孔中心距' : '不同网络孔中心距',
      ruleLayers: v1.spanShort || v1.definedRaw || '连接层相同',
      status: fail ? '不满足' : '满足',
      targetType: sameNet ? '同网络孔中心距' : '不同网络孔中心距'
    };
  }

  function padPair(v1, v2, metrics, threshold, rule, cfg) {
    var gndVia = v1.isGnd ? v1 : v2, sigVia = v1.isGnd ? v2 : v1;
    var fail = metrics.padAirgap < threshold - 1e-4;
    return {
      type: 'via_pad_to_via_pad', viaA: gndVia, viaB: sigVia,
      gndVia: gndVia, sigVia: sigVia, v1: v1, v2: v2, sameNet: v1.net === v2.net,
      centerDist: metrics.centerDist, padAirgap: metrics.padAirgap, evalDist: metrics.padAirgap,
      gndPadDiameter: gndVia.padDiameter || (gndVia.padRadius || cfg.defaultGndPadDiam / 2) * 2,
      sigPadDiameter: sigVia.padDiameter || (sigVia.padRadius || cfg.defaultSignalPadDiam / 2) * 2,
      spanGnd: gndVia.spanShort || gndVia.viaTypeLabel || '', spanSig: sigVia.spanShort || sigVia.viaTypeLabel || '',
      threshold: threshold, diff: metrics.padAirgap - threshold,
      ruleName: rule ? rule.name : '默认', ruleLayers: rule ? rule.raw : '全部层',
      status: fail ? '不满足' : '满足', targetType: 'GND孔盘到信号孔盘'
    };
  }

  function makeGrid(vias, cellSize) {
    var grid = new Map();
    vias.forEach(function (via, index) {
      var key = Math.floor(via.origin[0] / cellSize) + '_' + Math.floor(via.origin[1] / cellSize);
      var bucket = grid.get(key);
      if (!bucket) { bucket = []; grid.set(key, bucket); }
      bucket.push({ via: via, index: index });
    });
    return grid;
  }

  function runDfmViaPairChecks(vias, options) {
    var cfg = options || {};
    var layerRules = cfg.layerRules || [];
    var minPad = Number(cfg.minClearancePadPair) || 0;
    var sameThreshold = Number(cfg.minCenterDistanceSameNet) || 0;
    var diffThreshold = Number(cfg.minCenterDistanceDiffNet) || 0;
    var maxPad = layerRules.reduce(function (m, r) { return Math.max(m, r.padPair || 0); }, minPad);
    var padEnabled = maxPad > 0;
    var centerEnabled = sameThreshold > 0 || diffThreshold > 0;
    var padPairs = [], padDefects = [], centerPairs = [], centerDefects = [];
    var padStats = stats(padEnabled, minPad);
    var sameStats = stats(sameThreshold > 0, sameThreshold);
    var diffStats = stats(diffThreshold > 0, diffThreshold);
    if ((!padEnabled && !centerEnabled) || vias.length < 2) {
      return {
        padPairs: padPairs, padPairDefects: padDefects, padPairStats: finishStats(padStats),
        viaCenterPairs: centerPairs, viaCenterDefects: centerDefects,
        sameNetCenterStats: finishStats(sameStats), diffNetCenterStats: finishStats(diffStats)
      };
    }

    var maxPadRadius = Number(cfg.maxPadRadius) || 0;
    var cellSize = Math.max(20, maxPad + maxPadRadius, sameThreshold, diffThreshold);
    var grid = makeGrid(vias, cellSize);
    vias.forEach(function (v1, i1) {
      var cx = Math.floor(v1.origin[0] / cellSize), cy = Math.floor(v1.origin[1] / cellSize);
      for (var dx = -1; dx <= 1; dx++) {
        for (var dy = -1; dy <= 1; dy++) {
          var bucket = grid.get((cx + dx) + '_' + (cy + dy));
          if (!bucket) continue;
          bucket.forEach(function (entry) {
            if (entry.index <= i1) return;
            var v2 = entry.via;
            if (!spanOverlap(v1, v2)) return;
            var sameNet = v1.net === v2.net;
            var centerThreshold = sameNet ? sameThreshold : diffThreshold;
            var needsCenter = centerThreshold > 0 && sameConnectionLayers(v1, v2);
            var needsPad = padEnabled && !!v1.isGnd !== !!v2.isGnd && !(cfg.diffNetOnly && sameNet);
            if (!needsCenter && !needsPad) return;
            var metrics = cfg.calcMetrics(v1, v2);

            if (needsCenter) {
              var cPair = centerPair(v1, v2, metrics, centerThreshold, sameNet);
              var cStats = sameNet ? sameStats : diffStats;
              cStats.total++;
              cStats.minDist = Math.min(cStats.minDist, metrics.centerDist);
              centerPairs.push(cPair);
              if (cPair.status === '不满足') { cStats.fail++; centerDefects.push(cPair); }
            }
            if (needsPad) {
              var range = overlapRange(v1, v2);
              var rule = strictPadRule(layerRules, range[0], range[1]);
              var threshold = rule ? rule.padPair : minPad;
              if (!(threshold > 0)) return;
              var pPair = padPair(v1, v2, metrics, threshold, rule, cfg);
              padStats.total++;
              padStats.minDist = Math.min(padStats.minDist, metrics.padAirgap);
              if (rule) rule.padPairChecked++;
              padPairs.push(pPair);
              if (pPair.status === '不满足') {
                padStats.fail++;
                if (rule) rule.padPairFail++;
                padDefects.push(pPair);
              }
            }
          });
        }
      }
    });
    padPairs.sort(function (a, b) { return a.evalDist - b.evalDist; });
    padDefects.sort(function (a, b) { return a.evalDist - b.evalDist; });
    centerPairs.sort(function (a, b) { return a.evalDist - b.evalDist; });
    centerDefects.sort(function (a, b) { return a.evalDist - b.evalDist; });
    return {
      padPairs: padPairs, padPairDefects: padDefects, padPairStats: finishStats(padStats),
      viaCenterPairs: centerPairs, viaCenterDefects: centerDefects,
      sameNetCenterStats: finishStats(sameStats), diffNetCenterStats: finishStats(diffStats)
    };
  }

  return { runDfmViaPairChecks: runDfmViaPairChecks, viaPairVias: viaPairVias, sameConnectionLayers: sameConnectionLayers };
});
