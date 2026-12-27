<h1 align="center">dsh-capability-menu</h1>

<p align="center">
  <strong>Manage DeepSeek Harness tools and skills, search efficiently, invoke on demand, and save context</strong>
</p>

<p align="center">
  <a href="https://www.npmjs.com/package/@deepseek-ai/dsh"><img src="https://img.shields.io/badge/DeepSeek%20Harness-0.4.0--rc.1-4D6BFE.svg?style=flat-square&labelColor=161b22&logo=deepseek&logoColor=white" alt="DeepSeek Harness 0.4.0-rc.1"/></a>
  <a href="https://www.npmjs.com/package/@daweifu/capability-menu"><img src="https://img.shields.io/npm/v/@daweifu/capability-menu.svg?style=flat-square&color=CB3837&labelColor=161b22&logo=npm&logoColor=white" alt="npm version"/></a>
  <a href="https://github.com/PKUfudawei/dsh-capability-menu/actions"><img src="https://img.shields.io/github/actions/workflow/status/PKUfudawei/dsh-capability-menu/ci.yml?branch=master&label=CI&style=flat-square&labelColor=161b22&logo=github&logoColor=white" alt="CI"/></a>
  <a href="https://www.npmjs.com/package/@daweifu/capability-menu"><img src="https://img.shields.io/npm/d18m/@daweifu/capability-menu.svg?style=flat-square&color=CB3837&labelColor=161b22&logo=npm&logoColor=white" alt="downloads"/></a>
  <a href="https://github.com/PKUfudawei/dsh-capability-menu"><img src="https://img.shields.io/github/stars/PKUfudawei/dsh-capability-menu?style=flat-square&color=dbab09&labelColor=161b22&logo=github&logoColor=white" alt="GitHub stars"/></a>
  <a href="https://github.com/awesome-dsh-plugin/awesome-dsh-plugin"><img src="https://img.shields.io/badge/featured%20in-awesome--dsh--plugin-8250DF?style=flat-square&labelColor=161b22&logo=github&logoColor=white" alt="featured in awesome-dsh-plugin"/></a>
</p>

<p align="center">
  <a href="./README.md">中文</a> · <strong>English</strong>
</p>

## Table of Contents

