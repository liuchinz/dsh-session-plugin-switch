/**
 * Client half: a compact master chip plus a per-plugin switch popover.
 * Reads the 'plugin-switch' projection and toggles via /plugin-switch commands.
 */
window.__ModuleLoader__.load({
  id: 'dsh-session-plugin-switch',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useState, useRef, useEffect } = React

    const wrapCls = 'sps-wrap'
    const chipCls = 'sps-chip'
    const chipOnCls = 'sps-on'
    const chipOffCls = 'sps-off'
    const chipMixedCls = 'sps-mixed'
    const caretCls = 'sps-caret'
    const dotCls = 'sps-dot'
    const errCls = 'sps-err'
    const popCls = 'sps-pop'
    const popTitleCls = 'sps-pop-title'
    const popActionsCls = 'sps-pop-actions'
    const popActionCls = 'sps-pop-action'
    const popEmptyCls = 'sps-pop-empty'
    const dividerCls = 'sps-divider'
    const groupTitleCls = 'sps-group-title'
    const rowCls = 'sps-row'
    const rowStaticCls = 'sps-row-static'
    const rowTextCls = 'sps-row-text'
    const rowIdCls = 'sps-row-id'
    const rowMetaCls = 'sps-row-meta'
    const badgeCls = 'sps-badge'
    const swCls = 'sps-switch'
    const swOnCls = 'sps-switch-on'
    const knobCls = 'sps-knob'
    const styleId = 'dsh-session-plugin-switch-styles'
    const NS = 'pluginSwitch'

    const zh = {
      on: '插件 开',
      off: '插件 关',
      partial: '插件',
      titleOn: '所有插件已开启，点击全部关闭',
      titleOff: '所有插件已关闭，点击全部开启',
      titlePartial: '部分插件已关闭，点击全部开启',
      ariaMaster: '切换全部插件',
      caret: '展开单个插件开关',
      menuTitle: '按插件控制（仅本会话）',
      allOn: '全部开启',
      allOff: '全部关闭',
      toolsUnit: '个工具',
      noPlugins: '没有可单独控制的插件',
      unsupportedTitle: '已安装（不可按会话关闭）',
      noTools: '不提供模型工具，无法按会话关闭',
      globalOnly: '全局',
    }
    const en = {
      on: 'Plugins ON',
      off: 'Plugins OFF',
      partial: 'Plugins',
      titleOn: 'All plugins ON — click to disable all',
      titleOff: 'All plugins OFF — click to enable all',
      titlePartial: 'Some plugins disabled — click to enable all',
      ariaMaster: 'Toggle all plugins',
      caret: 'Show individual plugin switches',
      menuTitle: 'Per-plugin switches (this session)',
      allOn: 'Enable all',
      allOff: 'Disable all',
      toolsUnit: 'tools',
      noPlugins: 'No individually controllable plugins',
      unsupportedTitle: 'Installed (not switchable per session)',
      noTools: 'No model tools — cannot be switched per session',
      globalOnly: 'Global',
    }

    const css = [
      '.' + wrapCls + '{display:inline-flex;align-items:center;gap:6px}',
      '.' + chipCls + '{box-sizing:border-box;display:inline-flex;align-items:center;gap:4px;height:28px;padding:0 8px;border:none;' +
        'border-radius:var(--dsw-radius-sm);font-size:13px;font-weight:500;line-height:20px;cursor:pointer;white-space:nowrap}',
      '.' + chipOnCls + '{background:var(--dsw-alias-state-business-tertiary);color:var(--dsw-alias-state-business-primary)}',
      '.' + chipOffCls + '{background:transparent;color:var(--dsw-alias-state-business-primary);' +
        'box-shadow:inset 0 0 0 1px currentColor;opacity:0.62}',
      '.' + chipMixedCls + '{background:var(--dsw-alias-state-business-tertiary);color:var(--dsw-alias-state-business-primary);' +
        'box-shadow:inset 0 0 0 1px currentColor}',
      '@media (hover:hover){.' + chipOnCls + ':hover:not(:disabled),.' + chipMixedCls + ':hover:not(:disabled){background:color-mix(in srgb,' +
        'var(--dsw-alias-state-business-tertiary),var(--dsw-alias-state-business-primary) 6%)}' +
        '.' + chipOffCls + ':hover:not(:disabled){opacity:1}}',
      '.' + chipCls + ':focus-visible,.' + caretCls + ':focus-visible,.' + popActionCls + ':focus-visible,.' + rowCls + ':focus-visible{' +
        'outline:var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:2px}',
      '.' + chipCls + ':disabled,.' + caretCls + ':disabled{opacity:0.6;cursor:default}',
      '.' + dotCls + '{width:7px;height:7px;border-radius:50%;flex-shrink:0;background:currentColor}',
      '.' + caretCls + '{box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;width:22px;height:28px;padding:0;border:none;' +
        'border-radius:var(--dsw-radius-sm);background:transparent;color:var(--dsw-alias-state-business-primary);cursor:pointer;font-size:12px;line-height:1}',
      '@media (hover:hover){.' + caretCls + ':hover:not(:disabled){background:var(--dsw-alias-state-business-tertiary)}}',
      '.' + errCls + '{color:var(--dsw-alias-state-error-primary);font-size:12px;line-height:18px}',
      '.' + popCls + '{position:fixed;z-index:1100;box-sizing:border-box;padding:8px;border:1px solid var(--dsw-alias-border-l2);' +
        'border-radius:var(--dsw-radius-xl,12px);background:var(--dsw-specific-input-major);color:var(--dsw-alias-label-primary);' +
        'box-shadow:var(--dsw-elevation-panel);font-size:13px;line-height:20px}',
      '.' + popTitleCls + '{padding:4px 8px 8px;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:18px;font-weight:500}',
      '.' + popActionsCls + '{display:flex;gap:6px;padding:0 8px 8px}',
      '.' + popActionCls + '{box-sizing:border-box;flex:1 1 0;height:28px;padding:0 6px;border:1px solid var(--dsw-alias-border-l2);' +
        'border-radius:var(--dsw-radius-sm);background:transparent;color:var(--dsw-alias-label-primary);font-size:12px;cursor:pointer;white-space:nowrap}',
      '@media (hover:hover){.' + popActionCls + ':hover:not(:disabled){background:var(--dsw-alias-state-business-tertiary);' +
        'color:var(--dsw-alias-state-business-primary)}}',
      '.' + popActionCls + ':disabled{opacity:0.5;cursor:default}',
      '.' + popEmptyCls + '{padding:8px;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:18px}',
      '.' + dividerCls + '{height:1px;margin:2px 0 6px;background:var(--dsw-alias-border-l2)}',
      '.' + groupTitleCls + '{padding:6px 8px 4px;color:var(--dsw-alias-label-secondary);font-size:11px;line-height:16px;font-weight:500}',
      '.' + rowCls + '{box-sizing:border-box;display:flex;width:100%;align-items:center;justify-content:space-between;gap:12px;padding:8px;border:none;' +
        'border-radius:8px;background:transparent;color:var(--dsw-alias-label-primary);text-align:left;font-size:13px;cursor:pointer}',
      '@media (hover:hover){.' + rowCls + ':hover:not(:disabled){background:color-mix(in srgb,var(--dsw-alias-label-primary) 7%,transparent)}}',
      '.' + rowCls + ':disabled{opacity:0.55;cursor:default}',
      '.' + rowStaticCls + '{cursor:default}',
      '@media (hover:hover){.' + rowStaticCls + ':hover{background:transparent}}',
      '.' + rowTextCls + '{display:flex;flex-direction:column;min-width:0}',
      '.' + rowIdCls + '{font-weight:500;overflow-wrap:anywhere}',
      '.' + rowMetaCls + '{font-size:11px;line-height:16px;color:var(--dsw-alias-label-secondary)}',
      '.' + badgeCls + '{flex:0 0 auto;padding:1px 6px;border-radius:999px;border:1px solid var(--dsw-alias-border-l2);' +
        'font-size:11px;line-height:16px;color:var(--dsw-alias-label-secondary);white-space:nowrap}',
      '.' + swCls + '{position:relative;flex:0 0 auto;width:30px;height:18px;border-radius:9px;' +
        'background:color-mix(in srgb,var(--dsw-alias-label-primary) 20%,transparent);transition:background 0.12s ease}',
      '.' + swOnCls + '{background:var(--dsw-alias-state-business-primary)}',
      '.' + knobCls + '{position:absolute;top:2px;left:2px;width:14px;height:14px;border-radius:50%;background:#fff;' +
        'transition:transform 0.12s ease}',
      '.' + swOnCls + ' .' + knobCls + '{transform:translateX(12px)}',
    ].join('\n')

    /** Master chip + per-plugin popover. Props come from the slot runtime. */
    function PluginSwitch({ useProjection, actions, t, useDocumentPortal }) {
      const state = useProjection('plugin-switch')
      const [busy, setBusy] = useState(null)
      const [error, setError] = useState(null)
      const [open, setOpen] = useState(false)
      const [pos, setPos] = useState(null)
      const alive = useRef(true)
      const wrapRef = useRef(null)
      const panelRef = useRef(null)
      const caretRef = useRef(null)
      const Portal = useDocumentPortal()

      useEffect(() => {
        alive.current = true
        return () => { alive.current = false }
      }, [])

      useEffect(() => {
        if (!open) return
        const onDown = (event) => {
          const target = event.target
          if (wrapRef.current !== null && wrapRef.current.contains(target)) return
          if (panelRef.current !== null && panelRef.current.contains(target)) return
          setOpen(false)
        }
        const onKey = (event) => {
          if (event.key !== 'Escape') return
          setOpen(false)
          if (caretRef.current !== null) caretRef.current.focus()
        }
        const onResize = () => setOpen(false)
        document.addEventListener('pointerdown', onDown, true)
        document.addEventListener('keydown', onKey, true)
        window.addEventListener('resize', onResize)
        return () => {
          document.removeEventListener('pointerdown', onDown, true)
          document.removeEventListener('keydown', onKey, true)
          window.removeEventListener('resize', onResize)
        }
      }, [open])

      if (state === undefined) return null

      const disabled = Array.isArray(state.disabled) ? state.disabled : []
      const allPlugins = Array.isArray(state.plugins) ? state.plugins : []
      const plugins = allPlugins.filter(p => p.controllable !== false)
      const unsupported = allPlugins.filter(p => p.controllable === false)
      const total = plugins.length
      const enabledCount = plugins.reduce((n, p) => n + (p.enabled ? 1 : 0), 0)
      const mode = total === 0
        ? (disabled.includes('*') ? 'off' : 'on')
        : (enabledCount === total ? 'on' : (enabledCount === 0 ? 'off' : 'mixed'))
      const tr = (key, fallback) => (typeof t === 'function' ? t(key) : fallback)
      const label = mode === 'mixed'
        ? `${tr('partial', 'Plugins')} ${enabledCount}/${total}`
        : tr(mode === 'on' ? 'on' : 'off', mode === 'on' ? 'Plugins ON' : 'Plugins OFF')
      const title = tr(mode === 'on' ? 'titleOn' : (mode === 'off' ? 'titleOff' : 'titlePartial'),
        mode === 'on' ? 'All plugins ON' : (mode === 'off' ? 'All plugins OFF' : 'Some plugins disabled'))

      const report = (reason) => {
        if (!alive.current) return
        setBusy(null)
        setError(reason ? (reason instanceof Error ? reason.message : String(reason)) : null)
      }
      const run = (key, fn) => {
        if (busy !== null) return
        setBusy(key)
        setError(null)
        try {
          Promise.resolve(fn()).then((failure) => {
            if (!alive.current) return
            setBusy(null)
            setError(failure || null)
          }, report)
        } catch (reason) {
          report(reason)
        }
      }
      const onMaster = () => run('master', actions.master)
      const onPlugin = (id) => run(id, () => actions.plugin(id))

      const toggleMenu = () => {
        if (open) { setOpen(false); return }
        const el = wrapRef.current
        if (el === null) return
        const rect = el.getBoundingClientRect()
        const width = Math.min(316, window.innerWidth - 16)
        const left = Math.max(8, Math.min(rect.left, window.innerWidth - width - 8))
        const bottom = Math.max(8, window.innerHeight - rect.top + 8)
        setPos({ left, width, bottom })
        setError(null)
        setOpen(true)
        window.requestAnimationFrame(() => {
          const first = panelRef.current === null ? null : panelRef.current.querySelector('button')
          if (first !== null) first.focus()
        })
      }

      const panel = open && Portal
        ? h(Portal, null, h('div', {
            ref: panelRef,
            className: popCls,
            style: pos ?? undefined,
            role: 'dialog',
            'aria-label': tr('menuTitle', 'Per-plugin switches (this session)'),
            'data-plugin-switch-menu': 'true',
          },
          h('div', { className: popTitleCls }, tr('menuTitle', 'Per-plugin switches (this session)')),
          h('div', { className: popActionsCls },
            h('button', {
              type: 'button',
              className: popActionCls,
              disabled: busy !== null || mode === 'on',
              onClick: onMaster,
              title: tr('titleOn', 'Enable all plugins'),
            }, tr('allOn', 'Enable all')),
            h('button', {
              type: 'button',
              className: popActionCls,
              disabled: busy !== null || mode === 'off',
              onClick: onMaster,
              title: tr('titleOff', 'Disable all plugins'),
            }, tr('allOff', 'Disable all')),
          ),
          h('div', { className: dividerCls }),
          plugins.length === 0
            ? h('div', { className: popEmptyCls }, tr('noPlugins', 'No individually controllable plugins'))
            : plugins.map(p => h('button', {
                key: p.id,
                type: 'button',
                className: rowCls,
                role: 'menuitemcheckbox',
                'aria-checked': p.enabled,
                disabled: busy !== null,
                onClick: () => onPlugin(p.id),
                title: p.id,
                'data-plugin-id': p.id,
              },
                h('span', { className: rowTextCls },
                  h('span', { className: rowIdCls }, p.id),
                  h('span', { className: rowMetaCls }, `${p.tools} ${tr('toolsUnit', 'tools')}`),
                ),
                h('span', { className: swCls + (p.enabled ? ' ' + swOnCls : ''), 'aria-hidden': true },
                  h('span', { className: knobCls }),
                ),
              )),
          unsupported.length > 0 ? [
            h('div', { key: 'sps-unsupported-divider', className: dividerCls }),
            h('div', { key: 'sps-unsupported-title', className: groupTitleCls }, tr('unsupportedTitle', 'Installed (not switchable per session)')),
            ...unsupported.map(p => h('div', {
              key: p.id,
              className: rowCls + ' ' + rowStaticCls,
              title: tr('noTools', 'No model tools — cannot be switched per session'),
              'data-plugin-id': p.id,
            },
              h('span', { className: rowTextCls },
                h('span', { className: rowIdCls }, p.id),
                h('span', { className: rowMetaCls }, tr('noTools', 'No model tools — cannot be switched per session')),
              ),
              h('span', { className: badgeCls }, tr('globalOnly', 'Global')),
            )),
          ] : null,
        ))
        : null

      return h('span', { className: wrapCls, ref: wrapRef },
        h('button', {
          type: 'button',
          className: chipCls + ' ' + (mode === 'on' ? chipOnCls : (mode === 'off' ? chipOffCls : chipMixedCls)),
          disabled: busy === 'master',
          onClick: onMaster,
          title,
          'aria-label': tr('ariaMaster', 'Toggle all plugins'),
          'aria-pressed': mode === 'on',
        },
          h('span', { className: dotCls, 'aria-hidden': true }),
          label,
        ),
        h('button', {
          type: 'button',
          ref: caretRef,
          className: caretCls,
          onClick: toggleMenu,
          title: tr('caret', 'Show individual plugin switches'),
          'aria-label': tr('caret', 'Show individual plugin switches'),
          'aria-haspopup': 'dialog',
          'aria-expanded': open,
        }, '▾'),
        error ? h('span', { className: errCls, role: 'alert' }, error) : null,
        panel,
      )
    }

    return {
      inject: ['slots', 'remote', 'remote:commands', 'locale'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'plugin-switch: dictionaries')
        ctx.effect(() => {
          const prev = document.getElementById(styleId)
          if (prev !== null) prev.remove()
          const style = document.createElement('style')
          style.id = styleId
          style.textContent = css
          document.head.appendChild(style)
          return () => { style.remove() }
        }, 'plugin-switch: styles')

        const runLine = async (sessionId, line) => {
          const result = await ctx.remote.commands.execute(sessionId, line, [])
          if (!result.ok) return `${result.error.message} (${result.error.code})`
          if (result.value === undefined) return `unknown command: ${line}`
          return null
        }

        ctx.slots.inject('conversation.input.left', () => ctx.slots.register({
          name: 'conversation.input.left',
          id: 'dsh-session-plugin-switch',
          order: 10,
          locale: NS,
          inject: (sessionId) => ({
            actions: {
              master: () => runLine(sessionId, '/plugin-switch toggle'),
              plugin: (id) => runLine(sessionId, `/plugin-switch ${id} toggle`),
            },
          }),
        }, PluginSwitch))
      },
    }
  },
})
