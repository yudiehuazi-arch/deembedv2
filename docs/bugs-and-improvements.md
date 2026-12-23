# 缺陷与改进清单

审计基线：`main` @ 8409ea9，Node v20.20.2，jsdom 29.1.1。`npm test` 全绿（107 脚本 / 约 763 用例 / 7 SKIP），`npm run bench` 4 个脚本通过。
用例数按 PASS 行与 TAP `ok` 行统计，各脚本输出格式不一，数字是下限估计（见 IMP-6）。
本文件**只记录**，不在审计任务内修复。修复时在 `todo.md` 建任务，并把本文件对应条目标为已修复（附提交号）。

编号：`BUG-n` 缺陷（行为错误）　`DOC-n` 文档与实际不符　`IMP-n` 改进
严重度：高 = 影响判定正确性或可用性；中 = 可复现但影响面小；低 = 外观或维护性
状态：`[ ]` 未修　`[x]` 已修

## 缺陷

| # | 严重度 | 问题 | 位置 | 复现 | 状态 |
| --- | --- | --- | --- | --- | --- |
| BUG-1 | 中 | 请求 `/%00` 使静态服务进程崩溃：`fs.stat` 对含空字节的路径同步抛 `ERR_INVALID_ARG_VALUE`，未被捕获，进程退出 | `serve.js` 第 92 行 `fs.stat(filePath, …)` | `node serve.js` 后 `curl 'http://localhost:8000/%00'`，之后任何请求都连不上。路径穿越（`/../`、`%2e%2e`、`..%2f`）均返回 404，不受影响 | [ ] |
| BUG-2 | 高 | `tools/run-tests.js` 关键字没匹配到任何脚本时仍报「共 0 个脚本，失败 0 个」并以 0 退出，拼错关键字会得到假绿 | `tools/run-tests.js` 汇总段 | `node tools/run-tests.js ui 不存在的关键字; echo $?` 输出 0 | [ ] |
| BUG-3 | 低 | 综合页 DFM 模块概述文案多出孤立的全角右括号：模板里有 `）` 而没有对应的 `（` | `pcb-checker/packages/pages/unified/unified-dashboard.js` 第 271 行 | 联检后看仪表盘 DFM 概述：「…盲埋孔按 Padstack Defined 穿层过滤），共检出…」 | [ ] |
| BUG-4 | 低 | `trace.parseBlockText` / `trace.parseDelimited` 传入 `null` / `undefined` 抛 `TypeError`，其余四个引擎的解析入口均返回空结果，行为不一致 | `pcb-checker/packages/engines/trace/trace-parser.js` | `require('…/engines/trace').parseBlockText(null)` | [ ] |
| BUG-5 | 中 | `package.json` 的 `engines.node` 写 `>=18`，但唯一依赖 jsdom 29 要求 `^20.19.0 \|\| ^22.13.0 \|\| >=24`。Node 18 / 20.0~20.18 上 `npm install` 或测试会失败，却没有被 `engines` 提示 | `package.json` | 查看 `node_modules/jsdom/package.json` 的 `engines` | [ ] |
| BUG-6 | 中 | Excel 导出不过滤 XML 1.0 禁用的控制字符（U+0000~0008、000B、000C、000E~001F）。网络名 / 层名来自外部 TXT，含这些字符时生成的 xlsx 在 Excel 里提示文件损坏。`copper-engine.js` 已有 `\u0000` 清理，说明输入里确实会出现 | `pcb-checker/packages/shared/xlsx-export.js` 的 `xmlEscape`，唯一调用方 `pages/trace/trace-diff-ui.js` 第 200 行 | `generateXLSX([{name:'a',headers:['网络'],rows:[['\u0001NET']]}])` 输出里含原始 0x01 字节，按 XML 1.0 解析失败 | [ ] |

## 文档与实际不符（AGENTS.md）

