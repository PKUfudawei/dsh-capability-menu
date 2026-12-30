<h1 align="center">dsh-capability-menu</h1>

<p align="center">
  <strong>统一管理 DeepSeek Harness 工具与技能，高效检索、按需调用，节省上下文</strong>
</p>

<p align="center">
  <a href="https://www.npmjs.com/package/@deepseek-ai/dsh"><img src="https://img.shields.io/badge/DeepSeek%20Harness-0.4.0--rc.2-4D6BFE.svg?style=flat-square&labelColor=161b22&logo=deepseek&logoColor=white" alt="DeepSeek Harness 0.4.0-rc.2"/></a>
  <a href="https://www.npmjs.com/package/@daweifu/capability-menu"><img src="https://img.shields.io/npm/v/@daweifu/capability-menu.svg?style=flat-square&color=CB3837&labelColor=161b22&logo=npm&logoColor=white" alt="npm version"/></a>
  <a href="https://github.com/PKUfudawei/dsh-capability-menu/actions"><img src="https://img.shields.io/github/actions/workflow/status/PKUfudawei/dsh-capability-menu/ci.yml?branch=master&label=CI&style=flat-square&labelColor=161b22&logo=github&logoColor=white" alt="CI"/></a>
  <a href="https://www.npmjs.com/package/@daweifu/capability-menu"><img src="https://img.shields.io/npm/d18m/@daweifu/capability-menu.svg?style=flat-square&color=CB3837&labelColor=161b22&logo=npm&logoColor=white" alt="downloads"/></a>
  <a href="https://github.com/PKUfudawei/dsh-capability-menu"><img src="https://img.shields.io/github/stars/PKUfudawei/dsh-capability-menu?style=flat-square&color=dbab09&labelColor=161b22&logo=github&logoColor=white" alt="GitHub stars"/></a>
  <a href="https://github.com/awesome-dsh-plugin/awesome-dsh-plugin"><img src="https://img.shields.io/badge/featured%20in-awesome--dsh--plugin-8250DF?style=flat-square&labelColor=161b22&logo=github&logoColor=white" alt="featured in awesome-dsh-plugin"/></a>
</p>

<p align="center">
  <strong>中文</strong> · <a href="./README.en.md">English</a>
</p>

## 目录

