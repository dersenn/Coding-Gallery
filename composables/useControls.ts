import type {
  ControlDefinition,
  ControlGroupDefinition,
  ControlPrimitiveValue,
  ControlValue,
  ControlValues,
  ProjectControlDefinition
} from '~/types/project'

export const syncControlState = <T extends Record<string, ControlValue>>(
  state: T,
  incoming: ControlValues
) => {
  (Object.keys(state) as Array<keyof T>).forEach((key) => {
    const value = incoming[key as string]
    if (value !== undefined) {
      state[key] = value as T[typeof key]
    }
  })
}

const isControlGroup = (
  control: ProjectControlDefinition
): control is ControlGroupDefinition => control.type === 'group'

export const snapToStep = (value: number, step: number, min: number, max: number): number => {
  const snapped = Math.round(value / step) * step
  const clamped = Math.min(max, Math.max(min, snapped))
  const decimals = step.toString().split('.')[1]?.length ?? 0
  return parseFloat(clamped.toFixed(decimals))
}

export const flattenControls = (
  controls?: ProjectControlDefinition[]
): ControlDefinition[] => {
  if (!controls) return []

  const flattened: ControlDefinition[] = []
  controls.forEach((control) => {
    if (isControlGroup(control)) {
      flattened.push(...control.controls)
      return
    }
    flattened.push(control)
  })

  return flattened
}

const _silentUpdateActive = ref(false)

/** Control locks of one scope (shared or a sketch), see `controlLocks` in useControls. */
interface ControlLockScope {
  signature: string
  keys: string[]
  items: Record<string, number[]>
}

