# AGENTS.md —— 改代码前必读

本文件是这个仓库的**硬约束**与**踩过的坑**，与 `README.md` 冲突时以本文件为准
（README 面向使用者，本文件面向改代码的人）。

---

## 0. 会话协议：跨对话记忆与任务追踪

对话之间没有记忆，**记忆只存在于仓库里**。三份文件分工固定，不要互相替代：

| 文件 | 回答什么 | 谁来改 | 更新方式 |
| --- | --- | --- | --- |
| `AGENTS.md` | 怎么改这个仓库（规范、坑、命令） | 规则变了才改 | 合并修订，不推翻 |
| `todo.md` | 要做什么、做到哪（任务编号与状态） | 每完成一项就改 | 改状态列，不删行 |
| `handoff.md` | 下一个人现在该知道什么（环境事实、进行中、未决问题） | 每次收工 | **整体重写**，只留当前有效信息 |

另有 `docs/bugs-and-improvements.md`（缺陷 / 文档偏差 / 改进清单，编号 `BUG-n` `DOC-n` `IMP-n`）与
`docs/archive/`（已完成的历史清单，只读）。

**开工**：
1. 读 `AGENTS.md` → `handoff.md` → `todo.md`，再 `git log --oneline -10` 与 `git status`，核对 handoff 里写的分支与提交是否与实际一致。
2. 若 handoff 与仓库实际不一致，以仓库为准，并在本次收工时修正 handoff。
3. 在 `todo.md` 把要做的项标 `[~]`，没有对应项就先新增一行再动手。

**施工**：
1. 每完成一个可验证单元就提交并推送，不攒大提交；推送失败要在 handoff 里写明未推送的提交。
2. 修了 `docs/bugs-and-improvements.md` 里的条目，同一提交里把该条标为已修并附提交号。
3. 发现新问题但不在当前任务范围：只追加到 `docs/bugs-and-improvements.md`，不顺手改。

**收工**：
1. `todo.md` 状态与实际一致（做完 `[x]`，放弃 `[-]` 并写原因）。
2. 重写 `handoff.md`：当前分支与最后一次推送、正在做 / 下一步、环境事实、未决问题。不记过程流水账。
3. 跑与改动相关的测试；改了引擎或页面包就跑 `npm test`（约 5 分钟，需把命令超时设到 ≥ 300 s，或分组跑）。
4. 推送，并在 handoff 里写分支名；任务分支未合入 `main` 前，新对话需要 `git checkout` 该分支才能看到最新的 todo / handoff。

**凭据与过程产物**：
- 推送令牌只在对话里给出，**不得写入任何文件、remote URL、提交信息或 handoff**。
  推送用一次性 header：`git -c http.extraheader="Authorization: Basic $(printf 'x-access-token:<TOKEN>' | base64 -w0)" push`。
- 在沙箱里编辑文件用 `read_file` / `edit_file`，仓库需克隆在工具可写的工作目录内；不要用 bash 重定向写文件
  （`echo a>600` 这类写法会在仓库里留下名为 `600` 的垃圾文件）。
- 统计测试用例数时，各脚本输出格式不同（`PASS` 行、TAP `ok`、`结果: N 通过`），脚本标题行 `===== … =====`
  不是汇总行；数字以 `npm test` 实际输出为准。

---

## 1. 这是什么

纯前端 PCB / SI 检查工作台：导入 EDA 导出的 TXT → 按规则做走线、约束、加工能力、扇出、铜皮检查 →
可视化 + 导出报告。**没有后端、没有构建步骤、没有 CDN 依赖**，浏览器直接跑。

技术栈：原生 HTML / CSS / JS + Node（仅用于静态服务与测试）。唯一 devDependency 是 `jsdom`。

## 2. 常用命令

