/* ============================================================================
 * constraint-table-parser.js —— 逐表发现叠层约束，并从紧邻描述提取命名变量
 * ========================================================================== */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.LayerTableReader = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function tableColumns(rawLine) {
    var raw = String(rawLine || '');
    if (raw.indexOf('\t') >= 0) return raw.split('\t').map(function (s) { return s.trim(); });
    if (raw.indexOf('|') >= 0 || raw.indexOf('｜') >= 0) return raw.split(/[|｜]/).map(function (s) { return s.trim(); });
    if (/\s{2,}/.test(raw)) return raw.trim().split(/\s{2,}/).map(function (s) { return s.trim(); });
    return [];
  }

  function layerTableHeader(rawLine) {
    var cols = tableColumns(rawLine);
    if (cols.length < 2 || !/反焊盘/.test(cols.join(' ')) || !/^(?:层)?$/.test(cols[0])) return null;
    var antiCol = cols.findIndex(function (c) { return /反焊盘/.test(c) && !/形状/.test(c); });
    if (antiCol < 0) return null;
    var shapeCol = cols.findIndex(function (c) { return /反焊盘形状|形状/.test(c); });
    var padCol = cols.findIndex(function (c) { return /焊盘/.test(c) && !/反焊盘|形状/.test(c); });
    return {
      antiCol: antiCol,
      shapeCol: shapeCol,
      padCol: padCol,
      padName: /直径/.test(cols[padCol] || '') ? '焊盘直径' : '焊盘半径'
    };
  }

  function canonicalFace(raw) {
    var s = String(raw || '').trim();
    if (/^(?:top|表层|顶层|顶面|正面)$/i.test(s)) return 'Top';
    if (/^(?:bot|bottom|底层|底面|背面)$/i.test(s)) return 'Bot';
    return '';
  }

  function lastRegexMatch(text, re) {
    var src = String(text || ''), flags = re.flags.indexOf('g') >= 0 ? re.flags : re.flags + 'g';
    var rx = new RegExp(re.source, flags), found = null, m;
    while ((m = rx.exec(src))) {
      found = m;
      if (m[0] === '') rx.lastIndex++;
    }
    return found;
  }

  function descriptionKeys(text) {
    var src = String(text || ''), upper = src.toUpperCase();
    var bgaAt = Math.max(upper.lastIndexOf('BGA'), upper.lastIndexOf('BAG'));
    var smaAt = upper.lastIndexOf('SMA');
    var kind = bgaAt < 0 && smaAt < 0 ? '' : (bgaAt > smaAt ? 'BGA' : 'SMA');
    var conn = lastRegexMatch(src, /(Top|Bot|Bottom|表层|顶层|顶面|正面|底层|底面|背面|L\s*\d+)\s*(?:至|到|[-–—~～])\s*(Top|Bot|Bottom|表层|顶层|顶面|正面|底层|底面|背面|L?\s*\d+)/ig);
    var connStart = '', connEnd = '';
    if (conn) {
      connStart = canonicalFace(conn[1]) || ('L' + ((conn[1].match(/\d+/) || [])[0] || ''));
      connEnd = canonicalFace(conn[2]) || ('L' + ((conn[2].match(/\d+/) || [])[0] || ''));
    }
    var faceMatch = lastRegexMatch(src, /(?:在|位于|面为|侧为|连接面为)?\s*(Top|Bot|Bottom|表层|顶层|顶面|正面|底层|底面|背面)\s*(?:面|侧)?/ig);
    var face = faceMatch ? canonicalFace(faceMatch[1]) : '';
    if (!face && connStart) face = canonicalFace(connStart);
    var fan = lastRegexMatch(src, /L\s*(\d+)\s*层?\s*(?:扇出|出线)|(?:扇出层|出线层|扇出走线层|扇出)\s*(?:为|是|=|＝|:|：)?\s*L?\s*(\d+)/ig);
    var pitch = lastRegexMatch(src, /信号孔(?:中心|孔心)?(?:间距|中心距|孔距)\s*(?:为|是|=|＝|:|：)?\s*([0-9]+(?:\.[0-9]+)?)\s*(mm|mil|um|μm)/ig);
    var d2m = lastRegexMatch(src, /D2M\s*(?:为|是|=|＝|:|：)?\s*([0-9]+(?:\.[0-9]+)?)\s*(mm|mil|um|μm)?/ig);
    return {
      kind: kind,
      face: face,
      connectionStart: connStart,
      connectionEnd: connEnd,
      fanLayer: fan ? +(fan[1] || fan[2]) : 0,
      pitch: pitch ? (pitch[1] + String(pitch[2]).toLowerCase()) : '',
      d2m: d2m ? ('D2M' + d2m[1] + String(d2m[2] || 'mil').toLowerCase()) : ''
    };
  }

  function mergeDescriptionKeys(base, own) {
    var out = {}, keys = ['kind', 'face', 'connectionStart', 'connectionEnd', 'fanLayer', 'pitch', 'd2m'];
    keys.forEach(function (key) { out[key] = own[key] || base[key] || (key === 'fanLayer' ? 0 : ''); });
    return out;
  }

  function isConstraintContextLine(line) {
    var s = String(line || '').trim();
    if (/^[一二三四五六七八九十]+\s*[、.．]/.test(s)) return true;
    if (/^第[一二三四五六七八九十0-9]+[章节类、.]/.test(s)) return true;
    return /(?:BGA|BAG|SMA).*(?:封装方案|约束方案|规则方案)/i.test(s) && !/^\d+\s*[.、．]/.test(s);
  }

  function antiNum(v) {
    var m = String(v == null ? '' : v).match(/-?[0-9]+(?:\.[0-9]+)?/);
    return m ? parseFloat(m[0]) : null;
  }

  function inferredTableEnd(rows, describedEnd, connectionStart) {
    var nums = rows.map(function (r) { return antiNum(r.anti); });
    var maxAnti = -Infinity, inferred = 0;
    nums.forEach(function (v, i) {
      if (v == null) return;
      if (v > maxAnti) { maxAnti = v; inferred = rows[i].layer; }
      else if (v === maxAnti && rows[i].layer > inferred) inferred = rows[i].layer;
    });
    var described = +String(describedEnd || '').replace(/^L/i, '') || 0;
    if (!described) return inferred;
    var face = canonicalFace(connectionStart);
    if (face === 'Top' && inferred > described) return inferred;
    if (face === 'Bot' && inferred && inferred < described) return inferred;
    return described;
  }

  function tableConstraintTitle(keys, rows) {
    var parts = [];
    if (keys.kind) parts.push(keys.kind);
    var start = keys.connectionStart || keys.face;
    var endLayer = inferredTableEnd(rows, keys.connectionEnd, start);
    if (canonicalFace(start)) start = canonicalFace(start).toUpperCase();
    if (start) parts.push(start);
    if (endLayer) parts.push('L' + endLayer);
    var connectionEndNum = +String(keys.connectionEnd || '').replace(/^L/i, '') || 0;
    if (keys.fanLayer && keys.fanLayer !== endLayer && keys.fanLayer !== connectionEndNum) parts.push('FanL' + keys.fanLayer);
    if (keys.pitch) parts.push(keys.pitch);
    if (keys.d2m) parts.push(keys.d2m);
    return parts.filter(Boolean).join('-') || '未命名约束';
  }

  function canonicalLayerRange(raw) {
    var m = String(raw || '').trim().match(/^L?\s*(\d+)\s*[-–—]\s*L?\s*(\d+)$/i);
    if (!m) return '';
    var a = +m[1], b = +m[2];
    return 'L' + Math.min(a, b) + '-L' + Math.max(a, b);
  }

  function tableCell(v, shape) {
    var s = String(v || '').trim().replace(/^(?:—|–|-|不加)$/i, '无');
    if (shape && /^(?:圆|圆形|circle)$/i.test(s)) return '圆形';
    if (shape && /^(?:长圆|长圆形|obround|capsule)$/i.test(s)) return '长圆形';
    var m = !shape && s.match(/^(-?[0-9]+(?:\.[0-9]+)?)\s*mil$/i);
    return m ? m[1] : s;
  }

  function discoverTableBlocks(src) {
    var lines = String(src || '').split(/\r?\n/), pending = [], blocks = [];
    for (var i = 0; i < lines.length; i++) {
      var line = String(lines[i] || '').trim();
      var header = layerTableHeader(lines[i]);
      if (!header) {
        if (line) pending.push(line);
        continue;
      }
      var rows = [], j = i + 1;
      for (; j < lines.length; j++) {
        var rowLine = String(lines[j] || '').trim();
        if (!rowLine) continue;
        var cols = tableColumns(lines[j]);
        if (!cols.length && /^L?\s*\d+$/i.test(rowLine)) cols = [rowLine];
        if (!cols.length || !/^L?\s*\d+$/i.test(cols[0])) break;
        rows.push({
          layer: +String(cols[0]).replace(/^L/i, ''),
          anti: cols[header.antiCol] || '',
          shape: header.shapeCol >= 0 ? (cols[header.shapeCol] || '') : '',
          pad: header.padCol >= 0 ? (cols[header.padCol] || '') : ''
        });
      }
      if (rows.length) blocks.push({ descriptionLines: pending.slice(), header: header, rows: rows });
      pending = [];
      i = j - 1;
    }
    return blocks;
  }

  function rulesFromBlock(block) {
    var rules = [];
    block.rows.forEach(function (r) {
      var anti = tableCell(r.anti, false), pad = tableCell(r.pad, false), shape = tableCell(r.shape, true);
      if (anti) rules.push({ cat: '反焊盘尺寸', name: '反焊盘半径', scope: 'L' + r.layer, value: anti, unit: 'mil', raw: 'L' + r.layer + ' 反焊盘 ' + anti + 'mil' });
      if (shape) rules.push({ cat: '反焊盘形状', name: '反焊盘形状', scope: 'L' + r.layer, value: shape, unit: '', raw: 'L' + r.layer + ' 反焊盘形状 ' + shape });
      if (pad) rules.push({ cat: '焊盘尺寸', name: block.header.padName, scope: 'L' + r.layer, value: pad, unit: 'mil', raw: 'L' + r.layer + ' 焊盘 ' + pad });
    });
    return rules;
  }

  function setFromBlock(block, state, filename) {
    var descLines = block.descriptionLines || [];
    descLines.forEach(function (line) {
      if (isConstraintContextLine(line)) { state.contextText = line; state.contextTitle = line; }
    });
    var description = descLines.join(' / ');
    var keys = mergeDescriptionKeys(descriptionKeys(state.contextText), descriptionKeys(description));
    var named = lastRegexMatch(description, /约束名称\s*[:：]\s*([^\n/]+)/ig);
    var explicitHead = named ? String(named[1] || '').trim() : '';
    var canonical = canonicalLayerRange(explicitHead);
    var title = explicitHead ? (canonical || explicitHead) : tableConstraintTitle(keys, block.rows);
    if (state.used[title]) { state.used[title]++; title += '(' + state.used[title] + ')'; }
    else state.used[title] = 1;
    var itemLines = descLines.filter(function (line) { return !isConstraintContextLine(line) && !/^约束名称\s*[:：]/.test(line); });
    return {
      kind: keys.kind || '',
      title: title,
      group: state.contextTitle,
      item: itemLines.join(' / ') || explicitHead || state.contextTitle,
      txtHead: explicitHead ? ('约束名称：' + explicitHead) : (description || state.contextTitle),
      description: description,
      nameKeys: keys,
      fanLayer: keys.fanLayer || 0,
      matchMode: canonical ? 'connections-trace-layers' : '',
      source: filename || '导入文本',
      sourceType: 'text',
      image: '',
      rules: rulesFromBlock(block)
    };
  }

  function addDifferenceMetadata(sets) {
    ['kind', 'face', 'connectionStart', 'connectionEnd', 'fanLayer', 'pitch', 'd2m'].forEach(function (key) {
      var vals = {};
      sets.forEach(function (set) {
        var value = set.nameKeys && set.nameKeys[key];
        vals[value || '∅'] = 1;
      });
      if (Object.keys(vals).length > 1) sets.forEach(function (set) {
        set.nameDifferences = set.nameDifferences || [];
        set.nameDifferences.push(key);
      });
    });
    return sets;
  }

  function tryLayerTable(raw, filename) {
    var src = String(raw || '').replace(/^\uFEFF/, '');
    if (!/反焊盘/.test(src)) return null;
    var blocks = discoverTableBlocks(src);
    if (!blocks.length) return null;
    var state = { used: {}, contextText: '', contextTitle: '' };
    var out = blocks.map(function (block) { return setFromBlock(block, state, filename); })
      .filter(function (set) { return set.rules.length; });
    return out.length ? addDifferenceMetadata(out) : null;
  }

  return { tryLayerTable: tryLayerTable };
});
