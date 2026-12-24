/* ============================================================================
 * check-guide.test.js —— 五个检查模块的工作流用户手册回归
 * ========================================================================== */
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const test = require('node:test');
const { openPage, CHECKER_DIR } = require('../helpers/open-page');

const CASES = [
  { page: 'index.html', module: 'trace', tab: 'guide', section: 'tab-guide', stages: 6, sequence: '⑦', titles: ['数据导入', '数据概览', '检查规则', '检查结果', '空间几何视口与测量', '差分分析'] },
  { page: 'copper.html', module: 'copper', tab: 'guide', section: 'tab-guide', stages: 6, sequence: '⑦', titles: ['规则约束', '生成的约束', '导入数据', '检查结果', '空间几何视口与测量', '规律分析'] },
  { page: 'dfm.html', module: 'dfm', tab: 'guide', section: 'tab-guide', stages: 5, sequence: '⑥', titles: ['规则与数据导入', '空间几何视口与测量', '检查结果明细', '规律分析', '判定原理与算法'] },
  { page: 'fanout.html', module: 'fanout', tab: 'tabGuide', section: 'tabGuide', stages: 5, sequence: '⑥', titles: ['扇出方案库', '检查数据导入', '检查结果与异常分析', '空间几何 2D 视口', '方案覆盖率与规律分析'] },
  { page: 'pour.html', module: 'pour', tab: 'tabGuide', section: 'tabGuide', stages: 5, sequence: '⑥', titles: ['规则约束配置', '检查数据导入', '检查结果明细', '空间几何视口', '缺陷规律分析'] }
];

function normalizedText(node) {
  return node.textContent.replace(/\s+/g, ' ').trim();
}

test('五个检查模块均提供按真实工序编排的独立用户操作手册', () => {
  CASES.forEach(item => {
    const source = fs.readFileSync(path.join(CHECKER_DIR, item.page), 'utf8');
    assert.match(source, /assets\/styles\/check-guide\.css\?v=\d+/, item.page + ' 未加载手册样式');
    assert.match(source, /packages\/shared\/check-guide\.js\?v=\d+/, item.page + ' 未加载手册脚本');

    const ctx = openPage(item.page, { syncCheck: true });
    const { d } = ctx;
    try {
      const button = d.querySelector('nav#tabs button[data-tab="' + item.tab + '"]');
      const section = d.getElementById(item.section);
      const host = d.querySelector('[data-check-guide-module="' + item.module + '"]');
      assert(button, item.page + ' 缺少检查说明导航');
      assert(button.textContent.trim().startsWith(item.sequence + ' 检查说明'), item.page + ' 检查说明序号未按工序顺延');
      assert(section && host, item.page + ' 缺少检查说明页容器');
      assert(host.querySelector('.manual-guide-page'), item.page + ' 未渲染新版用户操作手册');
      assert.strictEqual(host.querySelectorAll('.manual-guide-before li').length, 3, item.page + ' 应列出三项操作前确认');
      assert.strictEqual(host.querySelectorAll('.manual-guide-toc > a').length, item.stages, item.page + ' 目录工序数错误');

      const stages = [...host.querySelectorAll('.manual-guide-stage')];
      assert.strictEqual(stages.length, item.stages, item.page + ' 手册工序数错误');
      assert.deepStrictEqual(stages.map(stage => stage.querySelector('h3').textContent.trim()), item.titles, item.page + ' 工序顺序与实际页面不一致');
      assert(stages.every(stage => stage.querySelectorAll('.manual-guide-actions li').length >= 3), item.page + ' 每个工序至少应有三步用户操作');
      assert(stages.every(stage => stage.querySelectorAll('.manual-guide-fact').length >= 4), item.page + ' 每个工序至少应说明四项输入、处理或输出口径');
      assert.strictEqual(host.querySelectorAll('.manual-guide-caution').length, item.stages, item.page + ' 每个工序都应有重点注意事项');
      assert(!host.querySelector('.module-guide-flow-step, .module-guide-scheme'), item.page + ' 仍在渲染旧版算法卡片');

      button.click();
      assert(section.classList.contains('active'), item.page + ' 点击后未进入检查说明页');
      assert(button.classList.contains('active'), item.page + ' 检查说明导航未激活');
      assert.strictEqual(ctx.errors.length, 0, item.page + ' 运行期错误：' + ctx.errors.join(' | '));
    } finally {
      ctx.close();
    }
  });
});