| # | 问题 | 实际 | 状态 |
| --- | --- | --- | --- |
| DOC-1 | 第 8 节样例基线「88 项、69 项不符合（走线 16 / 约束 45 / DFM 11 / 扇出 1 / 铜皮 15）」 | 223 项、201 项不符合：走线 31（9 不符合）/ 约束 38 / 扇出 1 / 铜皮 153；DFM 因示例圆弧半径与端点不一致整体未检查（0 项）。依据 `tests/ui/unified-ui.test.js` 与实测 | [x] 已在 AGENTS.md 修正 |
| DOC-2 | 第 10 节用例基线（几何 7 / 走线 41 / DFM 40 + 6 / 扇出 12 / 铜皮 11 …） | 引擎侧实测：几何 7、走线 46 + 1、DFM 46 + 1、扇出 27、约束 30 + 25、铜皮引擎 30 + 4 + 1 + 5 + 2 + 1 + 5；用例数已远超基线，且部分脚本用 `node:test` TAP 输出，不能用统一口径统计 | [x] 已在 AGENTS.md 修正 |
| DOC-3 | 第 3 节写 `unified.css` 892 行、`eda-shell.css` 755 行超标 | 这两个文件已拆分：`eda-shell.css` 473 行，`unified.css` 与 `unified-config.css` 均 < 600 行。真正超 600 行的 CSS 是 `check-guide.css` 766、`pour.css` 699、`fanout.css` 646、`copper.css` 620，文档与守卫都没有列 | [x] 已在 AGENTS.md 修正 |
| DOC-4 | 第 3 节行数：`unified.html` 1337、`fanout.html` 664、`dfm.html` 628 | 实测 1339、655、635（守卫封顶 1339 / 664 / 636） | [x] 已在 AGENTS.md 修正 |
| DOC-5 | 第 3 节函数 > 80 行 55 个，`runFanoutInspection` 404 行、`renderSchemeEnlargedCanvas` 351 行、`runCopperCheck` 258 行 | 守卫实测 53 个；上述三个分别是 421、354、330 行 | [x] 已在 AGENTS.md 修正 |
| DOC-6 | 第 9 节「`CopperCheck.parseBoardItems` 返回 `{}` 不是数组」 | 返回数组，且签名为 `parseBoardItems(text, requestedUnit)` | [x] 已在 AGENTS.md 修正 |
| DOC-7 | 第 2 节命令表缺 `npm run check`（engine + ui + bench）与 `npm run smoke:click`；目录表缺 `tools/browser-clickall.js`、`tools/browser-unified-import.js`、`assets/styles/check-guide.css`、`eda-dock.css`、`shared/check-guide.js` 等 | 见 `package.json` 与目录 | [x] 已在 AGENTS.md 修正 |
| DOC-8 | 第 11 节之后有 17 行无标题的段落，混着判据口径、规则快照、导入竞态等规则，没有编号，难以引用与检索 | 应加标题「12. 综合页判定口径」并分条编号 | [x] 已在 AGENTS.md 修正 |
| DOC-9 | 没有任何关于 `todo.md` / `handoff.md` 的约定：新对话不知道先读什么、收工要更新什么 | 已在本任务内补「会话协议」 | [x] 已在 AGENTS.md 修正 |
| DOC-10 | 第 8 节 / 第 10 节没有说明 3 个「真实附件」脚本在缺数据时 SKIP 且退出码为 0（共 7 项 SKIP） | 需写明：SKIP 不等于通过 | [x] 已在 AGENTS.md 修正 |
| DOC-11 | README 命令表缺 `npm run check`、`npm run smoke`、`npm run smoke:click` | 见 `package.json` | [ ] |
| DOC-12 | README 把 `npm run bench` 描述成「约束检查网格索引性能对照（合成 15000 项数据）」 | `tests/bench/` 有 4 个基准：copper-grid、engines-scale、pour-spatial、pour-ui-large | [ ] |

## 改进

