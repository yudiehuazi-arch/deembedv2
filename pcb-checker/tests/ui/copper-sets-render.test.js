/* ============================================================================
 * copper-sets-render.test.js —— 约束检查页「生成的约束」渲染回归
 * 迁自 main 的 copper-rule-import-test.js「页面渲染」组（重构时被误删）：
 * 22 个约束卡 / 5 类标题、生成提示、表头可编辑、约束指引分组与横排、命名说明位置、无 emoji。
 * ========================================================================== */
'use strict';

const fs = require('fs');
const path = require('path');
const { openPage, readPageCss, CHECKER_DIR } = require('../helpers/open-page');

const ctx = openPage('copper.html');
const { w, d } = ctx;
const sampleText = fs.readFileSync(path.join(CHECKER_DIR, 'sample/约束示例_表格型.txt'), 'utf8');
const changeLayerText = fs.readFileSync(path.join(CHECKER_DIR, 'sample/rule-changelayervia.txt'), 'utf8');
const obroundText = fs.readFileSync(path.join(CHECKER_DIR, 'sample/约束示例_长圆形.txt'), 'utf8');
const osfpStyleText = [
  '约束名称：L42-36', '\t反焊盘半径\t反焊盘形状\t焊盘半径',
  'L35\t18mil\t圆\t', 'L36\t\t\t', 'L37\t13mil\t长圆形\t8'
].join('\n');
const conditionalJunctionText = [
  '约束名称：L2-L10', '层\t反焊盘半径\t反焊盘形状\t焊盘半径',
  'L5\t160（孔命名带SLP或HDI）；203（孔命名带PTH）\t圆形（孔命名带SLP）；长圆形（孔命名带PTH）\t8（孔命名带SLP或HDI）；10（孔命名带PTH）'
].join('\n');

let passed = 0, failed = 0;
function t(name, fn) {
  try { fn(); passed++; console.log('  PASS  ' + name); }
  catch (e) { failed++; console.log('  FAIL  ' + name + '  -> ' + e.message); }
}
function eq(a, b, msg) {
  const sa = JSON.stringify(a), sb = JSON.stringify(b);
  if (sa !== sb) throw new Error((msg ? msg + '：' : '') + sa + ' ≠ ' + sb);
}

