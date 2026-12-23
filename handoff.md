# HANDOFF —— 交接记忆

给**下一场对话**的人或 AI 读。每次收工**整体重写**本文件（不是追加），只保留当前有效的信息。
任务清单在 `todo.md`，规范在 `AGENTS.md`，缺陷与改进清单在 `docs/bugs-and-improvements.md`。

## 当前状态

- 最后更新：本文件创建时（审计进行中，未收工）
- 工作分支：`docs/agents-audit-handoff`（从 `main` 的 8409ea9 切出）
- 已推送：见 `git log origin/docs/agents-audit-handoff`
- `main` 基线：`npm test` 全绿，107 个脚本、约 763 个用例通过（引擎 246 + UI 517，按 PASS 行与 TAP `ok` 行统计）、7 项 SKIP、0 失败；`npm run bench` 4 个脚本通过，约 38 s

## 正在做 / 下一步

1. 完成 `todo.md` 的 T2~T6。
2. 审计结果写入 `docs/bugs-and-improvements.md`，每条带文件路径与复现方式。

## 环境事实（会话开始先确认）

- 项目是纯前端（原生 HTML/CSS/JS），无构建步骤。唯一依赖 `jsdom`，`npm install` 即可。
- `npm test` 约 290 s，沙箱默认命令超时 180 s：**用 `timeout` 参数 ≥ 300000，或分组跑**
  （`npm run test:engine` 约数秒；`node tools/run-tests.js ui <关键字>` 按文件名过滤）。
- 3 个「真实附件」脚本在无大样本时输出 SKIP 并以 0 退出：
  `real-attachment-parity`、`unified-dfm-real-parity`、`unified-trace-real-diff`（共 7 项 SKIP）。
  SKIP 不等于通过，改走线 / DFM / 扇出判定时需要用户提供真实附件再跑。
- 编辑工具只能改工作目录内的文件：仓库克隆在 `<工作目录>/deembedv2/`，用 `read_file` / `edit_file` 改，不要用 bash 写文件。
- 推送凭据由用户在对话里给出，**不要写进任何文件、remote URL 或提交**。
  推送时用临时 header：`git -c http.extraheader="Authorization: Basic $(printf 'x-access-token:<TOKEN>' | base64 -w0)" push`。
- 仓库没有后端，不需要启动服务即可跑测试；浏览器冒烟（`npm run smoke`）需要 playwright，沙箱未装。

## 约定

- 每完成一个可验证单元就提交并推送，不攒大提交（AGENTS.md 第 3 节第 7 条）。
- 提交信息用中文约定式：`docs: …`、`fix(dfm): …`。
- 任务一个分支，PR 到 `main`。

## 未决问题

- 分支是否直接合入 `main`：等用户确认。未合入前，新对话克隆 `main` 看不到本文件，需要 `git checkout docs/agents-audit-handoff`。
