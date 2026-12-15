/* ============================================================================
 * unified-data-ingest.js —— 四类 TXT 数据导入框：选择、拖拽、追加、清空
 * 综合一体化工作台的页面包，经典脚本，函数与状态挂在全局作用域
 * ========================================================================== */
// 四分类导入：走线另支持分隔表格与粘贴。
const DATA_CAT_PENDING = Object.create(null);

// 各数据框的所有追加文件共用一个源单位；规则及结果仍以 mil 为准。
function unifiedDataUnit(category) {
  const unit = $(`dataUnit_${category}`)?.value;
  const allowed = category === 'trace' ? ['mil','micron','mm','inch','cm'] : category === 'constraint' ? ['mil','micron','mm'] : ['mil','micron','mm','inch','cm'];
  return allowed.includes(unit) ? unit : '';
}
function onUnifiedDataUnitChange(category) {
  cancelCategoryReads(category);
  UnifiedRunSafety.invalidate('数据源单位已更改，请核对同框文件并重新检查');
  State.elements = {vias:[],traces:[],shapes:[],layers:[]};
  renderDataIngestionBoxes(); renderCanvas();
}


function cancelCategoryReads(catKey) {
  DATA_CAT_PENDING[catKey] = [];
}

function flushCategoryReads(catKey) {
  const queue = DATA_CAT_PENDING[catKey];
  while (queue && queue.length && queue[0].ready) {
    const job = queue.shift();
    if (job.error) alert(job.error.message || '读取 .txt 文件失败');
    else applyCategoryTxtData(catKey, job.text, job.names, job.bytes, job.append);
  }
}

const DATA_CAT_META = {
  trace:      { label: '① 走线检查数据', color: '#2563eb' },
  constraint: { label: '② 约束检查数据', color: '#7c3aed' },
  dfmFanout:  { label: '③ DFM 与扇出方案数据', color: '#0d9488' },
  pour:       { label: '④ 铜皮检查数据', color: '#d97706' }
};

function formatFileBytes(bytes) {
  if (!bytes || bytes <= 0) return '0 KB';
  if (bytes >= 1024 * 1024) return (bytes / 1024 / 1024).toFixed(2) + ' MB';
  return Math.max(0.1, bytes / 1024).toFixed(1) + ' KB';
}

function summarizeCategoryElements(catKey, text) {
  if (!text || !text.trim()) return '';
  if (catKey === 'trace' && UnifiedTraceTable.looksLike(text)) return '分隔表格 · 请核对字段映射（无空间几何）';
  if (typeof PourChecker !== 'undefined' && PourChecker.parsePcbElements) {
    const p = PourChecker.parsePcbElements(text);
    if (catKey === 'trace') return `${p.traces.length} 走线段 · ${p.layers.length} 层`;
    if (catKey === 'constraint') return `${p.vias.length} 过孔 · ${p.shapes.length} 块铜皮/反焊盘`;
    if (catKey === 'dfmFanout') return `${p.vias.length} 过孔 · ${p.traces.length} 走线段`;
    if (catKey === 'pour') return `${p.shapes.length} 铜皮 · ${p.vias.length} 孔 · ${p.traces.length} 线段`;
  }
  return `文本长度 ${text.length} 字符`;
}

