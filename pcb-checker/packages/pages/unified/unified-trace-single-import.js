/* 可无损转换的单项走线快照；不能表示的规则必须整份拒绝。 */
const UnifiedTraceSingleImport = (() => {
  const present = (obj,key) => Object.prototype.hasOwnProperty.call(obj,key);
  const keys = ['enabled','layer','checkWidth','widthsText','checkLen','lenMode','lenText','checkWidthLen','widthLensText','checkRad','radMode','radText'];
  const fields = ['checkWidth','checkLen','checkWidthLen','checkRad'];
  function unitScale(data) {
    const scales = {mil:1, micron:1/25.4};
    if (!Object.prototype.hasOwnProperty.call(scales, data.unit)) throw new Error('单项走线快照单位必须是 mil 或 µm');
    return scales[data.unit];
  }
  function decimal(n) {
    if (!Number.isFinite(n) || n < 0) throw new Error('走线规则换算超出范围');
    const value = String(n);
    if (!/[eE]/.test(value)) return value;
    const parts = value.toLowerCase().split('e'), digits = parts[0].replace('.', '');
    const dot = (parts[0].indexOf('.') < 0 ? parts[0].length : parts[0].indexOf('.')) + Number(parts[1]);
    if (dot <= 0) return '0.' + '0'.repeat(-dot) + digits;
    if (dot >= digits.length) return digits + '0'.repeat(dot-digits.length);
    return digits.slice(0,dot) + '.' + digits.slice(dot);
  }
  function convertText(text, scale) {
    if (scale === 1 || text == null || text === '') return text;
    return String(text).replace(/(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][-+]?\d+)?/g, value => {
      const converted = Number(value) * scale;
      if (Number(value) > 0 && converted === 0) throw new Error('走线规则换算超出范围');
      return decimal(converted);
    });
  }
  function tolerance(data) {
    const scale = unitScale(data), value = Number(data.tol) * scale;
    if (unifiedFanoutTolerance(data.tol) === null || !Number.isFinite(value) || (Number(data.tol) > 0 && value === 0)) throw new Error('走线数值容差必须是有限非负数');
    return value;
  }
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
    if (!data || data.kind !== 'pcb-trace-rules' || ![3,4].includes(data.version) || !Array.isArray(data.rules) || !['mil','micron'].includes(data.unit) || unifiedFanoutTolerance(data.tol) === null) throw new Error('单项走线快照尚不能无损导入：必须是完整规则、mil 或 µm 和有限非负容差');
    if (Object.keys(data).some(k=>!['kind','version','rules','def','tol','unit',...fields].includes(k)) || fields.some(k=>typeof data[k] !== 'boolean')) throw new Error('单项走线快照字段不完整或不受支持');
    validObject(data.def,'默认规则');
    if (data.def.enabled || ['widthsText','lenText','widthLensText','radText'].some(k=>data.def[k].trim())) throw new Error('默认规则已启用或保留内容，尚不能无损导入');
    const scale = unitScale(data); tolerance(data);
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
      const converted = {layer:rule.layer.trim(), combos:convertText(combos,scale), lenRange:convertText(lenRange,scale),
        specificRule:convertText(specificRule,scale), minArc:convertText(minArc,scale), diffLayerTol:0.5};
      if (scale !== 1) converted.source = {unit:data.unit, combos, lenRange, specificRule, minArc, tol:Number(data.tol)};
      if (!unifiedValidWidthCombos(converted.combos) || (converted.lenRange && !UnifiedTraceMetrics.lengthRule(converted.lenRange)) ||
          (converted.specificRule && !UnifiedTraceMetrics.widthRules(converted.specificRule)) || (converted.minArc != null && !UnifiedTraceMetrics.radiusRule(converted.minArc))) throw new Error('走线规则换算后无法表示');
      return converted;
    });
  }
  function sourceCriterion(rule, key, scale) {
    const source = rule && rule.source;
    if (scale === 1 || !source || source.unit !== 'micron' || scale !== 1/25.4) return null;
    const original = source[key];
    if (original == null) return original === rule[key] ? original : null;
    if (typeof original !== 'string') return null;
    try { return String(convertText(original,scale)) === String(rule[key] ?? '') ? original : null; }
    catch (_) { return null; }
  }
  function sourceTolerance(rule, scale, current) {
    const source = rule && rule.source;
    if (scale !== 1 && source && source.unit === 'micron' && scale === 1/25.4 &&
        unifiedFanoutTolerance(source.tol) !== null && Number(source.tol) * scale === current) return Number(source.tol);
    return current / scale;
  }
  function isSnapshot(data) { return Boolean(data && !Array.isArray(data) && data.kind === 'pcb-trace-rules' && present(data,'def')); }
  return {translate,isSnapshot,tolerance,sourceCriterion,sourceTolerance};
})();
