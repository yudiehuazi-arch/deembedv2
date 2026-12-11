/* 综合 DFM 按 Padstack 覆盖尺寸；名称精确匹配，未设置尺寸沿用默认。 */
const UnifiedDfmPadstack = (() => {
  function normalize(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('Padstack 尺寸规则必须是对象');
    return Object.entries(raw).map(([name, rule]) => {
      if (!name.trim() || name.trim() !== name || !rule || typeof rule !== 'object' || Array.isArray(rule)) throw new Error('Padstack 名称或规则无效');
      if (Object.keys(rule).some(key => !['padDiameter','firstDrill'].includes(key))) throw new Error(`${name} 包含不支持的 Padstack 字段`);
      const row = {name, padDiameter:'', firstDrill:''};
      for (const key of ['padDiameter','firstDrill']) {
        const value = rule[key];
        if (value == null || value === '') continue;
        if (!Number.isFinite(Number(value)) || Number(value) <= 0) throw new Error(`${name} ${key} 必须大于零`);
        row[key] = String(Number(value));
      }
      if (!row.padDiameter && !row.firstDrill) throw new Error(`${name} 至少设置一项尺寸`);
      return row;
    });
  }
  function capture() {
    const out = Object.create(null);
    for (const row of State.rules.dfmPadstackRules) {
      const name = String(row.name || '').trim();
      if (!name) throw new Error('Padstack 名称不能为空');
      if (Object.prototype.hasOwnProperty.call(out,name)) throw new Error(`Padstack 名称重复: ${name}`);
      const rule = {};
      for (const key of ['padDiameter','firstDrill']) {
        const raw = row[key];
        if (raw == null || String(raw).trim() === '') continue;
        if (!Number.isFinite(Number(raw)) || Number(raw) <= 0) throw new Error(`${name} ${key} 必须大于零`);
        rule[key] = Number(raw);
      }
      if (!Object.keys(rule).length) throw new Error(`${name} 至少设置一项尺寸`);
      out[name] = rule;
    }
    return out;
  }
  function render() {
    const body = $('unifiedPadstackBody'); if (!body) return;
    body.innerHTML = State.rules.dfmPadstackRules.map((r,i) => `<tr>
      <td><input type="text" data-no-persist value="${escHtml(r.name)}" oninput="UnifiedDfmPadstack.update(${i},'name',this.value)"></td>
      <td><input type="number" data-no-persist min="0" step="any" value="${escHtml(r.padDiameter)}" oninput="UnifiedDfmPadstack.update(${i},'padDiameter',this.value)"></td>
      <td><input type="number" data-no-persist min="0" step="any" value="${escHtml(r.firstDrill)}" oninput="UnifiedDfmPadstack.update(${i},'firstDrill',this.value)"></td>
      <td><button type="button" class="btn danger small" onclick="UnifiedDfmPadstack.remove(${i})">删除</button></td></tr>`).join('');
  }
  function update(i,key,value) { State.rules.dfmPadstackRules[i][key] = value; }
  function add() { State.rules.dfmPadstackRules.push({name:'',padDiameter:'',firstDrill:''}); render(); }
  function remove(i) { State.rules.dfmPadstackRules.splice(i,1); render(); }
  return {normalize,capture,render,update,add,remove};
})();
