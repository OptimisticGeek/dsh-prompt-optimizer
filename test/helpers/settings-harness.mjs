/**
 * Small dependency-free React hook harness for the browser bundle's settings
 * page. It expands function components to host elements, keeps the root's hook
 * state between renders, and runs changed effects until settled.
 */
import { readFile } from 'node:fs/promises'
import vm from 'node:vm'

let cachedDefinition
const windowListeners = new Map()

/** Deliver a DOM-style window event to listeners registered by the real bundled client. */
export function dispatchWindowEvent(type, event = {}) {
  for (const { listener } of [...(windowListeners.get(type) ?? [])]) listener(event)
  return event
}

export async function loadClientDefinition() {
  if (cachedDefinition !== undefined) return cachedDefinition
  const source = await readFile(new URL('../../client.js', import.meta.url), 'utf8')
  let definition
  const clientWindow = {
    __ModuleLoader__: { load(value) { definition = value } },
    innerWidth: 1806,
    innerHeight: 1020,
    setTimeout(callback, delay, ...args) {
      return globalThis.setTimeout(() => {
        try { callback(...args) } catch (error) { console.error('client timer callback failed:', error); throw error }
      }, delay)
    },
    clearTimeout: globalThis.clearTimeout,
    addEventListener(type, listener, options) {
      const capture = options === true || options?.capture === true
      const list = windowListeners.get(type) ?? []
      if (!list.some(entry => entry.listener === listener && entry.capture === capture)) list.push({ listener, capture })
      windowListeners.set(type, list)
    },
    removeEventListener(type, listener, options) {
      const capture = options === true || options?.capture === true
      const list = windowListeners.get(type) ?? []
      windowListeners.set(type, list.filter(entry => entry.listener !== listener || entry.capture !== capture))
    },
  }
  vm.runInNewContext(source, { window: clientWindow }, { filename: 'client.js' })
  cachedDefinition = definition
  return definition
}

export const tick = () => new Promise(resolve => setTimeout(resolve, 0))

export async function flush() {
  await tick()
  await tick()
}

export function textOf(node) {
  if (node === null || node === undefined || typeof node === 'boolean') return ''
  if (typeof node === 'string' || typeof node === 'number') return String(node)
  if (Array.isArray(node)) return node.map(textOf).join('')
  if (typeof node === 'object' && Array.isArray(node.children)) return node.children.map(textOf).join('')
  return ''
}

export function findAll(node, predicate, out = []) {
  if (node === null || node === undefined || typeof node !== 'object') return out
  if (Array.isArray(node)) {
    for (const child of node) findAll(child, predicate, out)
    return out
  }
  if (predicate(node)) out.push(node)
  if (Array.isArray(node.children)) for (const child of node.children) findAll(child, predicate, out)
  return out
}

export const byAction = (tree, action) => findAll(tree, node => node.props?.['data-dsh-po-action'] === action)
export const oneByAction = (tree, action) => byAction(tree, action)[0]
export const byField = (tree, field) => findAll(tree, node => node.props?.['data-dsh-po-field'] === field)[0]
export const bySection = (tree, section) => findAll(tree, node => node.props?.['data-dsh-po-section'] === section)[0]

/**
 * Mount the real built bundle against a mutable config snapshot.
 * `behavior.mutateImpl` and `behavior.setImpl` can replace individual writes.
 */