function renderDataIngestionBoxes() {
  const keys = ['trace', 'constraint', 'dfmFanout', 'pour'];
  let loadedCount = 0;

  keys.forEach(k => {
    const slot = State.dataInputs[k] || { text: '', fileNames: [], totalBytes: 0, statsText: '' };
    const meta = DATA_CAT_META[k];
    const hasData = Boolean(slot.text && slot.text.trim());
    if (hasData) loadedCount++;

    const boxEl = $(`dataBox_${k}`);
    const badgeEl = $(`badgeData_${k}`);
    const statusEl = $(`statusData_${k}`);
    const metaEl = $(`metaData_${k}`);
    const btnAppend = $(`btnAppend_${k}`);
    const btnClear = $(`btnClear_${k}`);

    if (boxEl && boxEl.classList) {
      if (hasData) boxEl.classList.add('loaded');
      else boxEl.classList.remove('loaded');
    }
    if (badgeEl) {
      badgeEl.textContent = hasData ? ' 已导入' : '未导入';
      badgeEl.style.background = hasData ? '#dcfce7' : '#e3e8ef';
      badgeEl.style.color = hasData ? '#15803d' : '#475569';
    }
    if (statusEl) {
      if (hasData) {
        const fLabel = (slot.fileNames && slot.fileNames.length) ? slot.fileNames.join(' + ') : '已导入 TXT 数据';
        statusEl.textContent = fLabel;
        statusEl.style.color = '#0f172a';
      } else {
        statusEl.textContent = k === 'trace' ? '点击选择或拖拽走线文件至此' : '点击选择或拖拽 .txt 文件至此';
        statusEl.style.color = meta.color;
      }
    }
    if (metaEl) {
      if (hasData) {
        const sizePart = slot.totalBytes > 0 ? ` (${formatFileBytes(slot.totalBytes)})` : '';
        metaEl.textContent = `${slot.statsText || summarizeCategoryElements(k, slot.text)}${sizePart}`;
        metaEl.style.color = '#15803d';
      } else {
        metaEl.textContent = k === 'trace' ? 'TXT / CSV / LOG / REP，表格须同表头' : '仅 .txt，可多选合并';
        metaEl.style.color = '#94a3b8';
      }
    }
    if (btnAppend && btnAppend.style) btnAppend.style.display = hasData ? 'inline-flex' : 'none';
    if (btnClear && btnClear.style) btnClear.style.display = hasData ? 'inline-flex' : 'none';
  });

  UnifiedTraceTable.render(State.dataInputs.trace.text);
  const sumEl = $('lblDataSummary');
  if (sumEl) {
    const el = State.elements || { vias: [], traces: [], shapes: [] };
    sumEl.textContent = `已导入模块: ${loadedCount} / 4 类 | 汇总元素: ${el.vias.length} 孔 | ${el.traces.length} 走线段 | ${el.shapes.length} 铜皮`;
  }
}

function initDragAndDrop() {
  ['trace', 'constraint', 'dfmFanout', 'pour'].forEach(catKey => {
    const zone = $(`dropZone_${catKey}`);
    if (!zone || !zone.addEventListener) return;

    ['dragenter', 'dragover'].forEach(evName => {
      zone.addEventListener(evName, e => {
        e.preventDefault();
        e.stopPropagation();
        zone.classList.add('dragover');
      });
    });

    ['dragleave', 'drop'].forEach(evName => {
      zone.addEventListener(evName, e => {
        e.preventDefault();
        e.stopPropagation();
        zone.classList.remove('dragover');
      });
    });

    zone.addEventListener('drop', e => {
      const files = e.dataTransfer ? e.dataTransfer.files : null;
      if (files && files.length > 0) {
        readCategoryTxtFiles(catKey, files, false);
      }
    });
  });
  renderDataIngestionBoxes();
}

function handleCategoryTxtUpload(catKey, e, appendMode = false) {
  const files = e && e.target ? e.target.files : null;
  if (files && files.length > 0) {
    readCategoryTxtFiles(catKey, files, appendMode);
  }
  if (e && e.target) e.target.value = '';
}

function readCategoryTxtFiles(catKey, fileList, appendMode = false) {
  if (!State.dataInputs[catKey]) return;
  const allFiles = Array.from(fileList || []);
  const txtFiles = allFiles.filter(f => (catKey === 'trace' ? /\.(?:txt|csv|log|rep)$/i : /\.txt$/i).test(String(f.name || '')));
  if (txtFiles.length === 0) {
    alert(catKey === 'trace' ? '走线支持 .txt、.csv、.log、.rep 文件' : '仅支持 .txt 文件');
    return;
  }
  if (txtFiles.length < allFiles.length && typeof showToast === 'function') {
    showToast(`已过滤不支持的文件，仅读取 ${txtFiles.length} 个文件`, false);
  }

  // 替换/清空会作废旧读取；追加按用户操作顺序提交，不能按 IO 完成顺序覆盖。
  if (!appendMode || !DATA_CAT_PENDING[catKey]) cancelCategoryReads(catKey);
  const queue = DATA_CAT_PENDING[catKey];
  const job = { append: appendMode, ready: false, tableSettings: catKey === 'trace' ? UnifiedTraceTable.settings() : '' };
  queue.push(job);
  const finish = (results, error) => {
    if (DATA_CAT_PENDING[catKey] !== queue) return;
    job.error = error;
    let combined = null;
    if (results && catKey === 'trace' && results.some(r=>UnifiedTraceTable.looksLike(r.text)) && job.tableSettings !== UnifiedTraceTable.settings()) {
      job.error=new Error('读取期间表格解析方式已改变，请重新导入'); results=null;
    }
    if (results && catKey === 'trace' && results.length > 1 && results.some(r=>UnifiedTraceTable.looksLike(r.text))) {
      try { combined=UnifiedTraceTable.combine(results.map(r=>r.text)); }
      catch (e) { job.error=e; results=null; }
    }
    if (results) {
      job.text = combined == null ? results.map(r => r.text).join('\n') : combined;
      job.names = results.map(r => r.name);
      job.bytes = results.reduce((sum, r) => sum + r.size, 0);
    }
    job.ready = true;
    flushCategoryReads(catKey);
  };
  if (txtFiles.every(f => typeof f.content === 'string')) {
    finish(txtFiles.map(f => ({ name: f.name || 'data.txt', size: f.size || f.content.length, text: f.content })));
    return;
  }
  Promise.all(txtFiles.map(file => new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = ev => {
      try { resolve({ name: file.name, size: file.size || 0, text: decodeTxt(ev.target.result).text }); }
      catch (error) { reject(error); }
    };
    reader.onerror = () => reject(new Error(`读取文件 ${file.name} 失败`));
    reader.onabort = () => reject(new Error(`读取文件 ${file.name} 已取消`));
    reader.readAsArrayBuffer(file);
  }))).then(results => finish(results), error => finish(null, error));
}