| # | 内容 | 依据 |
| --- | --- | --- |
| IMP-1 | 守卫棘轮收紧到实测值：函数 > 80 行基线 55 → 53，否则允许悄悄多出 2 个超长函数 | `engineering-guards.test.js` 第 72~83 行；实测 53 |
| IMP-2 | 守卫只统计 `function 名(` 形式的声明，箭头函数与对象方法不计入，超长箭头函数可绕过棘轮 | `functionSpans` 的正则 |
| IMP-3 | 守卫用例名写「HTML / CSS」，实际只封顶 3 个 HTML；超 600 行的 4 个 CSS 没有任何封顶 | `CAPS` 只有 `unified.html`、`fanout.html`、`dfm.html` |
| IMP-4 | 9 个 JS 文件正好 599~600 行，贴着 600 行上限；任何一次小改动都会让守卫失败，建议提前拆分 | `copper-engine.js`、`fanout-scheme.js`、`copper-results-ui.js`、`dfm-config.js`、`trace-canvas-viewer.js` 等 |
| IMP-5 | `tools/run-tests.js` 串行执行 107 个脚本，约 290 s；各脚本相互独立，可并行（按 CPU 数限流），耗时预计明显下降（未实测），并在汇总里单独列 SKIP 数 | 本次实测 4 分 48 秒 |
| IMP-6 | 测试汇总不给出用例总数，AGENTS.md 的基线数字只能手工统计且很快过期。建议 `run-tests.js` 统计并打印 PASS / SKIP / FAIL 用例数，AGENTS.md 只写「以 `npm test` 输出为准」 | DOC-2 |
| IMP-7 | `serve.js` 默认监听 `0.0.0.0`，开发服务暴露给局域网；建议默认 `127.0.0.1`，需要时用 `HOST` 环境变量放开 | `serve.js` 第 110 行 |
| IMP-8 | `CopperCheck.parseBoardItems` 在 `requestedUnit` 缺省时静默按 `mil` 解析，与「未选择源单位时不得判定」的约束冲突；目前靠页面层先拦截。建议引擎层对缺省单位返回未检查或抛错 | `copper-engine.js` 第 18 行 `requestedUnit \|\| 'mil'` |
| IMP-9 | 综合页仍有 161 个内联 `onclick=`（`fanout.html` 84、`pour.html` 68），与「薄 HTML、事件由页面包绑定」的方向不一致，也使 HTML 行数难以下降 | `grep -c "onclick=" *.html` |
| IMP-10 | 195 处 `innerHTML` 赋值全靠人工记得 `escHtml()`，没有自动守卫。建议加一条静态守卫：`innerHTML` 模板里出现 `${…}` 且不是数字 / 已转义函数时报警，白名单显式登记 | AGENTS.md 第 6 节第 2 条 |
| IMP-11 | `tools/browser-*.js` 依赖 playwright 但不在 `package.json` 的任何依赖里，只靠报错提示安装；可放入 `optionalDependencies` 或在 README 写明环境准备命令 | `tools/browser-smoke.js` 第 13 行 |
| IMP-12 | 3 个真实附件脚本缺数据时 SKIP 并退出 0，CI 无法区分「通过」与「没跑」。建议用退出码或汇总行单独标出，或提供脱敏小样本 | `real-attachment-parity.test.js` 等 |
| IMP-13 | `pcb-checker/_redirects`（Netlify 格式）与 `vercel.json` 并存，当前只部署到 Vercel，前者无效；保留需注明用途 | 两个文件 |
| IMP-14 | `generateXLSX` 不处理工作表名：Excel 限 31 字符且禁止 `: \ / ? * [ ]`，不处理会让文件被「修复」。当前唯一调用方名字固定且合法（8 字符），属潜在风险。另外 `<t>` 缺 `xml:space="preserve"`，前后空格会丢 | `xlsx-export.js` 第 156~160 行、第 247 / 268 行 |
| IMP-15 | CSV 导出用原始值（AGENTS.md 第 6 节第 2 条的有意设计），但以 `=` `+` `-` `@` 开头的网络名在 Excel 里按公式执行（CSV 注入）。建议只对这类单元格前缀 `'`，并在 AGENTS.md 里写明这是对「原始值」的唯一例外 | `xlsx-export.js` 的 `toCSV` |
| IMP-16 | 单位回退口径不一致且偏乐观：`pourUnitToMil('xx')` 抛错（正确）；`normalizeFanoutDataUnit('xx')` 静默回退 `mil`；`coordinateScaleToMil('inch' / 'cm' / 'xx')` 静默返回 1（inch 会错 1000 倍）。页面层目前只放行合法单位，但引擎是公开 API，违背第 7 节「宁可判危险，不可乐观」。建议统一为非法单位抛错 | `fanout-parser.js` 第 440 行、`via-constraint-inference.js` 第 22~27 行 |
| IMP-17 | 单位换算表重复定义至少 8 处：`fanout-parser`、`pour-parser`（`POUR_UNIT_TO_MIL`）、`pour-geom`、`via-constraint-inference`、`fanout-topology`、`unified-trace-single-import`、`dfm-units`、`pour-units-ui`；`0.0254` 魔法数遍布 pages。违背第 3 节第 8 条，建议收敛到 `packages/shared` 或 `geometry` 一处，其余引用 | `grep -rn "0.0254\|25.4" packages` |
| IMP-18 | `trace` 引擎入口对 `null` / `undefined` 抛错，其余引擎返回空结果；建议统一入口对非字符串的处理（见 BUG-4） | 见 BUG-4 |

