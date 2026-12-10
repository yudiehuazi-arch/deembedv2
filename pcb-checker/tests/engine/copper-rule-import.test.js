/* 约束 TXT 导入回归：直接面向模块化 ConstraintParser 引擎单测 */
const fs = require("fs");
const path = require("path");
const CP = require("../../packages/engines/copper");
const SAMPLE_DIR = path.resolve(__dirname, "../../sample");
const sampleText = fs.readFileSync(path.join(SAMPLE_DIR, "约束示例_表格型.txt"), "utf8");
const legacyText = fs.readFileSync(path.join(SAMPLE_DIR, "L17层扇出SMA.txt"), "utf8");
const changeLayerText = fs.readFileSync(path.join(SAMPLE_DIR, "rule-changelayervia.txt"), "utf8");
const obroundText = fs.readFileSync(path.join(SAMPLE_DIR, "约束示例_长圆形.txt"), "utf8");
const osfpStyleText = [
  '约束名称：L42-36', '\t反焊盘半径\t反焊盘形状\t焊盘半径', 'L35\t18mil\t圆\t', 'L36\t\t\t', 'L37\t13mil\t长圆形\t8', '',
  '约束名称：42-40', '\t反焊盘半径\t反焊盘形状\t焊盘半径', 'L40\t\t\t', 'L41\t18mil\t圆\t', '',
  '约束名称：L2-5', '\t反焊盘半径\t反焊盘形状\t焊盘半径', 'L2\t16mil\t圆\t', 'L5\t\t\t'
].join('\n');
const comparisonNamedText = [
  '本文件包含三种约束，变量包括 BGA、SMA、Top-L3、Top-L2',
  'SMA 信号孔连接层 Top-L2',
  '层\t反焊盘半径\t焊盘半径', 'L1\t13\t6.5', 'L2\t25\t5.25', '',
  'BGA 信号孔连接层 Top-L3，信号孔间距为0.5mm',
  '层\t反焊盘半径\t焊盘半径', 'L1\t9\t', 'L2\t9\t10.5', 'L3\t50\t10.5', '',
  'SMA 连接层 Top-L3，出线层 L8，D2M为6mil',
  '层\t反焊盘半径\t焊盘半径', 'L1\t13\t6.5', 'L2\t12\t5.25', 'L3\t25\t5.25'
].join('\n');
const optionalVariableText = [
  'SMA 信号孔连接层 Top-L2',
  '层\t反焊盘半径\t焊盘半径', 'L1\t13\t6.5', 'L2\t25\t5.25', '',
  '信号孔连接层 L2-L4',
  '层\t反焊盘半径\t焊盘半径', 'L2\t9\t', 'L3\t9\t10.5', 'L4\t50\t10.5'
].join('\n');
const bagTypoText = [
  '一、BAG方案', '1. 信号孔连接层L2至L8',
  '层\t反焊盘尺寸 / 反焊盘半径 (micron)\t反焊盘形状\t焊盘尺寸 / 焊盘半径 (micron)',
  'L1\t160\t圆形\t无', 'L2\t160\t圆形\t110', 'L3\t160\t圆形\t110', 'L4\t160\t圆形\t110',
  'L5\t160（孔命名带SLP）；203（孔命名带PTH）\t圆形（孔命名带SLP）；长圆形（孔命名带PTH）\t110',
  'L6\t160（孔命名带SLP）；203（孔命名带PTH）\t圆形（孔命名带SLP）；长圆形（孔命名带PTH）\t110',
  'L7\t160\t圆形\t110', 'L8\t160\t圆形\t110', 'L9\t160\t圆形\t无。'
].join('\n');
const smaMicronText = [
  '二、SMA方案',
  '1. 信号孔连接层Top至L2',
  '层\t反焊盘尺寸 / 反焊盘半径 (micron)\t反焊盘形状\t焊盘尺寸 / 焊盘半径 (micron)',
  'L1\t381\t圆形\t127', 'L2\t381\t圆形\t110', 'L3\t203.2\t圆形\t无', 'L4\t101.6\t圆形\t无',
  '2. 信号孔连接层Top至L4',
  '层\t反焊盘尺寸 / 反焊盘半径 (micron)\t反焊盘形状\t焊盘尺寸 / 焊盘半径 (micron)',
  'L1\t381\t圆形\t127', 'L2\t381\t圆形\t110', 'L3\t381\t圆形\t110', 'L4\t152.4\t圆形\t110', 'L5\t152.4\t圆形\t无',
  '3. 信号孔连接层Bot至L8',
  '层\t反焊盘尺寸 / 反焊盘半径 (micron)\t反焊盘形状\t焊盘尺寸 / 焊盘半径 (micron)',
  'L7\t203.2\t圆形\t无', 'L8\t203.2\t圆形\t110', 'L9\t381\t圆形\t110', 'L10\t381\t圆形\t127'
].join('\n');

