# Session Plugin Switch

Per-session switches for DeepSeek Harness plugin tooling.

A DSH bundle plugin that adds a compact switch to the composer toolbar, letting each conversation decide which plugin-contributed model tools are available.

![Per-plugin switch popover](docs/preview-masked.png)

## Features

- **Master switch** in the composer toolbar: `Plugins ON`, `Plugins OFF`, or a mixed label such as `Plugins 2/3`.
- **Per-plugin switches** in a popover: toggle one plugin without affecting the others; `Enable all` / `Disable all` buttons are included.
- **Installed-plugin discovery**: reads the current profile's installed plugin list. Plugins that contribute model tools become controllable rows. Other installed plugins (for example model providers or UI-only plugins) are still listed under "Installed (not switchable per session)" with a clear explanation instead of a fake switch.
- **Per-session persistence**: state is stored in the session log (`plugin-switch/state`) and folded by a session projection, so it survives restart/resume and stays isolated per conversation. New sessions start with all plugins enabled.
- **Real runtime enforcement**: disabling tools uses an Agent-scoped `ctx.tools.restrict({ deny })` mask. The mask is recomputed before each model step, so hidden tools are also removed from the model's visible tool schema.
- **Built-in tools stay available**: the switch only hides non-core plugin tools; core DSH tools (file editing, shell, built-in web search/fetch, planning, agents, schedules, jobs, CUA, etc.) remain.
- **Light/dark theme aware**: the chip and popover use DSH theme tokens.

## Installation

### From a local checkout

```bash
git clone https://github.com/liuchinz/dsh-session-plugin-switch.git dsh-session-plugin-switch
```

Then open DeepSeek Harness Desktop → **Plugins** → **Add plugin** and select the `dsh-session-plugin-switch` directory containing `package.json`. Enable **Session Plugin Switch** if it is not enabled automatically.

### From a release tarball

Download `dsh-session-plugin-switch-1.2.0.tgz` from the GitHub Releases page, extract it, and add the extracted package directory through **Plugins** → **Add plugin**.

## Quick start

1. Look at the composer toolbar in any conversation: `Plugins ON ▾`.
2. Click the main button to toggle all controllable plugins on/off.
3. Click the `▾` arrow to open the per-plugin popover.
4. Click a plugin row (e.g. `dsh-free-search`) to toggle just that plugin for the current conversation.

In the current profile the popover shows:

| Plugin | Model tools | Session-controllable |
|---|---|---|
| `dsh-free-search` | 15 mapped names (14 active in the default mode; `extra_search` is toolbox mode) | yes |
| `@zhujiuyi/dsh-balance` | 2: `balance_check`, `balance_set_endpoint` | yes |
| `dsh-purge-community` | 3: `purge_status`, `purge_apply`, `purge_revert` | yes |
| `dsh-connect-doubao` | 0 (LLM model provider only) | no — shown as installed |
| `dshmarket` | 0 (UI marketplace only) | no — shown as installed |

## Commands

| Command | Meaning |
|---|---|
| `/plugin-switch on` | Enable all controllable plugins in this session |
| `/plugin-switch off` | Disable all controllable plugins in this session |
| `/plugin-switch toggle` | All-on → all-off; otherwise → all-on |
| `/plugin-switch list` | List per-plugin state and installed plugins without switchable tools |
| `/plugin-switch <plugin-id> on` | Enable one plugin in this session |
| `/plugin-switch <plugin-id> off` | Disable one plugin in this session |
| `/plugin-switch <plugin-id> toggle` | Toggle one plugin in this session |

Examples:

```text
/plugin-switch dsh-free-search off
/plugin-switch @zhujiuyi/dsh-balance on
/plugin-switch dsh-purge-community toggle
```

## Scope and limitations

DSH loads plugins at the **process** level and has no native "load/unload an arbitrary plugin for one session" mechanism. This plugin implements a **per-session switch over plugin-contributed model tools**:

