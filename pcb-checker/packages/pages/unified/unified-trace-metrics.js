/* 综合页附加走线判据：按原始 Trace Item 复用单项页引擎，数据或规则不完整时保留未检查。 */
const UnifiedTraceMetrics = (() => {
  const tolerance = () => unifiedFanoutTolerance($('cfgTraceTol')?.value);
  const num = '(?:\\d+(?:\\.\\d*)?|\\.\\d+)';
  const lengthPattern = new RegExp(`^\\s*(${num})\\s*(?:[-~～,，]\\s*(${num}))?\\s*$`);
  const widthHead = new RegExp(`^\\s*(${num})\\s*(<=|>=|<|>|:=|=|:|@)\\s*(.*?)\\s*$`);
  const singleValue = new RegExp(`^${num}$`);
  const bounds = new RegExp(`^${num}\\s*[-~～]\\s*${num}$`);
  const list = new RegExp(`^${num}(?:\\s*[,/|、]\\s*${num})*$`);
  function criteriaParts(text, allowRanges) {
    const parts = String(text).split(/[,，;；/、|]+/).map(s => s.trim());
    const token = new RegExp(`^${num}(?:\\s*[-~～]\\s*${num})?$`);
    if (!parts.length || parts.some(p => !p || !token.test(p) || (!allowRanges && !singleValue.test(p)))) return null;
    const criteria = TraceEngine.parseMixedLengthCriteria(parts.join(','));
    if (![...criteria.list,...criteria.ranges.flatMap(r=>[r.min,r.max])].every(Number.isFinite)) return null;
    return criteria.list.length || criteria.ranges.length ? criteria : null;
  }
  function lengthRule(text) {
    const raw = String(text).trim(), prefix = /^(list|mixed)\s*[:：]/i.exec(raw);
    const strict = /^strict-range:\s*([+]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][-+]?\d+)?)(?:\s*,\s*([+]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][-+]?\d+)?))?$/.exec(raw);
    if (strict) return {enabled:true,checkLen:true,lenMode:'range',lenMin:Number(strict[1]),lenMax:strict[2] == null ? NaN : Number(strict[2])};
    if (prefix) {
      const mode = prefix[1].toLowerCase(), criteria = criteriaParts(raw.slice(prefix[0].length),mode === 'mixed');
      return criteria ? {enabled:true,checkLen:true,lenMode:mode,lengths:criteria.list,lenRanges:criteria.ranges} : null;
    }
    const m = raw.match(lengthPattern);
    if (!m) return null;
    const a = Number(m[1]), b = m[2] == null ? a : Number(m[2]);
    if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
    return {enabled:true, lenMode:'range', lenMin:Math.min(a,b), lenMax:Math.max(a,b), checkLen:true};
  }
  function radiusRule(text) {
    const raw = String(text).trim(), prefix = /^(list|range)\s*[:：]/i.exec(raw);
    const strict = /^strict-range:\s*([+]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][-+]?\d+)?)(?:\s*,\s*([+]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][-+]?\d+)?))?$/.exec(raw);
    if (strict) return {checkRad:true,radMode:'range',radMin:Number(strict[1]),radMax:strict[2] == null ? NaN : Number(strict[2])};
    if (!prefix) {
      if (!/^(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][-+]?\d+)?$/.test(raw) || !Number.isFinite(Number(raw))) return null;
      return {checkRad:true,radMode:'min',radMin:Number(raw)};
    }
    const mode = prefix[1].toLowerCase(), criteria = criteriaParts(raw.slice(prefix[0].length),mode === 'range');
    if (!criteria) return null;
    if (mode === 'list' && criteria.list.length) return {checkRad:true,radMode:'list',radii:criteria.list};
    if (mode === 'range' && criteria.ranges.length === 1 && !criteria.list.length) return {checkRad:true,radMode:'range',radMin:criteria.ranges[0].min,radMax:criteria.ranges[0].max};
    return null;
  }
  function widthRules(text) {
    const parts = String(text).replace(/mil|mm/gi,'').split(/[;\n]+|,(?=\s*\d+(?:\.\d+)?\s*[:=<>~])/).map(x => x.trim()).filter(Boolean);
    if (!parts.length) return null;
    for (const part of parts) {
      const m = part.match(widthHead); if (!m || !(Number(m[1]) > 0)) return null;
      const value = m[3].replace(/\s+/g,'');
      const comparison = /^(?:<=|>=|<|>)/.exec(value);
      if (/^(?:<=|>=|<|>)$/.test(m[2]) && comparison) return null;
      const body = comparison ? value.slice(comparison[0].length) : value;
      if ((/^(?:<=|>=|<|>)$/.test(m[2]) || comparison) ? !singleValue.test(body) : !(bounds.test(body) || list.test(body))) return null;
    }
    const parsed = TraceEngine.parseWidthLengthRules(text);
    return parsed.length && parsed.every(r => Number.isFinite(r.width) && (r.mode === 'list' ? r.list.length && r.list.every(Number.isFinite) : Number.isFinite(r.mode === 'min' ? r.min : r.mode === 'max' ? r.max : r.min) && (r.mode !== 'range' || Number.isFinite(r.max)))) ? parsed : null;
  }
  function blocks(text) {
    return String(text).match(/^\s*Item\s+\d+[^\r\n]*<\s*(?:Trace(?:\s+Seg)?|Seg|Segment|Line(?:\s+Seg)?|Arc(?:\s+Seg)?)\s*>[^\r\n]*(?:[\s\S]*?)(?=^\s*Item\s+\d+\b|$(?![\s\S]))/gim) || [];
  }
  function geometryComplete(block, rec) {
    const declared = (block.match(/^\s*(?:Arc\s+seg|Line\s+seg|Seg|Segment)\s*:/gim) || []).length;
    if (!declared || declared !== rec.segs.length) return false;
    const lines = block.split(/\r?\n/).filter(line => /^\s*(?:Arc\s+seg|Line\s+seg|Seg|Segment)\s*:/i.test(line));
    const number = '[-+]?(?:\\d+(?:\\.\\d*)?|\\.\\d+)(?:[eE][-+]?\\d+)?';
    const segment = new RegExp('^\\s*(?:Arc\\s+seg|Seg)\\s*:\\s*xy\\s*\\[\\s*'+number+'\\s*,\\s*'+number+'\\s*\\]\\s*xy\\s*\\[\\s*'+number+'\\s*,\\s*'+number+'\\s*\\]\\s*Width\\s*\\(\\s*'+number+'\\s*\\)', 'i');
    if (lines.some(line => !segment.test(line))) return false;
    const centers = block.split(/\r?\n/).filter(line => /Center-xy\s*:/i.test(line));
    const center = new RegExp('Center-xy\\s*:\\s*\\[\\s*'+number+'\\s*,\\s*'+number+'\\s*\\]', 'i');
    if (centers.some(line => !center.test(line))) return false;
    return rec.segs.every(s => {
      if (![s.x1,s.y1,s.x2,s.y2,s.width,s.len].every(Number.isFinite) || s.width <= 0 || s.len < 0) return false;
      if (s.type !== 'arc') return true;
      if (![s.cx,s.cy,s.radius].every(Number.isFinite) || s.radius <= 0 || (s.dir !== 'CW' && s.dir !== 'CCW') || (s.x1 === s.x2 && s.y1 === s.y2)) return false;
      const tolerance = Math.max(0.01, s.radius * 0.00001);
      return Math.abs(Math.hypot(s.x1-s.cx,s.y1-s.cy)-s.radius) <= tolerance && Math.abs(Math.hypot(s.x2-s.cx,s.y2-s.cy)-s.radius) <= tolerance;
    });
  }
  function explicitLength(block) {
    const m = block.match(/^\s*Length\s*:\s*([^\s]+)/im);
    if (!m) return null;
    if (!/^[-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][-+]?\d+)?$/.test(m[1])) return NaN;
    const n = Number(m[1]); return Number.isFinite(n) && n >= 0 ? n : NaN;
  }
  // 差分与单条总长共用严格来源校验；缺少完整几何时不得用解析器兜底的 0。
  function safeLength(block, rec) {
    const explicit = explicitLength(block);
    if (explicit !== null) return explicit;
    if (!geometryComplete(block, rec)) return NaN;
    const lines = block.split(/\r?\n/).filter(line => /^\s*Seg\s+Length\s*:/i.test(line));
    if (!lines.length) return rec.segs.reduce((sum, seg) => sum + seg.len, 0);
    const values = lines.map(line => {
      const m = line.match(/^\s*Seg\s+Length\s*:\s*([-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][-+]?\d+)?)\s*$/i);
      return m ? Number(m[1]) : NaN;
    });
    if (values.length !== rec.segs.length || values.some(n => !Number.isFinite(n) || n < 0)) return NaN;
    return values.reduce((sum, value) => sum + value, 0);
  }
  // 保留源单位调用单项引擎，避免线宽序列的固定舍入精度随单位换算改变。
  function sourceRule(rule, scale) {
    const copy = Object.assign({},rule), factor = 1 / scale;
    ['lenMin','lenMax','radMin','radMax'].forEach(k => { if (copy[k] != null) copy[k] *= factor; });
    ['lengths','radii'].forEach(k => { if (copy[k]) copy[k] = copy[k].map(n => n * factor); });
    if (copy.lenRanges) copy.lenRanges = copy.lenRanges.map(r => ({min:r.min * factor,max:r.max * factor}));
    if (copy.widthLenRules) copy.widthLenRules = copy.widthLenRules.map(r => {
      const v = Object.assign({},r, {width:r.width * factor});
      ['min','max'].forEach(k => { if (v[k] != null) v[k] *= factor; });
      if (v.list) v.list = v.list.map(n => n * factor);
      return v;
    });
    return copy;
  }
  function result(rec, index, item, actual, ruleText, violation, suffix, scale = 1) {
    const pass = !violation;
    return {id:`trace_item_${index}_${suffix}`, category:'trace', categoryName:'走线检查', target:rec.net,
      targetType:rec.table ? '表格记录' : '走线 Item', noGeometry:Boolean(rec.table), layer:rec.layer, item, actual, rule:ruleText, pass,
      deviation:pass ? '符合' : '不符合', reason:pass ? '符合当前规则' : scale === 1 ? violation.reasons.join('；') : '实测值不符合规则，详见实测值与规则列',
      objId:Number(rec.item) || rec.item};
  }
  function evaluate(rec, rule, switches, scale, source, tol) {
    const checkRule = Object.assign({layer:rec.layer,enabled:true}, source ? rule : sourceRule(rule,scale));
    return TraceEngine.runChecks([rec],[checkRule],null,Object.assign({tol,checkWidth:false,checkLen:false,checkWidthLen:false,checkRad:false}, switches)).recViol.get(rec.idx);
  }
  // 与单项页逐 Item 使用同一线宽引擎；不让解析器丢掉的损坏线段制造通过。
  function checkWidth(block, rec, rule, index, out) {
    const criterion = String(rule.combos || '').trim();
    if (!unifiedValidWidthCombos(criterion)) { out.pending++; return; }
    if (block != null) {
      const declared = (block.match(/^\s*(?:Arc\s+seg|Line\s+seg|Seg|Segment)\s*:/gim) || []).length;
      if (!declared || declared !== rec.segs.length || rec.segs.some(s => !Number.isFinite(s.width) || s.width <= 0)) { out.pending++; return; }
    }
    const seq = TraceEngine.extractWidthSeq(rec);
    if (seq.some(n=>!Number.isFinite(n) || n <= 0)) { out.pending++; return; }
    if (!seq.length) { out.pending++; return; }
    const original = UnifiedTraceSingleImport.sourceCriterion(rule,'combos',out.scale);
    if (out.scale !== 1 && tolerance() === 0 && original == null) { out.pending++; return; }
    const combos = TraceEngine.parseWidthCombos(original ?? criterion).map(c => original == null
      ? Object.assign({},c,{seq:c.seq.map(n => n / out.scale)}) : c);
    const tol = UnifiedTraceSingleImport.sourceTolerance(rule,out.scale,tolerance());
    const checked = TraceEngine.checkWidthCombos(seq,combos,tol);
    out.checks.push(result(rec,index,'出线层线宽组合顺序',seq.map(n=>fmt(n*out.scale)).join('-'),criterion,
      checked.pass ? null : {reasons:[`线宽组合不符合：${checked.mutationReason || criterion}`]},'width',out.scale));
  }
  function checkLength(block, rec, rule, index, out) {
    const criterion = String(rule.lenRange ?? '').trim(); if (!criterion) return;
    const original = UnifiedTraceSingleImport.sourceCriterion(rule,'lenRange',out.scale);
    const parsed = lengthRule(original ?? criterion), length = block == null ? rec.length : safeLength(block,rec);
    if (!parsed || !Number.isFinite(length) || length < 0 || (out.scale !== 1 && tolerance() === 0 && original == null)) { out.pending++; return; }
    rec.length = length;
    const violation = evaluate(rec, parsed, {checkLen:true}, out.scale, original != null,
      UnifiedTraceSingleImport.sourceTolerance(rule,out.scale,tolerance()));
    out.checks.push(result(rec,index,'总线长',`${fmt(rec.length*out.scale)} mil`,criterion,violation,'length',out.scale));
  }
  function checkWidthLength(block, rec, rule, index, out) {
    const criterion = String(rule.specificRule ?? '').trim(); if (!criterion) return;
    const original = UnifiedTraceSingleImport.sourceCriterion(rule,'specificRule',out.scale);
    const rules = widthRules(original ?? criterion);
    const complete = block == null ? Number.isFinite(rec.length) && rec.length >= 0 && rec.widthsArr.length > 0 : geometryComplete(block,rec);
    if (!rules || !complete || (out.scale !== 1 && tolerance() === 0 && original == null)) { out.pending++; return; }
    const sourceTol = UnifiedTraceSingleImport.sourceTolerance(rule,out.scale,tolerance());
    rules.forEach((r,i) => {
      const sourceWidth = original == null ? r.width/out.scale : r.width;
      const matches = [...rec.widthLens.entries()].filter(([w]) => Math.abs(w-sourceWidth) <= sourceTol);
      if (!matches.length) return;
      const value = matches.reduce((sum,entry) => sum+entry[1],0);
      const violation = evaluate(rec,{widthLenRules:[r],checkWidthLen:true},{checkWidthLen:true},out.scale,original != null,sourceTol);
      const shownWidth = original == null ? r.width : r.width*out.scale;
      out.checks.push(result(rec,index,`线宽 ${fmt(shownWidth)} mil 累计长度`,`${fmt(value*out.scale)} mil`,criterion,violation,`widthlen_${i}`,out.scale));
    });
  }
  function checkRadius(block, rec, rule, index, out) {
    if (rule.minArc == null || String(rule.minArc).trim() === '') return;
    const raw = String(rule.minArc).trim();
    const original = UnifiedTraceSingleImport.sourceCriterion(rule,'minArc',out.scale);
    const parsed = radiusRule(original ?? raw);
    if (!parsed || (out.scale !== 1 && tolerance() === 0 && original == null)) { out.pending++; return; }
    if (block == null) { out.pending++; return; }
    const declaredArcs = (block.match(/^\s*Arc\s+seg\s*:/gim) || []).length;
    if (!declaredArcs) return;
    if (declaredArcs !== rec.arcCount || rec.segs.filter(s=>s.type==='arc').some(s=>!Number.isFinite(s.radius)||s.radius<=0)) { out.pending++; return; }
    rec.segs.filter(s=>s.type==='arc').forEach((s,i) => {
      const isolated = Object.assign({},rec,{radiiArr:[s.radius]});
      const violation = evaluate(isolated,parsed,{checkRad:true},out.scale,original != null,
        UnifiedTraceSingleImport.sourceTolerance(rule,out.scale,tolerance()));
      const min = original == null ? parsed.radMin : parsed.radMin * out.scale;
      out.checks.push(result(rec,index,parsed.radMode === 'min' ? '最小圆弧半径' : '圆弧半径',`${fmt(s.radius*out.scale)} mil`,parsed.radMode === 'min' ? `≥ ${fmt(min)} mil` : raw,violation,`arc_${i}`,out.scale));
    });
  }
  function checkRecord(block,rec,index,out) {
    let rule;
    try { rule = State.rules.traceSingle ? UnifiedTraceSingleImport.activeRule(rec.layer,State.rules.traceSingle) : findUnifiedTraceLayerRule(rec.layer,State.rules.traceLayers); }
    catch (_) { out.pending++; return; }
    if (!rule || ['lenMode','radMode','checkWidth','checkLen','checkWidthLen','checkRad','enabled'].some(k => Object.prototype.hasOwnProperty.call(rule,k))) { out.pending++; return; }
    if (rule.enabledCriteria) {
      if (!rule.combos && !rule.lenRange && !rule.specificRule && rule.minArc == null) { out.pending++; return; }
      if (rule.combos) checkWidth(block,rec,rule,index,out);
    } else checkWidth(block,rec,rule,index,out);
    checkLength(block,rec,rule,index,out); checkWidthLength(block,rec,rule,index,out); checkRadius(block,rec,rule,index,out);
  }
  function runTable(table,scale=1) {
    const out={checks:[],pending:table.pending,recognized:table.records.length,lengths:new Map(),scale};
    table.records.forEach((rec,index)=>{
      const key=JSON.stringify([String(rec.item),rec.net,rec.layer]);
      if (!out.lengths.has(key)) out.lengths.set(key,[]);
      out.lengths.get(key).push(rec.length);
      if (!rec.layer) return;
      checkRecord(null,rec,index,out);
    });
    if (!table.records.length && !out.pending) out.pending++;
    return out;
  }
  function run(text, parsedTraces, scale = 1) {
    const source = blocks(text), out = {checks:[],pending:0,recognized:source.length,lengths:new Map(),scale};
    const keys = new Map();
    (parsedTraces || []).forEach(t => { const k = JSON.stringify([String(t.id),t.net,t.layer]); keys.set(k,(keys.get(k) || 0)+1); });
    if (source.length !== (parsedTraces || []).length) out.pending++;
    source.forEach((block,index) => {
      const rec = TraceEngine.parseBlockText(block)[0];
      if (!rec || !rec.net || !rec.layer) { out.pending++; return; }
      const key = JSON.stringify([String(rec.item),rec.net,rec.layer]), count = keys.get(key) || 0;
      if (!out.lengths.has(key)) out.lengths.set(key,[]);
      out.lengths.get(key).push(safeLength(block,rec));
      if (!count) out.pending++; else keys.set(key,count-1);
      checkRecord(block,rec,index,out);
    });
    return out;
  }
  return {run,runTable,lengthRule,radiusRule,widthRules,geometryComplete};
})();