setTimeout(() => {
  console.log('== 约束页渲染：表格型约束 ==');
  w.eval('(function(txt){S.queue=[{id:1,name:"约束示例_表格型.txt",text:txt,status:""}];rebuild();})')(sampleText);

  t('导入后 ② 页出 22 个约束卡、5 个类标题', () => {
    eq(d.querySelectorAll('#sets .set').length, 22, '约束卡');
    eq(d.querySelectorAll('#sets .setgroup').length, 5, '类标题');
    const groups = [].map.call(d.querySelectorAll('#sets .setgroup'), el => el.textContent.trim());
    eq(groups[0], '一、SMA封装方案');
    eq(groups[4], '八、BGA封装方案，信号孔连接层Top至L12');
  });

  t('生成提示给出约束条数与参数列数', () => {
    const hint = d.getElementById('genHint').textContent;
    if (hint.indexOf('22 条约束') < 0) throw new Error(hint);
    if (hint.indexOf('66 列参数') < 0) throw new Error(hint);
  });

  t('数值格可编辑，来源注明 TXT 的哪一层', () => {
    if (!d.querySelector('#sets .set .cCell')) throw new Error('没有可编辑的数值格');
    const note = d.querySelector('#sets .set .srcnote');
    if (!note || note.textContent.indexOf('L1') < 0) throw new Error(note ? note.textContent : '缺来源');
  });

  t('约束指引按面分组：BGA 16、SMA Top 面 3、SMA bottom 面 3', () => {
    const cols = [].map.call(d.querySelectorAll('#jumpNav .jumpcol'), c => ({
      h: c.querySelector('.jumpcol-h').textContent.replace(/\s+/g, ' ').trim(),
      n: c.querySelectorAll('a').length
    }));
    eq(cols, [
      { h: 'BGA 16', n: 16 },
      { h: 'SMA · Top 面 3', n: 3 },
      { h: 'SMA · bottom 面 3', n: 3 }
    ]);
  });

  t('约束指引横排：每组占满一行，chip 横向自动换行', () => {
    const { css } = readPageCss('copper.html');
    const block = (css.match(/\.jumpcol\s*\{[^}]*\}/) || [''])[0];
    if (!/flex-wrap:\s*wrap/.test(block)) throw new Error('没有横向换行：' + block);
    if (!/width:\s*100%/.test(block)) throw new Error('没有占满整行：' + block);
    if (/max-width:\s*250px/.test(block)) throw new Error('还在用竖列宽度：' + block);
    const col = d.querySelector('#jumpNav .jumpcol');
    const cs = w.getComputedStyle(col);
    eq(cs.display + '|' + cs.flexWrap, 'flex|wrap');
  });

  t('四列表格固定铺满容器且不再产生底部横向滚动条', () => {
    const { css } = readPageCss('copper.html');
    const wrap = (css.match(/\.layerwrap\s*\{[^}]*\}/) || [''])[0];
    const table = (css.match(/table\.layertable\s*\{[^}]*\}/) || [''])[0];
    const conditional = (css.match(/table\.layertable textarea\.cCell\.conditional\s*\{[^}]*\}/) || [''])[0];
    if (!/overflow-x:\s*hidden/.test(wrap)) throw new Error('仍允许横向滚动：' + wrap);
    if (!/width:\s*100%/.test(table) || !/table-layout:\s*fixed/.test(table) || !/min-width:\s*0/.test(table)) throw new Error('表格未自适应铺满：' + table);
    if (!/width:\s*100%/.test(conditional) || !/overflow-wrap:\s*anywhere/.test(conditional)) throw new Error('条件值不能自动换行：' + conditional);
  });

  t('约束指引的 chip 都指向对应约束卡且不重复', () => {
    const links = [].map.call(d.querySelectorAll('#jumpNav a'), a => a.getAttribute('href'));
    eq(links.length, 22);
    links.forEach(h => {
      if (!/^#set-\d+$/.test(h)) throw new Error('坏链接 ' + h);
      if (!d.querySelector(h)) throw new Error('链接目标不存在 ' + h);
    });
    eq([...new Set(links)].length, 22);
  });

  t('综合一体化页的约束指引使用同一套横排规则', () => {
    const { css } = readPageCss('unified.html');
    const block = (css.match(/\.jumpcol\s*\{[^}]*\}/) || [''])[0];
    if (!/flex-wrap:\s*wrap/.test(block)) throw new Error('没有横向换行：' + block);
    if (!/width:\s*100%/.test(block)) throw new Error('没有占满整行：' + block);
    if (/max-width:\s*250px/.test(block)) throw new Error('还是竖列宽度：' + block);
  });

  w.eval('(function(txt){S.scheme="product";S.queue=[{id:2,name:"rule-changelayervia.txt",text:txt,status:""}];rebuild();})')(changeLayerText);

  t('换层孔 TXT 按用户命名渲染 6 个约束卡和 18 列核心参数', () => {
    eq([].map.call(d.querySelectorAll('#sets .setTitle'), el => el.value),
      ['L3-L29', 'L5-L31', 'L7-L33', 'L10-L36', 'L12-L38', 'L14-L40']);
    eq(d.querySelectorAll('#sets .set').length, 6, '约束卡');
    eq([].map.call(d.querySelectorAll('#sets .set'), el => el.querySelectorAll('thead th').length), [4, 4, 4, 4, 4, 4], '层列加反焊盘/形状/焊盘三列');
    const hint = d.getElementById('genHint').textContent;
    if (!/6 条约束 \/ 18 列参数/.test(hint)) throw new Error(hint);
  });

  t('换层孔 TXT 自动显示 L1-L44，端点不加、焊盘 8 mil 均落在正确单元格', () => {
    eq(w.eval('layerCount()'), 44, '自动层数');
    eq(d.querySelectorAll('#set-0 tbody tr').length, 44, 'L1-L44');
    if (d.querySelector('#set-0 tbody tr:nth-child(29) .lname').textContent.includes('出线层')) throw new Error('L3-L29 被误当成出线层约束');
    const value = (si, ci, key) => d.querySelector(`.cCell[data-si="${si}"][data-ci="${ci}"][data-key="${key}"]`).value;
    eq([value(0, 0, 'L1'), value(0, 0, 'L3'), value(0, 0, 'L21'), value(0, 1, 'L5'), value(0, 2, 'L5')], ['16', '无', '无', '圆形', '8']);
    eq([value(5, 0, 'L14'), value(5, 0, 'L40'), value(5, 1, 'L38'), value(5, 2, 'L38')], ['无', '无', '圆形', '8']);
  });

  t('OSFP 空白层表头可识别，并自动切至产品板方案', () => {
    w.eval('(function(txt){S.scheme="research";S.queue=[{id:4,name:"rule-osfp.txt",text:txt,status:""}];rebuild();})')(osfpStyleText);
    eq([w.eval('S.scheme'), w.eval('S.sets[0].title'), w.eval('S.sets[0].matchMode')], ['product', 'L36-L42', 'connections-trace-layers']);
    if (d.getElementById('ckNfp').disabled || !d.getElementById('ckPadstack').disabled) throw new Error('产品板检查开关未同步');
    const value = key => d.querySelector(`.cCell[data-si="0"][data-ci="1"][data-key="${key}"]`).value;
    eq([value('L35'), value('L36'), value('L37')], ['圆形', '无', '长圆形'], '有反焊盘的层保留形状，未填写反焊盘和形状的层显示无');
    let anti = d.querySelector('.cCell[data-si="0"][data-ci="0"][data-key="L36"]');
    anti.value = '12'; anti.dispatchEvent(new w.Event('change', { bubbles: true }));
    eq(value('L36'), '圆形', '补写反焊盘尺寸后形状默认圆形');
    anti = d.querySelector('.cCell[data-si="0"][data-ci="0"][data-key="L36"]');
    anti.value = '无'; anti.dispatchEvent(new w.Event('change', { bubbles: true }));
    eq(value('L36'), '无', '清除反焊盘尺寸后自动恢复无形状');
  });

  t('长圆形约束显示可编辑形状列，L5 选择长圆形并保留 13 mil', () => {
    w.eval('(function(txt){S.scheme="product";S.queue=[{id:3,name:"约束示例_长圆形.txt",text:txt,status:""}];rebuild();})')(obroundText);
    eq(d.querySelectorAll('#sets .set').length, 1);
    eq(d.querySelectorAll('#set-0 thead th').length, 4, '层列加半径/形状/焊盘三列');
    const radius = d.querySelector('.cCell[data-si="0"][data-ci="0"][data-key="L5"]');
    const shape = d.querySelector('.cCell[data-si="0"][data-ci="1"][data-key="L5"]');
    const pad = d.querySelector('.cCell[data-si="0"][data-ci="2"][data-key="L5"]');
    eq([radius.value, shape.value, shape.tagName, pad.value], ['13', '长圆形', 'SELECT', '无']);
    const defaultShape = d.querySelector('.cCell[data-si="0"][data-ci="1"][data-key="L4"]');
    eq(defaultShape.value, '圆形', '未填写层默认圆形');
    defaultShape.value = '长圆形'; defaultShape.dispatchEvent(new w.Event('change', { bubbles: true }));
    eq(w.eval('S.sets[0].constraints[1].values.L4'), '长圆形', '手动修改立即写入规则');
  });

  t('交界层条件半径与形状以两行文本框完整显示，收集后不丢失', () => {
    w.eval('(function(txt){S.scheme="product";S.queue=[{id:5,name:"交界层约束.txt",text:txt,status:""}];rebuild();})')(conditionalJunctionText);
    const cells = [0, 1, 2].map(ci => d.querySelector(`.cCell[data-si="0"][data-ci="${ci}"][data-key="L5"]`));
    eq(cells.map(cell => [cell.tagName, cell.value]), [
      ['TEXTAREA', '160（孔命名带SLP或HDI）；203（孔命名带PTH）'],
      ['TEXTAREA', '圆形（孔命名带SLP）；长圆形（孔命名带PTH）'],
      ['TEXTAREA', '8（孔命名带SLP或HDI）；10（孔命名带PTH）']
    ]);
    if (!cells.every(cell => cell.classList.contains('conditional') && cell.rows === 2)) throw new Error('条件值未启用两行自适应显示');
    w.eval('collect()');
    eq(w.eval('S.sets[0].constraints.map(function(c){return c.values.L5;})'), cells.map(cell => cell.value));
  });

  t('命名说明不在页头，落在页尾，内容含命名与填法规则', () => {
    const sec = d.getElementById('tab-sets');
    const top = sec.querySelector('.card');
    if (top.textContent.indexOf('表格型命名') >= 0) throw new Error('页头挂着命名说明');
    const last = [].slice.call(sec.children).pop();
    if (!last || last.id !== 'namingNote') throw new Error('页尾不是说明块：' + (last && last.tagName + '#' + last.id));
    const txt = last.textContent.replace(/\s+/g, ' ');
    ['参数行命名', '表格型命名', 'SMA-TOP-L2', 'BGA-L2-L4-0.5mm', '不参与命名', 'L18及以上', '无'].forEach(k => {
      if (txt.indexOf(k) < 0) throw new Error('说明缺「' + k + '」');
    });
  });

  t('说明块在最后一张约束卡之后，且不混入约束卡', () => {
    const note = d.getElementById('namingNote');
    const body = d.getElementById('rulesBody');
    if (body.compareDocumentPosition(note) !== 4) throw new Error('说明块位置不对');
    if (note.querySelectorAll('.set').length) throw new Error('说明块里混进了约束卡');
  });

  t('② 页没有 emoji 图标字符', () => {
    const bad = /[\u{1F300}-\u{1FAFF}\u{2190}\u{21A9}\u{2705}\u{274C}\u{26A1}\u{1F50D}]/u;
    const m = d.getElementById('sets').innerHTML.match(bad);
    if (m) throw new Error('出现图标 ' + m[0]);
  });

  t('页面无脚本错误', () => {
    if (ctx.errors.length) throw new Error(ctx.errors.join('；'));
  });

  console.log('\n结果: ' + passed + ' 通过, ' + failed + ' 失败');
  process.exit(failed ? 1 : 0);
}, 400);
