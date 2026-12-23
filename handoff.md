# HANDOFF —— 交接记忆

给**下一场对话**的人或 AI 读。每次收工**整体重写**本文件（不是追加），只保留当前有效的信息。
任务清单在 `todo.md`，规范在 `AGENTS.md`（第 0 节是会话协议），缺陷与改进清单在 `docs/bugs-and-improvements.md`。

## 当前状态

- 工作分支：`docs/agents-audit-handoff`，从 `main` @ 8409ea9 切出，已全部推送，工作区干净。
- **未合入 `main`，也未开 PR**：新对话克隆 `main` 看不到本文件。先 `git fetch && git checkout docs/agents-audit-handoff`，
  或由用户确认后合并。
- 本分支只改文档（`AGENTS.md`、`todo.md`、`handoff.md`、`docs/`），没有改任何代码，代码行为与 `main` 一致。
- `main` 基线：`npm test` 全绿，107 个脚本、约 763 个用例通过（引擎 246 + UI 517，按 PASS 行与 TAP `ok` 行统计）、
  7 项 SKIP、0 失败；`npm run bench` 4 个脚本通过，约 38 s。

## 本轮做了什么

1. 旧 `todo.md`、`feattodo.md` 移入 `docs/archive/`（`git mv`，历史保留）。
2. 新建 `todo.md`（任务追踪）、`handoff.md`（本文件）、`docs/bugs-and-improvements.md`。
3. 核对 `AGENTS.md` 与工程：**原来不能正确追踪进度**——没有任何 todo / handoff 约定，且第 2/3/4/8/9/10 节的命令、
   行数、基线数字已过期（例如综合页样例基线写 88 项，实测 223 项）。已加第 0 节并按实测修正，第 11 节后的无标题段落成为第 12 节。
4. 审计出 6 个缺陷、12 项文档偏差（DOC-1~10 已在 AGENTS.md 修正，DOC-11/12 是 README）、18 项改进，另列了「已检查且未发现问题」与「未覆盖」。

## 下一步

按 `todo.md` 的队列 Q3~Q9 逐项修复；每项改代码前先在 `docs/bugs-and-improvements.md` 对应条目看复现方式。建议顺序：

1. BUG-2（`run-tests.js` 0 脚本退出 0，会让后续所有回归验证失真）→ 再做其余。
2. BUG-1（`serve.js` 的 `/%00` 崩溃）、BUG-6（xlsx 控制字符）：都要补测试。
3. Q9（单位口径统一）涉及判定口径，先问用户。

## 环境事实（会话开始先确认）

- 纯前端（原生 HTML / CSS / JS），无构建步骤。唯一依赖 `jsdom`，`npm install` 即可。Node 要 20.19+ / 22.13+ / 24+（沙箱是 v20.20.2）。
- `npm test` 串行约 290 s，**命令超时要设到 ≥ 300000 ms**；引擎测试数秒；`node tools/run-tests.js ui <关键字>` 按文件名过滤。
- 3 个「真实附件」脚本（`real-attachment-parity`、`unified-dfm-real-parity`、`unified-trace-real-diff`）无数据时 SKIP 并退出 0，
  环境变量 `PCB_CHECKER_FIXTURES_DIR` 指向用户本地附件目录才会真正运行。SKIP 不等于通过。
- 浏览器冒烟（`npm run smoke`、`smoke:click`）需要 playwright + chromium，沙箱没有，本轮未跑；canvas 与真实交互未验证。
- 编辑工具只能改工作目录内的文件：仓库克隆在 `<工作目录>/deembedv2/`，用 `read_file` / `edit_file` 改，不要用 bash 重定向写文件。
- 推送令牌由用户在对话里提供，**不要写进任何文件、remote URL 或提交**（本仓库当前没有）。
  用一次性 header 推送，写法见 AGENTS.md 第 0 节。
- 统计用例数时脚本标题行 `===== … =====` 不是汇总行，TAP 脚本用 `ok N` 计数；详见 AGENTS.md 第 0 节。

## 未决问题（需要用户回答）

1. 本分支是否直接合入 `main`，还是先开 PR？（`AGENTS.md` 第 10 节规定一任务一分支、PR 到 `main`。）
2. Q9 单位换算统一会改引擎对非法单位的行为（抛错），是否同意？
3. 能否提供真实附件目录或脱敏小样本，让 3 个 SKIP 脚本能在这类环境里真正运行？
