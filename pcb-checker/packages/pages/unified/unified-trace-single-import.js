/* 单项走线快照保留源单位、默认规则及开关；非法结构拒绝，无法安全判定的项目未检查。 */
const UnifiedTraceSingleImport = (() => {
  const present = (obj,key) => Object.prototype.hasOwnProperty.call(obj,key);
  const keys = ['enabled','layer','checkWidth','widthsText','checkLen','lenMode','lenText','checkWidthLen','widthLensText','checkRad','radMode','radText'];
  const fields = ['checkWidth','checkLen','checkWidthLen','checkRad'];
  function unitScale(data) {
    const scales = {mil:1, micron:1/25.4, mm:1/0.0254, inch:1000, cm:1/0.00254};
    if (!Object.prototype.hasOwnProperty.call(scales, data.unit)) throw new Error('单项走线快照单位必须是支持的源单位');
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
  function sourceCriterion(rule, key, scale) {
    const source = rule && rule.source;
    if (!source) return null;
    try { if (scale !== unitScale({unit:source.unit})) return null; } catch (_) { return null; }
    const original = source[key];
    if (original == null) return original === rule[key] ? original : null;
    if (typeof original !== 'string') return null;
    try { return String(convertText(original,scale)) === String(rule[key] ?? '') ? original : null; }
    catch (_) { return null; }
  }
  function sourceTolerance(rule, scale, current) {
    const source = rule && rule.source;
    try {
      if (source && scale === unitScale({unit:source.unit}) &&
          unifiedFanoutTolerance(source.tol) !== null && Number(source.tol) * scale === current) return Number(source.tol);
    } catch (_) { /* 不可信源元数据不能改变判定 */ }
    return current / scale;
  }
  // 完整保留单项配置，关闭项的文本只存储，不参与计算。
  function fullSnapshot(data) {
    if (!data || data.kind !== 'pcb-trace-rules' || ![3,4].includes(data.version) || !Array.isArray(data.rules)) throw new Error('单项走线快照格式无效');
    if (Object.keys(data).some(k=>!['kind','version','rules','def','tol','unit',...fields].includes(k)) || fields.some(k=>typeof data[k] !== 'boolean')) throw new Error('单项走线快照字段不完整或不受支持');
    unitScale(data); tolerance(data); validObject(data.def,'默认规则');
    data.rules.forEach(r => validObject(r,'分层规则'));
    for (const rule of [...data.rules,data.def]) {
      if (!['off','list','range','mixed'].includes(rule.lenMode) || !['off','list','range','min'].includes(rule.radMode)) throw new Error('走线规则模式不受支持');
    }
    const copy = JSON.parse(JSON.stringify(data));
    fields.forEach(key => { copy[key] = [...copy.rules,copy.def].some(rule => rule[key]); });
    return copy;
  }
  function prepare(data) {
    const single = fullSnapshot(data);
    const rules = single.rules.map(r=>({layer:r.layer,combos:'',lenRange:'',specificRule:'',minArc:null,diffLayerTol:null}));
    return {rules,single};
  }
  function activeRule(layer, single) {
    const rule = TraceEngine.findRule(layer,single.rules,single.def);
    if (!rule) return null;
    const scale = unitScale(single), enabled = key => single[key] && rule[key];
    const combos = enabled('checkWidth') ? rule.widthsText.trim() : '';
    let lenRange = '';
    if (enabled('checkLen') && rule.lenMode !== 'off' && rule.lenText.trim()) {
      const raw = rule.lenText.trim();
      lenRange = rule.lenMode === 'range' ? 'strict-range:' + raw.replace(/[，;；/|、\s~～]+/g,',') : rule.lenMode + ':' + raw;
    }
    const specificRule = enabled('checkWidthLen') ? rule.widthLensText.trim() : '';
    let minArc = null;
    if (enabled('checkRad') && rule.radMode !== 'off' && rule.radText.trim()) {
      const raw = rule.radText.trim();
      minArc = rule.radMode === 'min' ? raw : rule.radMode === 'list' ? 'list:' + raw : 'strict-range:' + raw.replace(/[，;；/|、\s~～]+/g,',');
    }
    const converted = {layer:rule.layer,combos:convertText(combos,scale),lenRange:convertText(lenRange,scale),
      specificRule:convertText(specificRule,scale),minArc:convertText(minArc,scale),
      enabledCriteria:{width:enabled('checkWidth'),length:enabled('checkLen'),widthLen:enabled('checkWidthLen'),radius:enabled('checkRad')}};
    converted.source = {unit:single.unit,combos,lenRange,specificRule,minArc,tol:Number(single.tol)};
    return converted;
  }
  function isSnapshot(data) { return Boolean(data && !Array.isArray(data) && data.kind === 'pcb-trace-rules' && present(data,'def')); }
  return {isSnapshot,tolerance,sourceCriterion,sourceTolerance,fullSnapshot,prepare,activeRule,unitScale};
})();
