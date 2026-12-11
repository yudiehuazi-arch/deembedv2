/* ============================================================================
 * unified-trace-analysis.js —— 走线线宽序列压缩与组合偏差分析
 * 综合一体化工作台的页面包，经典脚本，函数与状态挂在全局作用域
 * ========================================================================== */
function fmt(num) {
  const value = Number(num);
  return Number.isFinite(value) ? String(Number(value.toPrecision(12))) : '';
}

// 只补偿浮点计算舍入；显式零容差仍为严格相等。
function unifiedTraceWithinTolerance(a, b, tolerance) {
  if (![a, b, tolerance].every(Number.isFinite) || tolerance < 0) return false;
  const delta = Math.abs(a - b);
  if (tolerance === 0) return delta === 0;
  const rounding = Math.max(1, Math.abs(a), Math.abs(b), tolerance) * Number.EPSILON * 8;
  return delta <= tolerance + rounding;
}

// 走线规则按物理层号归属：02G01P、02IS01、L2、02 都表示 L2。
function unifiedTraceLayerAlias(layer) {
  const key = String(layer || '').trim().toUpperCase();
  if (!key) return '';
  if (key === 'TOP') return 'L1';
  const logical = key.match(/^L\s*0*(\d{1,3})$/);
  const numeric = key.match(/^0*(\d{1,3})$/);
  const allegro = key.match(/^0*(\d{1,3})(?=[A-Z])/);
  const match = logical || numeric || allegro;
  return match ? `L${parseInt(match[1], 10)}` : key;
}

function findUnifiedTraceLayerRule(layer, rules) {
  const list = Array.isArray(rules) ? rules : [];
  const exact = String(layer || '').trim().toUpperCase();
  const exactRules = list.filter(rule => exact && String(rule.layer || '').trim().toUpperCase() === exact);
  if (exactRules.length) return exactRules.length === 1 ? exactRules[0] : null;
  const alias = unifiedTraceLayerAlias(layer);
  const matches = list.filter(rule => alias && unifiedTraceLayerAlias(rule.layer) === alias);
  return matches.length === 1 ? matches[0] : null;
}

function unifiedTraceToleranceError(hasData) {
  if (!hasData) return '';
  if (unifiedFanoutTolerance($('cfgTraceTol')?.value) === null) return '走线数值容差必须是有限非负数，单位 mil';
  const layerOn = $('cfgCheckLayerDiff')?.checked !== false;
  const totalOn = $('cfgCheckTotalDiff')?.checked !== false;
  if (layerOn && unifiedFanoutTolerance($('cfgDiffLayerTol')?.value) === null) return '逐层差分容差必须是有限非负数，单位 mil';
  if (totalOn && unifiedFanoutTolerance($('cfgDiffTol')?.value) === null) return '总长差分容差必须是有限非负数，单位 mil';
  if (layerOn && (State.rules.traceLayers || []).some(r => r.diffLayerTol != null && unifiedFanoutTolerance(r.diffLayerTol) === null)) return '分层差分容差必须是有限非负数，单位 mil';
  return '';
}

// 禁止 parseFloat 截断脏规则后误判为合法线宽。
function unifiedValidWidthCombos(value) {
  const text = String(value || '').trim().replace(/\s+或\s+/g, ';').replace(/[，|\n]/g, ';').replace(/->/g, '→');
  if (!text) return false;
  const number = '(?:\\d+(?:\\.\\d*)?|\\.\\d+)';
  const sequence = new RegExp('^' + number + '(?:(?:\\s*[-→]\\s*|\\s+)' + number + ')*$');
  return text.split(/[,;]/).every(part => {
    const clean = part.trim();
    return sequence.test(clean) && clean.split(/[-→\s]+/).every(n => Number.isFinite(Number(n)) && Number(n) > 0);
  });
}

function compressWidthSequence(widths) {
  if (!widths || widths.length === 0) return [];
  const res = [];
  widths.forEach(w => {
    const num = typeof w === 'number' ? w : (typeof w === 'string' && w.trim() ? Number(w) : NaN);
    if (Number.isFinite(num)) {
      if (res.length === 0 || !unifiedTraceWithinTolerance(res[res.length - 1], num, 0.01)) {
        res.push(num);
      }
    }
  });
  return res;
}

