/* 单项铜皮规则快照校验与旧单位显式迁移。 */
(function (root) {
  'use strict';
  function prepare(data) {
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('规则必须是对象');
    data = JSON.parse(JSON.stringify(data));
    root.PourThresholds.snapshot(data);
    ['smallCopperAreaThreshold', 'minArcRadius'].forEach(function (key) { if (Object.prototype.hasOwnProperty.call(data, key)) data[key] = Number(data[key]); });
    [['viaCoverageRules', 'coverageRadius', '孔铺铜距离'], ['traceMarginRules', 'minMargin', '参考层邻近距离']].forEach(function (entry) {
      if (data[entry[0]] == null) return;
      if (!Array.isArray(data[entry[0]])) throw new Error(entry[0] + '必须是数组');
      data[entry[0]].forEach(function (item) { if (!item || typeof item !== 'object') throw new Error('规则项无效'); item[entry[1]] = root.PourThresholds.value(item[entry[1]], entry[2]); });
    });
    if (data.dataUnit != null && !['mil', 'inch', 'micron', 'mm', 'cm'].includes(data.dataUnit)) throw new Error('不支持的规则数据单位');
    if (data.internalUnit != null && data.internalUnit !== 'mil') throw new Error('不支持的规则内部单位');
    if (data.specialShapeTemplates != null) {
      if (!Array.isArray(data.specialShapeTemplates)) throw new Error('异型模板必须是数组');
      var templates = data.specialShapeTemplates;
      templates.forEach(function (t) {
        if (!t || typeof t !== 'object') throw new Error('模板无效');
        ['expectedArea', 'areaTolerance', 'differentialCenterDistance', 'hdiSearchRadiusMm'].forEach(function (key) {
          if (t[key] != null && t[key] !== '') t[key] = root.PourThresholds.value(t[key], '异型模板 ' + key);
        });
        if (t.rawShapeText && !root.PourChecker.parsePcbElements(t.rawShapeText, t.rawShapeUnit || 'mil').shapes.length) throw new Error('模板「' + (t.name || '') + '」Shape 文本无效');
      });
      var unit = data.hdiRadiusUnit || (data.internalUnit === 'mil' ? 'mm' : null);
      if (!unit && templates.some(function (t) { return t.hdiSearchRadiusMm > 0; })) {
        unit = root.prompt('旧规则未标注 HDI 搜索距离单位。请输入 mil 或 mm；若各模板单位混用，导入后请逐条编辑修正。取消将不导入。', '');
        unit = String(unit || '').trim().toLowerCase();
        if (unit !== 'mil' && unit !== 'mm') throw new Error('必须明确选择旧规则搜索距离单位 mil 或 mm');
      }
      if (unit && unit !== 'mil' && unit !== 'mm') throw new Error('必须明确选择旧规则搜索距离单位 mil 或 mm');
      if (unit === 'mil') templates.forEach(function (t) { if (t.hdiSearchRadiusMm != null) t.hdiSearchRadiusMm *= 0.0254; });
      data.hdiRadiusUnit = 'mm'; data.internalUnit = 'mil';
    }
    return data;
  }
  root.PourRuleSafety = { prepare: prepare };
})(typeof window !== 'undefined' ? window : globalThis);