```bash
npm install                 # 只装 jsdom
npm run serve               # 静态服务，默认打开启动台 portal.html → http://localhost:8000/
npm run serve:pcb           # 默认打开走线检查 index.html
npm run serve:si            # 默认打开综合一体化检查 unified.html
npm test                    # engine + ui 全部测试，由 tools/run-tests.js 分组运行；串行约 290 s
npm run test:engine         # 只跑引擎（含 shapely 几何对拍），数秒
npm run test:geometry       # 只跑几何对拍
npm run test:ui             # 只跑 UI
npm run bench               # 规模基准（4 个脚本，约 38 s）：样例平移复制成大盘数据，断言数量线性放大与耗时上限
npm run check               # engine + ui + bench，合并前的完整检查
npm run smoke               # 真实浏览器冒烟（需 playwright，不入库）：逐页逐工序点击，控制台零报错
npm run smoke:click         # 真实浏览器：六个检查页逐个点遍按钮，控制台零报错（tools/browser-clickall.js）
node tools/run-tests.js ui pour   # 只跑文件名含 pour 的 UI 测试；关键字拼错时 0 个脚本也会退出 0（见 docs/bugs-and-improvements.md BUG-2），先看「共 N 个脚本」
```

运行环境：Node 20.19+ / 22.13+ / 24+（jsdom 29 的要求，`package.json` 的 `engines` 写 `>=18` 是不准确的，见 BUG-5）。

**SKIP 不等于通过**：`real-attachment-parity`、`unified-dfm-real-parity`、`unified-trace-real-diff` 三个脚本在没有真实大样本时
输出 `SKIP` 并以 0 退出（当前共 7 项 SKIP）。改走线 / DFM / 扇出 / 铜皮判定后，这些脚本需要用户提供真实附件才算验证过。
附件由用户本地提供、不入库：把目录设为环境变量 `PCB_CHECKER_FIXTURES_DIR` 即可启用，用到的文件名为
`Data_01_trace.txt`、`rule_json_01-trace.json`、`Data_02_via_RKO.txt`、`rule_json_02-RKO.json`、`Data_03_via_segment-2.txt` 等
（完整清单见 `tests/ui/real-attachment-parity.test.js`；铜皮 7z 需先解压到同一目录）。

**必须用 HTTP 打开页面**：示例数据走 `fetch('sample/...')`，`file://` 会被同源策略拦掉。

## 3. 工程化原则（以后都按这个做）

目标是**可读、可测、可替换**。任何新增或修改都先问：这段代码该放在哪个包？能不能单独测？

1. **一个文件一个职责**。文件名说明职责（`trace-rules.js`、`unified-fanout-viewer.js`），不用 `utils2.js`、`common.js`。
2. **体量上限**：单个 JS 文件 **≤ 600 行**（超过 800 行视为必须拆分），单个函数 **≤ 80 行**。
   新增功能时顺手把碰到的超标文件或函数拆开，不要继续往上堆。
   超标文件拆分后要用行数脚本复核，不要凭印象说“已拆完”。
    **当前实测**（核对于 `main` @ 8409ea9；`tests/engine/engineering-guards.test.js` 自动守住其中的 JS 与 HTML 部分）：
    - `packages/` 下 JS 文件均 ≤ 600 行，其中 9 个正好 599~600 行（`copper-engine.js`、`fanout-scheme.js`、`copper-results-ui.js`、
      `dfm-config.js`、`trace-canvas-viewer.js` 等），再加一行就会让守卫失败，动它们之前先拆。
    - 函数 > 80 行实测 53 个；守卫棘轮基线仍写 55，应收紧到 53（IMP-1）。最大的是
      `computeSchemeViewLayout`（512 行）、`runFanoutInspection`（421 行）、`renderSchemeEnlargedCanvas`（354 行）、
      `runCopperCheck`（330 行）、`renderCanvas`（unified 277 行、pour 251 行）、`generateUnifiedReportData`（247 行）。
      守卫只数 `function 名(` 声明，箭头函数与对象方法不计（IMP-2）。
    - HTML 超 600 行：`unified.html`（1339）、`fanout.html`（655）、`dfm.html`（635），守卫封顶 1339 / 664 / 636。
    - CSS 超 600 行：`check-guide.css`（766）、`pages/pour.css`（699）、`pages/fanout.css`（646）、`pages/copper.css`（620），
      **没有任何守卫封顶**（IMP-3）。`eda-shell.css` 已降到 473 行，`unified.css` 已拆为 `unified.css` + `unified-config.css`。
    以上是下一轮拆分清单；动到这些函数时按阶段函数拆，并用「重构前后输出逐项一致」的对拍验证。
    数字会过期：改动后以 `npm test` 里守卫的输出为准，并同步本段。
