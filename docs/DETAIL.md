# Session Plugin Switch

按对话（会话）开启或关闭插件贡献的模型工具，支持总开关、逐插件开关，并识别显示所有已安装的用户插件。

## 界面

本会话输入框工具行左侧会出现一个紧凑控件：主按钮 + 右侧下拉箭头 `▾`。

- 主按钮（总开关）：
  - **插件 开**（英文界面 `Plugins ON`）：所有可控插件都已开启。点击 → 全部关闭。
  - **插件 关**（`Plugins OFF`）：所有可控插件都已关闭。点击 → 全部开启。
  - **插件 2/3**（混合状态）：部分插件被单独关闭；数字为“可控插件中已开启数/总数”。点击 → 全部开启。
- 右侧 `▾`：打开“按插件控制（仅本会话）”弹层，包含：
  - “全部开启” / “全部关闭”两个批量按钮；
  - **可控插件**：每个贡献模型工具的插件一行，显示插件 ID、工具数量和一个独立开关；
  - **已安装（不可按会话关闭）**：没有模型工具或尚未配置工具映射的已安装插件；每行显示插件 ID 和“不提供模型工具，无法按会话关闭”及“全局”标记，不提供假开关；
  - 点击弹层外、按 `Esc` 或窗口尺寸变化时关闭弹层；弹层经 `useDocumentPortal` 挂到应用文档，不会被输入栏裁剪。

## 已安装插件的识别方式

- 插件启动时读取当前 profile 的 `package.json` 中 `dependencies`（通过 `ctx.get('profileContext').dir` 定位），排除本插件自身，得到“已安装的用户插件”清单。
- 与内置的“插件 → 模型工具”映射表对照：
  - 有映射且在已安装清单中 → 进入可控插件区；
  - 没有映射 → 进入“已安装（不可按会话关闭）”区，仍然会被识别并显示出来；
  - 仅当 profile 信息不可读时，回退为只显示默认映射表中的插件。
- 未来安装的新插件会自动出现在清单中；若它贡献了模型工具，需要在 `config.plugins` 中配置工具映射后才能单独开关其工具。

## 当前 profile 的插件识别结果

### 可控插件（默认映射）

- **dsh-free-search**：配置清单 15 个工具名（当前模式实际注册 14 个；`extra_search` 仅工具箱模式启用）
  `free_search_test` `platform_search` `video_search` `weather` `file_search` `advanced_search` `multi_search` `image_search` `research` `cache_search` `domain_search` `scholar_fulltext` `scholar_citations` `parallel_fetch` `extra_search`
- **@zhujiuyi/dsh-balance**：2 个工具
  `balance_check` `balance_set_endpoint`
- **dsh-purge-community**：3 个工具
  `purge_status` `purge_apply` `purge_revert`

### 已安装但不可按会话关闭（当前示例）

- **dsh-connect-doubao**：模型提供方插件，只向 `ctx.llm` 注册适配器/模型发现，不贡献模型工具。
- **dshmarket**：插件市场界面，不贡献模型工具。

## dsh-purge-community 的特别说明

- 本插件可以按会话隐藏 purge 的 3 个模型工具（`purge_status` / `purge_apply` / `purge_revert`）。
- 但 purge 还通过 `system-prompt/assemble`、`agent/pre-step`、`llm/stream` 等**全局钩子**注入提示词/规则，以及通过全局补丁修改宿主行为；这些效果不属于模型工具，无法通过 `ctx.tools.restrict` 按会话撤销，仍保持全局生效。
- 若需要完整停用 purge，请在本插件的逐插件开关之外，使用 DSH 的插件管理或 purge 自身的全局设置。

## dsh-connect-doubao 的特别说明

- 它是纯模型提供方插件（`ctx.llm.registerAdapter` / `registerConfigurableProviders` / `registerModelDiscovery`），不注册任何模型工具，因此列在“已安装（不可按会话关闭）”区。
- DSH 的模型提供方注册是全局的；本插件无法安全地按会话禁用它的模型选择（强行拦截 `llm/stream` 只会让该会话选定该模型时报错，且无法隐藏模型选择器），因此不伪造开关。

## 状态与持久化

