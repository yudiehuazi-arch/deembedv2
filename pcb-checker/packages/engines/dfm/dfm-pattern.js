/* ============================================================================
 * dfm-pattern.js —— DFM 全板间距问题按信号孔/走线维度归纳纯函数与 CSV 构建
 * ========================================================================== */
(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  root.DfmCheck = Object.assign(root.DfmCheck || {}, api);
  if (typeof window !== "undefined") {
    window.buildDfmPatternAnalysis = api.buildDfmPatternAnalysis;
    window.buildPatternCsv = api.buildPatternCsv;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";
function escHtml(v) {
  return String(v == null ? '' : v)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
function patDeficitOf(p) {
  const d = Number(p.threshold) - Number(p.evalDist);
  return isFinite(d) && d > 0 ? d : 0;
}

function buildDfmPatternAnalysis(result, opts) {
  const o = Object.assign({ object: 'via', viaKind: 'all', dimension: 'layer', sortBy: 'failCount', topN: 10, displayScale: 1, unitLabel: 'mil' }, opts || {});
  const displayScale = Number(o.displayScale) > 0 ? Number(o.displayScale) : 1;
  const unitLabel = o.unitLabel || 'mil';
  const unitDigits = unitLabel === 'mm' ? 4 : (unitLabel === 'µm' ? 2 : 2);
  const displayNumber = (value, digits) => (Number(value) * displayScale).toFixed(digits == null ? unitDigits : digits);
  const displayCompact = value => String(+displayNumber(value));
  const displayText = (value, digits) => displayNumber(value, digits) + ' ' + unitLabel;
  const displayCompactText = value => displayCompact(value) + ' ' + unitLabel;
  const empty = {
    object: o.object, dimension: o.dimension, hasData: false,
    objects: [], dimensionRows: [], deficitBuckets: [],
    kpis: { objectCount: 0, defectCount: 0, pairCount: 0, minDist: null, maxDeficit: 0, concentration: 0 },
    summary: { headline: '尚无缺陷数据：请先在①规则与数据导入页载入数据并运行检查。', bullets: [] }
  };
  if (!result || !Array.isArray(result.defectPairs) || result.defectPairs.length === 0) return empty;

  // 1. 选对象范围
  let pairs = result.defectPairs.filter(p => p && p.via && p.trace);
  if (o.object === 'via') {
    if (o.viaKind === 'signal') pairs = pairs.filter(p => !p.via.isGnd);
    else if (o.viaKind === 'gnd') pairs = pairs.filter(p => p.via.isGnd);
  }
  if (pairs.length === 0) {
    const e2 = Object.assign({}, empty, { kpis: Object.assign({}, empty.kpis) });
    e2.summary = {
      headline: o.object === 'via' && o.viaKind === 'signal'
        ? '当前筛选下没有信号孔相关的间距缺陷。'
        : (o.object === 'via' && o.viaKind === 'gnd' ? '当前筛选下没有 GND 孔相关的间距缺陷。' : '没有可用于归纳的缺陷对偶。'),
      bullets: []
    };
    return e2;
  }

  // 2. 按对象聚合
  const objMap = new Map();
  pairs.forEach(p => {
    const isVia = o.object === 'via';
    const key = isVia ? ('V' + (p.via.id != null ? p.via.id : p.via.padstack)) : ('T' + (p.trace.id != null ? p.trace.id : p.trace.subset + '_' + p.trace.net));
    let it = objMap.get(key);
    if (!it) {
      it = {
        key,
        id: isVia ? p.via.id : p.trace.id,
        net: isVia ? (p.via.net || '') : (p.trace.net || ''),
        isGnd: isVia ? !!p.via.isGnd : false,
        padstack: isVia ? (p.via.padstack || '') : '',
        spanType: isVia ? (p.via.viaTypeLabel || '通孔') : '',
        layer: isVia ? '' : (p.trace.subset || ''),
        width: isVia ? null : (Number.isFinite(Number(p.trace.width)) ? Number(p.trace.width) : null),
        origin: isVia && p.via.origin ? p.via.origin : null,
        failCount: 0,
        minDist: Infinity,
        maxDeficit: 0,
        layers: new Map(),
        nets: new Map(),
        peers: new Map(),
        pairs: []
      };
      objMap.set(key, it);
    }
    it.failCount++;
    const dist = Number(p.evalDist); if (isFinite(dist) && dist < it.minDist) it.minDist = dist;
    const def = patDeficitOf(p); if (def > it.maxDeficit) it.maxDeficit = def;
    const layerKey = (isVia ? (p.trace.subset || '未知层') : (p.via.viaTypeLabel || '通孔'));
    it.layers.set(layerKey, (it.layers.get(layerKey) || 0) + 1);
    it.nets.set(p.trace.net || '未知网络', (it.nets.get(p.trace.net || '未知网络') || 0) + 1);
    // peers = 与本对象发生间距问题的「对端」：按信号孔时是走线，按走线时是过孔
    const peer = isVia ? ('Trace #' + p.trace.id) : ('Via #' + p.via.id);
    it.peers.set(peer, (it.peers.get(peer) || 0) + 1);
    it.pairs.push(p);
  });

  let objects = [...objMap.values()].map(it => Object.assign(it, {
    minDist: isFinite(it.minDist) ? it.minDist : null,
    topLayer: [...it.layers.entries()].sort((a, b) => b[1] - a[1])[0] || null,
    peersCount: it.peers.size,
    peerList: [...it.peers.keys()]
  }));

  // 3. 排序 + Top N
  const sorters = {
    failCount: (a, b) => b.failCount - a.failCount || (b.maxDeficit - a.maxDeficit),
    maxDeficit: (a, b) => b.maxDeficit - a.maxDeficit || (b.failCount - a.failCount),
    minDist: (a, b) => (a.minDist == null ? Infinity : a.minDist) - (b.minDist == null ? Infinity : b.minDist)
  };
  objects.sort(sorters[o.sortBy] || sorters.failCount);
  const objectCount = objects.length;
  const shown = o.topN > 0 ? objects.slice(0, o.topN) : objects.slice();

  // 4. 维度分布（用于条形图与集中度）
  const dimKeyOf = (it) => {
    if (o.dimension === 'net') return it.net || '未知网络';
    if (o.dimension === 'kind') return o.object === 'via' ? (it.spanType || '通孔') : '走线';
    if (o.dimension === 'padstack') return o.object === 'via' ? (it.padstack || '未知 Padstack') : (it.net || '未知网络');
    if (o.dimension === 'width') return o.object === 'via'
      ? (it.padstack || '未知 Padstack')
      : (it.width == null ? '未知线宽' : displayText(it.width));
    return o.object === 'via' ? ((it.topLayer && it.topLayer[0]) || '未知层') : (it.layer || '未知层');
  };
  const dimMap = new Map();
  objects.forEach(it => {
    const k = dimKeyOf(it);
    dimMap.set(k, (dimMap.get(k) || 0) + it.failCount);
  });
  const dimTotal = [...dimMap.values()].reduce((a, b) => a + b, 0) || 1;
  const dimensionRows = [...dimMap.entries()]
    .map(([key, count]) => ({ key, count, pct: count / dimTotal }))
    .sort((a, b) => b.count - a.count);
  const concentration = dimensionRows.slice(0, 3).reduce((a, r) => a + r.count, 0) / dimTotal;

  // 5. 亏欠量分档（问题严重程度分布）
  const bucketing = [
    { label: '轻微 0–' + displayCompactText(0.5), min: 0, max: 0.5, count: 0 },
    { label: '明显 ' + displayCompact(0.5) + '–' + displayCompactText(1), min: 0.5, max: 1, count: 0 },
    { label: '严重 ' + displayCompact(1) + '–' + displayCompactText(2), min: 1, max: 2, count: 0 },
    { label: '致命 > ' + displayCompactText(2), min: 2, max: Infinity, count: 0 }
  ];
  pairs.forEach(p => {
    const d = patDeficitOf(p);
    const b = bucketing.find(x => d >= x.min && d < x.max) || bucketing[bucketing.length - 1];
    b.count++;
  });
  const deficitBuckets = bucketing.map(b => Object.assign(b, { pct: b.count / pairs.length }));

  // 6. KPI
  let minDist = Infinity, maxDeficit = 0;
  pairs.forEach(p => {
    const d = Number(p.evalDist); if (isFinite(d) && d < minDist) minDist = d;
    const def = patDeficitOf(p); if (def > maxDeficit) maxDeficit = def;
  });
  const kpis = {
    objectCount,
    defectCount: pairs.length,
    pairCount: pairs.length,
    minDist: isFinite(minDist) ? minDist : null,
    maxDeficit,
    concentration
  };

  // 7. 结论文字
  const objName = o.object === 'via' ? (o.viaKind === 'signal' ? '信号孔' : (o.viaKind === 'gnd' ? 'GND 孔' : '过孔（信号孔 + GND 孔）')) : '走线';
  const topObj = objects[0];
  const topDim = dimensionRows[0];
  const fatal = deficitBuckets[deficitBuckets.length - 1];
  const bullets = [];
  if (topObj) {
    const where = o.object === 'via'
      ? (topObj.isGnd ? 'GND 孔' : '信号孔') + (topObj.padstack ? `（${topObj.padstack}）` : '')
      : `走线（${topObj.layer || '未知层'} / ${topObj.net || '未知网络'}${topObj.width != null ? ' / ' + displayText(topObj.width) : ''}）`;
    bullets.push(`问题最集中的对象是 <b>${escHtml(o.object === 'via' ? 'Via #' + topObj.id : 'Trace #' + topObj.id)}</b> ${escHtml(where)}，一条对象上就有 <b>${topObj.failCount}</b> 处间距不足${topObj.minDist != null ? `，最小实测 ${displayText(topObj.minDist, unitLabel === 'mm' ? 5 : 3)}` : ''}${topObj.maxDeficit > 0 ? `，最大亏欠 <span class="risk">${displayText(topObj.maxDeficit, unitLabel === 'mm' ? 5 : 3)}</span>` : ''}。`);
  }
  if (topDim) {
    bullets.push(`按「${escHtml(patDimLabel(o.dimension))}」归纳，问题最集中在 <b>${escHtml(topDim.key)}</b>（${topDim.count} 处，占 ${(topDim.pct * 100).toFixed(1)}%），前 3 名合计占 <b>${(concentration * 100).toFixed(1)}%</b>。`);
  }
  if (fatal.count > 0) {
    bullets.push(`有 <b>${fatal.count}</b> 处亏欠量超过 ${displayCompactText(2)}（占 ${(fatal.pct * 100).toFixed(1)}%），属于优先返工对象。`);
  } else if (deficitBuckets[2].count + deficitBuckets[3].count > 0) {
    bullets.push(`亏欠量集中在 ${displayCompactText(1)} 以上，共 ${deficitBuckets[2].count + deficitBuckets[3].count} 处，建议按对象集中返工。`);
  }
  if (o.object === 'via' && o.viaKind === 'all' && result.defectPairs.length === pairs.length) {
    const gndCnt = pairs.filter(p => p.via.isGnd).length;
    bullets.push(`缺陷构成：GND 孔相关的 ${gndCnt} 处（占 ${(gndCnt / pairs.length * 100).toFixed(1)}%），信号孔相关的 ${pairs.length - gndCnt} 处。`);
  }
  const headline = `本次共 <b>${pairs.length}</b> 处间距不足，分布在 <b>${objectCount}</b> 个${objName}对象上${objectCount > 0 ? `，平均每个对象 ${(pairs.length / objectCount).toFixed(2)} 处` : ''}。`;

  return {
    object: o.object, dimension: o.dimension, hasData: true,
    objects: shown, allObjects: objects, objectCount,
    dimensionRows, deficitBuckets,
    kpis,
    summary: { headline, bullets },
    viaKind: o.viaKind,
    displayScale, unitLabel
  };
}

function patDimLabel(dim) {
  return ({ layer: '出线层', net: '网络', kind: '孔型', padstack: 'Padstack', width: '走线线宽' })[dim] || dim;
}

function buildPatternCsv(analysis) {
  if (!analysis || !analysis.hasData) return '';
  const esc = v => `"${String(v == null ? '' : v).replace(/"/g, '""')}"`;
  const lines = [];
  const objLabel = analysis.object === 'via' ? '信号孔' : '走线';
  const scale = Number(analysis.displayScale) > 0 ? Number(analysis.displayScale) : 1;
  const unit = analysis.unitLabel || 'mil';
  const digits = unit === 'mm' ? 5 : 3;
  const show = value => (Number(value) * scale).toFixed(digits);
  lines.push([esc('规律分析 / 对象维度'), esc(objLabel), esc('缺陷处数'), esc('占比'), esc('最小间距(' + unit + ')'), esc('最大亏欠(' + unit + ')'), esc('对象信息')].join(','));
  const total = analysis.kpis.defectCount || 1;
  analysis.allObjects.forEach(it => {
    const info = analysis.object === 'via'
	  ? `Via #${it.id} ${it.net} ${it.padstack} ${it.spanType}`
	  : `Trace #${it.id} ${it.layer} ${it.net} ${it.width == null ? '' : show(it.width) + ' ' + unit}`;
    lines.push([esc(analysis.object === 'via' ? 'Via#' + it.id : 'Trace#' + it.id), esc(objLabel), it.failCount, (it.failCount / total * 100).toFixed(1) + '%',
	  it.minDist == null ? '' : show(it.minDist), it.maxDeficit ? show(it.maxDeficit) : '0', esc(info)].join(','));
  });
  lines.push('');
  lines.push([esc('维度分布'), esc(patDimLabel(analysis.dimension)), esc('缺陷处数'), esc('占比')].join(','));
  analysis.dimensionRows.forEach(r => lines.push([esc('分布'), esc(r.key), r.count, (r.pct * 100).toFixed(1) + '%'].join(',')));
  lines.push('');
  lines.push([esc('亏欠量分档'), esc('区间'), esc('处数'), esc('占比')].join(','));
  analysis.deficitBuckets.forEach(b => lines.push([esc('分档'), esc(b.label), b.count, (b.pct * 100).toFixed(1) + '%'].join(',')));
  return lines.join('\r\n');
}

/* ---------- 缺陷类型重复模式归并：线到孔 / 孔到孔 ---------- */
function round2(n) { return Number.isFinite(Number(n)) ? Number(Number(n).toFixed(2)) : 0; }

/** 线到孔：按「孔类别 + Padstack + 焊盘 + 一钻 + 层 + 线宽 + 判定口径 + 阈值 + 实测」归并。 */
function groupLineDefects(defects) {
  const groups = new Map();
  defects.forEach(p => {
    const v = p.via, t = p.trace;
    const sig = [v.isGnd ? 'GND' : '信号', v.padstack || '未知Padstack', round2(v.padDiameter), round2(v.firstDrill),
      t.subset || '未知层', round2(t.width), p.mode || '', round2(p.threshold), round2(p.evalDist)].join('|');
    let g = groups.get(sig);
    if (!g) {
      g = { viaKind: v.isGnd ? 'GND' : '信号', padstack: v.padstack || '未知 Padstack', padDiameter: v.padDiameter,
        firstDrill: v.firstDrill, layer: t.subset || '未知层', width: t.width, mode: p.mode || '焊盘 Airgap',
        threshold: Number(p.threshold) || 0, measured: Number(p.evalDist) || 0, count: 0, maxDeficit: 0,
        vias: new Set(), traces: new Set(), nets: new Set(), defects: [] };
      groups.set(sig, g);
    }
    g.count++;
    g.maxDeficit = Math.max(g.maxDeficit, Number(p.threshold) - Number(p.evalDist));
    g.vias.add(String(v.id)); g.traces.add(String(t.id));
    g.nets.add((v.net || '') + '/' + (t.net || '')); g.defects.push(p);
  });
  return groups;
}

function DfmViaPairVias(p) {
  return [p.viaA || p.gndVia || p.v1 || null, p.viaB || p.sigVia || p.v2 || null];
}

/** 孔到孔：按「规则类型 + 两端 Padstack + 焊盘 + 阈值 + 实测间距」归并。 */
function groupPadDefects(defects) {
  const groups = new Map();
  defects.forEach(p => {
    const ends = DfmViaPairVias(p), a = ends[0], b = ends[1];
    const measured = Number.isFinite(Number(p.evalDist)) ? Number(p.evalDist) : Number(p.padAirgap) || 0;
    const aDia = a.padDiameter || (a.padRadius || 0) * 2, bDia = b.padDiameter || (b.padRadius || 0) * 2;
    const relation = p.targetType || 'GND孔盘到信号孔盘';
    const signature = [relation, a.padstack || '未知 Padstack', round2(aDia), b.padstack || '未知 Padstack',
      round2(bDia), round2(p.threshold), round2(measured)].join('|');
    let g = groups.get(signature);
    if (!g) {
      g = { relation: relation, gndStack: a.padstack || '未知 Padstack', gndDia: aDia,
        sigStack: b.padstack || '未知 Padstack', sigDia: bDia, threshold: Number(p.threshold) || 0, measured: measured,
        count: 0, maxDeficit: 0, pairs: new Set(), vias: new Set(), layers: new Set(), defects: [] };
      groups.set(signature, g);
    }
    g.count++;
    g.maxDeficit = Math.max(g.maxDeficit, Number(p.threshold) - measured);
    g.pairs.add(a.id + ' × ' + b.id);
    g.vias.add(String(a.id)); g.vias.add(String(b.id));
    g.layers.add(p.ruleLayers || '全部层'); g.defects.push(p);
  });
  return groups;
}

const byCountThenDeficit = (a, b) => b.count - a.count || b.maxDeficit - a.maxDeficit;

/**
 * 分别归并线到孔与孔到孔缺陷中重复出现的尺寸 / 规则 / 实测组合。
 * 返回 { lineDefectCount, padDefectCount, lineGroupCount, padGroupCount, lineRows, padRows }，
 * 行按出现次数降序、最大亏欠降序。相同组合反复出现只提示可能的重复设计单元，不断言同一根因。
 */
function buildDfmDefectPatternAnalysis(result) {
  const lineDefects = (result && Array.isArray(result.defectPairs) ? result.defectPairs : []).filter(p => p && p.via && p.trace);
  const sourcePadDefects = result && (Array.isArray(result.padPairDefects) || Array.isArray(result.viaCenterDefects)
    ? (result.padPairDefects || []).concat(result.viaCenterDefects || []) : result.viaPairDefects);
  const padDefects = (Array.isArray(sourcePadDefects) ? sourcePadDefects : []).filter(p => {
    const ends = p ? DfmViaPairVias(p) : [];
    return ends[0] && ends[1];
  });
  const lineRows = [...groupLineDefects(lineDefects).values()].sort(byCountThenDeficit);
  const padRows = [...groupPadDefects(padDefects).values()].sort(byCountThenDeficit);
  return {
    lineDefectCount: lineDefects.length, padDefectCount: padDefects.length,
    lineGroupCount: lineRows.length, padGroupCount: padRows.length,
    lineRows: lineRows, padRows: padRows
  };
}

  return {
    patDeficitOf: patDeficitOf,
    buildDfmPatternAnalysis: buildDfmPatternAnalysis,
    buildDfmDefectPatternAnalysis: buildDfmDefectPatternAnalysis,
    patDimLabel: patDimLabel,
    buildPatternCsv: buildPatternCsv
  };
});