3. **页面 = 薄 HTML + 一份 CSS + 若干页面包**。HTML 里不写内联 `<style>` / 大段 `<script>`；
   内联 `style=""` 只用于一次性的动态尺寸，布局与配色一律进样式表。
4. **逻辑分三层，依赖只能向下**：
   `packages/pages/<页面>`（DOM 与交互）→ `packages/engines/<引擎>`（纯计算，无 DOM）→ `packages/geometry`、`packages/shared`。
   引擎不得访问 `document` / `window`；页面包不得重新实现引擎已有的计算。
5. **长流程拆成阶段函数**。例如综合检查的 `buildInspectionContext` + `runTraceEngine` / `runCopperEngine` /
   `runDfmEngine` / `runFanoutEngine` / `runPourEngine`，调度函数只负责按序调用与刷新界面。
6. **每次改动都要有测试**：引擎改动补 `tests/engine`，交互改动补 `tests/ui`。重构类改动要给出**重构前后输出一致**的证据
   （例如固定样例的检查项数量与逐项判定）。
7. **小步提交**：每完成一个可验证的单元就测试并提交，不攒大提交。
8. **重复代码合并**：发现两处几乎相同的实现，抽到 `packages/shared` 或对应引擎，不要复制第三份。
9. **检查说明同步**：任一检查工具的判据、例外、输入、结果解释或交互方式发生变化时，必须同步更新对应“检查说明”和 `tests/ui/check-guide.test.js` 回归；不能只改引擎或界面。

## 4. 目录与模块职责

```
serve.js                          零依赖静态服务器（站点根 = pcb-checker/）
AGENTS.md README.md               规范（改代码的人）/ 使用说明（用户）
todo.md handoff.md                任务追踪 / 交接记忆，见第 0 节
docs/
  bugs-and-improvements.md        缺陷、文档偏差、改进清单（BUG / DOC / IMP 编号）
  archive/                        已完成的历史清单：refactor-audit-todo.md、feattodo.md，只读
vercel.json                       静态部署：站点根 pcb-checker/，`/` 重定向到 portal.html
tools/
  run-tests.js                    分组运行 tests/{engine,ui,bench}；all = engine + ui，full = 加 bench
  browser-smoke.js                真实浏览器冒烟（playwright，不入库）
  browser-clickall.js             真实浏览器点遍按钮（npm run smoke:click）
  browser-unified-import.js       真实浏览器综合页真实附件导入、定位、CSV 下载（playwright + 环境变量 PCB_CHECKER_FIXTURES_DIR；未挂 npm 命令，手动 node 运行）
  oracle/gen-fixtures.py          用 shapely 重新生成几何基准（仅开发期需要 Python）
pcb-checker/
  portal.html                     启动台
  index.html copper.html dfm.html fanout.html pour.html unified.html     六个检查页（薄壳）
  assets/styles/
    tokens.css                    设计令牌：色板、字号、导轨与工具栏尺寸
    eda-shell.css                 三栏壳层：左导轨 / 阶段条
    eda-dock.css                  壳层右列：功能与工具栏、实时遥测、显示控制、悬浮气泡
    check-guide.css               检查说明弹层样式（766 行，超 600 行未封顶）
    components.css                通用组件：卡片、按钮、表格、徽标、表单
    pages/<页面>.css              页面专属样式
  packages/
    geometry/                     精确几何内核（pad-primitives、pad-region）
    shared/                       dom-utils、xlsx-export、ui-prefs、eda-tooltip、eda-shell、check-guide（检查说明）、
                                  pour-shape-text、pour-thresholds、shape-preview-canvas
    engines/<trace|copper|dfm|fanout|pour>/   五个检查引擎，UMD，Node 与浏览器通用
    pages/<页面>/                 页面包，经典脚本，按功能拆分
  sample/                         示例数据 + shapely 基准夹具
  tests/
    engine/*.test.js              引擎单测、几何对拍、工程化守卫与 UMD 双端审计
    ui/*.test.js                  jsdom 页面测试
    bench/*.bench.js              性能基准
    helpers/open-page.js          jsdom 页面加载器：自动内联 <link> 与 <script src>
```