## 已检查且未发现问题

后续审计不必重复。

| 项目 | 方法 | 结果 |
| --- | --- | --- |
| 静态服务路径穿越 | `/../`、`%2e%2e`、`..%2f` 三种请求 | 均 404（`/%00` 例外，见 BUG-1） |
| 七个 HTML 页面结构 | 脚本检查重复 id、资源引用、重复引用、工序与面板对应、工序按钮 `data-tip` | 全部通过 |
| 缓存版本号 | 统计所有 `?v=` | 222 处均为 `136`，全站一致 |
| 存储故障下加载 | `localStorage` 访问抛 `SecurityError` / `setItem` 抛配额错误 / `getItem` 返回损坏 JSON，各开七个页面 | 均无脚本错误 |
| 解析入口对畸形输入 | 空串、`null`、乱码、`1e999`、BOM + CRLF、纯空白，覆盖 dfm / fanout / pour / copper / trace 共 8 个入口 | 除 BUG-4 外均返回空结果，无乐观放行；BOM + CRLF 样例解析数量与 LF 一致 |
| 综合页未选单位 | 读 `unified-runner.js` 各模块入口 | 走线 / 约束 / DFM / 扇出 / 铜皮在未选单位时均返回未检查，且先于解析 |
| 内联样式与脚本 | 七个 HTML 搜 `<style` 与内联 `<script>` | 无 |
| 外链与 CDN | 搜 `cdn` / `unpkg` / `fonts.` | 无 |
| 原生 `title=` 属性 | 七个 HTML | 无 |
| 夹具数字 | AGENTS.md 第 8 节「42 处缺陷」 | 有 `dfm-ui`、`dfm-regression`、`engine-determinism`、`engines-scale.bench` 多处断言守着，成立 |
| 未转义 `innerHTML` | 搜单行含 `${…}` 且无转义函数的赋值 | 仅 `unified-dashboard.js` 的数值插值，无外部文本；多行模板未做静态检查，见 IMP-10 |

## 未覆盖（需要真实环境）

- 真实浏览器行为：沙箱没有 playwright / chromium，`npm run smoke`、`smoke:click` 未跑，canvas 绘制与交互未验证。
- 真实大样本：3 个「真实附件」脚本 SKIP，走线 / DFM / 扇出 / 铜皮的大数据一致性未验证。
- 性能基准已跑通（4 脚本，约 38 s），但 `npm test` 不含 bench，只有 `npm run check` 含。
