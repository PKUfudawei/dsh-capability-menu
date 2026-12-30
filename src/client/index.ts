/**
 * Client (browser) registration of the 能力菜单 settings tab. Follows the real
 * dsh client pattern (`dsh-client-ui-settings-plugin-inventory`): inject the
 * remote face, mount the generated `capabilityPolicy` Typert contribution, and
 * register a `settings.section` (order 12, between `models`=10 and `plugins`=15)
 * whose card renders the classification lists.
 */
import type { Context as ClientContext } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-api-remotes/client'
import type {} from '@deepseek-ai/dsh-client-ui-settings/client'
import type {} from '@deepseek-ai/dsh-client-locale/client'
import type {} from '@deepseek-ai/dsh-client-ui-slots'
import type {} from '@deepseek-ai/dsh-client-connection/client'
import type {} from '@deepseek-ai/dsh-client-ui-renderer/client'
import { createRemoteMount } from './remote-mount.ts'
import { PresetPolicySaves } from './preset-policy-saves.ts'
import { ModeNames } from './mode-names.ts'
import { unwrap } from './catalog-client.ts'
import type { SessionSource } from './current-preset.ts'
import { createElement } from 'react'
import { IconFlatListOutlineMedium } from '@deepseek-ai/dsh-client-ui-primitives'
import { TYPERT_REMOTE } from './remote.ts'
import { CapabilitySection, type CapabilitySectionInjected, type CapabilityKey } from './CapabilitySection.tsx'

export type { CapabilitySectionInjected, CapabilitySectionProps } from './CapabilitySection.tsx'
export type { CapabilityKey } from './CapabilitySection.tsx'
export type { CapabilityRow, CapabilitySnapshot, CapabilityPolicyRemote } from './catalog-client.ts'

/** Dictionary namespace owned by this plugin. */
const NS = 'settings.capability'

declare module '@deepseek-ai/dsh-client-ui-slots' {
  interface LocaleNamespaceMap {
    /** 能力菜单 tab copy. */
    'settings.capability': Record<CapabilityKey, string>
  }
}

/** Required services (cordis fiber inject). `remote.capabilityPolicy` is NOT
 *  injected: we mount it in `apply`, so declaring it would deadlock the boot
 *  ("waiting for service"). Access it via `ctx.get('remote.capabilityPolicy')`,
 *  which resolves the mounted namespace service without the inject gate. */
export const inject = ['slots', 'locale', 'remote', 'sessions', 'remote.agentPresets']

