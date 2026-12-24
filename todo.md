# TODO —— 任务追踪

跨对话的**唯一任务清单**。开工先读 `AGENTS.md` → `handoff.md` → 本文件；收工前更新本文件并重写 `handoff.md`。
历史清单已归档：`docs/archive/refactor-audit-todo.md`（重构后对比 main）、`docs/archive/feattodo.md`（旧主线功能合并）。

状态：`[ ]` 未开始　`[~]` 进行中　`[x]` 已完成并推送　`[-]` 放弃（写明原因）
编号：`T` = 任务，`BUG-n` / `IMP-n` 见 `docs/bugs-and-improvements.md`

## 当前任务：审计 AGENTS.md 与工程（分支 `docs/agents-audit-handoff`）

| # | 内容 | 状态 |
| --- | --- | --- |
| T1 | 克隆仓库，通读 AGENTS.md / README / 旧 todo，跑 `npm test` 取实测基线（107 脚本、约 763 用例通过、7 项 SKIP、0 失败，耗时约 290 s；bench 4 脚本通过约 38 s） | [x] |
| T2 | 旧 `todo.md`、`feattodo.md` 归档到 `docs/archive/`，新建本文件与 `handoff.md` | [x] |
| T3 | 核对 AGENTS.md 与实际工程是否一致（目录、命令、基线数字、行数），差异记入清单 DOC-1~12 | [x] |
| T4 | AGENTS.md 补第 0 节「会话协议」，修正第 2 / 3 / 4 / 8 / 9 / 10 节过期内容，第 11 节后的无标题段落加标题为第 12 节 | [x] |
| T5 | 工程代码审计，结果写入 `docs/bugs-and-improvements.md`（只记录，不在本任务内修复）：6 个缺陷、12 项文档偏差、18 项改进 | [x] |
| T6 | 复核 `npm test` 仍全绿，推送分支，视情况开 PR 到 main | [ ] |

## 当前修复：扇出方案片段钻径

| # | 内容 | 状态 |
| --- | --- | --- |
| T7 | 保留单项扇出方案编辑中粘贴 Via 的钻径，回归保存及 JSON 导出再导入 | [x] |
| T8 | 修复扇出规律分析 Padstack 名称误换算、分类与复核口径 | [x] |
| T9 | 扇出几何视口返回发起定位的页面并保留位置 | [x] |
| T10 | 加工能力规律分析支持查看具体缺陷并定位，视口返回来源行 | [x] |

## 待办队列（来自旧清单仍未关闭的项）

| # | 内容 | 来源 | 状态 |
| --- | --- | --- | --- |
| Q1 | 超标文件与超长函数拆分（`unified.html`、`fanout.html`、`dfm.html`；函数 > 80 行 55 个） | 旧 todo B1 | [ ] |
| Q2 | 恢复被删的操作提示：dfm `patHint`、fanout `pnlAdvice`、`viewSchemeBottomHint`，改为 `data-tip` | 旧 todo B3 | [ ] |
| Q3 | 修 BUG-1（serve.js `%00` 崩溃，加 try/catch 或拒绝含 `\0` 的路径，补测试） | bugs 清单 | [ ] |
| Q4 | 修 BUG-2（run-tests.js 0 个脚本时非 0 退出）与 IMP-5 / IMP-6（并行、打印用例总数与 SKIP 数） | bugs 清单 | [ ] |
| Q5 | 修 BUG-6（xlsx 过滤 XML 1.0 禁用控制字符，补引擎测试）与 IMP-14 | bugs 清单 | [ ] |
| Q6 | 修 BUG-3（仪表盘孤立右括号）、BUG-4 / IMP-18（trace 入口对 null）、BUG-5（engines.node） | bugs 清单 | [ ] |
| Q7 | 修 DOC-11 / DOC-12（README 命令表与 bench 描述） | bugs 清单 | [ ] |
| Q8 | IMP-1 / IMP-3：守卫棘轮收紧到 53，并给 4 个超 600 行 CSS 加封顶 | bugs 清单 | [ ] |
| Q9 | IMP-16 / IMP-17：统一单位换算与非法单位处理（涉及判定口径，需用户确认后再做，改前跑几何与走线对拍） | bugs 清单 | [ ] |

## 已完成

见上表 `[x]` 项；更早的完成记录在 `docs/archive/`。