test('走线手册完整说明六阶段、规则语法、联合筛选、视口联动与差分上限', () => {
  const ctx = openPage('index.html', { syncCheck: true });
  try {
    const text = normalizedText(ctx.d.querySelector('[data-check-guide-module="trace"]'));
    [
      '.txt、.csv、.log、.rep', 'UTF-8、GBK/GB18030', '直接粘贴报告', '网络、层、线宽、线长四列映射', '综合页支持表格映射与粘贴', '同分隔符、表头及列顺序的表格支持多选和追加', '支持 CSV 引号转义与引号内换行', '无坐标不能定位', '只合并连续完全相同的线宽',
      'Mil、Inch、Micron、Millimeter 或 Centimeter', '不自动换算数值',
      '四类分层规则', '线宽组合、总线长、指定线宽累计长度和圆弧半径', '6.9-6-3.94', '6.9=10/20',
      '6.9:=10/20', '6.9:8~12', '6.9<=10', '“综合”可在同一输入中混合离散值和一个或多个范围', '13970,25400,5130-5270.5', '英文/中文逗号', '短线在“线宽组合”中表示线宽变化顺序',
      '02IS01、02G01P、L2、02 都表示 L2', '数值比对容差', '默认层规则',
      '网络搜索、出线层、状态和问题类型筛选', '状态选“不符合”', '只显示符合全部条件的记录',
      'Trace 直线、Arc Seg 圆弧、端点、弧心', 'Via 与 Shape', '返回检查结果明细', '导出 PNG 或 SVG',
      '自动配对', '手动配对', '综合页支持自定义差分后缀和手动配对', '网络必须存在、不能重复', '逐层线长差上限', '总线长差上限', '两个独立判据', '层分布不一致另列不符合', '差分按原始层名比较', '多个正端或多个负端时标记未检查', '线长字段或几何无效时不按零代替', '综合页关闭的项目不计入符合数', '综合页未解析到可检查走线时显示未检查', '综合页重新运行检查或清空数据时清除旧复核', '综合页修改规则后旧结果与复核失效', '综合页规则文件读取期间同类新导入或目标规则更改会使旧读取失效', '综合页缺少唯一层规则、线宽规则或线宽数据时', '综合页按原始走线 Item 复用单项引擎检查线宽组合、总线长、指定线宽累计长度和圆弧半径', '缺几何、半径、字段或规则语法无效时计入未完整检查', '可导入受支持的单项 v3/v4 mil 快照并恢复数值容差', '综合页支持默认规则、分层启用、独立检查开关和关闭项保留内容', '总长支持范围、list:10,20 列表和 mixed:10,20-30 综合', '半径支持最小值、list:10,20 和 range:10-20', '覆盖或规则单位与走线数据单位不同时须确认', '读取期间数据单位改变则忽略旧文件', '综合页差分容差无效时走线模块标为未检查', '走线规则导出也拒绝无效容差', '空走线规则快照可清空旧层规则', '差分 CSV', '单项页运行和导出均按当前差分容差与开关重新计算'
    ].forEach(keyword => assert(text.includes(keyword), '走线手册缺少关键说明：' + keyword));
  } finally {
    ctx.close();
  }
});