页面 ↔ 依赖（改引擎时必须同时考虑这些页面）：

| 页面 | 引擎与几何 |
| --- | --- |
| index.html | engines/trace |
| copper.html | engines/copper |
| dfm.html | geometry + engines/dfm；Padstack 尺寸覆盖经解析选项 `padstackRules` 进引擎，综合页不传该选项，行为不变 |
| fanout.html | engines/fanout |
| pour.html | engines/pour |
| unified.html | geometry + copper + dfm + fanout + pour，走线判定在 `unified-runner.js` 与 `unified-trace-analysis.js` |

`index.html` 与 `unified.html` 的走线判定实现差异是**刻意保留**的，不要提合并方案。

## 5. 界面规范

### 5.1 三栏 EDA 布局（六个检查页一致）

- **左列导轨** `aside.eda-left-rail`：模块导航 `.navlinks` + 工序流程 `nav#tabs`。导航与功能入口只放左列，不放顶部。
- **中列视口** `.eda-center-col`：阶段条（面包屑 + 下一工序按钮）+ `main`。主视口只放当前工序的内容。
- **右列工具栏** `aside.eda-right-dock`：快捷执行、实时遥测、视口与参数记忆等**功能与工具**。工具按钮不要塞进卡片标题行。
- 工序要**渐进**：数据导入 → 规则 → 结果 → 视口 / 分析，前一步没完成时后一步给出明确的空状态，不报错。
- 工序用 `nav#tabs button[data-tab]`，按钮文案以 ①②③ 开头，按钮必须带 `data-tip`。
  面板 id 为 `data-tab` 的值或 `tab-` + 值。`eda-shell.js` 负责面包屑、`step-done` 标记、折叠记忆与 `Alt+1..9`。
- 新增工序时同步改对应 `tests/ui/*` 的工序数量断言和 `eda-shell-unify.test.js`。

### 5.2 视觉

- 色板（`tokens.css`）：底 `#f4f6f9`、卡片白、分隔线 `#e3e8ef`、正文 `#1f2937`、次要 `#6b7280`、强调 `#2563eb`（hover `#1d4ed8`）。
  不要再引入旧天蓝 `#0284c7`。
- 字号阶梯只用 11 / 12 / 13 / 14 / 15 / 16 / 18 / 22 px；卡片标题 15、小节标题 13、表格 13、辅助说明 12。
- 卡片：白底 + 1px `var(--line)` + 10px 圆角 + **无投影**；统计卡不填色，状态只用数字颜色与边框。
- `h1`~`h4`、`th` 里不放 emoji / 图标字符。
- 以上由 `tests/ui/theme-unify.test.js` 断言。

### 5.3 文案：不加括号解释，改用悬浮提示

- **界面上的标题、标签、表头、按钮、工序名后面不写括号解释**。需要补充说明时：
  - 静态元素：写在 `data-tip="..."`；
  - 标题旁需要独立提示点：`<span class="eda-tip" tabindex="0" data-tip="...">?</span>`。
- 悬浮气泡由 `packages/shared/eda-tooltip.js` 统一提供，不要再用原生 `title` 或自己写 CSS tooltip。
- 计量单位直接写 `mil`、`mm`，不加括号。选项 `<option>` 里不放括号说明。
- 脚本拼出的提示、标签、表头同样遵守，不要在 JS 里绕开。
- 括号可以出现在**数据本身**里（网络名、示例文本、公式、示例路径），这不算解释。

### 5.4 文案：禁止废话文学

界面文案、`data-tip`、提示信息、报错信息都只写**工程师能直接用的信息**：对象、条件、单位、阈值、动作、结果。

- 禁止：夸赞与自夸（「设计质量极佳」「强大的」「一站式」）、欢迎语、重复标题的副标题、
  「系统将自动……」这类不含判据的描述、提示语里的「成功」「！」、「一键」。
