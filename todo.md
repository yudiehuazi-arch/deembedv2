# TODO —— 任务追踪

跨对话的**唯一任务清单**。开工先读 `AGENTS.md` → `handoff.md` → 本文件；收工前更新本文件并重写 `handoff.md`。
历史清单已归档：`docs/archive/refactor-audit-todo.md`（重构后对比 main）、`docs/archive/feattodo.md`（旧主线功能合并）。

状态：`[ ]` 未开始　`[~]` 进行中　`[x]` 已完成并推送　`[-]` 放弃（写明原因）
编号：`T` = 任务，`BUG-n` / `IMP-n` 见 `docs/bugs-and-improvements.md`

## 当前任务：审计 AGENTS.md 与工程（分支 `docs/agents-audit-handoff`）

| # | 内容 | 状态 |
| --- | --- | --- |
| T1 | 克隆仓库，通读 AGENTS.md / README / 旧 todo，跑 `npm test` 取实测基线（107 脚本、742 用例通过、7 项 SKIP、0 失败，耗时约 290 s） | [x] |
| T2 | 旧 `todo.md`、`feattodo.md` 归档到 `docs/archive/`，新建本文件与 `handoff.md` | [~] |
| T3 | 核对 AGENTS.md 与实际工程是否一致（目录、命令、基线数字、行数），列出差异 | [ ] |
| T4 | AGENTS.md 补「会话协议」与跨对话追踪约定，并修正过期数字 | [ ] |
| T5 | 工程代码审计，结果写入 `docs/bugs-and-improvements.md`（只记录，不在本任务内修复） | [ ] |
| T6 | 复核 `npm test` 仍全绿，推送分支，视情况开 PR 到 main | [ ] |

## 待办队列（来自旧清单仍未关闭的项）

| # | 内容 | 来源 | 状态 |
| --- | --- | --- | --- |
| Q1 | 超标文件与超长函数拆分（`unified.html`、`fanout.html`、`dfm.html`；函数 > 80 行 55 个） | 旧 todo B1 | [ ] |
| Q2 | 恢复被删的操作提示：dfm `patHint`、fanout `pnlAdvice`、`viewSchemeBottomHint`，改为 `data-tip` | 旧 todo B3 | [ ] |

## 已完成

见上表 `[x]` 项；更早的完成记录在 `docs/archive/`。