- **Tool-contributing plugins** (`dsh-free-search`, `@zhujiuyi/dsh-balance`, `dsh-purge-community`) can be switched per session; their tools disappear from the model's tool list and cannot be called.
- **`dsh-purge-community`**: only its 3 model tools are controlled. Its global prompt injection (`system-prompt/assemble`), `agent/pre-step` and `llm/stream` hooks, and any global host patches remain active because they are process-level effects, not tools.
- **`dsh-connect-doubao`**: it only registers an LLM provider adapter / model discovery with `ctx.llm`; it contributes no model tools. It appears under "Installed (not switchable per session)" and is not faked as switchable.
- **`dshmarket`**: it contributes no model tools and likewise appears under the non-switchable installed section.
- **UI/theme plugins, model providers, and global hooks** are not affected by this switch. It is not a full per-session plugin unloader.
- `dsh-free-search`'s `extra_search` is listed in the mapping defensively even when toolbox mode is off; disabling that plugin also denies `extra_search` if it is present.

If you need to fully disable a plugin globally, use DSH's plugin manager. If you need a new tool-contributing plugin to be individually controllable, add its id → tool names mapping to `config.plugins` (see below).

## Configuration

The plugin row can be configured in the profile's `cordis.patch.yml`:

```yaml
- id: session-plugin-switch
  config:
    # Optional: tools that remain available when plugins are disabled.
    coreTools:
      - read
      - write
      - edit
      - apply_patch
      - pwsh
      - glob
      - grep
    # Optional: override/extend the plugin -> model tool mapping.
    plugins:
      - id: dsh-free-search
        tools:
          - advanced_search
          - multi_search
          - weather
      - id: my-custom-plugin
        tools:
          - my_custom_tool
```

If `coreTools` or `plugins` is omitted, the built-in defaults are used.

## How it works

- Session state is appended as `plugin-switch/state` events:
  - `{ "disabled": [] }` — all plugins enabled;
  - `{ "disabled": ["*"] }` — all non-core plugin tools disabled;
  - `{ "disabled": ["dsh-free-search"] }` — one plugin disabled.
- A session projection (`plugin-switch`, state version 3) folds those events into:
  `{ disabled: string[], plugins: [{ id, tools, enabled, controllable }] }`.
- The Host computes a deny list from the disabled set:
  - `*` → every currently registered tool name not in `coreTools`;
  - individual ids → the mapped tool names of those plugins (excluding core names).
- The deny list is applied with `agent.ctx.tools.restrict({ deny })` on the Agent scope; the returned disposer is kept and called when re-enabling.
- `agent/pre-step` refreshes the restriction before each model step so dynamically registered tools are covered too.
- Installed plugins are read from the profile's `package.json` dependencies via `ctx.get('profileContext').dir`, excluding this plugin itself.

## Files

| File | Purpose |
|---|---|
| `index.js` | Host plugin: projection, commands, plugin/tool catalog, tool restriction synchronization |
| `client.js` | Client plugin: composer chip, per-plugin popover, locale strings, theme-token styles |
| `cordis.patch.yml` | Bundle patch inserting the `session-plugin-switch` row |
| `package.json` | Bundle manifest, exports, DSH metadata |
| `locale/zh.json`, `locale/en.json` | Plugin Manager metadata |
| `icon.svg`, `docs/preview-masked.png` | Icon and screenshot |
| `docs/DETAIL.md` | Detailed guide (Chinese) |

## Development

```bash
# syntax check with Node 22+
node --check index.js
node --check client.js

# create the npm tarball
pnpm pack
# or: npm pack
```

Requires a DeepSeek Harness installation with the Host plugin API used by DSH 0.4.x (`ctx.tools.restrict`, `ctx.sessionProjections`, `ctx.inject`, `ctx.slots`). Tested with DSH Desktop `0.4.0-rc.1` on Windows.

## License

[MIT](LICENSE)