test('其他四模块手册覆盖各自真实输入、规则、结果、视口和专项分析', () => {
  const requirements = {
    'copper.html': ['预研板检查或产品板检查', '逐表绑定原则', '差异分析原则', '不再要求使用固定标题层级', 'SMA-TOP-L2', 'BGA-TOP-L3-0.5mm', 'SMA-TOP-L3-FanL8-D2M6mil', '可提取变量', '标准拼接顺序', '名称与规则值分离', '绝不参与推算或修正约束名称', '重名处理', '产品板显式名称', 'UTF-8 与 GB18030', 'L42-L36、L42-36、42-36', '交界层按 Padstack 取值', '160（孔命名带SLP或HDI）；203（孔命名带PTH）', '圆形（孔命名带SLP）；长圆形（孔命名带PTH）', '反焊盘半径、反焊盘形状和焊盘半径', '不会把完整孔的多个 Padstack 合并后只套一个数值', '综合页填写 0 时保留严格零容差', '综合页约束数值容差无效时模块标为未检查', '综合页约束数据框支持 mil、µm、mm 源单位', '综合约束 JSON 导入和导出保留零容差', '容差或叠层数无效时拒绝导入', '单项页和综合页对无连接记录的信号孔标为未检查', '差分网络配对', 'Padstack 名带 HDI 或SLP的孔段', 'HDI/SLP 激光孔参考中心', '乘 0.0254', 'µm 除以 25.4', '位置配对、尺寸检查与视口测量都使用统一值', '任一侧没有 HDI/SLP', '未形成差分配对时，只选择未标孔距的规则', 'Set=Route Keepout', 'Set=Shape', '不使用自动识别', '必须在导入数据 TXT 前明确选择 mil、µm 或 mm', '位置容差和数值容差可分别选择单位', '综合页位置容差以 mil 输入，默认 0.05 mil', '数据尺寸、距离和偏差沿用导入数据前选择的 mil、µm 或 mm', '位置容差', '数值容差', '0、0.025、0.075、0.125、0.175 mm', '当前归组不依赖 Connections', '两端等半径半圆和两条等长平行直线', 'Route Keepout 与 Shape 不互相合并', '没推算到约束', '完整孔', '返回检查结果明细', '恢复定位前的完整孔卡片与滚动位置', '规律分析'],
    'dfm.html': ['焊盘边缘、一钻孔壁或孔中心', '圆形、矩形、长圆或圆角矩形', '五类阈值', '同网络孔中心距和不同网络孔中心距', '实际钻孔 Via', 'Defined only on Top/Bot 的单层铜皮焊盘与明确标注零钻的对象不参与', '缺少 Circle Drill 时解析器回退 3.94 mil', '起止连接层完全相同', '导入只解析并展示数据，不会自动运行检查', '手动点击“运行空间几何间距检查”', 'Padstack 单独尺寸优先', '第一条命中的分层规则', '线到孔阈值填 0 保留 0', '综合页线到 GND 孔与线到信号孔默认阈值填 0 时保留 0', '综合页没有解析到 DFM 过孔或走线时标为未检查', 'Via 漏读或坐标未完整解析时标为未检查', '走线段漏读、坐标或线宽截断、圆弧信息不完整时也标为未检查', '同一 Trace Item 内的直线和圆弧逐段展开', '综合页核验圆弧端点、圆心和半径是否一致', '综合页 DFM 参数无效时标为未检查并保留其他模块', '综合页可按完整原始层名筛选线到孔', '孔到孔不受影响', '仪表盘和报告仍显示未检查原因', '综合 DFM 明细和导出按实际测量口径标注并保留阈值精度', '综合页支持同网络与不同网络孔中心距阈值', '综合页同名 DFM 预设与单项页采用相同的阈值、默认焊盘和一钻尺寸', '综合页可按 Padstack 名称精确覆盖焊盘和一钻尺寸', '综合页 DFM 与扇出数据框支持 mil、µm、mm、inch、cm 源单位', '综合页可导入完整的单项 DFM 规则快照', '单位缺失或字段不完整时不导入', '旧版综合快照未包含孔中心距与 Padstack 配置时', '重叠层中最严格的阈值', '线到 GND、线到信号和孔到孔', '孔到孔按物理孔对逐行展示', '每行只对应一组无序物理孔对', '规律分析的线到孔与孔到孔分组可查看实际缺陷明细并逐项定位', '一组可包含多个对象，不以代表项代替整组', '同一孔对同时适用孔盘 Airgap 与孔中心距规则时合并在一行', '孔到线按逻辑走线汇总', '实测间距、规则阈值和偏差值', '重复模式', '盲埋孔'],
    'fanout.html': ['手动坐标不得为空或非有限值', '方案库快照', 'Mil、Inch、Micron、Millimeter 或 Centimeter', '导入数值、方案坐标、规则、结果、测量与导出都统一使用该单位', '相对坐标', 'JSON 备份/恢复', '单项页粘贴方案片段时保留可解析的 Circle Drill', '未提供该字段时解析为 0', 'Connections 中含 Trace', '0°、90°、180°、270°', '零钻 SMD Pin', '顶层 Pin 不受多段 Via 的偏移档位上限筛除', '综合页以 mil 输入', '综合页可选择正交旋转、镜像及任意角度', '待检 Via 漏读或损坏时扇出标为未检查', '截断 JSON 恢复出的方案须用户明确确认', '旧版刚体比对容差、子集匹配和冗余策略当前未启用', '综合页批量导入扇出方案 TXT 前须选择源数据单位', '0 是有效的严格容差', '单项页容差改变时旧结果显示待重新检查', '两处方案库 JSON 导入都支持空数组并清空旧库', '异步导入方案库后旧检查结果立即失效', '若原方案已被修改或删除须重新打开', '有扇出数据但方案库为空时标记未检查', '没有满足出线连接条件的信号孔群时也标为未检查', '正交旋转、镜像和任意角度', '网络极性错误', '目标坐标和期望 Padstack', '额外 GND 也计为数量不符', '规律分析与结果明细按相同的孔群主判定状态筛选', '复核只作为标记', 'Padstack 名称是标识符', '从检查结果或规律分析定位后，返回对应来源页及原条目', '覆盖率'],
    'pour.html': ['五类铜皮规则', '孔层铺铜、参考层、碎铜与圆弧只检查 Set=Shape 的可识别导电层', '异型模板仍按其指定 Set 和层检查', '综合清单保留五类引擎的全部判定', '导入含 Shape 原文的模板时按原文重建几何和 Item 数', '综合页铜皮源数据需先明确选择单位并换算到 mil', '无单位标记的旧铜皮规则须先选择 HDI 搜索距离单位', '如果模板单位混用，导入后须逐条编辑修正', '没有参考层规则的走线计入未检查', '重新运行铜皮检查会清除该类旧复核', '其他模块仍重新检查', '先选择导入数据单位', '均以当前选定单位输入和显示', '02IS01、02G01P、L2', 'Soldermask Top/Bot 独立匹配', '外轮廓、Void', '孔心在铜内为 0，在 Void 内不算有铜', '首尾端仅在同网络 Via', '中途 Void 不豁免', '面积及圆弧阈值填 0 生效', '铜皮内同层 Via 只作为人工复核线索', '按目标对象汇总与逐层平铺', '五类结果', '网络名、对象编号', '真实 Shape 外轮廓与 Void', '候选孔的 Padstack 名须包含 HDI 或 SLP', '只有空间靠近但未接触的异 Net HDI 或 SLP 孔不参与', 'Markdown 分析报告']
  };
  Object.entries(requirements).forEach(([page, keywords]) => {
    const ctx = openPage(page, { syncCheck: true });
    try {
      const text = normalizedText(ctx.d.querySelector('[data-check-guide-module]'));
      keywords.forEach(keyword => assert(text.includes(keyword), page + ' 手册缺少关键说明：' + keyword));
    } finally {
      ctx.close();
    }
  });
});
