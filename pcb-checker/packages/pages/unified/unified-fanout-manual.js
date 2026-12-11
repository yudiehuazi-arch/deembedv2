/* 综合手动扇出方案：mil 坐标无损编辑，完整校验后才替换草稿。 */
const UnifiedFanoutManual = (() => {
  const number = '[-+]?(?:\\d+(?:\\.\\d*)?|\\.\\d+)(?:[eE][-+]?\\d+)?';
  const origin = new RegExp('^\\s*(?:Origin-xy|Location|xy)\\s*:\\s*\\[\\s*('+number+')\\s*,\\s*('+number+')\\s*\\]\\s*$', 'im');
  const drill = new RegExp('^\\s*Circle\\s+Drill\\s*:\\s*('+number+')(?:[ \\t]+(?:Plated|Non[- ]?Plated))?[ \\t]*$', 'im');
  function coordinate(value) {
    if (value == null || String(value).trim() === '') return NaN;
    return Number(value);
  }
  function validate(vias) {
    if (!Array.isArray(vias) || !vias.length) throw new Error('至少需要一个过孔');
    vias.forEach((v,i) => {
      if (!v || !Number.isFinite(coordinate(v.x)) || !Number.isFinite(coordinate(v.y))) throw new Error(`第 ${i+1} 孔坐标必须是有限数，单位 mil`);
      if (!String(v.padstack || '').trim() || /[\r\n]/.test(String(v.padstack))) throw new Error(`第 ${i+1} 孔缺少有效 Padstack`);
      if (v.drill != null && (!Number.isFinite(coordinate(v.drill)) || coordinate(v.drill) < 0)) throw new Error(`第 ${i+1} 孔钻径无效`);
    });
  }
  function parse(text) {
    const blocks = String(text || '').match(/^[ \t]*Item\s+\d+[^\r\n]*(?:\r?\n|$)[\s\S]*?(?=^[ \t]*Item\s+\d+\b|$(?![\s\S]))/gim) || [];
    if (!blocks.length) throw new Error('未识别到 Via Item');
    const headers = String(text).match(/^[ \t]*Item\b[^\r\n]*/gim) || [];
    if (headers.length !== blocks.length) throw new Error('存在无法识别的 Item，不能忽略');
    const vias = blocks.map((block,i) => {
      const first = block.split(/\r?\n/)[0];
      const xy = block.match(origin), pad = block.match(/^\s*Padstack\s+Name\s*:\s*([^\r\n]+?)\s*$/im), net = block.match(/^\s*Net\s*:\s*([^\r\n]+?)\s*$/im);
      const hasDrill = /^\s*Circle\s+Drill\s*:/im.test(block), dr = block.match(drill);
      if (!/<\s*Via\s*>/i.test(first) || !xy || !pad || !net || (hasDrill && !dr)) throw new Error(`第 ${i+1} 个 Item 不是完整 Via，需有效坐标、Padstack 和 Net`);
      const rawX = Number(xy[1]), rawY = Number(xy[2]), diameter = dr ? Number(dr[1]) : null;
      if (![rawX,rawY].every(Number.isFinite) || (diameter != null && (!Number.isFinite(diameter) || diameter < 0))) throw new Error(`第 ${i+1} 孔坐标或钻径无效`);
      const padstack = pad[1].trim(), netName = net[1].trim();
      const signal = FanoutChecker.isSignalVia({padstack,net:netName});
      const via = {id:`v_${i+1}`,rawX,rawY,x:rawX,y:rawY,padstack,net:netName,role:signal ? 'Signal' : 'GND',type:signal ? 'signal' : 'gnd'};
      if (diameter != null) via.drill = diameter;
      return via;
    });
    const base = vias.find(v => v.type === 'signal') || vias[0];
    vias.forEach(v => {v.x = v.rawX-base.rawX; v.y = v.rawY-base.rawY;});
    validate(vias); return vias;
  }
  function format(vias) {
    validate(vias);
    return vias.map((v,i) => {
      const signal = v.role === 'Signal' || v.type === 'signal';
      const existing = String(v.net || '').trim().replace(/[\r\n]/g, '');
      const net = existing && (signal ? !/GND/i.test(existing) : /GND/i.test(existing)) ? existing : (signal ? 'SIG' : 'GND');
      const dia = v.drill == null ? '' : `\n  Circle Drill: ${coordinate(v.drill)}`;
      return `Item ${i+1} < Via >\n  Origin-xy: [${coordinate(v.x)}, ${coordinate(v.y)}]\n  Padstack Name: ${v.padstack}\n  Net: ${net}${dia}`;
    }).join('\n');
  }
  return {parse,format,validate};
})();
