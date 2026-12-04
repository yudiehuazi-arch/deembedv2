/* ============================================================================
 * fanout-units-ui.js —— 扇出模块统一数据单位下的规则输入、快捷值与 canonical mil 同步
 * ========================================================================== */
(function (root) {
  'use strict';
  if (typeof document === 'undefined') return;

  var FC = root.FanoutChecker;
  var State = root.State;

  function setClusterThresh(value, unit) {
    State.clusterDistMil = root.fanoutUnitToMil(value, unit || State.dataUnit);
    State.clusterDist = State.clusterDistMil;
    syncFanoutRuleUnitUI();
  }

  function toggleClusterUnit() {
    // Backward-compatible entry point: the fanout module now has one shared data unit.
    syncFanoutRuleUnitUI();
  }

  function syncClusterDistUnit() {
    var input = document.getElementById('inpClusterDist');
    var value = parseFloat(input && input.value);
    if (isFinite(value) && value > 0) State.clusterDistMil = root.fanoutUnitToMil(value);
    State.clusterDist = State.clusterDistMil;
    State.clusterDistUnit = State.dataUnit;
  }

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
    var clusterInput = document.getElementById('inpClusterDist');
    var toleranceInput = document.getElementById('inpDistTol');
    if (clusterInput) {
      clusterInput.value = root.formatFanoutNumber(State.clusterDistMil);
      clusterInput.step = definition.value === 'micron' ? '1' : (definition.value === 'mil' ? '0.1' : '0.0001');
    }
    if (toleranceInput) {
      toleranceInput.value = root.formatFanoutNumber(State.distToleranceMil);
      toleranceInput.step = definition.value === 'micron' ? '0.1' : (definition.value === 'mil' ? '0.1' : '0.0001');
    }
    var clusterChips = document.getElementById('historyClusterChips');
    if (clusterChips) {
      clusterChips.innerHTML = [2, 1.5, 1, 2.5].map(function (millimeters) {
        var mil = millimeters * FC.MIL_PER_MM;
        return '<span class="chip" onclick="setClusterThresh(' + root.fanoutMilToUnit(mil) + ')">' + root.formatFanoutDimension(mil) + '</span>';
      }).join('');
    }
    var toleranceChips = document.getElementById('historyDistTolChips');
    if (toleranceChips) {
      toleranceChips.innerHTML = [1, 2, 3].map(function (mil) {
        return '<span class="chip" onclick="setDistTol(' + root.fanoutMilToUnit(mil) + ')">±' + root.formatFanoutDimension(mil) + '</span>';
      }).join('');
    }
  }

  root.setClusterThresh = setClusterThresh;
  root.toggleClusterUnit = toggleClusterUnit;
  root.syncClusterDistUnit = syncClusterDistUnit;
  root.syncDistTolerance = syncDistTolerance;
  root.syncFanoutRuleUnitUI = syncFanoutRuleUnitUI;
  root.setDistTol = setDistTol;
})(typeof window !== 'undefined' ? window : globalThis);
