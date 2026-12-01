# Pi Desktop

[English](README.md) | **中文**

**面向 [pi coding agent](https://pi.dev) 的 macOS 桌面客户端** —— 给 `pi` 编程 agent 用的原生图形界面，
对话、工具审批、文件 Diff 与会话历史都在同一个窗口里。如果你在终端里用 pi，又想要桌面端，这就是那个应用。
macOS · Electron · React · TypeScript。

最新版本：**[v0.1.1](https://github.com/yixin2021/pi-desktop/releases/tag/v0.1.1)**（macOS arm64，未签名）。

![Pi Desktop](docs/screenshots/en-default.png)

## 这是什么

Pi Desktop 把 pi 的终端体验搬进桌面：每个项目一个独立的 agent 进程，对话、工具调用、审批、
文件变更和会话历史都在同一个窗口里完成。应用内置 pi SDK，运行在 Electron 自带的 Node 上，
不需要额外安装 pi CLI；模型、密钥、扩展和历史会话继续复用 `~/.pi/agent`。

界面以浅色/深色双主题、0.5px 细线、紧凑密度为基调，强调色只用于焦点与发送。

## 下载安装

从 [最新 Release](https://github.com/yixin2021/pi-desktop/releases/tag/v0.1.1) 下载 `.dmg`，打开后把
**Pi Desktop** 拖进「应用程序」即可。

当前构建未签名，首次打开会被系统拦截：右键点应用选「打开」，或在「系统设置 › 隐私与安全性」里放行。
更新走同一条路径：应用会把新的 `.dmg` 下载到 `~/Downloads` 并自动打开，由你拖拽覆盖旧版本。

## 目前支持

### 对话与 agent

- 流式输出、thinking 折叠、工具调用卡片（输入/输出/耗时）。
- 危险工具（bash / edit / write / 未知工具）执行前内联审批：允许一次 / 本会话始终允许 / 拒绝。
- 模型与思考强度旁有权限选择：**请求审批**、**帮我审批**、**完全权限**；选择按会话保存，新会话一律从请求审批开始。
- 硬拦截 `rm -rf /`、`mkfs`、`dd of=/dev/*`、`sudo`、关机重启、fork bomb 等命令，并限制写入路径必须在工作区内。
- 每轮结束显示 token、耗时、完成时间，可**从任意一轮创建会话分支**。
- 每轮列出新增/修改文件（+N −M），点开右侧预览或展开 Diff；列表随会话持久化，切换会话后再回来仍在。
- 用户消息悬停提供**复制 / 编辑**；编辑会回填输入框，生成中会先停止；重新发送会覆盖原消息及其后续对话。
- 对话区左侧有本会话的**消息导航**：收起只显示序号，悬停展开可滚动浏览每轮消息摘要，点击跳到对应位置。
- 会话滑动或点击即视为已读，不必逐条打开。

### 消息队列

运行中按 `Enter` 不再打断当前这一轮，而是把消息排进输入框上方的队列。队列里每条都能**编辑**、**删除**或
**立即发送**；立即发送会作为引导插入当前这一轮，本轮结束后队列再按顺序自动发出。

### 输入框引用

挂到输入框上的引用都会显示成可移除的卡片，并按各自的正确形式发给模型：

- **项目文件**：输入 `@` 选择文件，或在变更文件上右键「引用到对话」。以 `@相对路径` 发送，由 pi 自己读取。
- **本机文件与图片**：点输入框最左侧的 `+`，或把文件拖到输入框上。文本文件内联为 `<file name="…">`，
  图片作为真正的 image part 发送，并在卡片上显示缩略图。
- **截图**：直接在输入框里粘贴图片即可。
- **对话片段**：在对话中选中文字，点「引用到对话」，以引用块插入消息。

限制：图片 8 MB、单个内联文本 256 KB（更大的文件请改用 `@` 让 pi 自己读）、单条消息内联文本 512 KB。
被拒绝的引用会直接在卡片上显示原因。

### 工作区与会话

- **多工作区并行**：每个项目一个独立 agent 进程，切换项目时后台继续运行。
- **内置默认工作区**：`~/.pi/desktop-workspace`，不属于任何项目，适合临时提问、写草稿或做试验。
  侧栏固定排在项目列表最后，没有「从列表移除」，也不会混进项目列表。
- **新建会话可指定落点**：输入框上方的面包屑选择默认工作区、某个项目或跟随当前项目；
  选中 git 项目时还能选分支，并勾选 `worktree` 在新工作树里开会话。
- **项目拖动排序**：按住项目行拖到目标位置即可调整顺序，顺序写入设置、重启后保持；
  默认工作区固定在最下面，不参与排序。
- 侧栏每个项目悬停显示 `+`，直接在该项目里新建会话。
- 侧栏按项目展示会话，支持跨项目搜索、重命名、加载态与失败重试。
- 会话悬停显示归档与「⋯」菜单；右键菜单支持重命名、创建分支、归档、永久删除。
- 归档会话在「设置 › 归档」中恢复或批量删除。
- 会话文件与终端 `pi` 兼容，可以在桌面端与终端之间接力。

### 文件

- **右侧文件面板**：顶栏按钮开关；「文件」标签是当前项目的目录树，逐级展开。
- 点击文件以**标签页**打开，支持同时打开多个文件、切换、逐个关闭；切换项目自动刷新。
- 代码按文件类型**语法高亮**（TS / JS / Python / Go / Rust / Java / Swift / SQL / YAML 等），
  可**折叠**函数、类与顶层导入块。
- Markdown 文件支持**预览 / 源码**切换。
- 文件树上悬停**文件或目录**可一键引用到对话；右键支持引用、打开（文件）与在 Finder 中显示。
- 面板顶栏可**全屏查看**文件（`Esc` 退出），铺满会话区但保留左侧列表；代码铺满宽度，Markdown 保持舒适行宽。
- 文件内容里**框选文字**可浮出「引用到对话」，也可用面板顶栏的引用按钮引用整个文件。
- 二进制文件、超大文件（>256 KB）有提示，可在默认应用打开。
- 本轮变更文件右键支持：引用到对话、在文件面板打开、在 Finder 中显示、展开 Diff。
- 输入 `@` 浏览项目文件（目录/文件均显示路径，支持进入目录与搜索）。
- 输入 `/` 选择内置命令（`/new`、`/compact`、`/tools`、`/settings`）或技能。

### 模型与用量

- 模型列表与选择器显示**真实厂商 logo**（OpenAI / Claude / DeepSeek / Gemini / Kimi / Qwen / GLM / Grok 等），
  按模型 id 自动识别厂商；网关类 provider 也能显示真实厂商。
- 模型启用/隐藏、设为默认、添加 provider 与模型、编辑已有模型。
- 思考强度列表选择（关闭 / 低 / 中 / 高 / 最高）；输入框下方居中的三项：累计 token、缓存命中率、上下文占比。
- 点 token/缓存打开用量看板（未缓存输入 / 缓存读取 / 输出 / 命中率），点上下文打开占用看板
  （系统提示词 / 工具定义 / 对话消息）。

### 模式与工具

- 输入框右下角切换模式，顺序为**自动** / 标准 / 只读 / 仅聊天 / 全部，支持新建自定义模式；新会话默认进入**自动**。
- **自动模式**首屏只挂 `read`、`bash`、`edit`、`write` 四个核心工具，外加 `find_tools`、`use_tools` 两个元工具。
  模型需要别的能力时先按关键词搜索，再用 `use_tools` 激活，首轮上下文更小、工具按需增长。
- 「管理工具…」可按本次会话勾选启用的工具（内置 / 子代理 / MCP / 扩展分组），立即生效；
  选择结果按会话保存，重开该会话时自动还原。

### 设置中心

- **常规**：主题、语言（English / 中文，默认英文）、页面字体与代码字体、对话模式管理。
  两类字体都从可搜索的系统字体列表里选，并可单独设置字号，默认 14px。
- **模型**：模型列表、添加/编辑、默认模型、厂商图标。
- **技能**：创建、从本地目录（可直接选文件夹）或 GitHub 安装（需 `SKILL.md`）、仅手动调用开关。
- **子代理**：内置启停与并发上限；默认播种 `general-purpose` / `explore` / `plan`；
  新建时工具模式可选**自动**（内置工具全挂 + `find_tools` / `use_tools`，不用勾选）或手动勾选，
  并配置技能/扩展/MCP 资源、代码模式、模型、思考级别、最大轮次、继承父会话上下文与后台运行。
- **插件**：安装/卸载 `npm:` / `git:` 包；内置精选插件市场；安装时只更新当前插件按钮状态；
  安装/卸载不写入会话；从 Finder 启动时自动发现 npm，避免 `spawn npm ENOENT`。
- **MCP**：JSON 配置写入全局或当前项目 `.pi/mcp.json`；支持 `mcpServers`、VS Code `servers`、
  Zed `context_servers`、opencode `mcp`、单个服务器、名称映射、URL、命令行，以及
  `pi` / `claude` / `codex` / `gemini` / `code --add-mcp` 命令；面板内提供可点击的格式示例。
- **归档**：恢复、永久删除、批量删除。
- **关于**：应用标识、应用版本、内置 pi SDK 版本，以及手动「检查更新」按钮。

### 自动更新

- 打包版启动约 3 秒后自动检查 GitHub Releases（设置 `PI_DESKTOP_NO_UPDATE_CHECK=1` 可关闭），
  结果在左下角提醒里展示。
- 已签名构建由 `electron-updater` 直接下载并安装；未签名构建会把 `.dmg` 下载到 `~/Downloads` 后打开，
  因为 Squirrel 会拒绝签名不一致的更新包。
- 没有新版本时提示「已经是最新版本」，几秒后自动收起；设置 › 关于 里也能手动触发同一套检查。

## 界面截图

| | |
| --- | --- |
| ![主界面](docs/screenshots/en-default.png)<br>主界面 / Main UI | ![本轮文件](docs/screenshots/turn-files.png)<br>本轮变更文件与引用 / Turn files & reference |
| ![文件面板](docs/screenshots/file-panel.png)<br>右侧文件面板与多标签 / File panel & tabs | ![会话操作](docs/screenshots/session-hover.png)<br>会话悬停操作 / Session actions |
| ![划词引用](docs/screenshots/selection-quote.png)<br>选中文字引用 / Quote selection | ![模型设置](docs/screenshots/settings-models.png)<br>模型与厂商 logo / Models |
| ![子代理](docs/screenshots/settings-subagents.png)<br>新建子代理 / Subagent form | ![MCP](docs/screenshots/settings-mcp.png)<br>MCP 多格式 / MCP formats |
| ![插件](docs/screenshots/settings-plugins.png)<br>插件市场 / Plugin marketplace | ![归档](docs/screenshots/settings-archive.png)<br>归档管理 / Archive |

## 快速开始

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

## 安全边界

- 只读工具（read / ls / grep / find 等）自动放行。
- bash / edit / write / 未知工具执行前必须审批。
- 每个会话可选三档权限：**请求审批**（默认）、**帮我审批**（敏感工具自动放行，破坏性命令仍拦截）、
  **完全权限**（不再审批也不再拦截命令与写入路径，开启前必须确认风险提示）。
- 硬拦截破坏性命令，并限制写入路径必须在工作区内。
- 所有拦截与审批都会作为工具结果回给模型，并在对话里留下提示。
- 引用的本机文件只在你添加时由主进程读取，不会读取你未选择的路径。

## 项目结构

```text
src/agent-host/index.mjs       独立 Node 进程：pi SDK、事件归一化、审批、会话读写
src/agent-host/auto-tools.mjs  自动模式的 find_tools / use_tools 元工具
src/main/                      窗口、IPC、每个工作区一个 host、设置持久化、更新器
src/preload/index.ts           contextBridge 白名单
src/renderer/                  React + zustand，自绘界面
src/shared/protocol.ts         三端共用的类型与协议
scripts/                       图标、CDP 验证、打包辅助脚本
build/                         应用图标
```

渲染进程不接触 Node；agent 运行在独立进程中，崩溃由主进程自动重启并恢复会话；UI 只依赖自定义
`HostEvent` 协议，不直接引用 pi SDK 类型。

## 已知限制

- 目前只提供 macOS arm64 打包，构建未签名，安装和更新都需要手动确认。
- 没有内置 PTY 终端。
- 子代理的工具由 subagent 扩展提供；桌面端负责管理 profile，未安装扩展时模型侧不会有 agent 工具。
- 模型 OAuth 登录仍走 pi 自身；桌面端只编辑 `models.json`。
- 插件市场是内置精选清单，不是实时全量搜索；暂不支持插件禁用与版本更新。
- 从 Finder 启动时 PATH 较窄：npm 已自动发现，但 `rg` / `fd` 是否可用仍取决于 PATH。

## 致谢

- [pi coding agent](https://pi.dev) — agent runtime 与 SDK
- [@lobehub/icons](https://github.com/lobehub/lobe-icons) — 厂商 logo 路径（MIT）；商标归各厂商所有
- Electron / React / Vite / zustand

---

遇到问题欢迎提 GitHub Issue，并附上 macOS 版本、Node 版本与相关日志。
