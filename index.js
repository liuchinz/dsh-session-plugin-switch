/**
 * Session-level plugin switches.
 *
 * Per-session state:
 *   - master "all plugins" switch
 *   - individual on/off switch for each plugin that contributes model tools
 *
 * State lives in the session log (`plugin-switch/state`) and is folded by the
 * `plugin-switch` session projection. New events carry `{ disabled: string[] }`
 * where `'*'` means every plugin tool is disabled and concrete ids name
 * individually disabled plugins. Legacy `{ enabled: boolean }` events are still
 * folded so old sessions keep working.
 *
 * Enforcement uses `agent.ctx.tools.restrict({ deny })`: OFF tools are removed
 * from the agent's visible tool set. The deny set is recomputed before each
 * model step (`agent/pre-step`) so dynamically registered tools follow suit.
 */

import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const KEY = 'plugin-switch'
const EVENT = 'plugin-switch/state'
const SELF_ID = 'dsh-session-plugin-switch'

/**
 * Tools that are always available, even when plugins are disabled.
 * These are DSH built-ins (file ops, shell, built-in web search/fetch, planning,
 * agents, schedules, jobs, CUA, etc.). Third-party plugin tools are NOT listed.
 */
const DEFAULT_CORE = [
  'read', 'write', 'edit', 'apply_patch', 'pwsh', 'glob', 'grep', 'read_image',
  'web_search', 'web_fetch',
  'todo_write', 'skill', 'present', 'ask_user_question',
  'subagent', 'subagent_fork', 'list_agents', 'send_message', 'wait_agent', 'list_subagent_models',
  'create_goal', 'get_goal', 'update_goal',
  'job_list', 'job_output', 'job_kill',
  'schedule_create', 'schedule_edit', 'schedule_list', 'schedule_view',
  'cordis_inspect', 'cua_run_code', 'plugin_manager', 'load_workspace_dependencies',
]

/**
 * Plugins installed in this profile that contribute model tools, mapped to the
 * tool names they register. Override or extend via config.plugins when needed.
 */
const DEFAULT_PLUGINS = [
  {
    id: 'dsh-free-search',
    tools: [
      'free_search_test', 'platform_search', 'video_search', 'weather',
      'file_search', 'advanced_search', 'multi_search', 'image_search',
      'research', 'cache_search', 'domain_search', 'scholar_fulltext',
      'scholar_citations', 'parallel_fetch', 'extra_search',
    ],
  },
  {
    id: '@zhujiuyi/dsh-balance',
    tools: ['balance_check', 'balance_set_endpoint'],
  },
  {
    id: 'dsh-purge-community',
    tools: ['purge_status', 'purge_apply', 'purge_revert'],
  },
]

function isStringArray(v) {
  return Array.isArray(v) && v.every(x => typeof x === 'string')
}

const stateSchema = {
  parse(v) {
    if (v !== null && typeof v === 'object' && isStringArray(v.disabled)) return v
    throw new TypeError('plugin-switch: expected {disabled: string[]}')
  },
  safeParse(v) {
    try { return { success: true, data: stateSchema.parse(v) } }
    catch (e) { return { success: false, error: e } }
  },
}

const viewSchema = {
  parse(v) {
    if (
      v !== null && typeof v === 'object' &&
      isStringArray(v.disabled) &&
      Array.isArray(v.plugins) &&
      v.plugins.every(p => p !== null && typeof p === 'object' &&
        typeof p.id === 'string' && typeof p.tools === 'number' &&
        typeof p.enabled === 'boolean' && typeof p.controllable === 'boolean')
    ) return v
    throw new TypeError('plugin-switch: invalid view')
  },
  safeParse(v) {
    try { return { success: true, data: viewSchema.parse(v) } }
    catch (e) { return { success: false, error: e } }
  },
}

/** Fold one event payload into a disabled list, supporting the legacy shape. */
function readDisabledPayload(data) {
  if (data !== null && typeof data === 'object') {
    if (isStringArray(data.disabled)) return [...new Set(data.disabled)]
    if (data.enabled === false) return ['*']
    if (data.enabled === true) return []
  }
  return null
}

function normalizeCatalog(config) {
  const custom = config?.plugins
  if (!Array.isArray(custom)) return DEFAULT_PLUGINS
  return custom
    .filter(p => p !== null && typeof p === 'object' && typeof p.id === 'string' && p.id !== '' && Array.isArray(p.tools))
    .map(p => ({ id: p.id, tools: p.tools.filter(n => typeof n === 'string' && n !== '') }))
}

