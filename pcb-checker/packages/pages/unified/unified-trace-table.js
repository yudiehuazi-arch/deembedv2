/* 走线表格映射。只使用原始列值，不构造坐标或圆弧。 */
const UnifiedTraceTable = (() => {
  const columns = [['net','网络'],['layer','层'],['width','线宽'],['length','线长']];
  let previousText = null, grid = null;
  function looksLike(text) {
    if (!text || /^\s*Item\s+\d+\b/im.test(text) || TraceEngine.isBlockFormat(text)) return false;
    return String(text).split(/\r?\n/).filter(s=>s.trim()).some(line => /[,;|\t]/.test(line) || line.trim().split(/\s+/).length >= 2);
  }
  function delimiter(text) {
    const raw = $('traceTableDelim').value;
    return raw === 'auto' ? TraceEngine.detectDelimiter(text) : raw === 'tab' ? '\t' : raw === 'space' ? ' ' : raw;
  }
  function configure(text) {
    grid = TraceEngine.parseDelimited(text,delimiter(text),$('traceTableHeader').checked);
    const auto = TraceEngine.autoMapColumns(grid.headers);
    columns.forEach(([key]) => {
      const sel=$('traceMap_'+key); sel.replaceChildren();
      const empty=document.createElement('option');empty.value='';empty.textContent='未选择';sel.appendChild(empty);
      grid.headers.forEach((name,i)=>{const opt=document.createElement('option');opt.value=String(i);opt.textContent=name || `列${i+1}`;sel.appendChild(opt);});
      sel.value=auto[key] >= 0 ? String(auto[key]) : '';
    });
    $('traceTableSummary').textContent=`${grid.rows.length} 行；请核对映射。表格无坐标和圆弧；不支持 CSV 引号转义。`;
  }
  function render(text) {
    const box=$('traceTableEditor'); if (!box) return;
    text=String(text || '').trim();
    const active=looksLike(text);box.hidden=!active;
    if (!active) {previousText=null;grid=null;return;}
    if (previousText !== text) {previousText=text;configure(text);}
  }
  function reparse() {
    const text=String(State.dataInputs.trace.text || '').trim();if (!looksLike(text)) return;
    previousText=text;configure(text);UnifiedRunSafety.invalidate('走线表格解析方式已更改，请重新检查');
  }
  function mappingChanged() { UnifiedRunSafety.invalidate('走线表格字段映射已更改，请重新检查'); }
  function strictNumber(raw, value) {
    const text=String(raw ?? '').trim();
    return /^[-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][-+]?\d+)?$/.test(text) && Number.isFinite(Number(text)) && Number(text)===value;
  }
  function read(text) {
    text=String(text || '').trim();
    if (previousText !== text || !grid) render(text);
    const map=Object.fromEntries(columns.map(([key])=>{const value=$('traceMap_'+key).value;return [key,value === '' ? -1 : Number(value)];}));
    if (map.net < 0 || map.layer < 0 || new Set(Object.values(map).filter(i=>i>=0)).size !== Object.values(map).filter(i=>i>=0).length) {
      $('traceTableSummary').textContent='请选择不同的网络、层字段，并核对线宽和线长映射；当前未检查';
      return {records:[],traces:[],pending:1};
    }
    // 单项解析器不支持 CSV 引号转义；拒绝含引号行，避免错列后误判。
    const safeRows=grid.rows.filter(row=>!row.fields.some(field=>/"/.test(field)) && row.fields.length === grid.headers.length);
    const records=TraceEngine.recordsFromGrid({headers:grid.headers,rows:safeRows},map), byLine=new Map(safeRows.map(row=>[row.line,row]));
    let pending=grid.rows.length-records.length;
    records.forEach(rec=>{
      const row=byLine.get(rec.line), raw=key=>map[key] >= 0 ? row.fields[map[key]] : '';
      rec.item='table:'+rec.line;rec.table=true;
      if (!rec.layer) pending++;
      if (!strictNumber(raw('width'),rec.widthsArr[0]) || rec.widthsArr[0] <= 0) {
        rec.widths=new Map();rec.widthsArr=[];rec.widthSeq=[];rec.widthLens=new Map();
      }
      if (!strictNumber(raw('length'),rec.length) || rec.length < 0) {rec.length=NaN;rec.widthLens=new Map();}
    });
    $('traceTableSummary').textContent=`${grid.rows.length} 行，识别 ${records.length} 行，跳过 ${grid.rows.length-records.length} 行；缺失或无效值按规则计入未检查。表格无坐标和圆弧；不支持 CSV 引号转义。`;
    const traces=records.map(rec=>({id:rec.item,net:rec.net,layer:rec.layer}));
    return {records,traces,pending};
  }
  function paste() {
    const text=$('tracePasteText').value;
    if (!text.trim()) {alert('请先粘贴走线文本');return;}
    cancelCategoryReads('trace');applyCategoryTxtData('trace',text,['粘贴文本'],text.length,false);
  }
  return {looksLike,render,reparse,mappingChanged,read,paste};
})();