export function mountSettings(definition, initialSnapshot, options = {}) {
  const snapshot = {
    status: initialSnapshot.status ?? 'ready',
    writable: initialSnapshot.writable ?? true,
    revision: initialSnapshot.revision ?? 1,
    value: structuredClone(initialSnapshot.value ?? {}),
  }
  const behavior = options.behavior ?? {}
  const mutateCalls = []
  const setCalls = []
  const groupCalls = []
  const disposers = []
  const states = []
  const refs = []
  const effectRecords = []
  const callbackRecords = []
  let stateCursor = 0
  let refCursor = 0
  let effectCursor = 0
  let callbackCursor = 0
  let pendingEffects = []

  const form = {
    subscribe: () => () => {},
    getSnapshot: () => snapshot,
    async mutate(ops, expectedRevision) {
      mutateCalls.push({ ops: structuredClone(ops), revision: expectedRevision })
      if (typeof behavior.mutateImpl === 'function') return behavior.mutateImpl(ops, expectedRevision, snapshot)
      for (const op of ops) snapshot.value[op.path[0]] = structuredClone(op.value)
      snapshot.revision = (snapshot.revision ?? 0) + 1
      return true
    },
    async set(field, value) {
      setCalls.push([field, value])
      if (typeof behavior.setImpl === 'function') return behavior.setImpl(field, value, snapshot)
      snapshot.value[field] = value
      snapshot.revision = (snapshot.revision ?? 0) + 1
      return true
    },
  }
  const controller = {
    async setGroup(id) {
      groupCalls.push(id)
      snapshot.value.selectedGroupId = id
      snapshot.revision = (snapshot.revision ?? 0) + 1
      return true
    },
    subscribe: () => () => {},
    getSessionState: () => options.sessionState ?? { status: 'idle' },
    async loadReasoningEfforts() {
      if (typeof options.loadReasoningEfforts === 'function') return await options.loadReasoningEfforts()
      return options.reasoningEfforts ?? {
        model: { provider: 'test-provider', id: 'test-model', name: 'Test Model' },
        efforts: [{ id: 'off', name: 'Off' }, { id: 'low', name: 'Low' }, { id: 'high', name: 'High' }],
        defaultEffort: 'high',
      }
    },
    ...(options.controller ?? {}),
  }

  const React = {
    Fragment: Symbol.for('react.fragment'),
    createElement: (type, props, ...children) => ({ type, props: props ?? {}, children }),
    useSyncExternalStore: (_subscribe, getSnapshot) => getSnapshot(),
    useState(initial) {
      const index = stateCursor++
      if (!(index in states)) states[index] = typeof initial === 'function' ? initial() : initial
      return [states[index], (next) => { states[index] = typeof next === 'function' ? next(states[index]) : next }]
    },
    useRef(initial) {
      const index = refCursor++
      if (!(index in refs)) refs[index] = { current: initial }
      return refs[index]
    },
    useMemo(factory) { return factory() },
    useCallback(fn, deps) {
      const index = callbackCursor++
      const previous = callbackRecords[index]
      if (previous !== undefined && (deps === undefined || (deps.length === previous.deps.length && deps.every((value, i) => Object.is(value, previous.deps[i]))))) {
        return previous.fn
      }
      callbackRecords[index] = { fn, deps: deps ?? [] }
      return fn
    },
    useEffect(effect, deps) {
      const index = effectCursor++
      const previous = effectRecords[index]
      if (previous === undefined || deps === undefined || deps.some((value, i) => !Object.is(value, previous.deps[i]))) {
        if (typeof previous?.cleanup === 'function') {
          try { previous.cleanup() } catch { /* old effect cleanup is best-effort */ }
        }
        const record = { deps, cleanup: undefined }
        effectRecords[index] = record
        pendingEffects.push(() => { record.cleanup = effect() })
      }
    },
  }

  const exported = definition.factory(() => React)
  const registrations = []
  exported.apply({
    configForms: { get: () => form },
    effect(fn) { const dispose = fn(); if (typeof dispose === 'function') disposers.push(dispose) },
    slots: {
      inject(_name, register) { register() },
      register(options, component) { registrations.push({ options, component }); return () => {} },
    },
  })
  const element = registrations[options.entryIndex ?? 2].component(options.entryProps ?? {})
  const Root = element.type
  const rootProps = { ...element.props, controller, form }

  function expand(node) {
    if (node === null || node === undefined || typeof node !== 'object') return node
    if (Array.isArray(node)) return node.map(expand)
    if (typeof node.type === 'function') {
      const childProps = { ...node.props }
      if (Array.isArray(node.children) && node.children.length > 0) {
        childProps.children = node.children.length === 1 ? node.children[0] : node.children
      }
      return expand(node.type(childProps))
    }
    if (node.type === React.Fragment) return node.children.flatMap(expand)
    return { ...node, children: Array.isArray(node.children) ? node.children.flatMap(child => {
      const expanded = expand(child)
      return Array.isArray(expanded) ? expanded : [expanded]
    }) : [] }
  }

  function render() {
    for (let pass = 0; pass < 12; pass += 1) {
      stateCursor = 0
      refCursor = 0
      effectCursor = 0
      callbackCursor = 0
      pendingEffects = []
      const tree = expand(Root(rootProps))
      const effects = pendingEffects
      pendingEffects = []
      if (effects.length === 0) return tree
      for (const effect of effects) effect()
    }
    throw new Error('settings harness effects did not settle')
  }

  return {
    snapshot, behavior, form, controller, mutateCalls, setCalls, groupCalls,
    render,
    dispose() {
      for (const record of effectRecords) {
        if (typeof record?.cleanup === 'function') {
          try { record.cleanup() } catch { /* best-effort cleanup */ }
          record.cleanup = undefined
        }
      }
      for (const dispose of disposers.reverse()) { try { dispose() } catch { /* best-effort cleanup */ } }
    },
  }
}

/** Mount the real composer toolbar entry against the same mutable config snapshot. */
export function mountToolbar(definition, initialSnapshot, options = {}) {
  const input = { draft: '', phase: 'plain', occurrences: [], ...(options.input ?? {}) }
  return mountSettings(definition, initialSnapshot, {
    ...options,
    entryIndex: 0,
    entryProps: {
      sessionId: options.sessionId ?? 's1',
      useInput: selector => selector(input),
      inputActions: { setDraft() {} },
      ...(options.entryProps ?? {}),
    },
  })
}