function applyCategoryTxtData(catKey, text, names, bytes, appendMode = false) {
  const prev = State.dataInputs[catKey];
  let mergedText = (appendMode && prev && prev.text) ? (prev.text + '\n' + text) : text;
  if (catKey === 'trace' && appendMode && prev && prev.text && (UnifiedTraceTable.looksLike(prev.text) || UnifiedTraceTable.looksLike(text))) {
    try { mergedText=UnifiedTraceTable.combine([prev.text,text]); }
    catch (e) { alert(e.message); return; }
  }
  const mergedNames = (appendMode && prev && prev.fileNames && prev.fileNames.length)
    ? prev.fileNames.concat(names)
    : names;
  const mergedBytes = (appendMode && prev ? (prev.totalBytes || 0) : 0) + (bytes || 0);

  State.dataInputs[catKey] = {
    text: mergedText,
    fileNames: mergedNames,
    totalBytes: mergedBytes,
    statsText: summarizeCategoryElements(catKey, mergedText)
  };

  renderDataIngestionBoxes();
  if (typeof showToast === 'function') {
    showToast(`已导入 ${DATA_CAT_META[catKey].label} (${names.join(', ')})，正在执行检查...`);
  }
  runMasterInspection();
}

function clearCategoryData(catKey, ev) {
  if (ev && ev.stopPropagation) ev.stopPropagation();
  if (!State.dataInputs[catKey]) return;
  cancelCategoryReads(catKey);
  State.dataInputs[catKey] = { text: '', fileNames: [], totalBytes: 0, statsText: '' };

  const anyLeft = ['trace', 'constraint', 'dfmFanout', 'pour'].some(k => Boolean(State.dataInputs[k].text && State.dataInputs[k].text.trim()));
  if (anyLeft) {
    runMasterInspection();
  } else {
    clearUnifiedData();
  }
}

// 兼容旧接口名称：默认映射到 DFM与扇出数据框（仅接收 .txt）
function handleDataFileUpload(e) {
  handleCategoryTxtUpload('dfmFanout', e, false);
}

// 综合全套样本数据 (分别载入四类 TXT 数据框并执行全量体检)

function clearUnifiedData() {
  ['trace', 'constraint', 'dfmFanout', 'pour'].forEach(k => {
    cancelCategoryReads(k);
    State.dataInputs[k] = { text: '', fileNames: [], totalBytes: 0, statsText: '' };
  });
  State.rawText = '';
  State.elements = { vias: [], traces: [], shapes: [], layers: [] };
  State.allChecks = [];
  State.reviewedSet.clear();
  State.canvas.activeReviewCheckId = null;
  State.canvas.highlightTarget = null;
  if ($('unifiedCanvasReviewBox')) $('unifiedCanvasReviewBox').style.display = 'none';
  State.results = {
    trace:  { pass: true, checks: [], score: 100, hasData: false },
    copper: { pass: true, checks: [], score: 100, hasData: false },
    dfm:    { pass: true, checks: [], score: 100, hasData: false },
    fanout: { pass: true, checks: [], score: 100, hasData: false },
    pour:   { pass: true, checks: [], score: 100, hasData: false }
  };
  if ($('kpiViaCount')) $('kpiViaCount').textContent = '0';
  if ($('kpiTraceCount')) $('kpiTraceCount').textContent = '0';
  if ($('kpiShapeCount')) $('kpiShapeCount').textContent = '0';
  renderDataIngestionBoxes();
  updateMasterKPIs();
  renderDashboard();
  renderMasterDefectsTable();
  renderModularViews();
  safeRAF(() => renderCanvas());
}

