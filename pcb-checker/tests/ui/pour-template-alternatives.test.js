'use strict';
const assert = require('assert');
const { openPage } = require('../helpers/open-page');
const { w } = openPage('pour.html', { syncCheck: true });
const record = (name, pass, area) => ({checkCategory: 'special_shape', viaId: 1, layer: 'L2', expectedSet: 'Shape', templateName: name,
  targetShapeId: 1, targetShapeIds: [1], actualArea: 100, expectedArea: area, areaTolerance: 1, pass});
const bad = record('规则A', false, 10), other = record('规则B', false, 20);
const combined = {...bad, templateAttempts: [bad, other]};
const issue = w.formatPourSpecialShapeIssues([combined]);
assert.ok(issue.includes('规则A') && issue.includes('规则B') && issue.includes('面积不符'), issue);
const pass = record('规则C', true, 100);
assert.ok(!w.formatPourSpecialShapeIssues([{...pass, templateAttempts: [bad, pass]}]).includes('面积不符'));
console.log('PASS 异型模板全失败逐条展示原因，任一通过不显示其他规则失败');
