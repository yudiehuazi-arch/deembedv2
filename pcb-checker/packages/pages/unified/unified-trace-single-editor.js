/* 完整单项规则编辑：原单位与关闭项内容均保留，综合差分容差仍用 mil。 */
const UnifiedTraceSingleEditor = (() => {
  const fields = [['checkWidth','线宽'],['checkLen','线长'],['checkWidthLen','指定线宽'],['checkRad','半径']];
  const escape = value => escHtml(String(value ?? ''));
  const flag = (name,label,checked,scope) => `<label><input type="checkbox" data-scope="${scope}" data-field="${name}" ${checked ? 'checked' : ''}>${label}</label>`;
  const input = (name,value,scope) => `<input type="text" data-scope="${scope}" data-field="${name}" value="${escape(value)}" style="width:100%">`;
  function modes(name,value,scope,values) {
    const labels = {off:'不检查',list:'列表',range:'范围',mixed:'综合',min:'最小值'};
    return `<select data-scope="${scope}" data-field="${name}">${values.map(x=>`<option value="${x}" ${x===value?'selected':''}>${labels[x]}</option>`).join('')}</select>`;
  }
  function row(rule,index,def,unit) {
    const scope = def ? 'default' : String(index), disabled = def ? '默认规则' : input('layer',rule.layer,scope);
    return `<tr><td>${flag('enabled','启用',rule.enabled,scope)} ${disabled}</td>
      <td>${flag('checkWidth','检查',rule.checkWidth,scope)} ${input('widthsText',rule.widthsText,scope)}</td>
      <td>${flag('checkLen','检查',rule.checkLen,scope)} ${modes('lenMode',rule.lenMode,scope,['off','list','range','mixed'])} ${input('lenText',rule.lenText,scope)}</td>
      <td>${def ? '—' : `<input type="number" min="0" step="any" data-scope="${scope}" data-field="diffLayerTol" value="${escape(State.rules.traceLayers[index].diffLayerTol ?? '')}" placeholder="全局"> mil`}</td>
      <td>${flag('checkWidthLen','检查',rule.checkWidthLen,scope)} ${input('widthLensText',rule.widthLensText,scope)}</td>
      <td>${flag('checkRad','检查',rule.checkRad,scope)} ${modes('radMode',rule.radMode,scope,['off','list','range','min'])} ${input('radText',rule.radText,scope)}</td>
      <td>${def ? escape(unit) : `<button class="btn danger small" type="button" onclick="deleteTraceLayerRule(${index})">删除</button>`}</td></tr>`;
  }
  function render(tbody) {
    const snapshot = State.rules.traceSingle;
    if (!snapshot) return false;
    const globals = fields.map(([key,label])=>flag(key,label,snapshot[key],'global')).join(' ');
    const label = snapshot.unit === 'micron' ? 'µm' : snapshot.unit;
    tbody.innerHTML = `<tr><td colspan="7">单项规则源单位 ${escape(label)}；规则数值使用该单位，综合容差和差分使用 mil。总开关：${globals}</td></tr>` +
      snapshot.rules.map((rule,i)=>row(rule,i,false,label)).join('') + row(snapshot.def,0,true,label);
    tbody.oninput = update; tbody.onchange = update;
    return true;
  }
  function update(event) {
    const el=event.target, scope=el.dataset.scope, field=el.dataset.field, snapshot=State.rules.traceSingle;
    if (!snapshot || !scope || !field) return;
    const value=el.type==='checkbox' ? el.checked : el.value;
    if (scope==='global') {
      snapshot[field]=value;
      [...snapshot.rules,snapshot.def].forEach(rule => { rule[field]=value; });
      render(el.closest('tbody'));
    } else if (field==='diffLayerTol') State.rules.traceLayers[Number(scope)].diffLayerTol=value === '' ? null : Number(value);
    else {
      const target=scope==='default' ? snapshot.def : snapshot.rules[Number(scope)];
      if (!target) return;
      target[field]=value;
      if (fields.some(([key])=>key===field)) {
        snapshot[field]=[...snapshot.rules,snapshot.def].some(rule=>rule[field]);
        const master=el.closest('tbody').querySelector(`[data-scope="global"][data-field="${field}"]`);
        if (master) master.checked=snapshot[field];
      }
      if (field==='layer' && scope!=='default') State.rules.traceLayers[Number(scope)].layer=value;
    }
  }
  function fromSimple(row) {
    const rawLen=String(row.lenRange ?? '').trim(), rawRad=String(row.minArc ?? '').trim();
    if ((row.combos && !unifiedValidWidthCombos(row.combos)) || (rawLen && !UnifiedTraceMetrics.lengthRule(rawLen)) ||
        (row.specificRule && !UnifiedTraceMetrics.widthRules(row.specificRule)) || (rawRad && !UnifiedTraceMetrics.radiusRule(rawRad))) throw new Error('现有走线规则语法无效，请先修正');
    let lenMode='off',lenText='';
    if (rawLen) {
      const prefix=/^(list|mixed)\s*[:：]/i.exec(rawLen);
      if (prefix) { lenMode=prefix[1].toLowerCase();lenText=rawLen.slice(prefix[0].length); }
      else { const p=UnifiedTraceMetrics.lengthRule(rawLen);lenMode='range';lenText=`${p.lenMin},${p.lenMax}`; }
    }
    let radMode='off',radText='';
    if (rawRad) {
      const p=UnifiedTraceMetrics.radiusRule(rawRad);radMode=p.radMode;
      radText=radMode==='min' ? String(p.radMin) : radMode==='list' ? p.radii.join(',') : `${p.radMin},${p.radMax}`;
    }
    return {enabled:true,layer:String(row.layer || ''),checkWidth:Boolean(row.combos),widthsText:String(row.combos || ''),
      checkLen:Boolean(rawLen),lenMode,lenText,checkWidthLen:Boolean(row.specificRule),widthLensText:String(row.specificRule || ''),
      checkRad:Boolean(rawRad),radMode,radText};
  }
  function enable() {
    if (State.rules.traceSingle) return;
    try {
      const rows=State.rules.traceLayers.map(fromSimple), def=fromSimple({layer:''}); def.enabled=false;
      const tol=unifiedFanoutTolerance($('cfgTraceTol').value);
      if (tol === null) throw new Error('走线数值容差必须为有限非负数');
      if (State.rules.traceLayers.some(row=>row.source) && !confirm('切换后规则以 mil 编辑，源单位精度元数据不再使用；严格零容差可能需要重新确认。是否继续？')) return;
      const snapshot={kind:'pcb-trace-rules',version:4,rules:rows,def,tol,unit:'mil'};
      fields.forEach(([key])=>{snapshot[key]=[...rows,def].some(r=>r[key]);});
      State.rules.traceSingle=UnifiedTraceSingleImport.fullSnapshot(snapshot);
      renderRulesUI();
    } catch (error) { alert('无法切换完整规则：' + error.message); }
  }
  function add() {
    const snapshot=State.rules.traceSingle;
    const layer=`L_NEW_${snapshot.rules.length+1}`;
    snapshot.rules.push({enabled:true,layer,checkWidth:true,widthsText:'',checkLen:false,lenMode:'off',lenText:'',checkWidthLen:false,widthLensText:'',checkRad:false,radMode:'off',radText:''});
    State.rules.traceLayers.push({layer,combos:'',lenRange:'',specificRule:'',minArc:null,diffLayerTol:null});
  }
  return {render,add,enable};
})();
