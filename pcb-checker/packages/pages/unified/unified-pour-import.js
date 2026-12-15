/* 铜皮规则导入只接受当前综合页的 mil 数据；旧搜索距离单位必须明确。 */
const UnifiedPourImport = (() => {
  const own = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key);
  const copyArray = (value, name) => {
    if (!Array.isArray(value) || value.some(x => !x || typeof x !== 'object' || Array.isArray(x))) throw new Error(name + '必须是对象数组');
    return JSON.parse(JSON.stringify(value));
  };
  function radiusUnit(data, templates) {
    if (!templates.some(t => t.hdiSearchRadiusMm != null && t.hdiSearchRadiusMm !== '' && Number(t.hdiSearchRadiusMm) > 0)) return 'mm';
    if (data.hdiRadiusUnit != null) {
      if (!['mil', 'mm'].includes(data.hdiRadiusUnit)) throw new Error('不支持的 HDI 搜索距离单位');
      return data.hdiRadiusUnit;
    }
    // 单项页 1.2 快照明确标注内部 mil，搜索距离字段在该快照中按 mm 保存。
    if (data.internalUnit === 'mil') return 'mm';
    const selected = $('cfgPourLegacyRadiusUnit').value;
    if (!selected) throw new Error('旧规则未标注搜索距离单位，请先选择 mil 或 mm');
    return selected;
  }
  function prepare(data) {
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('铜皮规则必须是对象');
    if (data.internalUnit != null && data.internalUnit !== 'mil') throw new Error('只支持内部单位明确为 mil 的铜皮快照');
    PourThresholds.snapshot(data);
    const next = {};
    if (own(data, 'viaCoverageRules') || own(data, 'pourRule1')) {
      const list = copyArray(data.viaCoverageRules ?? data.pourRule1, '孔铺铜规则');
      next.pourRule1 = list.map((v, i) => {
        const layers = Array.isArray(v.layers) ? v.layers.join(',') : v.layers;
        if (!String(v.padstack || '').trim() || !String(layers || '').trim()) throw new Error('孔铺铜规则必须填写 Padstack 与目标层');
        return { id: v.id || `pour_r1_${i+1}`, padstack: v.padstack, layers,
          radius: PourThresholds.value(v.coverageRadius ?? v.radius, '孔铺铜距离') };
      });
    }
    if (own(data, 'specialShapeTemplates')) {
      const list = copyArray(data.specialShapeTemplates, '异型铜皮模板'), unit = radiusUnit(data, list);
      list.forEach(t => {
        if (t.rawShapeUnit != null && t.rawShapeUnit !== '') PourChecker.pourUnitToMil(t.rawShapeUnit);
        // 单项页以保存的 Shape 原文重建几何和 Item 数，不沿用可能过期的快照计数。
        if (t.rawShapeText) {
          const shapes = PourChecker.parsePcbElements(t.rawShapeText, t.rawShapeUnit || 'mil').shapes;
          if (!shapes.length) throw new Error('模板「' + (t.name || '') + '」Shape 文本无效');
          const shape = PourChecker.composeShapeItems(shapes);
          if (shape) { t.shape = shape; t.shapeItemCount = shape.itemCount || 1; }
        }
        PourThresholds.value(t.expectedArea, '异型模板面积');
        PourThresholds.value(t.areaTolerance, '异型模板面积容差');
        ['differentialCenterDistance', 'hdiSearchRadiusMm', 'expectedArea', 'areaTolerance'].forEach(key => {
          if (t[key] != null && t[key] !== '') t[key] = PourThresholds.value(t[key], '异型模板 ' + key);
        });
        if (unit === 'mil' && t.hdiSearchRadiusMm != null && t.hdiSearchRadiusMm !== '') t.hdiSearchRadiusMm *= 0.0254;
      });
      next.specialShapeTemplates = normalizeSpecialShapeTemplates(list);
      PourChecker.validateTemplateDistances(next.specialShapeTemplates);
    }
    if (own(data, 'traceMarginRules') || own(data, 'pourRule3')) {
      const list = copyArray(data.traceMarginRules ?? data.pourRule3, '走线参考层规则');
      next.pourRule3 = list.map((m, i) => {
        if (!String(m.traceLayer || '').trim()) throw new Error('走线参考层规则必须填写走线层');
        return { id: m.id || `pour_r3_${i+1}`, traceLayer: m.traceLayer,
          upperRef: m.upperRefLayer ?? m.upperRef ?? '', lowerRef: m.lowerRefLayer ?? m.lowerRef ?? '',
          margin: PourThresholds.value(m.minMargin ?? m.margin, '参考层邻近铜距离') };
      });
    }
    const area = data.pourSmallArea ?? data.smallCopperAreaThreshold;
    const arc = data.pourMinArc ?? data.minArcRadius;
    if (area != null) next.area = PourThresholds.value(area, '小铜皮面积阈值');
    if (arc != null) next.arc = PourThresholds.value(arc, '铜皮最小圆弧半径');
    return next;
  }
  function apply(data) {
    const next = prepare(data), previous = State.rules, area = $('cfgPourSmallArea').value, arc = $('cfgPourMinArc').value;
    try {
      State.rules = Object.assign({}, previous);
      ['pourRule1', 'specialShapeTemplates', 'pourRule3'].forEach(key => { if (next[key]) State.rules[key] = next[key]; });
      if (next.area != null) $('cfgPourSmallArea').value = next.area;
      if (next.arc != null) $('cfgPourMinArc').value = next.arc;
      renderRulesUI();
    } catch (error) {
      State.rules = previous; $('cfgPourSmallArea').value = area; $('cfgPourMinArc').value = arc;
      try { renderRulesUI(); } catch (_) {}
      throw error;
    }
  }
  return { prepare, apply };
})();