/** Installed user plugins from the profile manifest, or null when unavailable. */
function readInstalledProfilePlugins(ctx) {
  const profile = ctx.get('profileContext')
  const dir = profile?.dir
  if (typeof dir !== 'string' || dir === '') return null
  try {
    const pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'))
    const names = Object.keys(pkg?.dependencies ?? {})
      .filter(name => typeof name === 'string' && name !== '' && name !== SELF_ID)
    return new Set(names)
  } catch { return null }
}

export const inject = ['tools', 'sessionProjections', 'agents', 'commands']

export function apply(ctx, config) {
  const core = new Set(config?.coreTools ?? DEFAULT_CORE)
  const catalog = normalizeCatalog(config)
  const pluginById = new Map(catalog.map(p => [p.id, p]))
  const installedNames = readInstalledProfilePlugins(ctx)
  const nonControllable = installedNames === null
    ? []
    : [...installedNames].filter(id => !pluginById.has(id)).sort()

  /** @type {Map<string, () => void>} sessionId -> restriction disposer */
  const restrictions = new Map()

  /** Read the effective disabled list for a session (from the wire view). */
  function readDisabled(session) {
    const sp = ctx.get('sessionProjections')
    if (sp === undefined) return []
    try {
      const value = sp.getProjections(session, [KEY]).values[KEY]
      return value !== undefined && isStringArray(value.disabled) ? value.disabled : []
    } catch { return [] }
  }

  /** Known disabled entries, ignoring stale ids for plugins no longer in the catalog. */
  function activeDisabled(disabled) {
    return disabled.filter(id => id === '*' || pluginById.has(id))
  }

  /** Compute tool names denied by a disabled list. '*' means all non-core tools. */
  function denyFor(disabled, tools) {
    const set = new Set()
    if (disabled.includes('*')) {
      for (const t of tools.getAll()) if (!core.has(t.name)) set.add(t.name)
      return [...set]
    }
    for (const id of disabled) {
      const plugin = pluginById.get(id)
      if (plugin === undefined) continue
      for (const name of plugin.tools) if (!core.has(name)) set.add(name)
    }
    return [...set]
  }

  /** Apply or remove the tool restriction for one agent. */
  function sync(agent) {
    const sid = agent.session.id
    const old = restrictions.get(sid)
    if (old !== undefined) { try { old() } catch { /* agent may be disposed */ } restrictions.delete(sid) }
    const disabled = activeDisabled(readDisabled(agent.session))
    if (disabled.length === 0) return // all enabled: no restriction
    const tools = ctx.get('tools')
    if (tools === undefined) return
    let deny
    try { deny = denyFor(disabled, tools) }
    catch { return }
    if (deny.length === 0) return
    try {
      const dispose = agent.ctx.tools.restrict({ deny })
      restrictions.set(sid, dispose)
    } catch (e) {
      ctx.logger?.warn?.(`plugin-switch: restrict failed for ${sid}: ${e}`)
    }
  }

  /** Sync every live agent (used once the projection is ready). */
  function syncAll() {
    const agents = ctx.get('agents')
    if (agents === undefined) return
    for (const agent of agents.list()) sync(agent)
  }

  /** Commit a new disabled list to the session log. */
  function commit(agent, disabled) {
    const canonical = disabled.includes('*') ? ['*'] : canonicalize(disabled)
    agent.session.append(EVENT, { disabled: canonical })
  }

  /** If every catalog plugin is listed individually, fold to the '*' sentinel. */
  function canonicalize(disabled) {
    const ids = catalog.map(p => p.id)
    const known = disabled.filter(id => pluginById.has(id))
    if (ids.length > 0 && ids.every(id => known.includes(id))) return ['*']
    return [...new Set(known)]
  }

  function isEnabled(disabled, id) {
    return !disabled.includes('*') && !disabled.includes(id)
  }

  /** Next disabled list after setting one plugin to enabled/disabled. */
  function withPlugin(disabled, id, enabled) {
    const cur = activeDisabled(disabled)
    if (!enabled) {
      if (cur.includes('*') || cur.includes(id)) return cur
      return canonicalize([...cur, id])
    }
    if (!cur.includes('*')) return canonicalize(cur.filter(x => x !== id))
    // From "all disabled" ('*'), enabling one plugin leaves the other catalog plugins disabled.
    return canonicalize(catalog.map(p => p.id).filter(pid => pid !== id))
  }

  // Projection + commands registration, deferred until services are active.
  ctx.inject(['sessionProjections', 'commands'], (c) => {
    c.sessionProjections.register({
      key: KEY,
      stateVersion: 3,
      stateSchema,
      init: () => ({ disabled: [] }),
      apply: (state, event) => {
        if (event.type !== EVENT) return state
        const next = readDisabledPayload(event.data)
        return next === null ? state : { disabled: next }
      },
      wire: {
        viewSchema,
        view: (s) => ({
          disabled: [...s.disabled],
          plugins: [
            ...catalog
              .filter(p => installedNames === null || installedNames.has(p.id))
              .map(p => ({
                id: p.id,
                tools: p.tools.length,
                enabled: isEnabled(s.disabled, p.id),
                controllable: true,
              })),
            ...nonControllable.map(id => ({
              id,
              tools: 0,
              enabled: true,
              controllable: false,
            })),
          ],
        }),
      },
    }).then(() => syncAll()).catch(e => ctx.logger?.warn?.(`plugin-switch: projection failed: ${e}`))

    c.commands.register({
      definitionId: 'dsh-session-plugin-switch',
      name: 'plugin-switch',
      description: 'Toggle all or one plugin for this session',
      input: { hint: '[on|off|toggle|list|<plugin-id> on|off|toggle]', attachments: false },
      handler: ({ agent, rawInput }) => {
        const raw = rawInput.trim()
        const parts = raw === '' ? [] : raw.split(/\s+/)
        const first = parts[0] ?? ''
        const firstLower = first.toLowerCase()
        const current = activeDisabled(readDisabled(agent.session))

        // Master commands: /plugin-switch [on|off|toggle]
        if (parts.length <= 1 && (parts.length === 0 || firstLower === 'toggle' || firstLower === 'on' || firstLower === 'off' || firstLower === 'list')) {
          if (firstLower === 'list') {
            const lines = catalog.map(p => `${p.id}: ${isEnabled(current, p.id) ? 'on' : 'off'}`)
            if (current.includes('*')) lines.push('(all plugin tools off)')
            if (nonControllable.length > 0) {
              lines.push(`installed without session-controllable model tools: ${nonControllable.join(', ')}`)
            }
            return { kind: 'success', text: lines.length > 0 ? lines.join('\n') : 'No controlled plugins configured.' }
          }
          let next
          if (firstLower === 'on') next = []
          else if (firstLower === 'off') next = ['*']
          else {
            // toggle: all on -> all off; otherwise -> all on
            next = activeDisabled(current).length === 0 ? ['*'] : []
          }
          if (JSON.stringify(next) === JSON.stringify(current)) {
            return { kind: 'success', text: `Plugin tools are already ${next.length === 0 ? 'enabled' : 'disabled'}.` }
          }
          commit(agent, next)
          return { kind: 'success', text: `Plugin tools ${next.length === 0 ? 'enabled' : 'disabled'} for this session.` }
        }

        // Individual: /plugin-switch <plugin-id> on|off|toggle
        if (parts.length === 2) {
          const action = parts[1].toLowerCase()
          if (action !== 'on' && action !== 'off' && action !== 'toggle') {
            return { kind: 'error', text: 'Usage: /plugin-switch [on|off|toggle|list] or /plugin-switch <plugin-id> on|off|toggle' }
          }
          const plugin = pluginById.get(parts[0]) ?? catalog.find(p => p.id.toLowerCase() === parts[0].toLowerCase())
          if (plugin === undefined) {
            if (installedNames !== null && installedNames.has(parts[0])) {
              return {
                kind: 'error',
                text: `Plugin ${parts[0]} has no session-controllable model tools; it cannot be switched per session.`,
              }
            }
            const known = catalog.map(p => p.id).join(', ') || '(none)'
            return { kind: 'error', text: `Unknown plugin "${parts[0]}". Known plugins: ${known}` }
          }
          const curOn = isEnabled(current, plugin.id)
          const wantOn = action === 'toggle' ? !curOn : action === 'on'
          if (wantOn === curOn) {
            return { kind: 'success', text: `Plugin ${plugin.id} is already ${wantOn ? 'enabled' : 'disabled'}.` }
          }
          commit(agent, withPlugin(current, plugin.id, wantOn))
          return { kind: 'success', text: `Plugin ${plugin.id} ${wantOn ? 'enabled' : 'disabled'} for this session.` }
        }

        return { kind: 'error', text: 'Usage: /plugin-switch [on|off|toggle|list] or /plugin-switch <plugin-id> on|off|toggle' }
      },
    })
  })

  // React to agent creation and state changes.
  ctx.on('agent/created', ({ agent }) => sync(agent))
  ctx.on('session/event', (session, event) => {
    if (event.type === EVENT) {
      const agents = ctx.get('agents')
      const agent = agents?.get(session.id)
      if (agent !== undefined) sync(agent)
    }
  })

  // Refresh the deny set before each model step so tools registered later
  // (dynamic or plugin tools) are hidden too while disabled.
  ctx.on('agent/pre-step', async ({ agent }, next) => {
    const decision = await next()
    sync(agent)
    return decision
  })

  // Best-effort sync for agents that predate this plugin.
  syncAll()
}

export default apply