/** Register the 能力菜单 section once `settings.section` is on the ledger. */
export function apply(ctx: ClientContext): void {
  const zh = {
    syncSkills: '复制技能档位到其他模式', syncHelp: '将「{mode}」的技能档位复制到目标模式。复制后，各模式可独立修改。',
    syncTargets: '目标模式', syncAll: '全部其他模式', syncCounts: '常驻 {resident} / 按需 {demand} / 禁用 {disabled}；改变 {changed} 项',
    syncSkipped: '目标模式不可用，跳过：{names}', syncConfirm: '确认复制', syncPreview: '预览更改', syncComplete: '技能档位已复制', syncSaveFirst: '请先重试未保存的档位。',
    editPreset: '选择要配置的模式',
    modeLoadFailed: '「{mode}」加载失败，部分技能可能不可用',
    skillBrowseFailed: '无法读取文件目录。',
    followSession: '跟随当前会话',
    currentPreset: '跟随当前会话 · {preset}',
    waitingPreset: '请选择可用模式，或打开会话后选择「跟随当前会话」。',
    loadingModes: '正在加载模式…',
    loadingSessionMode: '正在等待当前会话的模式，也可以手动选择模式。',
    modeListFailed: '模式列表加载失败。',
    policySourceLabel: '策略来源：{source}',
    presetSaveFailed: '「{preset}」的档位未保存，请重试。',
    policySavePending: '正在保存档位…',
    skillCheckAllHint: '只检查匹配当前搜索的全局或项目技能，不限来源标签',
    skillNoMatchingLocations: '筛选结果中没有可检查的技能',
    groupCycleHint: '将本组当前显示的「{from}」工具切换为「{to}」，仅影响当前模式；必需工具保持常驻。',
    nav: '能力菜单',
    title: '能力菜单',
    feedback: '反馈 ↗',
    updateAvailable: 'npm 最新版本 v{version}',
    updateToVersion: '更新至 v{version}',
    updateDialogTitle: '能力菜单有新版本',
    updateVersionComparison: '当前版本 v{current}，npm 最新版本 v{latest}。',
    updateNpmNote: '安装更新后，重启 DSH 生效。',
    updateLocalNote: '当前通过本地源码链接安装。你可以继续更新源码，或切换到 npm 版；源码目录不会删除。',
    updateSourceSteps: '查看源码更新步骤',
    updateSourceStepsHide: '收起源码更新步骤',
    updateSourceStepsIntro: '先处理本地未提交的改动，再在源码目录执行：',
    updateSourceStepsRestart: '完成后重启 DSH。npm 的版本号不能反映本地未发布的改动。',
    installUpdate: '安装更新',
    switchAndInstall: '切换并安装 npm 版',
    updatingPlugin: '正在更新能力菜单…',
    pluginUpdated: '更新完成，重启 DSH 后生效。',
    pluginSwitched: '已切换并安装 npm 版，重启 DSH 后生效。',
    pluginNonRegistrySource: '当前不是从 npm 仓库安装，请按原来源更新。',
    pluginProfileUnavailable: '无法确定当前 DSH profile，请使用 DSH 命令更新。',
    pluginUpdateFailed: '更新失败：',
    desc: '管理当前模式的工具与技能，设置常驻、按需或禁用。',
    resident: 'Resident（常驻上下文）',
    'on-demand': 'On-demand（按需发现）',
    disabled: 'Disabled（禁用）',
    tool: 'tool',
    skill: 'skill',
    mandatory: 'meta',
    toolsGroup: '工具',
    skillsGroup: '技能',
    builtInGroup: '系统内置',
    globalSkills: '全局技能',
    projectSkills: '项目技能',
    presetSkills: '模式技能',
    emptyGlobalSkills: '暂无全局技能',
    emptyProjectSkills: '暂无项目技能',
    emptyPresetSkills: '暂无模式技能',
    filterByName: '搜索名称、分组…',
    filterHint: '忽略大小写。匹配工具/技能名、MCP server、技能来源标签与模式名称或 ID；也可以直接写正则，例如 cordis|ptc 或 /^mcp__dbx/。',
    filterNoMatch: '没有匹配的能力（清空过滤框可恢复完整列表）',
    emptyTools: '暂无工具',
    emptySkills: '暂无技能',
    toolCount: '{count} 个工具',
    residentShort: '常驻',
    onDemandShort: '按需',
    disabledShort: '禁用',
    cycleHint: '点击标签切换分类（按需 → 禁用 → 常驻）',
    notPreviewable: '该文件不是可预览的文本文件',
    previewClose: '关闭',
    markdownCode: '代码',
    markdownWrap: '自动换行',
    markdownUnwrap: '不换行',
    markdownCopy: '复制',
    markdownCopied: '已复制',
    markdownFootnotes: '脚注',
    detailNotFound: '未找到该工具的详情',
    cycleOverridden: '分类未生效：{count} 个能力被更高优先级规则覆盖（如通配规则），可移除对应通配规则后重试',
    refreshFailed: '刷新失败，请查看日志',
    mcpToolsPending: '已注册「{name}」，但暂未加载出工具。请检查连接和认证后点刷新。',
    retry: '重试',
    carrierFailureHint: '请求未到达服务端：浏览器与 dsh 之间的连接已断开（Failed to fetch 属传输层失败，服务端方法未执行）。若刚重启过 dsh web，请先硬刷新页面（Ctrl/Cmd+Shift+R）再重试。',
    registerCapability: '添加能力',
    editMcp: '编辑 MCP 服务器',
    editSkillNamed: '编辑 Skill 目录：{name}',
    edit: '编辑',
    save: '保存',
    remove: '移除',
    cancel: '取消',
    confirmRemove: '确认移除',
    confirmRemoveMcp: '移除 MCP 服务器「{name}」？其 patch 文件中的配置行（含 headers、环境变量）将被删除，mcp__{name}__* 工具随之消失。',
    confirmRemoveSkillLink: '移除 Skill「{name}」？仅删除 ~/.dsh/skills 下的软链，源目录不受影响。',
    confirmRemoveSkillDir: '移除 Skill「{name}」？该项位于 ~/.dsh/skills 下且非软链，将连同文件递归删除，且不可恢复。',
    confirmSaveAnyway: '仍然保存',
    saveConfirmRealDir: '「{name}」这个条目是真实目录、不是软链：保存会先把它连同文件递归删除，再改为指向新路径，且不可恢复。',
    register: '注册',
    notEditable: '该项未在注册表中（可能是项目技能或内置技能），无法编辑。',
    entryNotFound: '目标已不存在，可能已被移除。',
    mcpServers: 'MCP 服务器',
    skillDirs: 'Skill 目录',
    skillUpdates: 'Skill 更新',
    skillCheckProgress: '已检查 {done}/{total}',
    skillCheckQueued: '等待检查',
    skillUpdatingItem: '正在更新 {name}，{done}/{total}',
    skillUpdateComplete: '更新完成：成功 {succeeded} 个，失败 {failed} 个',
    skillAssociatingItem: '正在关联 {name}；旧版本可能需要搜索历史',
    skillUnlinking: '正在解除 {name} 的来源关联',
    skillUnlinked: '已解除来源关联，技能文件保留',
    skillAssociated: '来源关联成功',
    skillSourceFailed: '来源操作失败，详情见对应技能',
    skillGitManaged: '由 Git 管理，请通过 Git 更新',
    skillEditSource: '修改来源',
    skillUnlinkSource: '解除关联',
    skillErrorDetails: '查看技术详情',
    skillCheckUpdates: '检查更新',
    skillSkippedInvalid: '已跳过 {invalid} 个无效目录',
    skillSkippedHint: '仅跳过无效技能目录；本地链接技能会尝试识别 Git 或安装来源记录。',
    skillLinkedDifferent: '与来源内容不同，可能有更新或本地修改',
    skillLinkedReadOnly: '本地链接，仅检查；请通过原安装方式更新',
    skillSourceUnknown: '来源未知，无法判断更新',
    skillSourceUnknownShort: '本地目录 · 未关联来源',
    skillDifferentShort: '内容有差异',
    skillModifiedShort: '本地有修改',
    skillNoLocations: '暂无可检查项',
    skillNoLocationsHint: '未找到可管理的全局或项目技能；模式内置技能不参与更新检查',
    skillUpdateDetails: '更新详情',
    skillHideDetails: '收起详情',
    skillUpdateAll: '全部更新（{count}）',
    skillChecking: '正在检查…',
    skillUpdating: '正在更新…',
    skillInstalledRevision: '当前提交：{revision}',
    skillLatestRevision: '最新提交：{revision}',
    skillUpToDate: '已是最新',
    skillLocalModified: '含本地修改，已暂停自动更新',
    skillUpdateAvailable: '有更新',
    skillChangedFiles: '变更文件（{count}）',
    skillViewChanges: '查看上游变更',
    skillUpdateOne: '更新',
    skillAssociating: '正在关联来源…',
    skillSourceUrl: 'GitHub 来源链接',
    skillAssociateSource: '关联来源',
    skillDirPath: '技能来源路径',
    skillRoot: '技能位置',
    skillRootUser: '全局技能（~/.dsh/skills）',
    skillRootProject: '项目技能（<项目根>/.dsh/skills）',
    skillRootHintUser: '所有会话都能看到该技能。',
    skillRootHintProject: '只对 cwd 落在该项目内的会话可见。',
    skillProjectPath: '目标项目路径',
    skillProjectPathHint: '项目内任意一个已存在的路径即可；项目根按 dsh 的规则确定（向上找最近的 .git），技能写进 <项目根>/.dsh/skills。',
    skillRegisteredAt: '已注册到 {path}',
    skillRepointed: '已改为指向 {dir}',
    skillAdopted: '已纳入管理：{path}',
    skillSource: '来源：{source}',
    skillSourceHint: '该技能的源目录不由能力菜单管理，可调整档位，不能在此编辑来源。',
    skillFromPreset: '来源：{preset}',
    skillFromPresetHint: '由「{preset}」提供的技能。此处可调整档位，源文件由该模式管理。',
    sourceBundledHint: '该技能由 DSH 或其插件内置提供，未标记为某个模式专属。此处可调整档位，不能编辑来源。',
    githubImporting: '正在从 GitHub 获取并校验 Skill，完成后会自动注册…',
    importing: '导入中…',
    skillUnmanaged: '未纳入管理',
    sourceCustom: '自定义技能目录',
    sourceBundled: '内置技能',
    adoptSkill: '纳入管理',
    adoptSkillHint: '仅 user-agents 与 custom 来源可纳入管理；会把它软链进 dsh 的技能根目录（默认 ~/.dsh/skills），内容不动。',
    adoptSkillTitle: '纳入管理「{name}」？',
    skillDirHint: '支持本机目录或公开 GitHub HTTPS 技能链接。GitHub 导入会校验 SKILL.md，并只保留对应技能目录；运行 dsh 的机器需安装 Git。技能名取自 SKILL.md。',
    serverName: 'serverName',
    serverNameImmutable: '名称用于工具 ID 和权限规则，注册后不可更改。',
    transport: '传输方式',
    transportStdio: 'stdio（本地子进程）',
    transportHttp: 'streamable-http（HTTP MCP 端点）',
    transportHintStdio: '由客户端将该 MCP server 作为子进程启动，JSON-RPC 报文经标准输入 / 输出交换。',
    transportHintHttp: '客户端通过支持 POST/GET 的 MCP 端点连接。',
    command: '命令',
    args: '参数（空格分隔）',
    cwd: '工作目录',
    env: '环境变量',
    url: 'URL',
    headers: '请求头',
    headersHint: '每行一个 Header，格式 Key: Value；Bearer token 等认证凭据在此填写。',
    timeout: '超时（秒）',
    timeoutInvalid: '超时须为数字，单位为秒。',
    viewCatalog: '策略与目录',
    catalogPolicy: '模式策略',
    catalogOnDemand: '按需检索目录',
    catalogPolicyNote: '当前模式的生效档位（只读）。未设置的能力默认常驻。',
    catalogSearchNote: '当前模式有 {count} 项按需能力',
    catalogEmpty: '当前没有按需能力。',
    editSearchMetadata: '编辑检索描述',
    searchMetadataButton: '检索描述',
    searchDescription: '检索描述',
    searchMetadataNote: '这里修改按需检索文字，不会改变能力来源的原始定义。',
    searchMetadataSave: '保存',
    searchMetadataRestore: '还原',
    searchMetadataRestoreHint: '还原为来源描述；点击保存后生效',
    searchMetadataSaved: '检索描述已保存',
    summaryLimit: '检索描述长度上限',
    summaryLimitUnit: '字符',
    summaryLimitInvalid: '请输入不小于 20 的整数',
    summaryLimitDisabled: '检索信息存储未启用',
    summaryLimitSaved: '检索描述长度上限已保存',
    diagnosticShadowed: '同名覆盖：{name} 保留 {winner}，隐藏 {hidden}',
    diagnosticUndocumented: '描述待补：{name}；摘要回退为「{summary}」',
    projectRootLabel: '项目根：{path}',
    skillBrowseUnavailable: '此技能未提供可浏览的文件目录。',
    policyExport: '导出模式策略',
    policyImport: '导入模式策略',
    policyExportTitle: '导出模式策略：{mode}',
    policyExportHelp: '仅导出当前模式手动设置的工具和技能档位。',
    policyExportLoading: '正在读取该模式的档位…',
    policyExportContent: '模式策略 JSON',
    policyExportSummary: '工具 {tools} 项 · 技能 {skills} 项',
    policyCopy: '复制 JSON',
    policyCopyDone: '已复制到剪贴板。',
    policyCopyFailed: '复制失败，请手动选择文本复制。',
    policyDownload: '下载 JSON',
    policyUnavailable: '当前宿主不支持策略导出/导入，请更新插件后重试。',
    policyImportTitle: '导入模式策略：{mode}',
    searchExport: '导出检索设置', searchImport: '导入检索设置',
    searchExportHelp: '导出所有模式共用的自定义检索描述和长度上限。',
    searchImportHelp: '所有模式共用。同一工具或技能的描述由文件覆盖，其余保留；长度上限会更新。',
    searchExportContent: '检索设置 JSON', searchImportContent: '或粘贴 JSON',
    searchExportLoading: '正在读取检索设置…',
    searchExportSummary: '自定义描述 {count} 项 · 长度上限 {limit} 字符',
    searchHostRestart: '当前 DSH 尚未加载检索设置接口。请重启 DSH 并刷新页面。',
    transferNoFile: '未选择文件',
    searchTransferPreview: '新增 {added} 项、覆盖 {overwritten} 项；长度上限设为 {limit} 字符。其他描述保留。',
    searchTransferTooLarge: '检索设置文件过大。',
    searchTransferInvalidFile: '不是有效的检索设置文件。',
    searchTransferInvalidLimit: '检索描述长度上限无效。',
    searchTransferInvalidDescription: '检索描述无效或超过长度上限：{id}',
    searchTransferLimitConflict: '描述 {id} 超出导入后的长度上限。',
    searchTransferChanged: '检索设置已变化，请重新预览。',
    policyImportHelp: '选择文件或粘贴 JSON，先预览再确认。只更新当前模式，未列出的档位保留。',
    policyImportFile: '选择 JSON 文件',
    policyImportText: '或粘贴 JSON',
    policyImportPlaceholder: '{ "schema": "dsh-capability-menu/policy", ... }',
    policyFileReadFailed: '无法读取所选文件。',
    policyValidate: '校验并预览',
    policyImportConfirm: '确认导入',
    policyImportPreview: '将向模式「{mode}」写入 {tools} 项工具档位和 {skills} 项技能档位：',
    policyImportMergeNote: '快照中未包含的能力，其当前模式内的设置保持不变。',
    policyImportDetails: '查看档位明细',
    policyImportEmpty: '该快照没有显式档位，无需导入。',
    policyImportDone: '已导入 {count} 项档位到模式「{mode}」。',
    policyImporting: '正在导入…',
    policyErrorTooLarge: '快照过大，无法导入。',
    policyErrorInvalidJson: '内容不是有效的 JSON。',
    policyErrorInvalidShape: '快照结构无效',
    policyErrorUnknownField: '快照包含未知字段',
    policyErrorInvalidSchema: '不是能力菜单策略快照（schema 不匹配）。',
    policyErrorUnsupportedVersion: '不支持的快照版本，仅支持版本 1。',
    policyErrorInvalidPluginVersion: '快照的插件版本无效。',
    policyErrorInvalidMode: '快照的模式标识无效。',
    policyErrorModeMismatch: '快照属于模式「{mode}」，与当前模式不匹配。',
    policyErrorInvalidId: '快照包含无效的能力标识',
    policyErrorInvalidTier: '快照包含无效的档位',
    policyErrorTooManyChoices: '快照包含过多档位。',
    policyErrorMandatory: '快照包含必需能力，无法导入：{names}',
  } satisfies Record<CapabilityKey, string>
  const en = {
    syncSkills: 'Copy skill tiers to other modes', syncHelp: 'Copy the skill tiers from “{mode}” to other modes. Each mode can be edited independently afterwards.',
    syncTargets: 'Destination modes', syncAll: 'All other modes', syncCounts: 'Resident {resident} / On-demand {demand} / Disabled {disabled}; {changed} changed',
    syncSkipped: 'Unavailable in destination, skipped: {names}', syncConfirm: 'Confirm copy', syncPreview: 'Preview changes', syncComplete: 'Skill tiers copied', syncSaveFirst: 'Retry unsaved tier changes first.',
    editPreset: 'Select a mode to configure',
    modeLoadFailed: '“{mode}” failed to load; some Skills may be unavailable',
    skillBrowseFailed: 'Could not read the directory.',
    followSession: 'Follow current conversation',
    currentPreset: 'Follow current conversation · {preset}',
    policySourceLabel: 'Policy source: {source}',
    waitingPreset: 'Select an available mode, or open a conversation and choose “Follow current conversation”.',
    loadingModes: 'Loading modes…',
    loadingSessionMode: 'Waiting for the current conversation’s mode. You can also select a mode manually.',
    modeListFailed: 'Could not load the mode list.',
    presetSaveFailed: 'Tier changes for “{preset}” have not been saved. Please retry.',
    policySavePending: 'Saving tiers…',
    skillCheckAllHint: 'Check global or project skills matching the current search, across source tabs',
    skillNoMatchingLocations: 'No checkable skills match this search',
    groupCycleHint: 'Switch the displayed {from} tools in this group to {to}, in the current mode only. Mandatory tools stay Resident.',
    nav: 'Capability Menu',
    title: 'Capability Menu',
    feedback: 'Feedback ↗',
    updateAvailable: 'Latest on npm: v{version}',
    updateToVersion: 'Update to v{version}',
    updateDialogTitle: 'Capability Menu update available',
    updateVersionComparison: 'Current version v{current}; latest on npm v{latest}.',
    updateNpmNote: 'Restart DSH after installing the update.',
    updateLocalNote: 'This is linked to local source. You can update the source or switch this profile to the npm release. The source directory will be kept.',
    updateSourceSteps: 'Show source update steps',
    updateSourceStepsHide: 'Hide source update steps',
    updateSourceStepsIntro: 'Resolve uncommitted changes first, then run these commands in the source directory:',
    updateSourceStepsRestart: 'Restart DSH afterward. The npm version number does not account for unpublished local changes.',
    installUpdate: 'Install update',
    switchAndInstall: 'Switch and install npm release',
    updatingPlugin: 'Updating Capability Menu…',
    pluginUpdated: 'Update complete. Restart DSH to apply it.',
    pluginSwitched: 'Switched to the npm release. Restart DSH to apply it.',
    pluginNonRegistrySource: 'This is not an npm registry install. Update it from its original source.',
    pluginProfileUnavailable: 'Cannot identify the active DSH profile. Update with the DSH CLI.',
    pluginUpdateFailed: 'Update failed:',
    desc: 'Manage tools and skills for the current mode: resident, on-demand, or disabled.',
    resident: 'Resident',
    'on-demand': 'On-demand',
    disabled: 'Disabled',
    tool: 'tool',
    skill: 'skill',
    mandatory: 'meta',
    toolsGroup: 'Tools',
    skillsGroup: 'Skills',
    builtInGroup: 'System built-in',
    globalSkills: 'Global skills',
    projectSkills: 'Project skills',
    presetSkills: 'Mode skills',
    emptyGlobalSkills: 'No global skills',
    emptyProjectSkills: 'No project skills',
    emptyPresetSkills: 'No mode skills',
    filterByName: 'Search names, groups…',
    filterHint: 'Case-insensitive. Matches tool/skill names, MCP servers, skill source labels and mode names or IDs; a regular expression works too, e.g. cordis|ptc or /^mcp__dbx/.',
    filterNoMatch: 'No capability matches (clear the filter to see the full list)',
    emptyTools: 'No tools',
    emptySkills: 'No skills',
    toolCount: '{count} tools',
    residentShort: 'Resident',
    onDemandShort: 'On-demand',
    disabledShort: 'Disabled',
    cycleHint: 'Click a tag to cycle its classification (On-demand → Disabled → Resident)',
    notPreviewable: 'This file is not a previewable text file',
    previewClose: 'Close',
    markdownCode: 'Code',
    markdownWrap: 'Wrap',
    markdownUnwrap: 'Unwrap',
    markdownCopy: 'Copy',
    markdownCopied: 'Copied',
    markdownFootnotes: 'Footnotes',
    detailNotFound: 'Tool detail not found',
    cycleOverridden: 'Classification not applied: {count} capability(ies) overridden by a higher-priority rule (e.g. a wildcard). Remove the matching wildcard rule and retry.',
    refreshFailed: 'Refresh failed; see the log',
    mcpToolsPending: '"{name}" is registered, but its tools have not loaded yet. Check its connection and authentication, then refresh.',
    retry: 'Retry',
    carrierFailureHint: 'The request never reached the server: the browser connection to dsh is broken ("Failed to fetch" is a transport failure, so no server method ran). If dsh web was just restarted, hard-refresh the page (Ctrl/Cmd+Shift+R) and retry.',
    registerCapability: 'Add capability',
    editMcp: 'Edit MCP server',
    editSkillNamed: 'Edit skill directory: {name}',
    edit: 'Edit',
    save: 'Save',
    remove: 'Remove',
    cancel: 'Cancel',
    confirmRemove: 'Confirm removal',
    confirmRemoveMcp: 'Remove the MCP server "{name}"? Its config row in the patch file (headers and environment included) is deleted, and the mcp__{name}__* tools disappear with it.',
    confirmRemoveSkillLink: 'Unregister the skill "{name}"? Only the symlink under ~/.dsh/skills is removed; the source directory is left untouched.',
    confirmRemoveSkillDir: 'Remove the skill "{name}"? It sits under ~/.dsh/skills and is not a symlink, so it will be deleted recursively with all of its files. This cannot be undone.',
    confirmSaveAnyway: 'Save anyway',
    saveConfirmRealDir: 'The entry "{name}" is a real directory, not a symlink: saving deletes it and its files recursively before repointing it, and that cannot be undone.',
    register: 'Register',
    notEditable: 'This entry is not in the registry (a project or bundled skill), so it cannot be edited.',
    entryNotFound: 'The target no longer exists; it may have been removed.',
    mcpServers: 'MCP servers',
    skillDirs: 'Skill directories',
    skillUpdates: 'Skill updates',
    skillCheckProgress: 'Checked {done}/{total}',
    skillCheckQueued: 'Queued',
    skillUpdatingItem: 'Updating {name}, {done}/{total}',
    skillUpdateComplete: 'Update complete: {succeeded} succeeded, {failed} failed',
    skillAssociatingItem: 'Linking {name}; older snapshots may require a history search',
    skillUnlinking: 'Unlinking the source of {name}',
    skillUnlinked: 'Source unlinked; Skill files preserved',
    skillAssociated: 'Source linked successfully',
    skillSourceFailed: 'Source operation failed; see the Skill for details',
    skillGitManaged: 'Managed by Git; update using Git',
    skillEditSource: 'Edit source',
    skillUnlinkSource: 'Unlink source',
    skillErrorDetails: 'Technical details',
    skillCheckUpdates: 'Check updates',
    skillSkippedInvalid: 'Skipped {invalid} invalid directories',
    skillSkippedHint: 'Only invalid directories are skipped; local links are checked using Git or installer source records when available.',
    skillLinkedDifferent: 'Differs from source: updates or local edits may exist',
    skillLinkedReadOnly: 'Local link, check only; update using the original installer',
    skillSourceUnknown: 'Unknown source; update status unavailable',
    skillSourceUnknownShort: 'Local directory · No source',
    skillDifferentShort: 'Content differs',
    skillModifiedShort: 'Local changes',
    skillNoLocations: 'Nothing to check',
    skillNoLocationsHint: 'No manageable global or project skills found; mode-provided skills are excluded from update checks',
    skillUpdateDetails: 'Update details',
    skillHideDetails: 'Hide details',
    skillUpdateAll: 'Update all ({count})',
    skillChecking: 'Checking…',
    skillUpdating: 'Updating…',
    skillInstalledRevision: 'Installed commit: {revision}',
    skillLatestRevision: 'Latest commit: {revision}',
    skillUpToDate: 'Up to date',
    skillLocalModified: 'Local changes; automatic update paused',
    skillUpdateAvailable: 'Update available',
    skillChangedFiles: 'Changed files ({count})',
    skillViewChanges: 'View upstream changes',
    skillUpdateOne: 'Update',
    skillAssociating: 'Linking source…',
    skillSourceUrl: 'GitHub source URL',
    skillAssociateSource: 'Link source',
    skillDirPath: 'Skill source path',
    skillRoot: 'Skill location',
    skillRootUser: 'Global (~/.dsh/skills)',
    skillRootProject: 'Project (<projectRoot>/.dsh/skills)',
    skillRootHintUser: 'Visible to every session.',
    skillRootHintProject: 'Visible only to sessions whose cwd sits inside that project.',
    skillProjectPath: 'Target project path',
    skillProjectPathHint: 'Any existing path inside the project; the project root is derived the way dsh derives it (nearest .git above it) and the skill is written under <projectRoot>/.dsh/skills.',
    skillRegisteredAt: 'Registered at {path}',
    skillRepointed: 'Repointed to {dir}',
    skillAdopted: 'Adopted: {path}',
    skillSource: 'Source: {source}',
    skillSourceHint: 'Capability Menu does not manage this skill’s source directory. You can change its tier but cannot edit its source here.',
    skillFromPreset: 'Source: {preset}',
    skillFromPresetHint: 'Provided by “{preset}”. You can change its tier here; the mode manages its source files.',
    sourceBundledHint: 'Bundled by DSH or a plugin, with no specific mode attribution. You can change its tier but cannot edit its source here.',
    githubImporting: 'Fetching and validating the Skill from GitHub… It will register automatically when complete.',
    importing: 'Importing…',
    skillUnmanaged: 'Not managed here',
    sourceCustom: 'custom skill dirs',
    sourceBundled: 'bundled skill',
    adoptSkill: 'Adopt',
    adoptSkillHint: "Only user-agents and custom sources can be adopted. This links it into dsh's skill root (default ~/.dsh/skills); the content is untouched.",
    adoptSkillTitle: 'Adopt "{name}"?',
    skillDirHint: 'Enter a local directory or a public GitHub HTTPS skill URL. Imports validate SKILL.md and keep only the selected skill directory. Git must be installed on the machine running dsh. The skill name comes from SKILL.md.',
    serverName: 'serverName',
    serverNameImmutable: 'The name is locked after registration because tool IDs and permission rules use it.',
    transport: 'Transport',
    transportStdio: 'stdio (local subprocess)',
    transportHttp: 'streamable-http (HTTP MCP endpoint)',
    transportHintStdio: 'The client launches the MCP server as a subprocess and exchanges JSON-RPC messages over its standard input and output.',
    transportHintHttp: 'Connect through the MCP endpoint URL (supports POST and GET).',
    command: 'Command',
    args: 'Args (space separated)',
    cwd: 'Working directory',
    env: 'Environment',
    url: 'URL',
    headers: 'Headers',
    headersHint: 'One header per line as Key: Value; credentials such as a Bearer token go here.',
    timeout: 'Timeout (seconds)',
    timeoutInvalid: 'Timeout must be a number of seconds.',
    viewCatalog: 'Policy & catalog',
    catalogPolicy: 'Mode policy',
    catalogOnDemand: 'On-demand search catalog',
    catalogPolicyNote: 'Effective tiers for this mode (read only). Unset capabilities default to Resident.',
    catalogSearchNote: '{count} On-demand capabilities in this mode',
    catalogEmpty: 'No On-demand capabilities.',
    editSearchMetadata: 'Edit search description',
    searchMetadataButton: 'Search description',
    searchDescription: 'Search description',
    searchMetadataNote: 'This changes the on-demand search text, not the provider definition.',
    searchMetadataSave: 'Save',
    searchMetadataRestore: 'Restore',
    searchMetadataRestoreHint: 'Restore the provider description; save to apply',
    searchMetadataSaved: 'Search description saved',
    summaryLimit: 'Search description length limit',
    summaryLimitUnit: 'characters',
    summaryLimitInvalid: 'Enter an integer of at least 20',
    summaryLimitDisabled: 'Search information storage is disabled',
    summaryLimitSaved: 'Search description length limit saved',
    diagnosticShadowed: 'Name collision: {name} keeps {winner}; hidden from {hidden}',
    diagnosticUndocumented: 'Description needed: {name}; search summary falls back to “{summary}”.',
    projectRootLabel: 'Project root: {path}',
    skillBrowseUnavailable: 'This Skill does not provide a browsable file directory.',
    policyExport: 'Export mode policy',
    policyImport: 'Import mode policy',
    policyExportTitle: 'Export mode policy: {mode}',
    policyExportHelp: 'Exports the tool and skill tiers set manually for this mode.',
    policyExportLoading: 'Reading this mode’s tiers…',
    policyExportContent: 'Mode policy JSON',
    policyExportSummary: '{tools} tools · {skills} skills',
    policyCopy: 'Copy JSON',
    policyCopyDone: 'Copied to the clipboard.',
    policyCopyFailed: 'Copy failed. Select the text and copy it manually.',
    policyDownload: 'Download JSON',
    policyUnavailable: 'This host does not support policy export/import. Update the plugin and try again.',
    policyImportTitle: 'Import mode policy: {mode}',
    searchExport: 'Export search settings', searchImport: 'Import search settings',
    searchExportHelp: 'Exports custom search descriptions and the length limit shared by all modes.',
    searchImportHelp: 'Shared by all modes. Descriptions for matching tools or skills are replaced; others stay. The length limit is updated.',
    searchExportContent: 'Search settings JSON', searchImportContent: 'Or paste JSON',
    searchExportLoading: 'Reading search settings…',
    searchExportSummary: '{count} custom descriptions · {limit}-character limit',
    searchHostRestart: 'This DSH host has not loaded the search settings endpoint. Restart DSH and refresh the page.',
    transferNoFile: 'No file selected',
    searchTransferPreview: 'Add {added}, replace {overwritten}; set the length limit to {limit} characters. Other descriptions stay unchanged.',
    searchTransferTooLarge: 'Search settings file is too large.',
    searchTransferInvalidFile: 'Not a valid search settings file.',
    searchTransferInvalidLimit: 'Invalid search description length limit.',
    searchTransferInvalidDescription: 'Invalid or overlong search description: {id}',
    searchTransferLimitConflict: 'Description {id} exceeds the imported length limit.',
    searchTransferChanged: 'Search settings changed. Preview the import again.',
    policyImportHelp: 'Choose a file or paste JSON, preview it, then confirm. Only this mode is updated; unlisted tiers stay unchanged.',
    policyImportFile: 'Choose a JSON file',
    policyImportText: 'Or paste JSON',
    policyImportPlaceholder: '{ "schema": "dsh-capability-menu/policy", ... }',
    policyFileReadFailed: 'Could not read the selected file.',
    policyValidate: 'Validate and preview',
    policyImportConfirm: 'Confirm import',
    policyImportPreview: 'This will write {tools} tool tier(s) and {skills} skill tier(s) to mode “{mode}”:',
    policyImportMergeNote: 'Capabilities not present in the snapshot keep their current settings in this mode.',
    policyImportDetails: 'Show tier details',
    policyImportEmpty: 'This snapshot has no explicit tiers, so there is nothing to import.',
    policyImportDone: 'Imported {count} tier(s) into mode “{mode}”.',
    policyImporting: 'Importing…',
    policyErrorTooLarge: 'The snapshot is too large to import.',
    policyErrorInvalidJson: 'The content is not valid JSON.',
    policyErrorInvalidShape: 'Invalid snapshot structure',
    policyErrorUnknownField: 'The snapshot contains an unknown field',
    policyErrorInvalidSchema: 'Not a capability-menu policy snapshot (schema mismatch).',
    policyErrorUnsupportedVersion: 'Unsupported snapshot version; only version 1 is supported.',
    policyErrorInvalidPluginVersion: 'The snapshot’s plugin version is invalid.',
    policyErrorInvalidMode: 'The snapshot’s mode id is invalid.',
    policyErrorModeMismatch: 'The snapshot belongs to mode “{mode}”, which does not match the current mode.',
    policyErrorInvalidId: 'The snapshot contains an invalid capability id',
    policyErrorInvalidTier: 'The snapshot contains an invalid tier',
    policyErrorTooManyChoices: 'The snapshot contains too many tier entries.',
    policyErrorMandatory: 'The snapshot changes mandatory capabilities, which cannot be imported: {names}',
  } satisfies Record<CapabilityKey, string>

  ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'capability-menu: dictionaries')

  // Register cleanup before starting asynchronous work. Mount completion must
  // never register effects on a fiber that may already have been disposed.
  const remoteMount = createRemoteMount(
    () => ctx.remote.$mount(TYPERT_REMOTE),
    // Resolve by key: property access would require injecting our own namespace.
    () => (ctx.get as (key: string) => unknown)('remote.capabilityPolicy') as import('./catalog-client.ts').CapabilityPolicyRemote,
  )
  ctx.effect(() => remoteMount.dispose, 'capability-menu: remote mount')
  const sessions = (ctx.get('sessions') as unknown as { list: SessionSource }).list
  const policySaves = new PresetPolicySaves(() => {
    const state = remoteMount.getSnapshot()
    if (state.status !== 'ready') throw new Error('Capability policy connection is not ready')
    return state.remote
  })
  ctx.effect(() => {
    const leave = (event: BeforeUnloadEvent) => {
      if (!policySaves.dirty) return
      void policySaves.flush()
      event.preventDefault()
      event.returnValue = ''
    }
    if (typeof window !== 'undefined') window.addEventListener('beforeunload', leave)
    return async () => {
      if (typeof window !== 'undefined') window.removeEventListener('beforeunload', leave)
      await policySaves.flush()
    }
  }, 'capability-menu: pending policy saves')
  const t = ctx.locale.bind(NS) as CapabilitySectionInjected['t']
  const modeNames = new ModeNames(async () => {
    const remote = ctx.get('remote.agentPresets') as unknown as {
      list(): Promise<import('@deepseek-ai/dsh-typert-protocol').RemoteResult<{ presets: import('@deepseek-ai/dsh-agent-preset-registry/types').PresetDisplaySource[] }>>
    }
    return unwrap(await remote.list(), 'agentPresets.list').presets
  }, (ctx.locale.bind as (namespace: string) => (key: import('@deepseek-ai/dsh-agent-preset-registry/types').BuiltInPresetCopyKey) => string)('settings.agentPreset'))
  /**
   * The two signals that say "the host catalog may have moved, and this page did
   * not ask": a settings document edit, and a carrier reconnect.
   *
   * `settings/document-updated` is one of the events dsh forwards to browsers
   * (so it arrives over the same validated channel as the remote calls) and it
   * fires for external edits too — composition files are edited outside the
   * browser, and nothing else on the wire announces that. `connection/reset` is
   * the client's own reconnect signal rather than a forwarded one, which is why
   * it is a plain local `ctx.on`; dsh's own settings sections listen to exactly
   * this pair, including the first connection, which closes the window where a
   * change lands between the initial read and the subscription.
   *
   * Neither subscription is fatal: the section falls back to its version poll.
   */
  const subscribeSignals = (listener: () => void): (() => void) => {
    const disposers: Array<() => void> = []
    // `$on` is typed against the host's forwarded-event allowlist, and the
    // Cordis `Events` seat that makes a key legal lives in
    // `@deepseek-ai/dsh-settings` — a host package this plugin does not depend
    // on (it hand-mirrors the host faces it needs instead). The runtime method
    // is verified against the shipped gateway:
    // `$on(event, listener) { return this.events.subscribe(this.ctx, event, listener) }`.
    // So reach it through one narrow cast rather than adding a host package to
    // the manifest for a single event name.
    const forwarded = ctx.remote as unknown as {
      $on?: (event: string, listener: () => void) => () => void
    }
    try {
      if (typeof forwarded.$on !== 'function') throw new Error('ctx.remote.$on is unavailable')
      disposers.push(forwarded.$on('settings/document-updated', () => listener()))
    } catch (error) {
      console.error('[capability-menu] settings/document-updated subscription failed:', error)
    }
    try {
      disposers.push(ctx.on('connection/reset', () => listener()))
    } catch (error) {
      console.error('[capability-menu] connection/reset subscription failed:', error)
    }
    return () => {
      for (const dispose of disposers) dispose()
    }
  }

  // Warm the roster as soon as the client plugin mounts, before opening settings.
  void modeNames.load()

  const injected = (): CapabilitySectionInjected => {
    return {
      remoteMount,
      sessions,
      policySaves,
      modeNames,
      t,
      subscribeSignals,
    }
  }

  ctx.slots.inject('settings.section', () => ctx.slots.register({
    name: 'settings.section',
    id: 'capability',
    order: 12,
    label: () => t('nav'),
    locale: NS,
    inject: injected,
  }, CapabilitySection))

  ctx.slots.inject('settings.section.icon', () => ctx.slots.register({
    name: 'settings.section.icon', id: 'capability',
  }, () => createElement(IconFlatListOutlineMedium)))

  remoteMount.start()
}