export const useControls = () => {
  const route = useRoute()
  const router = useRouter()
  const controlValues = useState<ControlValues>('controlValues', () => ({}))
  const scopedControlValues = useState<{
    shared: ControlValues
    sketches: Record<string, ControlValues>
  }>('scopedControlValues', () => ({
    shared: {},
    sketches: {}
  }))
  const scopedControlSchema = useState<{
    sharedControls: ProjectControlDefinition[]
    layerControlsById: Record<string, ProjectControlDefinition[]>
  }>('scopedControlSchema', () => ({
    sharedControls: [],
    layerControlsById: {}
  }))
  // Locks: which controls the randomise buttons skip. UI state only, never in
  // the URL. Kept here next to the values so initialising / resetting builds
  // both from the config (`locked: true`). Scoped like the values: '' for
  // shared controls, otherwise the sketch id (sketches can share keys).
  // `signature` is the scope's control keys, to notice a changed control set.
  const controlLocks = useState<Record<string, ControlLockScope>>('controlLocks', () => ({}))

  const normalizeQueryValues = (value: string | string[] | null | undefined): string[] => {
    if (value === undefined || value === null) return []
    if (Array.isArray(value)) return value.filter((entry): entry is string => typeof entry === 'string')
    if (value === '') return []
    if (value.includes(',')) {
      return value
        .split(',')
        .map((entry) => entry.trim())
        .filter((entry) => entry.length > 0)
    }
    return [value]
  }

  const coerceScalarWithDefault = (sample: ControlPrimitiveValue, value: string): ControlPrimitiveValue => {
    if (typeof sample === 'number') {
      const parsed = Number.parseFloat(value)
      return Number.isFinite(parsed) ? parsed : sample
    }
    if (typeof sample === 'boolean') {
      return value === 'true'
    }
    return value
  }

  const parseControlValueFromQuery = (control: ControlDefinition, value: string | string[] | null | undefined): ControlValue => {
    if (control.type === 'checkbox-group' || control.type === 'color-list') {
      const values = normalizeQueryValues(value)
      if (!control.default.length) return values

      const sample = control.default[0]
      if (typeof sample === 'number') {
        return values
          .map((entry) => Number.parseFloat(entry))
          .filter((entry) => Number.isFinite(entry))
      }
      return values
    }

    // Text is taken verbatim: the generic path splits on commas (array controls).
    if (control.type === 'text') {
      const raw = Array.isArray(value) ? value[0] : value
      return typeof raw === 'string' && raw !== '' ? raw : control.default
    }

    const normalized = normalizeQueryValues(value)
    if (!normalized.length) return control.default
    return coerceScalarWithDefault(control.default as ControlPrimitiveValue, normalized[0]!)
  }

  const serializeControlValueForQuery = (value: ControlValue): string | string[] => {
    if (Array.isArray(value)) return value.map((entry) => String(entry))
    return String(value)
  }

  const constrainControlValue = (control: ControlDefinition, value: ControlValue): ControlValue => {
    if (control.type !== 'slider' || typeof value !== 'number') return value
    return snapToStep(value, control.step, control.min, control.max)
  }

  const buildControlValuesFromQuery = (controls: ControlDefinition[]): ControlValues => {
    const nextValues: ControlValues = {}
    controls.forEach((control) => {
      nextValues[control.key] = constrainControlValue(control, control.default)
    })

    controls.forEach((control) => {
      const urlValue = route.query[control.key]
      if (urlValue !== undefined && urlValue !== null) {
        nextValues[control.key] = constrainControlValue(control, parseControlValueFromQuery(control, urlValue as string | string[] | null))
      }
    })

    return nextValues
  }

  const toLayerQueryKey = (sketchId: string, key: string) => {
    return `sketch.${sketchId}.${key}`
  }

  const resolveScopedActiveLayer = (fallbackLayerId?: string): string | undefined => {
    const sharedLayer = scopedControlValues.value.shared.activeSketch
    const direct = controlValues.value.activeSketch
    const layerIds = Object.keys(scopedControlSchema.value.layerControlsById ?? {})
    const hasLayerScope = layerIds.length > 0
    const isValidLayerId = (value: unknown): value is string => {
      if (typeof value !== 'string' || value.length === 0) return false
      if (!hasLayerScope) return true
      return layerIds.includes(value)
    }
    const resolved = isValidLayerId(sharedLayer)
      ? sharedLayer
      : (isValidLayerId(direct)
        ? direct
        : (isValidLayerId(fallbackLayerId) ? fallbackLayerId : layerIds[0]))
    return resolved
  }

  const buildScopedControlValuesFromQuery = (
    sharedControls: ControlDefinition[],
    layerControlsById: Record<string, ControlDefinition[]>
  ) => {
    const nextSharedValues: ControlValues = {}
    const nextLayerValues: Record<string, ControlValues> = {}

    sharedControls.forEach((control) => {
      nextSharedValues[control.key] = constrainControlValue(control, control.default)
    })
    Object.entries(layerControlsById).forEach(([sketchId, controls]) => {
      const layerDefaults: ControlValues = {}
      controls.forEach((control) => {
        layerDefaults[control.key] = constrainControlValue(control, control.default)
      })
      nextLayerValues[sketchId] = layerDefaults
    })

    sharedControls.forEach((control) => {
      const urlValue = route.query[control.key]
      if (urlValue === undefined || urlValue === null) return
      nextSharedValues[control.key] = constrainControlValue(control, parseControlValueFromQuery(control, urlValue as string | string[] | null))
    })

    Object.entries(layerControlsById).forEach(([sketchId, controls]) => {
      controls.forEach((control) => {
        const scopedKey = toLayerQueryKey(sketchId, control.key)
        const scopedValue = route.query[scopedKey]
        const legacyValue = route.query[control.key]
        const sourceValue = scopedValue ?? legacyValue
        if (sourceValue === undefined || sourceValue === null) return
        if (!nextLayerValues[sketchId]) {
          nextLayerValues[sketchId] = {}
        }
        nextLayerValues[sketchId]![control.key] = constrainControlValue(
          control,
          parseControlValueFromQuery(control, sourceValue as string | string[] | null)
        )
      })
    })

    return {
      shared: nextSharedValues,
      sketches: nextLayerValues
    }
  }

  const mergeEffectiveControlValues = (activeSketchId?: string): ControlValues => {
    const mergedShared = { ...scopedControlValues.value.shared }
    const mergedLayer = activeSketchId
      ? (scopedControlValues.value.sketches[activeSketchId] ?? {})
      : {}
    return {
      ...mergedShared,
      ...mergedLayer,
      ...(activeSketchId ? { activeSketch: activeSketchId } : {})
    }
  }

  const applyEffectiveControlValues = (fallbackLayerId?: string) => {
    const activeSketchId = resolveScopedActiveLayer(fallbackLayerId)
    controlValues.value = mergeEffectiveControlValues(activeSketchId)
  }

  const flattenScopedSchema = () => {
    const sharedLeaf = flattenControls(scopedControlSchema.value.sharedControls)
    const layerLeafById: Record<string, ControlDefinition[]> = {}
    Object.entries(scopedControlSchema.value.layerControlsById).forEach(([sketchId, controls]) => {
      layerLeafById[sketchId] = flattenControls(controls)
    })
    return {
      sharedLeaf,
      layerLeafById
    }
  }

  // Active sketch first: sketches may share a key with different ranges (e.g. penMm).
  const resolveControlByKey = (key: string): ControlDefinition | undefined => {
    const { sharedLeaf, layerLeafById } = flattenScopedSchema()
    const activeSketchId = resolveScopedActiveLayer()
    return (
      sharedLeaf.find((c) => c.key === key) ??
      (activeSketchId ? layerLeafById[activeSketchId]?.find((c) => c.key === key) : undefined) ??
      Object.values(layerLeafById).flat().find((c) => c.key === key)
    )
  }

  const applyControlConstraints = (key: string, value: ControlValue): ControlValue => {
    if (typeof value !== 'number') return value
    const control = resolveControlByKey(key)
    if (!control || control.type !== 'slider') return value
    return snapToStep(value, control.step, control.min, control.max)
  }

  const isSharedControlKey = (key: string) => {
    const { sharedLeaf } = flattenScopedSchema()
    return sharedLeaf.some((control) => control.key === key)
  }

  const resolveControlLayerScope = (key: string, activeSketchId?: string): string | null => {
    const { layerLeafById } = flattenScopedSchema()
    if (activeSketchId) {
      const activeSketchControls = layerLeafById[activeSketchId] ?? []
      if (activeSketchControls.some((control) => control.key === key)) {
        return activeSketchId
      }
    }
    const anyLayerEntry = Object.entries(layerLeafById).find(([, controls]) => {
      return controls.some((control) => control.key === key)
    })
    return anyLayerEntry?.[0] ?? null
  }

  // ── locks ──

  const lockScopes = (): Record<string, ControlDefinition[]> => {
    const { sharedLeaf, layerLeafById } = flattenScopedSchema()
    return { '': sharedLeaf, ...layerLeafById }
  }

  const defaultLockScope = (controls: ControlDefinition[]): ControlLockScope => ({
    signature: controls.map((control) => control.key).join('|'),
    keys: controls
      .filter((control) => 'locked' in control && !!control.locked)
      .map((control) => control.key),
    items: {}
  })

  /** Locks from the config for new or changed scopes, and for every scope in `reset`. */
  const seedControlLocks = (reset: string[] = []) => {
    const next = { ...controlLocks.value }
    Object.entries(lockScopes()).forEach(([scope, controls]) => {
      const fresh = defaultLockScope(controls)
      if (reset.includes(scope) || next[scope]?.signature !== fresh.signature) {
        next[scope] = fresh
      }
    })
    controlLocks.value = next
  }

  const lockScopeOf = (key: string): string => {
    if (isSharedControlKey(key)) return ''
    return resolveControlLayerScope(key, resolveScopedActiveLayer()) ?? ''
  }

  const updateLockScope = (key: string, update: (entry: ControlLockScope) => ControlLockScope) => {
    const scope = lockScopeOf(key)
    const entry = controlLocks.value[scope]
    if (!entry) return
    controlLocks.value = { ...controlLocks.value, [scope]: update(entry) }
  }

  const isControlLocked = (key: string): boolean =>
    controlLocks.value[lockScopeOf(key)]?.keys.includes(key) ?? false

  const toggleControlLock = (key: string) => {
    updateLockScope(key, (entry) => ({
      ...entry,
      keys: entry.keys.includes(key)
        ? entry.keys.filter((k) => k !== key)
        : [...entry.keys, key]
    }))
  }

  const lockedCheckboxItems = (key: string): number[] =>
    controlLocks.value[lockScopeOf(key)]?.items[key] ?? []

  const toggleCheckboxItemLock = (key: string, index: number) => {
    updateLockScope(key, (entry) => {
      const current = entry.items[key] ?? []
      const nextItems = current.includes(index)
        ? current.filter((i) => i !== index)
        : [...current, index]
      const items = { ...entry.items }
      if (nextItems.length) items[key] = nextItems
      else delete items[key]
      return { ...entry, items }
    })
  }

  // ── init / reset ──

  const initializeControls = (controls?: ProjectControlDefinition[]) => {
    const nextControls = controls ?? []
    scopedControlSchema.value = {
      sharedControls: nextControls,
      layerControlsById: {}
    }
    seedControlLocks()
    const leafControls = flattenControls(nextControls)
    if (!leafControls.length) {
      scopedControlValues.value = { shared: {}, sketches: {} }
      controlValues.value = {}
      return
    }
    scopedControlValues.value = {
      shared: buildControlValuesFromQuery(leafControls),
      sketches: {}
    }
    applyEffectiveControlValues()
  }

  const initializeScopedControls = (
    scopedControls: {
      sharedControls: ProjectControlDefinition[]
      layerControlsById: Record<string, ProjectControlDefinition[]>
    },
    options?: { activeSketchId?: string }
  ) => {
    scopedControlSchema.value = {
      sharedControls: scopedControls.sharedControls ?? [],
      layerControlsById: scopedControls.layerControlsById ?? {}
    }
    seedControlLocks()

    const { sharedLeaf, layerLeafById } = flattenScopedSchema()
    if (!sharedLeaf.length && Object.keys(layerLeafById).length === 0) {
      scopedControlValues.value = { shared: {}, sketches: {} }
      controlValues.value = {}
      return
    }

    scopedControlValues.value = buildScopedControlValuesFromQuery(sharedLeaf, layerLeafById)
    const resolvedActiveLayer = resolveScopedActiveLayer(options?.activeSketchId)
    if (resolvedActiveLayer) {
      scopedControlValues.value.shared.activeSketch = resolvedActiveLayer
    }
    applyEffectiveControlValues(options?.activeSketchId)
  }

  type ControlHistoryMode = 'push' | 'replace'

  const syncQueryWithControl = (key: string, value: ControlValue, history: ControlHistoryMode) => {
    const activeSketchId = resolveScopedActiveLayer()
    const queryKey = isSharedControlKey(key)
      ? key
      : (activeSketchId ? toLayerQueryKey(activeSketchId, key) : key)
    const newQuery = { ...route.query, [queryKey]: serializeControlValueForQuery(value) }
    if (history === 'replace') {
      return router.replace({ query: newQuery })
    }
    return router.push({ query: newQuery })
  }

  const updateControl = (
    key: string,
    value: ControlValue,
    options?: { history?: ControlHistoryMode }
  ) => {
    const activeSketchId = resolveScopedActiveLayer()
    const nextActiveLayerId = key === 'activeSketch' && typeof value === 'string'
      ? value
      : activeSketchId
    const constrained = applyControlConstraints(key, value)
    if (key === 'activeSketch' || isSharedControlKey(key)) {
      scopedControlValues.value.shared[key] = constrained
    } else {
      const scopedLayerId = resolveControlLayerScope(key, activeSketchId)
      if (scopedLayerId) {
        if (!scopedControlValues.value.sketches[scopedLayerId]) {
          scopedControlValues.value.sketches[scopedLayerId] = {}
        }
        scopedControlValues.value.sketches[scopedLayerId]![key] = constrained
      } else {
        scopedControlValues.value.shared[key] = constrained
      }
    }
    applyEffectiveControlValues(nextActiveLayerId)

    // Persist to URL; default to push so browser back/forward can step controls.
    void syncQueryWithControl(key, constrained, options?.history ?? 'push')
  }

  const batchUpdateControls = (updates: Array<{ key: string; value: ControlValue }>) => {
    const activeSketchId = resolveScopedActiveLayer()
    for (const { key, value } of updates) {
      const constrained = applyControlConstraints(key, value)
      if (key === 'activeSketch' || isSharedControlKey(key)) {
        scopedControlValues.value.shared[key] = constrained
      } else {
        const scopedLayerId = resolveControlLayerScope(key, activeSketchId)
        if (scopedLayerId) {
          if (!scopedControlValues.value.sketches[scopedLayerId]) {
            scopedControlValues.value.sketches[scopedLayerId] = {}
          }
          scopedControlValues.value.sketches[scopedLayerId]![key] = constrained
        } else {
          scopedControlValues.value.shared[key] = constrained
        }
      }
    }
    applyEffectiveControlValues(activeSketchId)

    const newQuery = { ...route.query }
    for (const { key, value } of updates) {
      const queryKey = isSharedControlKey(key)
        ? key
        : (activeSketchId ? toLayerQueryKey(activeSketchId, key) : key)
      newQuery[queryKey] = serializeControlValueForQuery(applyControlConstraints(key, value))
    }
    void router.replace({ query: newQuery })
  }

  const silentUpdateControls = (updates: Array<{ key: string; value: ControlValue }>) => {
    const activeSketchId = resolveScopedActiveLayer()
    _silentUpdateActive.value = true
    for (const { key, value } of updates) {
      const constrained = applyControlConstraints(key, value)
      if (key === 'activeSketch' || isSharedControlKey(key)) {
        scopedControlValues.value.shared[key] = constrained
      } else {
        const scopedLayerId = resolveControlLayerScope(key, activeSketchId)
        if (scopedLayerId) {
          if (!scopedControlValues.value.sketches[scopedLayerId]) {
            scopedControlValues.value.sketches[scopedLayerId] = {}
          }
          scopedControlValues.value.sketches[scopedLayerId]![key] = constrained
        } else {
          scopedControlValues.value.shared[key] = constrained
        }
      }
    }
    applyEffectiveControlValues(activeSketchId)
    nextTick(() => { _silentUpdateActive.value = false })
  }

  const commitControl = (key: string) => {
    const value = controlValues.value[key]
    if (value === undefined) return
    void syncQueryWithControl(key, value, 'push')
  }

  const removeControlKeysFromQuery = async (keys: string[]) => {
    if (!keys.length) return
    const newQuery = { ...route.query }
    keys.forEach((key) => {
      delete newQuery[key]
    })
    await router.push({ query: newQuery })
  }

  const resetSketchControls = async (
    options?: { preserveKeys?: string[]; activeSketchId?: string }
  ) => {
    const hasLayerScopedControls = Object.keys(scopedControlSchema.value.layerControlsById).length > 0
    if (!hasLayerScopedControls) {
      const sharedControls = flattenControls(scopedControlSchema.value.sharedControls)
      if (!sharedControls.length) return
      const preserve = new Set(options?.preserveKeys ?? [])
      const keysToRemove = sharedControls
        .filter((control) => !preserve.has(control.key))
        .map((control) => control.key)
      await removeControlKeysFromQuery(keysToRemove)
      seedControlLocks([''])
      initializeScopedControls(scopedControlSchema.value)
      return
    }

    const activeSketchId = options?.activeSketchId ?? resolveScopedActiveLayer()
    if (!activeSketchId) return
    const layerControls = flattenControls(
      scopedControlSchema.value.layerControlsById[activeSketchId] ?? []
    )
    if (!layerControls.length) return

    const preserve = new Set(options?.preserveKeys ?? [])
    const keysToRemove: string[] = []
    layerControls.forEach((control) => {
      if (preserve.has(control.key)) return
      keysToRemove.push(toLayerQueryKey(activeSketchId, control.key))
      if (!isSharedControlKey(control.key)) {
        keysToRemove.push(control.key)
      }
    })

    await removeControlKeysFromQuery(keysToRemove)
    seedControlLocks([activeSketchId])
    initializeScopedControls(scopedControlSchema.value, { activeSketchId })
  }

  const resetAllControls = async (options?: { preserveKeys?: string[] }) => {
    const preserve = new Set(options?.preserveKeys ?? [])
    const { sharedLeaf, layerLeafById } = flattenScopedSchema()
    const keysToRemove: string[] = []

    sharedLeaf.forEach((control) => {
      if (preserve.has(control.key)) return
      keysToRemove.push(control.key)
    })
    Object.entries(layerLeafById).forEach(([sketchId, controls]) => {
      controls.forEach((control) => {
        if (preserve.has(control.key)) return
        keysToRemove.push(toLayerQueryKey(sketchId, control.key))
        if (!isSharedControlKey(control.key)) {
          keysToRemove.push(control.key)
        }
      })
    })

    await removeControlKeysFromQuery(keysToRemove)
    seedControlLocks(Object.keys(lockScopes()))
    initializeScopedControls(scopedControlSchema.value, {
      activeSketchId: resolveScopedActiveLayer()
    })
  }

  const resetControls = async (
    controls?: ProjectControlDefinition[],
    options?: { preserveKeys?: string[] }
  ) => {
    const leafControls = flattenControls(controls)
    if (!leafControls.length) return

    const preserveKeys = new Set(options?.preserveKeys ?? [])
    const hasLayerScopedControls = Object.keys(scopedControlSchema.value.layerControlsById).length > 0
    if (hasLayerScopedControls) {
      await resetSketchControls({
        preserveKeys: [...preserveKeys]
      })
      return
    }

    const keysToRemove: string[] = []
    leafControls.forEach((control) => {
      if (preserveKeys.has(control.key)) return
      keysToRemove.push(control.key)
    })
    await removeControlKeysFromQuery(keysToRemove)
    initializeControls(controls)
    seedControlLocks([''])
    preserveKeys.forEach((key) => {
      const preservedValue = route.query[key]
      if (preservedValue === undefined || preservedValue === null) return
      const targetControl = leafControls.find((control) => control.key === key)
      if (!targetControl) return
      controlValues.value[key] = parseControlValueFromQuery(
        targetControl,
        preservedValue as string | string[] | null
      )
    })
  }

  return {
    controlValues,
    silentUpdateActive: _silentUpdateActive,
    isControlLocked,
    toggleControlLock,
    lockedCheckboxItems,
    toggleCheckboxItemLock,
    initializeScopedControls,
    initializeControls,
    updateControl,
    batchUpdateControls,
    silentUpdateControls,
    commitControl,
    resetControls,
    resetSketchControls,
    resetAllControls
  }
}