function analyzeTraceWidthDiscrepancy(compressedSeq, allowedCombosStr) {
  if (!compressedSeq || compressedSeq.length === 0) {
    return { pass: true, reason: '无走线线宽数据' };
  }

  const seqStr = compressedSeq.map(fmt).join('-');
  const rawCombos = (allowedCombosStr || '').split(/[,;]+/).map(s => s.trim()).filter(Boolean);
  
  if (rawCombos.length === 0) {
    return { pass: true, reason: '符合阻抗规范' };
  }

  // Parse combos into tokens
  const parsedCombos = rawCombos.map(c => {
    const tokens = c.split(/[-→\s]+/).map(x => parseFloat(x)).filter(x => !isNaN(x));
    return {
      raw: c,
      tokens
    };
  }).filter(c => c.tokens.length > 0);

  // 1. Direct match check (forward, reverse, or valid single-width segment)
  for (const c of parsedCombos) {
    if (compressedSeq.length === c.tokens.length && compressedSeq.every((width, i) => unifiedTraceWithinTolerance(width, c.tokens[i], 0.01))) {
      return { pass: true, reason: `线宽变化顺序符合规则 [${c.raw}]` };
    }
    if (compressedSeq.length === c.tokens.length && compressedSeq.every((width, i) => unifiedTraceWithinTolerance(width, c.tokens[c.tokens.length - 1 - i], 0.01))) {
      return { pass: true, reason: `线宽变化顺序符合规则 [${c.raw}]（反向渐变）` };
    }
    if (compressedSeq.length === 1 && c.tokens.some(t => unifiedTraceWithinTolerance(t, compressedSeq[0], 0.01))) {
      return { pass: true, reason: `单一恒定线宽 (${fmt(compressedSeq[0])} mil) 符合规则 [${c.raw}]` };
    }
  }

  // Collect all valid widths across all combos
  const allAllowedWidths = [];
  parsedCombos.forEach(c => {
    c.tokens.forEach(t => {
      if (!allAllowedWidths.some(w => unifiedTraceWithinTolerance(w, t, 0.01))) {
        allAllowedWidths.push(t);
      }
    });
  });

  // Find abnormal widths not belonging to any combo
  const foreignWidths = compressedSeq.filter(w => !allAllowedWidths.some(aw => unifiedTraceWithinTolerance(aw, w, 0.01)));

  let reason = '';
  if (foreignWidths.length > 0) {
    const mutationDetails = [];
    for (let i = 0; i < compressedSeq.length; i++) {
      const cur = compressedSeq[i];
      if (foreignWidths.some(fw => unifiedTraceWithinTolerance(fw, cur, 0.01))) {
        const prev = i > 0 ? `${fmt(compressedSeq[i-1])} mil` : '起端';
        const next = i < compressedSeq.length - 1 ? `${fmt(compressedSeq[i+1])} mil` : '末端';
        if (prev === '起端' && next === '末端') {
          mutationDetails.push(`实测线宽 ${fmt(cur)} mil 不在允许集合中`);
        } else {
          mutationDetails.push(`在 ${prev} 与 ${next} 之间突变插入异常线宽 ${fmt(cur)} mil`);
        }
      }
    }
    const mutStr = Array.from(new Set(mutationDetails)).join('；');
    reason = `实测线宽变化 [${seqStr}] 与规则 [${rawCombos.join(', ')}] 不符：${mutStr}（不在本层允许线宽集合 {${allAllowedWidths.map(fmt).join(', ')}} 中）`;
  } else {
    const transitionIssues = [];
    for (let i = 0; i < compressedSeq.length - 1; i++) {
      const w1 = compressedSeq[i];
      const w2 = compressedSeq[i+1];
      const validTransition = parsedCombos.some(c => {
        for (let j = 0; j < c.tokens.length - 1; j++) {
          if ((unifiedTraceWithinTolerance(c.tokens[j], w1, 0.01) && unifiedTraceWithinTolerance(c.tokens[j+1], w2, 0.01)) ||
              (unifiedTraceWithinTolerance(c.tokens[j], w2, 0.01) && unifiedTraceWithinTolerance(c.tokens[j+1], w1, 0.01))) {
            return true;
          }
        }
        return false;
      });

      if (!validTransition) {
        transitionIssues.push(`在 ${fmt(w1)} mil 与 ${fmt(w2)} mil 之间存在非法突变阶跃`);
      }
    }

    if (transitionIssues.length > 0) {
      reason = `实测线宽变化 [${seqStr}] 与规则 [${rawCombos.join(', ')}] 不符：${Array.from(new Set(transitionIssues)).join('；')}`;
    } else {
      reason = `实测线宽变化顺序 [${seqStr}] 不在允许渐变组合 [${rawCombos.join(', ')}] 集合中（顺序或级数不匹配）`;
    }
  }

  return { pass: false, reason };
}

