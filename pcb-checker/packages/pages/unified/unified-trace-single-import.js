/* 可无损转换的单项走线快照；不能表示的规则必须整份拒绝。 */
const UnifiedTraceSingleImport = (() => {
  const present = (obj,key) => Object.prototype.hasOwnProperty.call(obj,key);
  const keys = ['enabled','layer','checkWidth','widthsText','checkLen','lenMode','lenText','checkWidthLen','widthLensText','checkRad','radMode','radText'];
  const fields = ['checkWidth','checkLen','checkWidthLen','checkRad'];
  function validObject(value, label) {
    if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).some(k=>!keys.includes(k))) throw new Error(label + '格式无效或包含不支持的字段');
    if (typeof value.enabled !== 'boolean' || fields.some(k=>typeof value[k] !== 'boolean') || ['layer','widthsText','lenMode','lenText','widthLensText','radMode','radText'].some(k=>typeof value[k] !== 'string')) throw new Error(label + '缺少开关或规则字段');
  }
  function inactive(text, condition, label) {
    if (!condition && String(text || '').trim()) throw new Error(label + '处于关闭状态但保留规则，尚不能无损导入');
    return condition ? String(text || '').trim() : '';
  }
  function length(rule, enabled) {
    const raw = inactive(rule.lenText,enabled && rule.lenMode !== 'off','总线长');
    if (!raw) return '';
    const mode = rule.lenMode;
    const text = mode === 'range' ? raw : mode === 'list' || mode === 'mixed' ? mode + ':' + raw : '';
    const parsed = UnifiedTraceMetrics.lengthRule(text);
    if (!parsed) throw new Error('总线长规则语法无效或尚不支持');
    if (mode === 'range') {
      const numbers = raw.split(/[,，]/).map(s=>Number(s.trim()));
      if (numbers.length !== 2 || numbers[0] > numbers[1]) throw new Error('单项线长范围必须为有序上下限');
    }
    return text;
  }
  function radius(rule, enabled) {
    const raw = inactive(rule.radText,enabled && rule.radMode !== 'off','圆弧半径');
    if (!raw) return null;
    let text = rule.radMode === 'min' ? raw : rule.radMode === 'list' ? 'list:' + raw : '';
    if (rule.radMode === 'range') {
      const parts = raw.split(/[,，]/).map(x=>x.trim());
      if (parts.length !== 2 || Number(parts[0]) > Number(parts[1])) throw new Error('单项圆弧范围必须为有序上下限');
      text = 'range:' + parts.join('-');
    }
    if (!UnifiedTraceMetrics.radiusRule(text)) throw new Error('圆弧半径规则语法无效或尚不支持');
    return text;
  }
  function translate(data) {
    if (!data || data.kind !== 'pcb-trace-rules' || ![3,4].includes(data.version) || !Array.isArray(data.rules) || data.unit !== 'mil' || unifiedFanoutTolerance(data.tol) === null) throw new Error('单项走线快照尚不能无损导入：必须是完整规则、mil 和有限非负容差');
    if (Object.keys(data).some(k=>!['kind','version','rules','def','tol','unit',...fields].includes(k)) || fields.some(k=>typeof data[k] !== 'boolean')) throw new Error('单项走线快照字段不完整或不受支持');
    validObject(data.def,'默认规则');
    if (data.def.enabled || ['widthsText','lenText','widthLensText','radText'].some(k=>data.def[k].trim())) throw new Error('默认规则已启用或保留内容，尚不能无损导入');
    const seen = new Set();
    return data.rules.map(rule => {
      validObject(rule,'分层规则');
      if (!rule.enabled || !rule.layer.trim()) throw new Error('禁用或无层名的分层规则尚不能无损导入');
      const alias = unifiedTraceLayerAlias(rule.layer);
      if (seen.has(alias)) throw new Error('存在同物理层重复规则，不能无损导入');
      seen.add(alias);
      const combos = inactive(rule.widthsText,data.checkWidth && rule.checkWidth,'线宽');
      if (!unifiedValidWidthCombos(combos)) throw new Error('线宽未启用、为空或语法无效，尚不能无损导入');
      const lenRange = length(rule,data.checkLen && rule.checkLen);
      const specificRule = inactive(rule.widthLensText,data.checkWidthLen && rule.checkWidthLen,'指定线宽累计长度');
      if (specificRule && !UnifiedTraceMetrics.widthRules(specificRule)) throw new Error('指定线宽累计长度语法无效或尚不支持');
      const minArc = radius(rule,data.checkRad && rule.checkRad);
      return {layer:rule.layer.trim(),combos,lenRange,specificRule,minArc,diffLayerTol:0.5};
    });
  }
  function isSnapshot(data) { return Boolean(data && !Array.isArray(data) && data.kind === 'pcb-trace-rules' && present(data,'def')); }
  return {translate,isSnapshot};
})();