- 提示要给判据。例如写「间距 < 阈值判不符合，重叠判 ≤ 0」，不写「系统智能判定」。
- 空状态写下一步动作，例如「导入走线 TXT 后生成」，不写「暂无数据，敬请期待」。
- `README.md`、提交信息、PR 描述同样不写套话，写事实与数字。
- 由 `theme-unify.test.js` 断言黑名单词与 JS 提示里的「成功」「！」。

## 6. 硬性约定

1. **中文 UI**，简洁、带单位。
2. **不可信文本一律 `escHtml()`**：网表名、层名、Padstack、缺陷原因都来自外部 TXT。
   插入 `innerHTML` 前必须转义；导出 CSV / Excel 用原始值。典型风险样例：`Net: <img src=x onerror=...>`。
3. **图表只用 CSS 或内联 SVG**，不引 ECharts / Chart.js / 任何 CDN。2D 视口用 canvas 的页面，
   关键数据必须同时有 DOM 可断言的形式（jsdom 拿不到 2D 上下文）。
4. **缓存版本号全站一致**：`<link>` 与 `<script src>` 的 `?v=N` 所有页面必须是同一个 N。
   改动任一样式或脚本包后，把**所有页面**的 `?v=` 一起 +1（`portal-and-controls.test.js` 会断言）。
5. **页面包是经典脚本**（共享全局作用域），脚本顺序在 HTML 里固定为：
   shared 基础 → geometry → engines → pages → `eda-tooltip` → `eda-shell` → `ui-prefs`。
   新增页面包文件要同步 HTML 的 `<script>` 列表；引擎是 UMD，可 `require` 进 Node 测试。
6. **给测试用的函数挂到 `window.*`**，页面包末尾已有导出块，跟着加。
7. **界面参数记忆**：新增的 `input[type=number|text|checkbox|radio]` / `select` 默认被
   `packages/shared/ui-prefs.js` 记住（按「页面 + 元素 id」，id 必须唯一）。
   搜索框、筛选下拉、弹窗一次录入、行内模板控件加 `data-no-persist`；`textarea` 自动排除。

### 6.1 从旧版规范保留的约束

1. **页签**用 `nav#tabs button[data-tab]` + 壳层统一的 click 监听，不要在页面包里再写自己的 `switchTab()`；
   新页签同步改页签数量断言（`tests/ui/*` 与 `eda-shell-unify.test.js`）。
   例外：`fanout` 页内的子视图切换函数 `switchTab('tabCanvas')` 是历史接口，测试在用，不要改名。
2. **跨页一致性靠测试守住，不靠记忆**：顶栏 / 壳层 / 配色 / 字号由 `eda-shell-unify.test.js`、`theme-unify.test.js` 跨页断言。
   改壳层样式只改 `eda-shell.css`，不要往页面 CSS 里写 `header{}`、`nav#tabs{}` 覆盖规则。
3. **旧色值不要写回**：`#0284c7`（天蓝）、`#f8fafc` 作页面底、`#0f172a` 作正文、`#64748b` / `#475569` 作次要文字。
   分组标题条用浅灰 `#f8fafc` + 下边框，不用彩色实心条；浅蓝底纹只用于悬停、拖放、状态徽标。
4. **重构不丢测试**：旧测试对不上新结构时，**迁移并改断言**，不要删。删除或合并用例必须在提交信息里列出理由与用例数。
   用例数基线见第 8 节，下降即视为回归。
5. **重构不丢文档**：改写 AGENTS.md 时合并而不是推翻；已踩的坑、已知夹具数字、判据口径一律保留，只修正已过时的部分。
6. **性能与功能都要测**：改动引擎或解析器后跑 `npm run bench`，并在真实浏览器里把每个页面的每个工序点一遍
   （`npm run smoke` 或手动），控制台零报错才算完成。

## 7. 数值与几何：安全方向不可反

DRC 类工具的底线是**宁可判危险，不可乐观**：

- 几何求距容差 **0.01 mil**；与 shapely 基准偏差超过它就算不通过；
- **重叠样本必须判为 ≤ 0**，不允许系统性乐观偏差；
- 圆弧按**扫掠角**判定，不能把弧背面的距离算成弧面距离；
- 盲埋孔按 `Padstack Defined` 起止层判定是否穿越当前走线层，**不穿越的直接跳过**，保持 fail-closed；
- 形状退化等价性：长圆 `w=h` ≡ 圆；圆角矩形 `corner = 短边/2` ≡ 长圆；旋转 90° 后距离不变。