- 每次切换向会话日志追加 `plugin-switch/state` 事件。新格式载荷为 `{ "disabled": string[] }`：
  - `[]`：全部可控插件开启；
  - `['*']`：全部插件工具关闭（也覆盖未列入 catalog 的非核心工具）；
  - `['dsh-free-search']`：仅该插件关闭；
  - `['dsh-free-search', '@zhujiuyi/dsh-balance']` 会被规范化为 `['*']`（若已包含所有 catalog 插件）。
- 旧格式 `{ "enabled": true | false }` 仍会被折叠，老会话状态可平滑迁移。
- `plugin-switch` 会话投影（`stateVersion: 3`）把日志折叠为界面状态：
  `{ disabled: string[], plugins: [{ id, tools, enabled, controllable }] }`。
- 状态随会话日志/检查点持久化，因此重启、恢复、分叉后保留；每个会话互相独立，新会话默认全部开启。

## 命令

- `/plugin-switch on` — 全部可控插件开启
- `/plugin-switch off` — 全部可控插件关闭
- `/plugin-switch toggle` — 从非全部开启 → 全部开启；全部开启 → 全部关闭
- `/plugin-switch list` — 列出各可控插件开/关状态，并列出不可按会话关闭的已安装插件
- `/plugin-switch <plugin-id> on|off|toggle` — 单独控制某个可控插件，例如：
  - `/plugin-switch dsh-free-search off`
  - `/plugin-switch @zhujiuyi/dsh-balance on`
  - `/plugin-switch dsh-purge-community off`
- 对 `dsh-connect-doubao` 这类不可控插件执行命令会返回明确说明，而不是静默成功。

## 运行时机制

- Host 端使用 `agent.ctx.tools.restrict({ deny: [...] })` 在 Agent 作用域隐藏被禁用插件的工具，返回的 disposer 存入 `restrictions` 映射。
- `deny` 列表计算：
  - 状态含 `'*'`：当前已注册工具中所有不在 `coreTools` 的名字；
  - 否则：所有被禁用插件的工具名（忽略 `coreTools` 中的名字）。
- 全部开启时不加限制；切换时立即同步，并在每次模型步骤前（`agent/pre-step`）重新计算 deny 集合，从而覆盖之后动态注册的插件工具。
- 限制只影响模型可用的工具；斜杠命令与客户端开关本身不受影响，可随时重新开启。
- 当前实时工具清单共 53 个：34 个内置核心工具 + dsh-free-search 14 个 + dsh-balance 2 个 + dsh-purge 3 个。

## 默认核心工具（34 个，始终可用）

`read` `write` `edit` `apply_patch` `pwsh` `glob` `grep` `read_image`
`web_search` `web_fetch`
`todo_write` `skill` `present` `ask_user_question`
`subagent` `subagent_fork` `list_agents` `send_message` `wait_agent` `list_subagent_models`
`create_goal` `get_goal` `update_goal`
`job_list` `job_output` `job_kill`
`schedule_create` `schedule_edit` `schedule_list` `schedule_view`
`cordis_inspect` `cua_run_code` `plugin_manager` `load_workspace_dependencies`

## 配置

可在 `cordis.patch.yml` 中为 `session-plugin-switch` 行设置配置：

```yaml
- id: session-plugin-switch
  config:
    # 可选：覆盖 OFF 模式下仍保留的核心工具
    coreTools:
      - read
      - write
      - edit
      - apply_patch
      - pwsh
      - glob
      - grep
    # 可选：覆盖/扩展“插件 -> 模型工具名”映射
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

未设置 `coreTools` / `plugins` 时使用代码内置的默认值。

## 边界与限制（重要）

- DSH 的插件在进程级加载，原生**没有**“按会话卸载/启用整个插件”的机制。本插件实现的是会话级**插件模型工具开关**：通过 Agent 作用域的运行时工具限制隐藏工具。
- 纯界面/主题类插件（主题、dshmarket 市场界面）和模型提供方插件（dsh-connect-doubao）不贡献模型工具，会显示在“已安装（不可按会话关闭）”区，仍保持全局生效。
- 带有提示词/全局钩子效果的插件（如 dsh-purge-community）的模型工具可单独关闭，但这些非工具效果仍全局生效。
- 官方内置工具在“全部关闭”或单独关闭某个插件时仍然可用。
- 逐插件控制依赖“插件 → 工具名”映射；未映射的新插件会出现在“已安装（不可按会话关闭）”清单中，总开关的“全部关闭”仍会把它贡献的非核心工具一同隐藏。
