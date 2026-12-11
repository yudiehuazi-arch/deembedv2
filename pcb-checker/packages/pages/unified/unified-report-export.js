/* ============================================================================
 * unified-report-export.js —— 综合缺陷报告 CSV / Excel / 文本导出
 * 综合一体化工作台的页面包，经典脚本，函数与状态挂在全局作用域
 * ========================================================================== */
function unifiedPourPendingMessages() {
  const pour = State.results.pour;
  return [pour.unchecked ? (pour.uncheckedReason || '没有可判定的铜皮检查项') : '',
    pour.uncheckedReferences ? `${pour.uncheckedReferences} 条走线无参考层规则` : ''].filter(Boolean);
}
function unifiedUncheckedModules() {
  return [['trace', '走线检查'], ['copper', '约束检查'], ['dfm', '加工能力检查'], ['fanout', '扇出检查']]
    .filter(([key]) => State.results[key].unchecked || (key === 'trace' && State.results.trace.uncheckedCount))
    .map(([key, name]) => ({ name, reason: State.results[key].uncheckedReason || '没有可判定的检查项' }));
}
function unifiedCopperPending() {
  const r = State.results.copper;
  return r.uncheckedCount && !r.unchecked ? `${r.uncheckedCount} 个信号孔无连接记录，Padstack 层名未检查` : '';
}
function exportUnifiedCSV() {
  UnifiedRunSafety.verify();
  const headers = ['检查类别,目标对象/网络,物理层,检查项目,实测值,约束规则值,判定结果,复核状态,缺陷原因分析'];
  const quote = value => `"${String(value ?? '').replace(/"/g, '""')}"`;
  const rows = State.allChecks.map(c => [c.categoryName, c.target, c.layer, c.item, c.actual, c.rule,
    c.pass ? '符合' : '不符合', State.reviewedSet.has(c.id) ? '已复核' : '未复核', c.reason].map(quote).join(','));
  unifiedUncheckedModules().forEach(({name, reason}) => rows.push([name, '', '', '未检查', '', '', '未检查', '', reason].map(quote).join(',')));
  if (unifiedCopperPending()) rows.push(['约束检查', '', '', 'Padstack 层名', '', '', '未检查', '', unifiedCopperPending()].map(quote).join(','));
  if (State.results.pour.unchecked) rows.push(['铜皮检查', '', '', '无可判定项目', '', '', '未检查', '', State.results.pour.uncheckedReason || '检查数据没有匹配的规则或对象'].map(quote).join(','));
  if (State.results.pour.uncheckedReferences) rows.push(['铜皮检查', '', '', '参考层规则未配置', '', '', '未检查', '', `${State.results.pour.uncheckedReferences} 条走线无参考层规则`].map(quote).join(','));
  openModal('导出全量综合检查报告 (CSV)', headers.concat(rows).join('\n'), 'PCB_综合体检分析全量清单.csv');
}

function copyUnifiedReportText() {
  UnifiedRunSafety.verify();
  const fails = State.allChecks.filter(c => !c.pass);
  const text = [
    `【PCB 综合体检工程总结报告】`,
    `总检查项: ${State.allChecks.length} 项 | 检出缺陷: ${fails.length} 项`,
    `综合健康分: ${$('kpiHealthScore')?.textContent || '未评估'}`,
    ...unifiedPourPendingMessages().map(message => `铜皮未检查: ${message}`),
    ...unifiedUncheckedModules().map(({name, reason}) => `${name}未检查: ${reason}`),
    ...(unifiedCopperPending() ? [`约束检查未检查: ${unifiedCopperPending()}`] : []),
    `----------------------------------------`,
    `【不符合缺陷明细】:`,
    ...fails.map((f, i) => `${i + 1}. [${f.categoryName}] ${f.target} (${f.layer}) - ${f.item} 实测 ${f.actual} vs 规则 ${f.rule} (原因: ${f.reason})`)
  ].join('\n');
  copyTextToClipboard(text, '综合工程总结报告已复制到剪贴板');
}

function exportUnifiedExcel() {
  UnifiedRunSafety.verify();
  const csvHeaders = ['检查类别', '目标对象', '物理层', '检查项', '实测值', '规则要求', '判定状态', '工程原因分析与修改建议'];
  const csvRows = State.allChecks.map(c => [
    c.categoryName, c.target, c.layer, c.item, c.actual, c.rule, c.pass ? '符合' : '不符合', c.reason
  ]);
  unifiedUncheckedModules().forEach(({name, reason}) => csvRows.push([name, '', '', '未检查', '', '', '未检查', reason]));
  if (unifiedCopperPending()) csvRows.push(['约束检查', '', '', 'Padstack 层名', '', '', '未检查', unifiedCopperPending()]);
  unifiedPourPendingMessages().forEach(message => csvRows.push(['铜皮检查', '', '', '未检查', '', '', '未检查', message]));
  const csvContent = [csvHeaders.join(',')].concat(csvRows.map(r => r.map(x => `"${String(x).replace(/"/g, '""')}"`).join(','))).join('\n');
  openModal('导出工程分析报告', csvContent, 'PCB_综合体检工程分析汇总表.csv');
}