改几何 / 判定逻辑后，**先跑 `npm run test:geometry`**，再看 UI 测试。

## 8. 测试怎么写

页面测试统一用 `tests/helpers/open-page.js`，它会把 `<link rel=stylesheet>` 与 `<script src>` 内联进 jsdom：

```js
const { openPage, tick } = require('../helpers/open-page');
const ctx = openPage('unified.html', { syncCheck: true });   // syncCheck 关掉异步，便于同步断言
const { w, d } = ctx;
await tick(150);                                              // 等 DOMContentLoaded 与 ui-prefs 回填
w.loadUnifiedSampleData(); w.runMasterInspection();
// ctx.errors 收集页面运行期脚本错误；seedStorage / beforeParse 可预置 localStorage
```

要点：

- `new JSDOM(...)` 返回时 `document.readyState` 仍是 `loading`，页面 `DOMContentLoaded` 逻辑（含 `ui-prefs` 回填）要等一个 tick。
- 不要用 `JSDOM.fromFile` 或 `file://` 跑页面脚本；需要 `localStorage` 时必须给 `http://` 源（`openPage` 已处理）。
- 用正则从 HTML 提取内联脚本时必须**非贪婪**，否则会把后面的 `<script src>` 一起吞进来，报 `SyntaxError: Unexpected token '<'`。
- 页面脚本里的顶层 `const` / `let` 不在 `window` 上，要读用 `w.eval('名字')`。
- `jsdom` 不触发 `<img onerror>`，XSS 断言请数节点，不要等回调。
- 页面默认阈值是 0，要造缺陷必须同时设阈值与焊盘直径。
- 断言失败先确认**口径**（阈值、焊盘、是否过滤 GND），再怀疑实现；不要为变绿去改期望数字。
- 重构要保证行为不变：用固定样例（`loadUnifiedSampleData()` + `runMasterInspection()`）
  记录检查项 id 与判定，重构前后逐项比对。当前基线（核对于 `main` @ 8409ea9，`tests/ui/unified-ui.test.js` 守着）：
  223 项、201 项不符合——走线 31（9 不符合）/ 约束 38（全不符合）/ 扇出 1（不符合）/ 铜皮 153（全不符合）；
  DFM 因示例走线圆弧半径与端点不一致整体标为未检查（0 项，`uncheckedReason` 含「圆弧」）。
  旧口径「88 项 / 69 项不符合」已过期。

已知夹具事实（`sample/via_trace_airgap_sample.txt`：97 Item / 71 Trace / 26 Via）：

| 条件 | 结果 |
| --- | --- |
| 阈值 GND 6 / 信号 6，焊盘 GND 7.906 / 信号 9.94 | 42 处缺陷，11 个过孔对象 |
| 阈值 GND 6 / 信号 6，焊盘 GND 7.906 / 信号 12.0 | 44 处缺陷，12 个过孔对象 |
| 默认规则（阈值 0） | 0 处缺陷 |

## 9. 已知坑

- 模板循环渲染的行内控件 id 会重复（例如逐对偶的复核勾选框），任何「按 id」的逻辑都要防重。
- `rule.widths` 必须是数组；`recViol` 是 `Map`；`CopperCheck.parseBoardItems(text, requestedUnit)` 返回**数组**
  （旧文档写「返回 `{}`」是错的，已用 `parseBoardItems('')` 与样例实测）。`requestedUnit` 缺省时引擎静默按 mil 解析，
  必须由页面层先确认源单位再调用（IMP-8）。
- 单位换算口径不统一：`PourChecker.pourUnitToMil` 对非法单位抛错；`normalizeFanoutDataUnit` 回退 mil；
  `coordinateScaleToMil` 对 inch / cm / 未知单位返回 1。新增调用先确认单位已校验，不要依赖引擎兜底（IMP-16）。