let passed = 0, failed = 0;
function t(name, fn) {
  try { fn(); passed++; console.log("  PASS  " + name); }
  catch (e) { failed++; console.log("  FAIL  " + name + "  -> " + e.message); }
}
function eq(a, b, msg) {
  const sa = JSON.stringify(a), sb = JSON.stringify(b);
  if (sa !== sb) throw new Error((msg ? msg + "：" : "") + sa + " ≠ " + sb);
}
function parseAndFill(text) {
  const s = CP.parseConstraintText(text, "约束.txt");
  s.forEach(x => { x.constraints = CP.buildConstraints(x.rules || []); });
  s.forEach(x => {
    const fan = CP.fanLayerOf(x);
    x.constraints.forEach(c => {
      const nx = CP.applyScopes(c.scopes || [], 18, fan);
      c.values = nx.values;
    });
  });
  return s;
}
function cellOf(set, name, layer) {
  const c = (set.constraints || []).find(x => x.name === name);
  if (!c) throw new Error(set.title + " 没有「" + name + "」这一列");
  return c.values["L" + layer];
}
const sets = parseAndFill(sampleText);

  console.log('== 表格型约束：类别与条数 ==');
  t('一共产出 22 条约束', () => eq(sets.length, 22));
  t('分 5 类：SMA 6 条 + BGA 16 条', () => {
    const groups = [];
    sets.forEach(s => { if (groups.indexOf(s.group) < 0) groups.push(s.group); });
    eq(groups.length, 5, '类数');
    eq(sets.filter(s => s.kind === 'SMA').length, 6, 'SMA');
    eq(sets.filter(s => s.kind === 'BGA').length, 16, 'BGA');
  });
  t('5 类的标题就是原文（序号标错也照原文保留）', () => {
    const groups = [];
    sets.forEach(s => { if (groups.indexOf(s.group) < 0) groups.push(s.group); });
    eq(groups, ['一、SMA封装方案',
      '五、BGA封装方案，信号孔连接层L2至L4',
      '六、BGA封装方案，信号孔连接层L2至L12',
      '七、BGA封装方案，信号孔连接层Top至L4',
      '八、BGA封装方案，信号孔连接层Top至L12']);
  });
  t('命名按 SMA-TOP-L2 / BGA-L2-L4-0.5mm 规则，顺序与原文一致', () => {
    eq(sets.map(s => s.title), [
      'SMA-TOP-L2', 'SMA-TOP-L3', 'SMA-TOP-L3(2)', 'SMA-BOT-L13', 'SMA-BOT-L12', 'SMA-BOT-L11',
      'BGA-L2-L4-0.5mm', 'BGA-L2-L4-0.6mm', 'BGA-L2-L4-0.7mm', 'BGA-L2-L4-0.8mm',
      'BGA-L2-L12-0.5mm', 'BGA-L2-L12-0.6mm', 'BGA-L2-L12-0.7mm', 'BGA-L2-L12-0.8mm',
      'BGA-TOP-L4-0.5mm', 'BGA-TOP-L4-0.6mm', 'BGA-TOP-L4-0.7mm', 'BGA-TOP-L4-0.8mm',
      'BGA-TOP-L12-0.5mm', 'BGA-TOP-L12-0.6mm', 'BGA-TOP-L12-0.7mm', 'BGA-TOP-L12-0.8mm'
    ]);
  });
  t('SMA micron 表只按描述端点命名，反焊盘与焊盘规则值不得参与命名', () => {
    const micronSets = parseAndFill(smaMicronText);
    const expected = ['SMA-TOP-L2', 'SMA-TOP-L4', 'SMA-BOT-L8'];
    eq(micronSets.map(s => s.title), expected);
    eq(micronSets.map(s => [s.nameKeys.connectionStart, s.nameKeys.connectionEnd]),
      [['Top', 'L2'], ['Top', 'L4'], ['Bot', 'L8']]);
    eq(micronSets.map(s => s.constraints.filter(c => /半径/.test(c.name)).map(c => c.unit)),
      [['micron', 'micron'], ['micron', 'micron'], ['micron', 'micron']]);
    const changedValues = smaMicronText.replace(/381/g, '9999').replace(/203\.2/g, '1').replace(/152\.4/g, '8888');
    eq(parseAndFill(changedValues).map(s => s.title), expected, '仅修改表格规则值不应改变名称');
  });
  t('22 条名字不重复', () => {
    const seen = {};
    sets.forEach(s => { if (seen[s.title]) throw new Error('重名 ' + s.title); seen[s.title] = 1; });
  });
  t('每条约束都有反焊盘 + 焊盘两列', () => {
    sets.forEach(s => {
      const names = s.constraints.map(c => c.name);
      if (names.indexOf('反焊盘半径') < 0) throw new Error(s.title + ' 缺反焊盘列');
      if (!names.some(n => n === '焊盘半径' || n === '焊盘直径')) throw new Error(s.title + ' 缺焊盘列');
    });
  });

  console.log('== 表格型约束：每层数值 ==');
  const byName = n => sets.find(s => s.title === n);
  t('SMA-TOP-L2：L1 13/6.5，L2 25/5.25', () => {
    const s = byName('SMA-TOP-L2');
    eq([cellOf(s, '反焊盘半径', 1), cellOf(s, '焊盘半径', 1)], ['13', '6.5'], 'L1');
    eq([cellOf(s, '反焊盘半径', 2), cellOf(s, '焊盘半径', 2)], ['25', '5.25'], 'L2');
  });
  t('SMA-BOT-L11：L14 13/6.5、L13 12、L12 13、L11 25/5.25', () => {
    const s = byName('SMA-BOT-L11');
    eq(cellOf(s, '反焊盘半径', 11), '25', 'L11 反焊盘');
    eq(cellOf(s, '焊盘半径', 11), '5.25', 'L11 焊盘');
    eq(cellOf(s, '反焊盘半径', 14), '13', 'L14 反焊盘');
    eq(cellOf(s, '焊盘半径', 14), '6.5', 'L14 焊盘');
  });
  t('描述重复写 Top至L3 时保留 SMA-TOP-L3(2)，表格规则值不得改名为 L4', () => {
    const s = byName('SMA-TOP-L3(2)');
    eq(cellOf(s, '反焊盘半径', 4), '25', 'L4 反焊盘规则值仍保留');
    eq(cellOf(s, '焊盘半径', 3), '5.25', 'L3 焊盘');
    if (byName('SMA-TOP-L3').constraints[0].values['L4']) throw new Error('第一张 SMA-TOP-L3 不该有 L4');
  });
  t('BGA-L2-L12-0.5mm：L2/L12 反焊盘 50，L5 焊盘保留「激光孔 10.5；机械孔12」', () => {
    const s = byName('BGA-L2-L12-0.5mm');
    eq([cellOf(s, '反焊盘半径', 2), cellOf(s, '反焊盘半径', 12)], ['50', '50']);
    eq(cellOf(s, '焊盘直径', 5), '激光孔 10.5；机械孔12');
  });
  t('BGA-L2-L12-0.8mm：L5/L10 焊盘是「激光孔 10.5；机械孔为异型焊盘」', () => {
    const s = byName('BGA-L2-L12-0.8mm');
    eq(cellOf(s, '焊盘直径', 5), '激光孔 10.5；机械孔为异型焊盘');
    eq(cellOf(s, '焊盘直径', 10), '激光孔 10.5；机械孔为异型焊盘');
  });
  t('「无」原样保留（L6/L9 焊盘、L1 焊盘）', () => {
    const s = byName('BGA-L2-L12-0.6mm');
    eq([cellOf(s, '焊盘直径', 1), cellOf(s, '焊盘直径', 6), cellOf(s, '焊盘直径', 9)], ['无', '无', '无']);
  });
  t('BGA-TOP-L4-0.5mm：L4 反焊盘 50，L1-L3 为 9', () => {
    const s = byName('BGA-TOP-L4-0.5mm');
    eq([cellOf(s, '反焊盘半径', 1), cellOf(s, '反焊盘半径', 2), cellOf(s, '反焊盘半径', 3), cellOf(s, '反焊盘半径', 4)],
      ['9', '9', '9', '50']);
  });
  t('出线层按名字里的层号识别（SMA-TOP-L2 → L2，SMA-BOT-L11 → L11）', () => {
    eq([CP.fanLayerOf(byName('SMA-TOP-L2')), CP.fanLayerOf(byName('SMA-BOT-L11'))], [2, 11]);
  });

  console.log('== 已命名的多段换层孔约束表 ==');
  const changeSets = parseAndFill(changeLayerText);
  t('按“约束名称”直接识别为 6 条约束，而不是把层值拆成多列', () => {
    eq(changeSets.map(s => s.title), ['L3-L29', 'L5-L31', 'L7-L33', 'L10-L36', 'L12-L38', 'L14-L40']);
    eq(changeSets.map(s => s.constraints.map(c => c.name)), Array(6).fill(['反焊盘半径', '焊盘半径']));
    eq(changeSets.map(s => s.matchMode), Array(6).fill('connections-trace-layers'), '六条规则均应使用 Connections Trace 双层匹配');
    eq(changeSets.map(s => CP.fanLayerOf(s)), [0, 0, 0, 0, 0, 0], '层跨名称不得误标为出线层');
  });
  t('每条约束完整读取 L1-L44 反焊盘及 5 个明确焊盘值', () => {
    changeSets.forEach(s => {
      eq(s.rules.filter(r => r.cat === '反焊盘尺寸').length, 44, s.title + ' 反焊盘层数');
      eq(s.rules.filter(r => r.cat === '焊盘尺寸').length, 5, s.title + ' 焊盘层数');
    });
  });
  t('L3-L29 原值直读：端点和“不加”为无，L5 焊盘为 8 mil', () => {
    const s = changeSets[0];
    eq([cellOf(s, '反焊盘半径', 1), cellOf(s, '反焊盘半径', 3), cellOf(s, '反焊盘半径', 21), cellOf(s, '反焊盘半径', 44)],
      ['16', '无', '无', '16']);
    eq([cellOf(s, '焊盘半径', 5), cellOf(s, '焊盘半径', 7), cellOf(s, '焊盘半径', 14)], ['8', '8', '8']);
  });
  t('其余五条约束保留各自名称、端点与焊盘层，不互相串列', () => {
    const cases = [
      ['L5-L31', 5, 31, 29], ['L7-L33', 7, 33, 31], ['L10-L36', 10, 36, 33],
      ['L12-L38', 12, 38, 36], ['L14-L40', 14, 40, 38]
    ];
    cases.forEach(([name, start, end, padLayer]) => {
      const s = changeSets.find(x => x.title === name);
      eq([cellOf(s, '反焊盘半径', start), cellOf(s, '反焊盘半径', end), cellOf(s, '焊盘半径', padLayer)], ['无', '无', '8'], name);
    });
  });

  console.log('== 无固定标题层级的多约束差异命名 ==');
  const comparisonSets = parseAndFill(comparisonNamedText);
  t('每段描述只命名紧随其后的表格，不依赖一级/二级标题', () => {
    eq(comparisonSets.map(s => s.title), ['SMA-TOP-L2', 'BGA-TOP-L3-0.5mm', 'SMA-TOP-L3-FanL8-D2M6mil']);
    eq(comparisonSets.map(s => s.rules.filter(r => r.cat === '反焊盘尺寸').length), [2, 3, 3]);
    if (comparisonSets[1].description.indexOf('SMA 信号孔连接层 Top-L2') >= 0) throw new Error('第二个约束错误继承了第一段描述');
  });
  t('从描述提取类型、连接层、面、出线层、信号孔距和 D2M，并记录跨约束差异维度', () => {
    eq(comparisonSets[0].nameKeys, { kind: 'SMA', face: 'Top', connectionStart: 'Top', connectionEnd: 'L2', fanLayer: 0, pitch: '', d2m: '' });
    eq(comparisonSets[1].nameKeys, { kind: 'BGA', face: 'Top', connectionStart: 'Top', connectionEnd: 'L3', fanLayer: 0, pitch: '0.5mm', d2m: '' });
    eq(comparisonSets[2].nameKeys, { kind: 'SMA', face: 'Top', connectionStart: 'Top', connectionEnd: 'L3', fanLayer: 8, pitch: '', d2m: 'D2M6mil' });
    ['kind', 'connectionEnd', 'fanLayer', 'pitch', 'd2m'].forEach(key => {
      if (!comparisonSets.every(s => s.nameDifferences.includes(key))) throw new Error('未识别差异维度 ' + key);
    });
    eq(CP.fanLayerOf(comparisonSets[2]), 8, '独立出线层应取 FanL8，而不是连接终点 L3');
    eq(CP.chipMeta(comparisonSets[2].title).side, 'Top', '类型在面之前时仍应识别 Top 面');
    eq(CP.chipMeta(comparisonSets[2].title).layer, 8, '筛选项层号应显示独立出线层 FanL8');
    eq(CP.ruleMeta(comparisonSets[2], 18), { kind: 'SMA', startLayer: 1, endLayer: 3, pitchMm: null }, '完整孔匹配仍使用连接层 Top-L3');
  });
  t('缺失变量不从上一张表继承，也不在名称中生成占位段', () => {
    const optionalSets = parseAndFill(optionalVariableText);
    eq(optionalSets.map(s => s.title), ['SMA-TOP-L2', 'L2-L4']);
    eq(optionalSets[1].nameKeys, { kind: '', face: '', connectionStart: 'L2', connectionEnd: 'L4', fanLayer: 0, pitch: '', d2m: '' });
    ['kind', 'face', 'connectionStart', 'connectionEnd'].forEach(key => {
      if (!optionalSets.every(s => s.nameDifferences.includes(key))) throw new Error('未把有值/缺失识别为差异 ' + key);
    });
  });
  t('方案标题把常见 BAG 笔误容错为 BGA，并按描述连接层命名', () => {
    const bag = parseAndFill(bagTypoText)[0];
    eq([bag.title, bag.kind, bag.group], ['BGA-L2-L8', 'BGA', '一、BAG方案']);
    eq(bag.nameKeys, { kind: 'BGA', face: '', connectionStart: 'L2', connectionEnd: 'L8', fanLayer: 0, pitch: '', d2m: '' });
    eq([cellOf(bag, '反焊盘半径', 5), cellOf(bag, '反焊盘形状', 5)],
      ['160（孔命名带SLP）；203（孔命名带PTH）', '圆形（孔命名带SLP）；长圆形（孔命名带PTH）']);
  });

  console.log('== OSFP 空白层表头与简写层跨 ==');
  const osfpSets = parseAndFill(osfpStyleText);
  t('空白首列表头仍按层表解析，简写/倒序层跨统一为精确 Lx-Ly', () => {
    eq(osfpSets.map(s => s.title), ['L36-L42', 'L40-L42', 'L2-L5']);
    eq(osfpSets.map(s => s.matchMode), Array(3).fill('connections-trace-layers'));
  });
  t('带 mil 数值去重单位，“圆”规范为“圆形”，长圆形与焊盘值不丢失', () => {
    const s = osfpSets[0];
    eq([cellOf(s, '反焊盘半径', 35), cellOf(s, '反焊盘形状', 35)], ['18', '圆形']);
    eq([cellOf(s, '反焊盘半径', 37), cellOf(s, '反焊盘形状', 37), cellOf(s, '焊盘半径', 37)], ['13', '长圆形', '8']);
  });

  console.log('== 长圆形反焊盘规则 ==');
  t('可选形状列逐层读取圆形/长圆形，半径列保持原值', () => {
    const s = parseAndFill(obroundText)[0];
    eq(s.title, 'L5-L7');
    eq(s.constraints.map(c => c.name), ['反焊盘半径', '反焊盘形状']);
    eq([cellOf(s, '反焊盘半径', 5), cellOf(s, '反焊盘形状', 5)], ['13', '长圆形']);
    eq([cellOf(s, '反焊盘半径', 4), cellOf(s, '反焊盘形状', 4)], ['16', '圆形']);
  });

  console.log('== GBK 编码 ==');
  t('GBK 字节（B7B4 BAB8 C5CC）能解成「反焊盘」', () => {
    const out = CP.decodeBuffer(new Uint8Array([0xB7, 0xB4, 0xBA, 0xB8, 0xC5, 0xCC]));
    if (out.text !== '反焊盘') throw new Error(JSON.stringify(out));
    eq(out.enc, 'GB18030');
  });
  t('GBK 整份文件用 decodeBuffer 解码后仍解析出 22 条', () => {
    const gbk = gbkBytes(sampleText);
    const dec = CP.decodeBuffer(gbk);
    eq(dec.enc, 'GB18030');
    eq(parseAndFill(dec.text).length, 22);
  });
  t('GBK 换层孔文件解码后仍保留 6 个用户命名和 44 层数据', () => {
    const dec = CP.decodeBuffer(gbkBytes(changeLayerText));
    const decodedSets = parseAndFill(dec.text);
    eq(dec.enc, 'GB18030');
    eq(decodedSets.map(s => s.title), changeSets.map(s => s.title));
    eq(decodedSets.map(s => s.rules.length), [49, 49, 49, 49, 49, 49]);
  });

  console.log('== 老格式不回归 ==');
  t('参数行写法（L17层扇出SMA）仍然 1 组、两列', () => {
    const old = parseAndFill(legacyText);
    eq(old.length, 1);
    const names = old[0].constraints.map(c => c.name);
    if (names.indexOf('反焊盘半径') < 0) throw new Error(names.join(','));
    if (names.indexOf('焊盘半径') < 0) throw new Error(names.join(','));
  });

  console.log('\n结果: ' + passed + ' 通过, ' + failed + ' 失败');
  if (failed) process.exit(1);

/* 用 Node 的 gb18030 反查表把 UTF-8 文本转成 GBK 字节，用来测解码回退 */
function gbkBytes(text) {
  const dec = new TextDecoder('gb18030');
  const table = new Map();
  for (let hi = 0x81; hi <= 0xFE; hi++) {
    for (let lo = 0x40; lo <= 0xFE; lo++) {
      if (lo === 0x7F) continue;
      const ch = dec.decode(new Uint8Array([hi, lo]));
      if (ch.length === 1 && ch !== '\uFFFD' && !table.has(ch)) table.set(ch, [hi, lo]);
    }
  }
  const out = [];
  for (const ch of text) {
    const code = ch.codePointAt(0);
    if (code < 0x80) { out.push(code); continue; }
    const pair = table.get(ch);
    if (!pair) throw new Error('GBK 里没有 ' + ch);
    out.push(pair[0], pair[1]);
  }
  return new Uint8Array(out);
}
