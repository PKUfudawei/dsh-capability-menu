<h1 align="center">dsh-capability-menu</h1>

<p align="center">
  <strong>Manage DeepSeek Harness tools and skills, search efficiently, invoke on demand, and save context</strong>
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

The current source targets DSH `0.4.0-rc.2`. Only the current SDK and independent mode policies are maintained; older host compatibility and historical state migration are not included. The commands below target Web. For Desktop, install through the in-app plugin marketplace.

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

The **mode selector** beside the title follows the main conversation by default. Select a preset to edit its Tool and Skill tiers without switching conversations, even with no conversation open. Manual selection stays fixed until you select **Follow current conversation** or reopen the panel. Each preset saves its tiers separately; new presets default to Resident.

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

### Mode policy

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

- **PTC / Deep PTC**: All three tiers are supported. On-demand does not prohibit direct calls by known name; Disabled blocks invocation.

- **Tool scope**: MCP tools and cataloged DSH native tools support all three tiers. Native tools use the `built-in` group, so MCP servers cannot use that name.
- **Fixed tools**: `meta_search` and `meta_invoke` remain Resident; Code Mode's `run_code` is outside this plugin's catalog and menu.
- **MCP instructions**: When a server has tools and all are Disabled in the current mode, its shared instructions are hidden even if shared MCP resource tools remain enabled. Re-enabling any tool as Resident or On-demand restores the instructions. Resource-only servers and servers with no current tools retain their instructions; resource access remains governed by the shared resource tools' own tiers.

### Copy skill tiers

In a specific mode, choose **Copy skill tiers to other modes**, select all or individual destinations, and preview tier counts, changed entries and unavailable skills before confirming. This copies the effective source tiers, including default Resident, into independent destination settings. Destination-only skills stay unchanged. All destinations save in one transaction, and changes after preview require another preview. Tool tiers are not copied.

### Policy storage

The policy dialog lists the current mode's effective tool and skill tiers for inspection, not as a separate editable YAML file.

- Menu choices and search metadata are saved in `stateFile` without reloading DSH configuration.
- The default is `${DSH_HOME:-~/.dsh}/capability-menu-policy.json`, shared across profiles. Set the same custom `stateFile` on policy and registry entries to isolate a profile.
- Use the menu for routine changes. Deleting the state file discards every mode's policy and search descriptions.
- The current state format is **version 7**, containing only explicit per-mode tool/skill choices and search settings. Older state files are rejected without migration or overwrite. Before first use of this source version, stop DSH and move the old file to a backup location, or configure a new `stateFile` on both policy and registry entries, then configure your modes again. Existing mode JSON exports can still be imported through the menu.
- Global patch `tools` / `skills` rules, server-level tiers, shared defaults, inheritance exceptions, and the `getConfig` / `updateConfig` API are no longer supported. Manage tiers per mode through the menu.

### Exporting and importing a policy

The **Mode policy** tab in **Policy & catalog** offers **Export mode policy** and **Import mode policy** to back up or share one mode's tool and skill tiers.

- **Export:** waits for the current mode's pending tier edits to save before producing a versioned, readable JSON snapshot. If saving fails, it asks you to retry instead of exporting stale choices. The snapshot includes `schema` (`dsh-capability-menu/policy`), `version` (currently 1), the plugin version `pluginVersion`, the mode identifier `mode`, and the tiers explicitly set for that mode under `choices.tools` / `choices.skills`. Always-resident tools, other modes, search descriptions, skill source paths and credentials are never exported.
- **Import:** paste text or choose a `.json` file, then select **Validate** to preview the changes; nothing is written until you confirm. Import accepts only the current schema version and a snapshot for the current mode, and rejects unknown fields, unknown tiers, fixed resident tools and malformed input; a failed validation changes no state. A valid snapshot is applied to the current mode through the same save queue as menu tier changes; if tier edits are still failing to save, resolve them before importing. An empty snapshot has nothing to import.
- A snapshot covers only the current mode's explicit tiers; it is not a full backup of the plugin. Importing neither creates modes nor changes other modes.

### On-demand search catalog

`meta_search` is the Agent's only search entry for On-demand Tools and Skills. **Policy & catalog → On-demand search catalog** shows summaries from the same in-memory index without generating a separate YAML file. Agent results are also filtered to capabilities available in the current session.

- **Search description:** On-demand capabilities use a short provider description (up to 320 characters) by default; you can edit it in the menu. `meta_search` uses this summary for its list and keyword matching. Editing it does not change the provider definition.
- **Search description length limit:** Set it under **Policy & catalog → On-demand search catalog** (minimum 20 characters). Shorten custom descriptions that exceed a lower limit before saving it.
- **Export and import search settings:** Use the separate buttons in **On-demand search catalog**. The file contains every saved custom search description and the length limit, shared by all modes. Import validates and previews the new and replaced entries, then merges them in one write: matching IDs are replaced and other descriptions remain. If any retained description exceeds the imported limit, no settings change. Saved descriptions for Resident, Disabled, and currently unavailable capabilities are included.
- **Search and invoke:** Use `meta_search({query})` to find a capability, `meta_search({id, kind})` to inspect its parameters, and `meta_invoke({id, kind, args})` to call or load it. Pass `force: true` to reload a Skill already loaded in the current session.

## Contributing

Bug reports, documentation fixes, and code contributions are welcome. See [CONTRIBUTING.md](./CONTRIBUTING.md) for the workflow and merge criteria. Issues and pull requests may be written in English or Chinese.

## License

This project is licensed under the [Apache License 2.0](LICENSE).