- `generateXLSX` 不过滤 XML 1.0 禁用控制字符，外部 TXT 字段含 `\u0001` 等会生成损坏的 xlsx（BUG-6）；
  新增 xlsx 导出前先处理。
- DFM 的 Trace 对象字段是 `len`（不是 `length`），也没有 `segments` 数组。
- 大样本数据集（数个 MB）不入库；引用前先 `fs.existsSync`，缺失就跳过。
- 页面之间不要“统一”成一套引擎：`index.html` 与 `unified.html` 的实现差异是刻意保留的。
- 拆分时 UMD 引擎在浏览器与 Node 里导出方式不同：页面包用全局名（`ConstraintParser`、`FanoutChecker`），测试用 `require`；
  新增导出两边都要验证。
- 经典脚本里同名函数后者覆盖前者，拆分文件时先 `grep -n "^function 名字"` 确认没有重复定义。
- 引擎结果里的 `summary.elapsedMs` 是耗时遥测、扇出方案库记录 id 带 `时间戳+随机` 后缀：
  两者不影响判定字段，做「同输入输出一致」对拍时要先剔除耗时键（`tests/engine/engine-determinism.test.js` 已处理）。
- 拆分经典脚本后顶层 `const` 的初始化顺序依赖脚本顺序：被初始化代码引用的默认值文件要排在前面。
- DFM 页的全局焊盘直径 / 一钻直径输入框（`inpGndPadDiam` 等）只是隐藏，不是删除：旧用例、规则快照与综合页口径仍读它们当默认值，
  真正生效的尺寸来自 Padstack 覆盖表（`padstackRules`，未覆盖的 Padstack 用全局默认值）。不要删这四个 id。
- DFM 明细表是 9 列：孔到孔（孔盘对）缺陷并入同一张表，行带 `tr.pad-pair-row`，序号接在线到孔记录之后。
  孔盘对缺陷超过 1000 条时禁止「全部显示」，自动退回每页 200 条。
- DFM「规律分析」的归并是引擎纯函数 `buildDfmDefectPatternAnalysis`；旧四个下拉与旧图表收进隐藏容器但保留 id，
  列筛选弹层是 `dfm-pattern-filter-popover.js`，外点监听延后一拍挂接，Esc 立即关闭。
- DFM 规则保存先弹出可复制的 JSON 窗口（`dfmRuleExportDialog`），再选复制或下载；受限 iframe 拦截下载时仍能取到内容。

## 10. 提交与 PR

- 提交信息用**中文约定式**：`feat(dfm): …`、`fix(geometry): …`、`refactor(unified): …`、`test(ui): …`、`docs: …`，
  正文写「原来怎样 / 现在怎样 / 为什么」，并附关键验证数字。
- 每个任务一个分支，PR 到 `main`；PR 描述含：背景、改动清单、样例数据实测数字、测试结果。
- **合并前 `npm test` 必须全绿**，用例数只增不减。当前基线（`main` @ 8409ea9 实测：107 个脚本，0 失败，7 项 SKIP）：
  引擎约 246 条：几何对拍 7 / 走线 46 + 1 / DFM 46 + 1 / 扇出 27 / 约束 30 + 25 / 铜皮 30 + 4 + 1 + 5 + 2 + 1 + 5 /
  工程守卫 5 / UMD 双端 5 / 引擎确定性双跑 5；
  UI 约 517 条：copper 125 + 17 + 12 + 1 / dfm 回归 35 + 界面 14 + 规律模式 14 + 明细合并 17 + 规则读写 9 + 单位 9 + 阈值 1 /
  fanout 20 + 12 + 8 + 4 + 4 + 1 + 1 / pour 17 + 23 + 9 + 3 + 其余单用例 / trace 28 + 1 / 参数记忆 21 / 壳层 7 / 风格 9 + 7 /
  入口与控件 7 / 脚本清单 5 / 综合页 `unified-*` 51 个脚本约 65 条（多数是单用例的专项安全回归）。
  统计口径是「`PASS` 行 + TAP `ok` 行」，`check-guide` 等脚本用 TAP 且含子测试，数字是下限；**以 `npm test` 实际输出为准**，
  这里的数字用于发现用例数下降，不用于验收（IMP-6）。
