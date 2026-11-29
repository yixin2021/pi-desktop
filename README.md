# Pi Desktop

[中文](#中文) | [English](#english)

A macOS desktop client for the [pi coding agent](https://pi.dev).  
一个面向 [pi coding agent](https://pi.dev) 的 macOS 桌面客户端。

Early-stage project — no packaged release yet.  
项目仍处于早期阶段，暂未发布正式版本。

![Pi Desktop](docs/screenshots/en-default.png)

---

## 中文

### 这是什么

Pi Desktop 把 pi 的终端体验搬进桌面：每个项目一个独立的 agent 进程，对话、工具调用、审批、
文件变更和会话历史都在同一个窗口里完成。应用内置 pi SDK，运行在 Electron 自带的 Node 上，
不需要额外安装 pi CLI；模型、密钥、扩展和历史会话继续复用 `~/.pi/agent`。

界面以浅色/深色双主题、0.5px 细线、紧凑密度为基调，强调色只用于焦点与发送。

### 目前支持

#### 对话与 agent

- 流式输出、thinking 折叠、工具调用卡片（输入/输出/耗时）。
- 危险工具（bash / edit / write / 未知工具）执行前内联审批：允许一次 / 本会话始终允许 / 拒绝。
- 硬拦截 `rm -rf /`、`mkfs`、`dd of=/dev/*`、`sudo`、关机重启、fork bomb 等命令，并限制写入路径必须在工作区内。
- 每轮结束显示 token、耗时、完成时间，可**从任意一轮创建会话分支**。
- 每轮列出新增/修改文件（+N −M），点开右侧预览或展开 Diff；列表随会话持久化，切换会话后再回来仍在。
- 对话中**选中文字**可浮出「引用到对话」，以 Markdown 引用块插入输入框。
- 用户消息悬停提供**复制 / 编辑**；编辑会回填输入框，生成中会先停止；重新发送会覆盖原消息及其后续对话。

#### 工作区与会话

- **多工作区并行**：每个项目一个独立 agent 进程，切换项目时后台继续运行。
- 侧栏按项目展示会话，支持跨项目搜索、重命名、加载态与失败重试。
- 会话悬停显示归档与「⋯」菜单；右键菜单支持重命名、创建分支、归档、永久删除。
- 归档会话在「设置 › 归档」中恢复或批量删除。
- 会话文件与终端 `pi` 兼容，可以在桌面端与终端之间接力。

#### 文件

- **右侧文件面板**：顶栏按钮开关；「文件」标签是当前项目的目录树，逐级展开。
- 点击文件以**标签页**打开，支持同时打开多个文件、切换、逐个关闭；切换项目自动刷新。
- 二进制文件、超大文件（>256 KB）有提示，可在默认应用打开。
- 本轮变更文件右键支持：引用到对话、在文件面板打开、在 Finder 中显示、展开 Diff。
- 输入 `@` 浏览项目文件（目录/文件均显示路径，支持进入目录与搜索）。
- 输入 `/` 选择内置命令（`/new`、`/compact`、`/tools`、`/settings`）或技能。

#### 模型与用量

- 模型列表与选择器显示**真实厂商 logo**（OpenAI / Claude / DeepSeek / Gemini / Kimi / Qwen / GLM / Grok 等），
  按模型 id 自动识别厂商；网关类 provider 也能显示真实厂商。
- 模型启用/隐藏、设为默认、添加 provider 与模型、编辑已有模型。
- 思考强度滑块；输入框下方居中的三项：累计 token、缓存命中率、上下文占比。
- 点 token/缓存打开用量看板（未缓存输入 / 缓存读取 / 输出 / 命中率），点上下文打开占用看板
  （系统提示词 / 工具定义 / 对话消息）。

#### 模式与工具

- 输入框右下角切换模式：标准 / 只读 / 仅聊天 / 全部，支持新建自定义模式。
- 「管理工具…」可按本次会话勾选启用的工具（内置 / 子代理 / MCP / 扩展分组），立即生效。

#### 设置中心

- **常规**：主题、语言（English / 中文，默认英文）、对话模式管理。
- **模型**：模型列表、添加/编辑、默认模型、厂商图标。
- **技能**：创建、从本地目录或 GitHub 安装（需 `SKILL.md`）、仅手动调用开关。
- **子代理**：内置启停与并发上限；默认播种 `general-purpose` / `explore` / `plan`；
  新建时可勾选工具，并配置技能/扩展/MCP 资源、代码模式、模型、思考级别、最大轮次、
  继承父会话上下文与后台运行。
- **插件**：安装/卸载 `npm:` / `git:` 包；内置精选插件市场；安装时只更新当前插件按钮状态；
  安装/卸载不写入会话；从 Finder 启动时自动发现 npm，避免 `spawn npm ENOENT`。
- **MCP**：JSON 配置写入全局或当前项目 `.pi/mcp.json`；支持 `mcpServers`、VS Code `servers`、
  Zed `context_servers`、opencode `mcp`、单个服务器、名称映射、URL、命令行，以及
  `pi` / `claude` / `codex` / `gemini` / `code --add-mcp` 命令；面板内提供可点击的格式示例。
- **归档**：恢复、永久删除、批量删除。
- **关于**：应用标识、应用版本与内置 pi SDK 版本。

### 界面截图

| | |
| --- | --- |
| ![主界面](docs/screenshots/en-default.png)<br>主界面 / Main UI | ![本轮文件](docs/screenshots/turn-files.png)<br>本轮变更文件与引用 / Turn files & reference |
| ![文件面板](docs/screenshots/file-panel.png)<br>右侧文件面板与多标签 / File panel & tabs | ![会话操作](docs/screenshots/session-hover.png)<br>会话悬停操作 / Session actions |
| ![划词引用](docs/screenshots/selection-quote.png)<br>选中文字引用 / Quote selection | ![模型设置](docs/screenshots/settings-models.png)<br>模型与厂商 logo / Models |
| ![子代理](docs/screenshots/settings-subagents.png)<br>新建子代理 / Subagent form | ![MCP](docs/screenshots/settings-mcp.png)<br>MCP 多格式 / MCP formats |
| ![插件](docs/screenshots/settings-plugins.png)<br>插件市场 / Plugin marketplace | ![归档](docs/screenshots/settings-archive.png)<br>归档管理 / Archive |

### 快速开始

要求：

- macOS
- Node.js ≥ 22.19 与 npm
- 一个可用的 pi agent 配置：`~/.pi/agent/models.json` 与对应凭据（应用不自带 API Key）

```bash
git clone https://github.com/yixin2021/pi-desktop.git
cd pi-desktop
npm install
npm run dev
```

其他命令：

```bash
npm run typecheck  # TypeScript 静态检查
npm run build      # 编译 main / preload / renderer
npm run dist       # 生成未签名的 macOS arm64 .app 与 .dmg（release/）
```

### 安全边界

- 只读工具（read / ls / grep / find 等）自动放行。
- bash / edit / write / 未知工具执行前必须审批。
- 硬拦截破坏性命令，并限制写入路径必须在工作区内。
- 所有拦截与审批都会作为工具结果回给模型，并在对话里留下提示。

### 项目结构

```text
src/agent-host/index.mjs       独立 Node 进程：pi SDK、事件归一化、审批、会话读写
src/main/                      窗口、IPC、每个工作区一个 host、设置持久化
src/preload/index.ts           contextBridge 白名单
src/renderer/                  React + zustand，自绘界面
src/shared/protocol.ts         三端共用的类型与协议
scripts/                       图标、CDP 验证、打包辅助脚本
build/                         应用图标
```

渲染进程不接触 Node；agent 运行在独立进程中，崩溃由主进程自动重启并恢复会话；UI 只依赖自定义
`HostEvent` 协议，不直接引用 pi SDK 类型。

### 已知限制

- 目前只提供 macOS arm64 打包，构建未签名，也没有自动更新。
- 没有内置 PTY 终端与图片输入。
- 子代理的工具由 subagent 扩展提供；桌面端负责管理 profile，未安装扩展时模型侧不会有 agent 工具。
- 模型 OAuth 登录仍走 pi 自身；桌面端只编辑 `models.json`。
- 插件市场是内置精选清单，不是实时全量搜索；暂不支持插件禁用与版本更新。
- 从 Finder 启动时 PATH 较窄：npm 已自动发现，但 `rg` / `fd` 是否可用仍取决于 PATH。

### 致谢

- [pi coding agent](https://pi.dev) — agent runtime 与 SDK
- [@lobehub/icons](https://github.com/lobehub/lobe-icons) — 厂商 logo 路径（MIT）；商标归各厂商所有
- Electron / React / Vite / zustand

---

## English

### What is this

Pi Desktop brings the pi coding agent into a desktop app: one independent agent process per project,
with chat, tool calls, approvals, file changes and session history in a single window. The app bundles
the pi SDK and runs it on Electron's built-in Node, so no separate pi CLI is required. Models, keys,
extensions and session history keep using `~/.pi/agent`.

The UI is built around light/dark themes, 0.5px hairlines, compact density, and a single accent color
used only for focus and send.

### What works today

#### Chat & agent

- Streaming output, collapsible thinking, tool cards with input/output/duration.
- Inline approval before dangerous tools (bash / edit / write / unknown): allow once / always in this session / deny.
- Hard blocks for `rm -rf /`, `mkfs`, `dd of=/dev/*`, `sudo`, shutdown, fork bombs, etc.; writes are restricted to the workspace.
- Per-turn token usage, duration and finish time; **branch any turn** into a new session.
- Added/modified files per turn (+N −M), preview on the right or expand a diff; the file list is persisted with the session.
- **Select text in the conversation** to quote it into the composer as a Markdown blockquote.
- Hover a user message for **Copy / Edit**; editing prefills the composer and stops an in-flight run; resending replaces
  the original message and everything after it.

#### Projects & sessions

- **Parallel projects**: one agent process per project; background work continues when you switch.
- Sessions grouped by project, cross-project search, rename, loading skeletons and retry.
- Hover a session for archive and a “⋯” menu; rename, branch, archive, or delete permanently.
- Archived sessions can be restored or batch-deleted in Settings › Archive.
- Session files are compatible with the terminal `pi`, so you can continue a session in either place.

#### Files

- **Right-side file panel** toggled from the header; the “File” tab is the project directory tree.
- Click a file to open it in a **tab**; multiple files can stay open, switch and close independently.
  Switching projects reloads the tree and clears open files.
- Binary and oversized files (>256 KB) are flagged; open them in the default app if needed.
- Right-click a changed file to reference it, open it in the panel, reveal it in Finder, or toggle its diff.
- Type `@` to browse project files (directories and paths, with search); type `/` for built-in commands
  (`/new`, `/compact`, `/tools`, `/settings`) or skills.

#### Models & usage

- **Real vendor logos** in the model list and picker (OpenAI / Claude / DeepSeek / Gemini / Kimi / Qwen / GLM / Grok,
  etc.), matched by model id — gateway providers still show the real vendor.
- Enable/hide models, set the default, add providers/models, edit existing models.
- Reasoning slider; centered status bar with cumulative tokens, cache hit rate and context usage.
- Click tokens/cache for a usage breakdown, click context for the system/tools/messages split.

#### Modes & tools

- Switch modes at the bottom-right of the composer: Standard / Read-only / Chat only / Full, plus custom modes.
- “Manage tools…” selects the tools available to the current conversation (built-in / subagent / MCP / extension).

#### Settings

- **General**: theme, language (English / 中文, English by default), chat mode management.
- **Models**: list, add/edit, default model, vendor icons.
- **Skills**: create, install from a local folder or GitHub (`SKILL.md`), manual-only switch.
- **Subagents**: enable/disable built-ins and concurrency; seeds `general-purpose`, `explore`, `plan`; the create
  form supports tool checkboxes, skills/extensions/MCP resources, code mode, model, thinking level, max turns,
  inherit parent context and background execution.
- **Plugins**: install/uninstall `npm:` / `git:` packages; curated marketplace; per-plugin install state;
  install/uninstall never writes into the conversation; npm is discovered automatically when launched from Finder.
- **MCP**: write JSON to global or project `.pi/mcp.json`; accepts `mcpServers`, VS Code `servers`, Zed
  `context_servers`, opencode `mcp`, single servers, name maps, URLs, command lines and
  `pi` / `claude` / `codex` / `gemini` / `code --add-mcp` commands. Clickable format examples are built in.
- **Archive**: restore, delete permanently, batch delete.
- **About**: app identity, app version and bundled pi SDK version.

### Screenshots

| | |
| --- | --- |
| ![Main UI](docs/screenshots/en-default.png)<br>Main UI | ![Turn files](docs/screenshots/turn-files.png)<br>Turn files & reference |
| ![File panel](docs/screenshots/file-panel.png)<br>File panel & tabs | ![Session actions](docs/screenshots/session-hover.png)<br>Session hover actions |
| ![Quote selection](docs/screenshots/selection-quote.png)<br>Quote selection | ![Models](docs/screenshots/settings-models.png)<br>Models & vendor logos |
| ![Subagents](docs/screenshots/settings-subagents.png)<br>Subagent form | ![MCP](docs/screenshots/settings-mcp.png)<br>MCP formats |
| ![Plugins](docs/screenshots/settings-plugins.png)<br>Plugin marketplace | ![Archive](docs/screenshots/settings-archive.png)<br>Archive management |

### Quick start

Requirements:

- macOS
- Node.js ≥ 22.19 and npm
- A working pi agent configuration: `~/.pi/agent/models.json` plus credentials (the app does not ship API keys)

```bash
git clone https://github.com/yixin2021/pi-desktop.git
cd pi-desktop
npm install
npm run dev
```

Other commands:

```bash
npm run typecheck  # TypeScript checks
npm run build      # build main / preload / renderer
npm run dist       # unsigned macOS arm64 .app and .dmg in release/
```

### Security model

- Read-only tools (read / ls / grep / find, …) run without prompting.
- bash / edit / write / unknown tools require approval.
- Destructive commands are hard-blocked; writes must stay inside the workspace.
- Blocks and approvals are returned to the model and shown in the conversation.

### Architecture

```text
src/agent-host/index.mjs       standalone Node process: pi SDK, event normalization, approvals, sessions
src/main/                      window, IPC, one host per workspace, persisted settings
src/preload/index.ts           contextBridge allowlist
src/renderer/                  React + zustand, custom UI
src/shared/protocol.ts         shared types and protocol
scripts/                       icon generation, CDP verification, packaging helpers
build/                         app icon
```

The renderer never touches Node. Agents run in separate processes; the main process restarts a crashed host
and restores its session. The UI depends only on the app's own `HostEvent` protocol, not on pi SDK types.

### Known limitations

- macOS arm64 packaging only; builds are unsigned and there is no auto-update.
- No embedded PTY terminal or image input.
- Subagent tools come from a subagent extension; the desktop manages profiles, but without the extension the
  model has no agent tools.
- OAuth login still goes through pi; the app only edits `models.json`.
- The plugin marketplace is a curated built-in list, not a live search; disabling and version updates are not supported yet.
- When launched from Finder, PATH is narrow: npm is discovered automatically, but `rg` / `fd` availability still
  depends on PATH.

### Credits

- [pi coding agent](https://pi.dev) — agent runtime and SDK
- [@lobehub/icons](https://github.com/lobehub/lobe-icons) — vendor logo paths (MIT); trademarks belong to their owners
- Electron / React / Vite / zustand

---

If you run into issues, please open a GitHub issue with your macOS version, Node version and the relevant logs.  
遇到问题欢迎提 GitHub Issue，并附上 macOS 版本、Node 版本与相关日志。