- [Capability Overview](#capability-overview)
- [Installation and Uninstallation](#installation-and-uninstallation)
- [Capability Menu](#capability-menu)
- [Policy & catalog](#policy--catalog)
- [Contributing](#contributing)

---

## Capability Overview

- Builds a unified capability catalog (`ctx.capability`) for DeepSeek Harness tools (including MCP and built-in tools) and skills.
- Provides three policy tiers — **Resident / On-demand / Disabled** — to manage capability exposure and invocation.
- Supplies on-demand capabilities only when needed, reducing the tool definitions sent with each request and saving tokens and context.

## Installation and Uninstallation

Prerequisites: [Node.js](https://nodejs.org/en/download) `^24.22.3 || >=26.13.1` and an installed [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) with the `dsh` command available in your terminal. Installing from source also requires pnpm.

The current source requires DSH `^0.4.0-rc.1` and passes automated tests against the `0.4.0-rc.1` SDK. DSH 0.3 users should keep the published npm release `@daweifu/capability-menu@0.4.0`. For supported DSH 0.2 builds, install `@daweifu/capability-menu@0.3.1`. The commands below target Web. For Desktop, install through the in-app plugin marketplace.

### Install from npm (recommended)

```sh
dsh plugin --profile web add @daweifu/capability-menu
```

### Install from source

```sh
git clone https://github.com/PKUfudawei/dsh-capability-menu.git
cd dsh-capability-menu
pnpm install

dsh plugin --profile web add .
```

### Uninstall

```sh
dsh plugin --profile web remove @daweifu/capability-menu
```

## Capability Menu

<p align="center">
  <img src="assets/screenshot-tools_english.png" alt="Capability Menu Tools tab with exposure tiers and search descriptions grouped by server" width="48%"/>
  <img src="assets/screenshot-skills_english.png" alt="Capability Menu Skills tab with exposure tiers and search descriptions grouped by source" width="48%"/>
</p>

After installation, open **Settings** and select **Capability Menu** from the settings navigation to manage Tools and Skills.

The **mode selector** beside the title follows the main conversation by default. Select a preset to edit its Tool and Skill tiers without switching conversations, even with no conversation open. Manual selection stays fixed until you select **Follow conversation** or reopen the panel. Each preset saves its tiers separately; new presets inherit shared defaults, falling back to Resident.

The mode selector sits next to the **Capability Menu** title, with a short description below. **Add capability**, **Policy & catalog**, the version, and **Feedback** appear in that order beside the Tools / Skills tabs, using matching small text without button borders. When an update is available, **Update to v…** replaces the version in place and opens the update confirmation dialog. Preview limitations, name collisions, and missing descriptions are explained when the affected Skill is expanded; read failures offer an inline retry. Modes that fail to load show a short notice that expands to reveal the cause and a retry button.

| Task | How to do it |
| --- | --- |
| Change a tier | Click a capability's tier button; a server's tier-count button changes the currently displayed tools together. Changes save automatically and apply to subsequent requests. |
| Find a capability | Use the filter below the tabs to search by name or group. Regex is supported and matching is case-insensitive. |
| View details | Click a Tool to see its definition. Click a Skill to expand its files and preview them; content is rendered as Markdown. |
| Add a capability | Click **Add capability** beside the tabs to add an MCP server or Skill directory; Skills accept local paths or public GitHub URLs. |
| Edit or remove | Click **Edit** on a server group in Tools or a Skill row in Skills. |
| Check and update Skills | Click **Check for updates** to review status and diffs, then update one or several Skills. Actions follow the current search filter. |
| Associate a Skill source | Link a local Skill directory to a matching GitHub version. You can edit or unlink the source without removing the Skill files. |
| View rules and on-demand catalog | Click **Policy &amp; catalog** beside the Tools / Skills tabs. The catalog tab also sets the search description limit. |
| Edit search description | Set a Tool or Skill to **On-demand**, then click **Search description** beside it to edit a short version of the provider description. |

- **MCP names**: Server groups omit the `mcp__server__` prefix. Hover for the full name; search and invocation still use the full ID.
- **GitHub imports**: Git is required on the machine running dsh.
- **MCP credentials**: Request headers and related settings are stored in the patch file; keep it secure.
- **Skill update limits**: Local changes prevent replacement. Locally linked Skills must be updated through their original installation method; Mode Skills do not support automatic updates.

## Policy & catalog

This chapter follows the **Policy & catalog** dialog in Capability Menu.

### Exposure rules

All capabilities (Tool and Skill) fall into three tiers by their **exposure level** (what the model sees in the context) and their **execution mode**:

| tier | capability | what the model sees | how to find it | how to use it |
| --- | --- | --- | --- | --- |
| **Resident** | tool | Tool definition is included with every request | No search needed | Call directly; it goes through the full `ctx.tools` pipeline |
| | skill | Name and summary appear in `<available_skills>` | No search needed | The `skill` tool loads the content when needed |
| **On-demand** | tool | Tool definition is not included with requests | Search candidates with `meta_search` | Inspect parameters by exact ID, then call with `meta_invoke` |
| | skill | Not shown in `<available_skills>` | Search with `meta_search` | Load `SKILL.md` with `meta_invoke` |
| **Disabled** | tool | Tool definition is not included with requests | Hidden from `meta_search` | Calls are rejected |
| | skill | Not shown in `<available_skills>` | Hidden from `meta_search` | Loads are rejected |

Scope and exceptions:

- **Tool scope**: MCP tools and cataloged DSH native tools support all three tiers. Native tools use the `built-in` group, so MCP servers cannot use that name.
- **Fixed tools**: `meta_search` and `meta_invoke` remain Resident; Code Mode's `run_code` is outside this plugin's catalog and menu.
- **MCP instructions**: When a server has tools and all are Disabled in the current mode, its shared instructions are hidden even if shared MCP resource tools remain enabled. Re-enabling any tool as Resident or On-demand restores the instructions. Resource-only servers and servers with no current tools retain their instructions; resource access remains governed by the shared resource tools' own tiers.

### Shared defaults and skill sync

Select **All modes · Shared defaults** to set common tool and skill tiers. Capabilities resolve **mode settings > shared defaults > built-in resident**, including in newly created modes. Each row shows its tier source. **Restore inheritance** removes the mode override; **Restore default** clears the shared setting.

Upgrades preserve existing mode choices and legacy rules, with shared defaults initially empty. Legacy rules count as existing mode configuration and take precedence over shared defaults. Restoring inheritance for an entry bypasses those rules and follows future default changes. The state file upgrades to version 5, which older plugins cannot read; restore a pre-upgrade state backup before downgrading the plugin.

In a specific mode, choose **Sync skills to other modes**, select all or individual destinations, and preview tier counts, changed entries and unavailable skills before confirming. Sync copies effective source tiers, including default resident, into independent destination settings. Destination-only skills stay unchanged. All destinations save in one transaction, and changes after preview require another preview. Tool synchronization is not included.

### Policy storage

The policy dialog lists the current mode's effective tool and skill tiers for inspection, not as a separate editable YAML file.

- Menu choices and search metadata are saved in `stateFile` without reloading DSH configuration.
- The default is `${DSH_HOME:-~/.dsh}/capability-menu-policy.json`, shared across profiles. Set the same custom `stateFile` on policy and registry entries to isolate a profile.
- Use the menu for routine changes. Deleting the state file discards every mode's policy and search descriptions.

### On-demand search catalog

`meta_search` is the Agent's only search entry for On-demand Tools and Skills. **Policy & catalog → On-demand search catalog** shows summaries from the same in-memory index without generating a separate YAML file. Agent results are also filtered to capabilities available in the current session.

- **Search description:** On-demand capabilities use a short provider description (up to 320 characters) by default; you can edit it in the menu. `meta_search` uses this summary for its list and keyword matching. Editing it does not change the provider definition.
- **Description limit:** Set it under **Policy & catalog → On-demand search catalog** (minimum 20 characters). Shorten custom descriptions that exceed a lower limit before saving it.
- **Search and invoke:** Use `meta_search({query})` to find a capability, `meta_search({id, kind})` to inspect its parameters, and `meta_invoke({id, kind, args})` to call or load it. Pass `force: true` to reload a Skill already loaded in the current session.

## Contributing

Bug reports, documentation fixes, and code contributions are welcome. See [CONTRIBUTING.md](./CONTRIBUTING.md) for the workflow and merge criteria. Issues and pull requests may be written in English or Chinese.

### PTC compatibility

Deep PTC’s `deep_ptc_tools(action:"skills")` lists only resident skills for the current mode, filtering before search and pagination. On-demand skills remain discoverable through `meta_search` and loadable through `meta_invoke`. On-demand controls catalog disclosure: direct `skill()` loading by a known name remains allowed; disabled skills cannot be loaded.

PTC / Deep PTC tool bindings follow the current mode policy. For closure-based flash-presets roots, on-demand tools are hidden by rebuilding `tools:sdk`. The renderer is supplied by the `@deepseek-ai/dsh-tool-registry-ptc` peer dependency; keep it aligned with the host version. Rendering failures log a warning and retain the original SDK. The flash closure may still call on-demand tools by name; execution hooks reject disabled tools.

## License

This project is licensed under the [Apache License 2.0](LICENSE).