- [能力总览](#能力总览)
- [安装与卸载](#安装与卸载)
- [能力菜单](#能力菜单)
- [策略与目录](#策略与目录)
- [参与贡献](#参与贡献)

---

## 能力总览

- 为 DeepSeek Harness 的 tools（包括 MCP 工具和内置工具）与 skills 建立统一能力目录：`ctx.capability`。
- 提供**常驻 / 按需 / 禁用**三档策略，管理能力的暴露与调用。
- 按需能力只在需要时提供给 Agent，减少单次请求携带的工具定义，节省 token 和上下文。

## 安装与卸载

前置：[Node.js](https://nodejs.org/en/download) `^24.22.3 || >=26.13.1`，以及可在终端运行的 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) `dsh` 命令。从源码安装还需要 pnpm。

当前源码以 DSH `0.4.0-rc.2` 为基线，只维护当前 SDK 和独立模式策略，不保留旧宿主兼容或历史状态迁移。以下命令适用于 Web 端。桌面端请通过应用内的插件市场安装。

### 从 npm 安装（推荐）

```sh
dsh plugin --profile web add @daweifu/capability-menu
```

### 从源码安装

```sh
git clone https://github.com/PKUfudawei/dsh-capability-menu.git
cd dsh-capability-menu
pnpm install

dsh plugin --profile web add .
```

### 卸载

```sh
dsh plugin --profile web remove @daweifu/capability-menu
```

## 能力菜单

<p align="center">
  <img src="assets/screenshot-tools_chinese.png" alt="能力菜单的 Tools 页面：按服务器管理工具的暴露档位与检索描述" width="48%"/>
  <img src="assets/screenshot-skills_chinese.png" alt="能力菜单的 Skills 页面：按来源管理技能的暴露档位与检索描述" width="48%"/>
</p>

安装后，在「设置」导航中选择「能力菜单」，即可管理 Tools 和 Skills。

标题右侧的**模式选择**默认跟随当前主会话。也可以直接选择预设，独立配置该模式的工具和技能档位，无需打开或切换会话。手动选择后，切换会话不会改变编辑目标；选择「跟随当前会话」或重新打开面板即可恢复跟随。新模式默认常驻。

模式选择紧邻「能力菜单」标题，标题下方说明当前页面用途。「添加能力」「策略与目录」、版本号和「反馈」依次位于工具 / 技能页签右侧，统一使用无边框的小字号样式。有更新时，版本号原位替换为「更新至 v…」，点击打开更新确认窗口。不提供文件目录、同名覆盖和描述缺失的说明放在对应技能展开区域；读取失败时可原地重试。模式加载失败会单独显示简短提示，展开可查看原因并重试。

| 操作 | 用法 |
| --- | --- |
| 切换档位 | 点击能力旁的档位按钮；服务标题旁的档位计数按钮可批量切换当前显示的工具。修改自动保存，对后续请求生效 |
| 查找能力 | 使用页签下方的过滤框搜索名称或分组；支持正则表达式，不区分大小写 |
| 查看能力详情 | 点击 Tool 查看定义；点击 Skill 展开文件列表并预览文件，内容按 Markdown 渲染 |
| 添加能力 | 点击页签右侧的「添加能力」，添加 MCP 服务器或 Skill 目录；Skill 支持本机目录或公开 GitHub 链接 |
| 编辑或移除 | 在 Tools 的服务器分组或 Skills 的技能项中点击「编辑」 |
| 检查和更新 Skill | 点击「检查更新」查看状态和差异，再单个或批量更新；操作遵循当前搜索筛选 |
| 关联 Skill 来源 | 为本机 Skill 目录关联匹配的 GitHub 版本；可修改或解除关联，技能文件会保留 |
| 查看模式策略和按需目录 | 点击页签右侧的「策略与目录」，查看生效档位及按需能力摘要；可在按需检索目录中调整检索描述长度上限 |
| 编辑检索描述 | 将 Tool 或 Skill 设为「按需」后，点击旁边的「检索描述」，在来源描述的简短版本上修改 |

- **MCP 名称**：分组内省略 `mcp__服务器名__` 前缀；悬停可看全名，检索和调用仍用完整 ID。
- **GitHub 导入**：运行 dsh 的机器需要安装 Git。
- **MCP 凭据**：请求头等配置保存在 patch 文件中，请妥善保管。
- **Skill 更新限制**：本地修改会阻止覆盖；本机目录链接的技能需通过原安装方式更新，模式技能不支持自动更新。

## 策略与目录

这一章对应能力菜单中的「策略与目录」弹窗。

### 模式策略

所有能力（Tool 与 Skill）按 **暴露程度**（模型在上下文中看到什么）与 **执行方式** 分为三档：

| 档位 | 能力 | 模型能看到什么 | 如何找到 | 如何使用 |
| --- | --- | --- | --- | --- |
| **常驻** | tool | 工具定义始终随请求提供 | 无需查找 | 直接调用；运行时经过完整 `ctx.tools` 管线 |
| | skill | 名称和简介显示在 `<available_skills>` 中 | 无需查找 | `skill` 工具按需加载正文 |
| **按需** | tool | 不随请求提供工具定义 | 用 `meta_search` 搜索候选项 | 按精确 ID 查看参数后，用 `meta_invoke` 调用 |
| | skill | 不显示在 `<available_skills>` 中 | 用 `meta_search` 搜索 | 用 `meta_invoke` 加载 `SKILL.md` |
| **禁用** | tool | 不随请求提供工具定义 | `meta_search` 中不可见 | 调用会被拒绝 |
| | skill | 不显示在 `<available_skills>` 中 | `meta_search` 中不可见 | 加载会被拒绝 |

适用范围与例外：

- **PTC / Deep PTC**：支持三档策略。「按需」不禁止按已知名称直接调用；「禁用」会拦截调用。

- **工具范围**：MCP 工具和可编目的 DSH 原生工具都支持三档。原生工具归入 `built-in` 分组，因此 MCP 服务器不能使用这个名称。
- **固定工具**：`meta_search` 和 `meta_invoke` 始终常驻；Code Mode 的 `run_code` 不在本插件的目录或菜单中。
- **MCP 服务说明**：在当前模式中，服务有工具且全部禁用时，隐藏其公共说明，即使共享 MCP 资源工具仍启用。重新启用任一工具（常驻或按需）后，说明自动恢复。纯资源服务或当前没有工具的服务保留说明；资源调用权限仍由共享资源工具自身的档位控制。

### 复制技能档位

在具体模式旁点击「复制技能档位到其他模式」，选择全部或指定模式，先预览每个目标的三档数量、变化明细和不可用的跳过项，再确认。复制源模式当前有效的技能档位，包括默认常驻，覆盖目标对应技能的设置；目标独有的技能保持不变。所有目标一次保存，之后可独立修改。预览后配置变化会要求重新预览。当前仅复制技能档位。

### 策略保存

弹窗列出当前模式实际生效的工具和技能档位，供查看，不是另一份可编辑的 YAML 文件。

- 菜单档位、检索描述和描述上限保存在 `stateFile` 中，不触发 DSH 配置重载。
- `stateFile` 默认是 `${DSH_HOME:-~/.dsh}/capability-menu-policy.json`，各 Profile 共用；需要隔离时，在 policy 和 registry 两个 entry 中指定同一个 `stateFile`。
- 日常调整请使用能力菜单。删除状态文件会丢失所有模式的策略及检索描述。
- 当前状态格式为 **version 7**，只存储各模式的显式工具/技能档位和检索设置。旧版状态会被明确拒绝，不会自动迁移或覆盖；首次使用此源码版本时，请先停止 DSH，将旧文件移到备份位置，或为 policy 和 registry 同时指定新的 `stateFile`，再重新配置。已有的模式 JSON 导出文件仍可通过菜单导入。
- 不再支持 patch 中的全局 `tools` / `skills` 规则、服务级档位、共享默认值、继承例外以及 `getConfig` / `updateConfig` 写入；档位统一在菜单按模式管理。

### 导出与导入模式策略

「策略与目录 → 模式策略」提供「导出模式策略」和「导入模式策略」，用于备份和分享单个模式的工具/技能档位。

- **导出：** 先等待当前模式的档位修改保存成功，再生成一份带版本的可读 JSON 快照；保存失败时会提示重试，不会导出旧值。快照包含 `schema`（`dsh-capability-menu/policy`）、`version`（当前为 1）、插件版本 `pluginVersion`、模式标识 `mode`，以及该模式在 `choices.tools` / `choices.skills` 中显式设置的档位。始终常驻的工具、其他模式、检索描述、技能来源路径与凭据不会导出。
- **导入：** 粘贴文本或选择 `.json` 文件后先点「校验」查看将要应用的变化；确认后才会写入。导入只接受当前 schema 版本、与当前模式一致的快照，并拒绝未知字段、未知档位、固定常驻工具以及格式错误，校验失败不会改动任何状态。通过校验的快照经由与菜单档位相同的保存队列写入当前模式；若仍有未保存成功的档位修改，需要先处理这些修改再导入。空快照没有可导入的档位。
- 快照只覆盖当前模式的显式档位，不是整个插件的完整备份；导入不会新建模式，也不会修改其他模式。

### 按需检索目录

`meta_search` 是 Agent 检索按需 Tool 和 Skill 的唯一入口。「策略与目录 → 按需检索目录」直接显示同一内存索引中的按需能力摘要，不生成单独的 YAML 文件。Agent 的检索结果还会按当前会话的可用范围过滤。

- **检索描述：** 按需能力默认使用来源描述的摘要（最多 320 字符），可在菜单中编辑。`meta_search` 的列表与关键词匹配使用该摘要；编辑不会修改来源定义。
- **检索描述长度上限：** 在「策略与目录 → 按需检索目录」设置，最小 20 字符。降低上限前需先缩短超限的自定义描述。
- **导出与导入检索设置：** 在「按需检索目录」中操作，文件包含全部已保存的自定义检索描述和长度上限，与当前模式无关。导入前校验并预览新增、覆盖数量及上限；确认后整批合并，同 ID 的描述由文件覆盖，其余描述保留。若保留的描述超过导入后的上限，导入失败且不会修改现有设置。当前处于常驻或禁用的能力，以及暂未安装能力的已保存描述，也会导出。
- **检索与调用：** 用 `meta_search({query})` 查找能力，再用 `meta_search({id, kind})` 查看参数，最后用 `meta_invoke({id, kind, args})` 调用或加载。已在当前会话加载的 Skill 可传 `force: true` 重新加载。

## 参与贡献

欢迎提交问题、文档修正和代码。贡献流程与合入标准见 [CONTRIBUTING.md](./CONTRIBUTING.md)；issue 和 PR 可以使用中文或英文。

## License

本项目遵循 [Apache License 2.0](LICENSE)。
