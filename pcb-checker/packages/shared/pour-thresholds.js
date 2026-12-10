/* 铜皮面积与圆弧阈值：零有效，空值、负数及非有限数不可用于检查或快照。 */
(function (root) {
  'use strict';
  function value(raw, name) {
    if (raw == null || String(raw).trim() === '' || !Number.isFinite(Number(raw)) || Number(raw) < 0) {
      throw new Error(name + '必须是有限非负数');
    }
    return Number(raw);
  }
  function read(id, name, convert) {
    var el = document.getElementById(id), n = value(el && el.value, name);
    return value(convert ? convert(n) : n, name);
  }
  function snapshot(data) {
    [['smallCopperAreaThreshold', '小铜皮面积阈值'], ['pourSmallArea', '小铜皮面积阈值'],
      ['minArcRadius', '铜皮最小圆弧半径'], ['pourMinArc', '铜皮最小圆弧半径']].forEach(function (entry) {
      if (Object.prototype.hasOwnProperty.call(data, entry[0])) value(data[entry[0]], entry[1]);
    });
  }
  root.PourThresholds = { value: value, read: read, snapshot: snapshot };
})(typeof window !== 'undefined' ? window : globalThis);
