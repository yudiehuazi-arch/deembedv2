/* 铜皮引擎全部原始判定映射到综合清单，不重算几何。 */
const UnifiedPourResults = {
  detail(r) {
    switch (r.checkCategory) {
      case 'via_coverage': return [r.actualDistStr || '无铜皮', `≤ ${r.requiredDist} mil`];
      case 'special_shape': return [r.targetShapeId == null ? '未命中铜皮' : `${r.actualArea} sq mil`, r.expectedArea == null ? '关联方案' : `${r.expectedArea} ± ${r.areaTolerance} sq mil`];
      case 'trace_ref_margin': return [r.pass ? '投影与邻近铜符合' : (r.missingReason || '参考铜不符合'), `参考层 ${r.refLayer}，两侧 ${r.minMargin} mil`];
      case 'isolated_copper': return [`${r.area} sq mil`, `0 < 面积 < ${r.areaThreshold} sq mil 为异常`];
      case 'arc_radius': return [`${r.actualRadius} mil`, `≥ ${r.requiredRadius} mil`];
      default: return ['—', '—'];
    }
  },
  map(r, index) {
    const trace = r.checkCategory === 'trace_ref_margin', shape = r.shapeId != null;
    const objId = trace ? r.traceId : shape ? r.shapeId : r.viaId;
    const target = trace ? `Trace #${objId} ${r.traceNet || ''}` : shape ? `Shape #${objId}` : `Via #${objId} ${r.viaNet || ''}`;
    const coords = r.viaCoord || (r.centroid && [r.centroid.x, r.centroid.y]) || r.centerCoord ||
      (r.missingPoint && [r.missingPoint.x, r.missingPoint.y]);
    const [actual, rule] = this.detail(r);
    return { id: `pour_${index}`, category: 'pour', categoryName: '铜皮检查', target, targetType: trace ? '走线段' : shape ? '铜皮' : '过孔',
      layer: r.layer || r.traceLayer || '未知层', item: r.checkCategoryName || r.checkCategory, actual, rule, pass: r.pass,
      deviation: r.pass ? '符合' : '不符合', reason: r.message || '', objId, viaCoord: coords, pourRecord: r };
  },
  clearReviews() {
    for (const id of State.reviewedSet) if (String(id).startsWith('pour_')) State.reviewedSet.delete(id);
  },
  invalidate(hasData) {
    this.clearReviews(); State.allChecks = State.allChecks.filter(c => c.category !== 'pour');
    State.results.pour = { hasData, pass: null, checks: [], score: null, unchecked: hasData, uncheckedReferences: 0 };
    updateMasterKPIs(); renderDashboard(); renderMasterDefectsTable(); renderModularViews();
  },
  uncheckedReferences(run, rules) {
    const layers = new Set(rules.filter(r => String(r.upperRef || '').trim() || String(r.lowerRef || '').trim()).map(r => PourChecker.physicalLayerAlias(r.traceLayer)));
    return run.traces.filter(trace => !layers.has(PourChecker.physicalLayerAlias(trace.layer))).length;
  }
};
