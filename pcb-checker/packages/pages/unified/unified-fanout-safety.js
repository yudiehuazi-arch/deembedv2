/* 方案库统一存储为 mil；禁止把未知单位当作 mil。 */
const UnifiedFanoutSafety = (() => {
  const units = ['mil','micron','mm','inch','cm'];
  function normalize(scheme) {
    if (!scheme || !Array.isArray(scheme.vias)) throw new Error('扇出方案缺少孔坐标');
    const unit = scheme.unit == null ? 'mil' : scheme.unit;
    if (!units.includes(unit)) throw new Error(`不支持的扇出方案单位: ${unit}`);
    if (!scheme.vias.length) throw new Error('扇出方案缺少孔坐标');
    const scale = FanoutChecker.fanoutUnitToMil(1, unit);
    const vias = scheme.vias.map(v => {
      if (!v || typeof v !== 'object') throw new Error('扇出孔数据无效');
      const number = (value, name) => {
        if ((typeof value !== 'string' && typeof value !== 'number') || String(value).trim() === '' || !Number.isFinite(Number(value) * scale)) throw new Error(`扇出孔${name}无效`);
        return Number(value) * scale;
      };
      const diameter = v.drill == null ? 0 : number(v.drill, '钻孔');
      if (diameter < 0) throw new Error('扇出孔钻孔不能为负数');
      const x = number(v.x, 'X'), y = number(v.y, 'Y');
      return Object.assign({}, v, {x, y, rawX:x, rawY:y, drill:diameter});
    });
    return Object.assign({}, scheme, {unit:'mil', vias});
  }
  function parseBatch(text, count, unit) {
    if (!units.includes(unit)) return [];
    const list = FanoutChecker.parseMultiSchemeTxt(text, count, unit);
    // 共享解析器可容错并跳过损坏的 Item；综合方案库导入不能静默保存部分孔。
    if (/^[ \t]*Item\b/im.test(text || '')) {
      const expected = UnifiedFanoutManual.parse(text);
      const actual = list.flatMap(s => s.vias);
      if (expected.length !== actual.length || expected.some((v,i) => {
        const a = actual[i];
        return !a || a.rawX !== v.rawX || a.rawY !== v.rawY || a.padstack !== v.padstack || a.net !== v.net || a.drill !== (v.drill == null ? 0 : v.drill);
      })) throw new Error('批量 TXT 存在未识别或有损的 Via，未导入；请检查每孔坐标、Padstack、Net 与钻径格式');
    } else {
      // 兼容坐标表，但数字开头的行不能被部分解析或忽略。
      const rows = String(text || '').split(/\r?\n/).map(line => line.trim()).filter(line => /^[+\-.\d]/.test(line) && !/^[~=-]+(?:\s*end\s*[~=-]*)?$/i.test(line) && !/^\d+[.、\s]+(?:方案|扇出方案|scheme)\b/i.test(line));
      const number = /^[-+]?(?:\d+(?:\.\d*)?|\.\d+)$/;
      const coords = rows.map(line => {
        const cols = line.split(/[,;\s]+/).filter(Boolean);
        if (cols.length < 2 || !number.test(cols[0]) || !number.test(cols[1])) throw new Error('坐标表存在无效行，未导入');
        return [Number(cols[0]),Number(cols[1])];
      });
      const actual = list.flatMap(s => s.vias);
      if (coords.length !== actual.length || coords.some((xy,i) => !actual[i] || xy[0] !== actual[i].rawX || xy[1] !== actual[i].rawY)) throw new Error('坐标表存在未识别或有损的行，未导入');
    }
    return list.map(s => {
      const scale = FanoutChecker.fanoutUnitToMil(1, unit);
      const raw = s.vias;
      const shifted = Math.max(...raw.map(v => Math.max(Math.abs(v.rawX), Math.abs(v.rawY)))) * scale > 200;
      const base = shifted ? (raw.find(v => v.type === 'signal') || raw[0]) : {rawX:0,rawY:0};
      return normalize(Object.assign({}, s, {vias:raw.map(v => Object.assign({}, v, {x:v.rawX-base.rawX, y:v.rawY-base.rawY}))}));
    });
  }
  return {normalize, parseBatch};
})();
