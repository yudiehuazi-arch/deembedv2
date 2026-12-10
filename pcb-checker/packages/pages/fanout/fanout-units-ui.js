/* ============================================================================
 * fanout-units-ui.js —— 扇出模块统一数据单位下的匹配容差输入与快捷值同步
 * ========================================================================== */
(function (root) {
  'use strict';
  if (typeof document === 'undefined') return;

  var State = root.State;

  function syncDistTolerance() {
    var input = document.getElementById('inpDistTol');
    var value = parseFloat(input && input.value);
    if (isFinite(value) && value > 0) State.distToleranceMil = root.fanoutUnitToMil(value);
    State.distTolerance = State.distToleranceMil;
  }

  function setDistTol(value, unit) {
    State.distToleranceMil = root.fanoutUnitToMil(value, unit || State.dataUnit);
    State.distTolerance = State.distToleranceMil;
    syncFanoutRuleUnitUI();
  }

  function syncFanoutRuleUnitUI() {
    var definition = root.getFanoutUnitDefinition();
    var toleranceInput = document.getElementById('inpDistTol');
    if (toleranceInput) {
      toleranceInput.value = root.formatFanoutNumber(State.distToleranceMil);
      toleranceInput.step = definition.value === 'micron' ? '0.1' : (definition.value === 'mil' ? '0.1' : '0.0001');
    }
    var toleranceChips = document.getElementById('historyDistTolChips');
    if (toleranceChips) {
      toleranceChips.innerHTML = [1, 2, 3].map(function (mil) {
        return '<span class="chip" onclick="setDistTol(' + root.fanoutMilToUnit(mil) + ')">±' + root.formatFanoutDimension(mil) + '</span>';
      }).join('');
    }
  }

  root.syncDistTolerance = syncDistTolerance;
  root.syncFanoutRuleUnitUI = syncFanoutRuleUnitUI;
  root.setDistTol = setDistTol;
})(typeof window !== 'undefined' ? window : globalThis);
