/* 精确保留 Shape TXT 数值的单位换算；仅转换尺寸字段，不改写用户附件。 */
(function (root) {
  'use strict';
  var labels = { mil: 'mil', inch: 'inch', micron: 'µm', mm: 'mm', cm: 'cm' };
  function convertShapeText(text, from, to) {
    var ratio = root.PourChecker.pourUnitToMil(from) / root.PourChecker.pourUnitToMil(to);
    if (ratio === 1) return text;
    var n = '[-+]?(?:\\d+(?:\\.\\d*)?|\\.\\d+)(?:[eE][-+]?\\d+)?';
    function convert(value, factor) { var n = Number(value) * factor; if (!Number.isFinite(n)) throw new Error('模板数值超出单位转换范围'); return String(n); }
    return String(text).replace(new RegExp('(\\b(?:Origin-xy|Center-xy|xy|Location):?\\s*\\[\\s*)(' + n + ')(\\s*,\\s*)(' + n + ')(\\s*\\])', 'gi'),
      function (_, a, x, b, y, c) { return a + convert(x, ratio) + b + convert(y, ratio) + c; })
      .replace(new RegExp('(\\bArea:\\s*)(' + n + ')', 'gi'), function (_, prefix, value) { return prefix + convert(value, ratio * ratio); })
      .replace(new RegExp('(\\b(?:Radius|Width)\\s*\\(\\s*)(' + n + ')', 'gi'), function (_, prefix, value) { return prefix + convert(value, ratio); })
      .replace(/\(sq\s+(?:mil|mm|inch|µm|um|cm)\)/gi, '(sq ' + labels[to] + ')');
  }
  root.convertPourShapeText = convertShapeText;
})(typeof window !== 'undefined' ? window : globalThis);