- 不提交 `node_modules/`、临时脚本、开发机绝对路径、`dev/`、`uploads/`、截图等过程产物。

## 11. 交付标准

一个改动算「完成」，需要同时满足：

1. 功能在真实浏览器（`npm run serve` + 页面）里可用，控制台无报错；
2. `npm test` 全绿，且**新增行为有对应用例**；
3. 中文 UI、`escHtml()`、无 CDN、无构建步骤；
4. 符合第 3 节工程化原则：文件与函数未超标、职责单一；
5. 符合第 5 节界面与文案规范：左导航、右工具、`data-tip`、无括号解释、无废话；
6. 改了样式或脚本包 → 全站 `?v=` 已 +1；
7. README 与本文件里相关描述同步更新。

---

## 12. 综合页判定口径

以下是综合一体化页（`unified.html`）已定型的判定与交互口径，改动前后行为须与此一致，对应回归在 `tests/ui/unified-*.test.js`。
原先没有标题与编号，按出现顺序保留，引用时写「第 12 节第 N 段」。

综合走线逐 Item 复用单项线宽引擎（含其序列压缩及可设置的匹配容差，默认 0.001 mil）；差分逐层及总长复用单项数值引擎（含 1e-9 边界余量）。走线源数据支持 mil / µm / mm / inch / cm；约束、DFM/扇出、铜皮须选择源单位后再换算到 mil，未选择时不得判定。扇出容差也影响候选孔范围，增大容差不保证通过数增加。

综合页无可判定对象显示未检查，健康分仅反映已判定模块；无连接记录的信号孔不计作 Padstack 合格；启用项目的未选规则、无约束和层未识别计为未检查，不伪装为不符合或通过。铜皮规则无效时其他模块仍重跑。多文件追加按操作顺序提交，替换、清空或加载示例会取消旧读取。

综合页复核属于本次检查快照；重跑或清空数据会清除旧复核，避免同名对象继承旧确认。

综合走线附加判据以原始 Item 为单位检查总线长范围、列表和综合值，指定线宽累计长度、半径最小值、列表和范围，容差可设置、默认 0.001 mil；缺字段或规则无效保持未检查。单项 v3/v4 快照支持默认规则、启用状态、分项开关和关闭项保留内容；完整模式按单项源单位编辑并保存。规则与数据同单位时保留源数值与容差以维持零容差判定；缺少源精度且零容差须标为未检查。单项规则文件标记错误可在分项导入前明确选单位，全套导入按文件标记；无效的激活判据不能乐观判通过。

启动台和六个检查页顶部构建号必须与全站静态资源版本同步。综合差分默认采用单项 `_P/_N`、`+/-` 后缀，支持手动对及自定义后缀并保存到规则快照；重复或缺失手动网络须未检查。综合差分按单项页原始层名比较，缺层按零做数值比较并独立报告层分布不一致；多端歧义、冲突层规则、无效线长不得当作零或通过。

综合扇出批量导入必须核对每个 Via，不能把残缺孔静默丢弃；文件异步读取不得覆盖之后的编辑或关闭动作。综合方案保存以 mil 为准，坐标与用于分析的 rawX/rawY 必须同步；非数值坐标、负钻径和空方案应拒绝。

综合页全套和分项规则异步导入必须保护用户后续修改；同类别以后发导入为准，不同类别互不覆盖。规则文件读取失败不得改配置。扇出方案编辑和快捷命名须核对原对象，禁止按失效序号覆盖其他方案；异步修改方案库后须立即使旧检查结果失效。

综合数据框源单位必须显式选择，同框追加文件必须同单位；变更单位取消读取并使旧结果失效。综合扇出姿态开关和快照与单项口径一致；待检 Via 未解析、坐标或钻孔有损时整项未检查。截断方案恢复需用户明确确认。

综合 DFM 须核验每个源走线段完整性，漏读、数值截断及圆弧信息不完整时整项未检查，不能用剩余对象判通过。

单项加工能力规律分析每行可聚合多个缺陷，定位必须由用户选择具体缺陷；返回视口定位来源时保留模式筛选、复核与原行位置，检查结果的返回路径不得回归。
