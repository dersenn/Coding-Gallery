<template>
  <div class="control-panel h-full flex flex-col p-4 font-medium text-sm">
    <div v-if="showResetAll || hasRandomizableControls" class="mb-4 flex gap-2">
      <button
        v-if="showResetAll"
        type="button"
        class="control-btn flex-1 px-3 py-2 rounded-md transition-colors"
        @click="emit('action', 'reset-all-controls')"
      >
        Reset All
      </button>
      <button
        v-if="hasRandomizableControls"
        type="button"
        class="control-btn flex-1 px-3 py-2 rounded-md transition-colors"
        @click="runRandomise()"
      >
        Randomise Settings
      </button>
    </div>

    <div class="flex-1 min-h-0 overflow-y-auto space-y-4">
      <template v-for="section in normalizedSections" :key="section.id">
      <div
        v-if="isSectionVisible(section)"
        class="rounded-md"
        :class="section.label || section.collapsible ? 'control-section-surface backdrop-blur-lg p-3' : ''"
      >
        <div
          v-if="section.collapsible"
          class="w-full flex items-center justify-between cursor-pointer select-none"
          @click="toggleSection(section.id)"
        >
          <span class="text-xs uppercase tracking-wide">{{ section.label }}</span>
          <span class="flex items-center gap-1">
            <UButton
              v-if="section.randomize"
              icon="i-heroicons-arrow-path"
              size="xs"
              color="neutral"
              variant="ghost"
              title="Randomise"
              class="control-text-muted hover:opacity-100 transition-opacity opacity-40"
              @click.stop="runGroupRandomise(section)"
            />
            <span class="control-text-muted text-sm">{{ isSectionOpen(section) ? '−' : '+' }}</span>
          </span>
        </div>
        <div
          v-else-if="section.label"
          class="flex items-center justify-between"
        >
          <span class="control-text-muted text-xs uppercase tracking-wide">{{ section.label }}</span>
          <UButton
            v-if="section.randomize"
            icon="i-heroicons-arrow-path"
            size="xs"
            color="neutral"
            variant="ghost"
            title="Randomise"
            class="control-text-muted hover:opacity-100 transition-opacity opacity-40"
            @click="runGroupRandomise(section)"
          />
        </div>

        <div
          v-show="isSectionOpen(section)"
          class="space-y-4"
          :class="section.label || section.collapsible ? 'mt-3' : ''"
        >
          <template v-for="control in section.controls" :key="control.key">
            <div v-if="isControlVisible(control)">
            <label
              v-if="control.type !== 'toggle' && !control.hideLabel"
              class="flex items-center justify-between font-medium mb-2"
            >
              <span>{{ control.label }}</span>
              <span class="flex items-center gap-2">
                <span v-if="control.type === 'slider'" class="font-medium">
                  {{ controlValues[control.key] }}
                </span>
                <UButton
                  v-if="(control.type === 'slider' || control.type === 'select') && control.randomize"
                  :icon="isLocked(control.key) ? 'i-heroicons-lock-closed' : 'i-heroicons-lock-open'"
                  :title="isLocked(control.key) ? 'Unlock' : 'Lock'"
                  size="xs"
                  color="neutral"
                  variant="ghost"
                  :class="isLocked(control.key) ? 'opacity-100' : 'opacity-40'"
                  class="control-text-muted hover:opacity-100 transition-opacity"
                  @click.prevent="toggleLock(control.key)"
                />
              </span>
            </label>

            <!-- Slider -->
            <div v-if="control.type === 'slider'" class="space-y-2">
              <input
                type="range"
                :min="control.min"
                :max="control.max"
                :step="control.step"
                :value="controlValues[control.key]"
                @input="updateControl(control.key, parseFloat(($event.target as HTMLInputElement).value), { history: 'replace' })"
                @change="commitControl(control.key)"
                class="w-full accent-foreground font-medium"
              />
            </div>

            <!-- Toggle -->
            <div v-else-if="control.type === 'toggle'" class="flex items-center justify-between">
              <label class="flex items-center gap-2 cursor-pointer font-medium">
                <input
                  type="checkbox"
                  :checked="controlValues[control.key] as boolean"
                  @change="updateControl(control.key, ($event.target as HTMLInputElement).checked)"
                  class="w-5 h-5 rounded cursor-pointer accent-foreground"
                />
                <span v-if="!control.hideLabel" class="font-medium">{{ control.label }}</span>
              </label>
              <UButton
                v-if="control.randomize"
                :icon="isLocked(control.key) ? 'i-heroicons-lock-closed' : 'i-heroicons-lock-open'"
                :title="isLocked(control.key) ? 'Unlock' : 'Lock'"
                size="xs"
                color="neutral"
                variant="ghost"
                :class="isLocked(control.key) ? 'opacity-100' : 'opacity-40'"
                class="control-text-muted hover:opacity-100 transition-opacity"
                @click="toggleLock(control.key)"
              />
            </div>

            <!-- Select -->
            <select
              v-else-if="control.type === 'select'"
              :value="controlValues[control.key]"
              @change="updateSelectControlValue(control, ($event.target as HTMLSelectElement).value)"
              class="control-input-surface w-full px-3 py-2 rounded-md focus:outline-none focus:ring-2 focus:ring-foreground font-medium"
            >
              <option
                v-for="option in control.options"
                :key="option.value"
                :value="option.value"
                class="control-option-bg"
              >
                {{ option.label }}
              </option>
            </select>

            <!-- Checkbox Group -->
            <div
              v-else-if="control.type === 'checkbox-group'"
              class="space-y-2"
            >
              <div
                v-for="option in getVisibleCheckboxOptions(control)"
                :key="option.value"
                class="flex items-center gap-2"
              >
                <label class="flex items-center gap-2 cursor-pointer flex-1">
                  <input
                    type="checkbox"
                    :checked="isCheckboxOptionSelected(control, option.value)"
                    @change="toggleCheckboxOption(control, option.value, ($event.target as HTMLInputElement).checked)"
                    class="w-4 h-4 rounded cursor-pointer accent-foreground"
                  />
                  <span
                    v-if="getCheckboxOptionSwatch(control, option)"
                    class="control-swatch-border inline-block w-3 h-3 rounded border"
                    :style="{ backgroundColor: getCheckboxOptionSwatch(control, option) }"
                  />
                  <span>{{ getCheckboxOptionLabel(control, option) }}</span>
                </label>
                <UButton
                  v-if="section.randomize"
                  :icon="isCheckboxItemLocked(control.key, getCheckboxOptionIndex(control, option)) ? 'i-heroicons-lock-closed' : 'i-heroicons-lock-open'"
                  size="xs"
                  color="neutral"
                  variant="ghost"
                  :class="isCheckboxItemLocked(control.key, getCheckboxOptionIndex(control, option)) ? 'opacity-100' : 'opacity-20'"
                  class="control-text-muted hover:opacity-100 transition-opacity shrink-0"
                  @click="toggleCheckboxItemLock(control.key, getCheckboxOptionIndex(control, option))"
                />
              </div>
            </div>

            <!-- Color List -->
            <div
              v-else-if="control.type === 'color-list'"
              class="space-y-2"
            >
              <div
                v-for="(value, index) in getColorListValues(control.key)"
                :key="`${control.key}-${index}`"
                class="flex items-center gap-2"
              >
                <input
                  type="color"
                  :value="value"
                  @input="updateColorListValue(control.key, index, ($event.target as HTMLInputElement).value)"
                  class="control-input-surface flex-1 h-9 rounded cursor-pointer"
                />
                <button
                  type="button"
                  class="control-btn px-2 py-1 rounded-md transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                  :disabled="!canRemoveColor(control)"
                  @click="removeColorListValue(control, index)"
                >
                  -
                </button>
              </div>
              <button
                type="button"
                class="control-btn px-3 py-2 rounded-md transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                :disabled="!canAddColor(control)"
                @click="addColorListValue(control)"
              >
                Add color
              </button>
            </div>

            <!-- Text -->
            <textarea
              v-else-if="control.type === 'text' && control.multiline"
              :value="controlValues[control.key] as string"
              :placeholder="control.placeholder"
              rows="3"
              @input="updateControl(control.key, ($event.target as HTMLTextAreaElement).value, { history: 'replace' })"
              @change="commitControl(control.key)"
              class="control-input-surface w-full px-3 py-2 rounded-md focus:outline-none focus:ring-2 focus:ring-foreground font-medium"
            />
            <input
              v-else-if="control.type === 'text'"
              type="text"
              :value="controlValues[control.key] as string"
              :placeholder="control.placeholder"
              @input="updateControl(control.key, ($event.target as HTMLInputElement).value, { history: 'replace' })"
              @change="commitControl(control.key)"
              class="control-input-surface w-full px-3 py-2 rounded-md focus:outline-none focus:ring-2 focus:ring-foreground font-medium"
            />

            <!-- Color -->
            <input
              v-else-if="control.type === 'color'"
              type="color"
              :value="controlValues[control.key]"
              @input="updateControl(control.key, ($event.target as HTMLInputElement).value, { history: 'replace' })"
              @change="commitControl(control.key)"
              class="control-input-surface w-full h-10 rounded cursor-pointer font-medium"
            />
            </div>
          </template>
        </div>
      </div>
      </template>
    </div>
  </div>
</template>

<script setup lang="ts">
import type {
  CheckboxGroupControlDefinition,
  ColorListControlDefinition,
  ControlDefinition,
  ControlGroupDefinition,
  ControlOptionDefinition,
  ControlValue,
  ProjectActionDefinition,
  ProjectControlDefinition,
  SelectControlDefinition,
  SliderControlDefinition,
  ToggleControlDefinition
} from '~/types/project'
import { flattenControls } from '~/composables/useControls'

const props = defineProps<{
  controls: ProjectControlDefinition[]
  contextActions?: ProjectActionDefinition[]
  panelStateKey?: string
  showResetAll?: boolean
}>()

const {
  controlValues,
  updateControl,
  batchUpdateControls,
  commitControl,
  isControlLocked: isLocked,
  toggleControlLock: toggleLock,
  lockedCheckboxItems,
  toggleCheckboxItemLock
} = useControls()
const showResetAll = computed(() => props.showResetAll ?? false)
const openSections = ref<Record<string, boolean>>({})

const groupRandomizedKeys = computed(() => {
  const keys = new Set<string>()
  for (const section of normalizedSections.value) {
    if (section.randomize) {
      for (const control of section.controls) keys.add(control.key)
    }
  }
  return keys
})

const randomizableControls = computed(() =>
  flattenControls(props.controls).filter(
    (c): c is SliderControlDefinition | SelectControlDefinition | ToggleControlDefinition | CheckboxGroupControlDefinition =>
      (c.type === 'slider' || c.type === 'select' || c.type === 'toggle' || c.type === 'checkbox-group') &&
      !!c.randomize &&
      !groupRandomizedKeys.value.has(c.key)
  )
)

const hasRandomizableControls = computed(() => randomizableControls.value.length > 0)

// Locks live in useControls (next to the values, reset with them, never in the URL).
const isCheckboxItemLocked = (key: string, index: number) => lockedCheckboxItems(key).includes(index)

const pickRandom = <T>(items: T[], count: number): T[] => {
  const arr = [...items]
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[arr[i], arr[j]] = [arr[j]!, arr[i]!]
  }
  return arr.slice(0, Math.max(0, count))
}

const pickRandomIndices = (visibleCount: number, count: number): number[] =>
  pickRandom(Array.from({ length: visibleCount }, (_, i) => i), count).sort((a, b) => a - b)

const resolveCheckboxVisibleCount = (
  control: CheckboxGroupControlDefinition,
  values: import('~/types/project').ControlValues
): number => {
  if (control.visibleCountFromSelectKey) {
    const selectValue = String(values[control.visibleCountFromSelectKey] ?? '')
    const count = control.visibleCountBySelectValue?.[selectValue]
    if (typeof count === 'number') return count
  }
  if (typeof control.visibleCountFromKey === 'string') {
    const list = values[control.visibleCountFromKey]
    if (Array.isArray(list)) return list.length
  }
  return control.options.length
}

const randomiseControlUpdate = (
  control: ControlDefinition,
  values: import('~/types/project').ControlValues
): { key: string; value: import('~/types/project').ControlValue } | null => {
  if (control.type === 'slider' && control.randomize) {
    const range = control.randomRange ?? { min: control.min, max: control.max }
    return { key: control.key, value: range.min + Math.random() * (range.max - range.min) }
  }
  if (control.type === 'select' && control.randomize) {
    const pick = control.options[Math.floor(Math.random() * control.options.length)]
    return pick ? { key: control.key, value: pick.value as string | number } : null
  }
  if (control.type === 'toggle' && control.randomize) {
    return { key: control.key, value: Math.random() < 0.5 }
  }
  if (control.type === 'checkbox-group' && control.randomize) {
    const visibleCount = resolveCheckboxVisibleCount(control, values)
    if (!visibleCount) return null
    const raw = values[control.key]
    const currentCount = Array.isArray(raw) ? raw.length : 3
    const countRange = control.randomCount ?? { min: currentCount, max: currentCount }
    const targetCount = Math.round(countRange.min + Math.random() * (countRange.max - countRange.min))
    const locked = lockedCheckboxItems(control.key)
    const lockedVisible = locked.filter(i => i < visibleCount)
    const unlockedIndices = Array.from({ length: visibleCount }, (_, i) => i).filter(i => !locked.includes(i))
    const remainingSlots = Math.max(0, Math.max(targetCount, lockedVisible.length) - lockedVisible.length)
    const picks = pickRandom(unlockedIndices, Math.min(remainingSlots, unlockedIndices.length))
    return { key: control.key, value: [...lockedVisible, ...picks].sort((a, b) => a - b) }
  }
  return null
}

const runRandomise = () => {
  const updates = randomizableControls.value
    .filter(c => !isLocked(c.key))
    .map(c => randomiseControlUpdate(c, controlValues.value))
    .filter((u): u is NonNullable<typeof u> => u !== null)
  if (updates.length) batchUpdateControls(updates)
}

const runGroupRandomise = (section: ControlSection) => {
  const updates = section.controls
    .filter(c => 'randomize' in c && c.randomize && !isLocked(c.key))
    .map(c => randomiseControlUpdate(c as ControlDefinition, controlValues.value))
    .filter((u): u is NonNullable<typeof u> => u !== null)
  if (updates.length) batchUpdateControls(updates)
}
const panelStateStorageKey = computed(() => {
  if (!props.panelStateKey) return null
  return `controlSections:${props.panelStateKey}`
})

interface ControlSection {
  id: string
  label: string | null
  controls: ControlDefinition[]
  collapsible: boolean
  defaultOpen: boolean
  randomize?: boolean
  visibleWhenSelectKey?: string
  visibleWhenSelectValue?: ControlValue
  visibleWhenSelectValues?: ControlValue[]
}

const readPersistedSections = (): Record<string, boolean> => {
  if (!import.meta.client || !panelStateStorageKey.value) return {}

  const raw = localStorage.getItem(panelStateStorageKey.value)
  if (!raw) return {}

  try {
    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {}
    }

    const validEntries = Object.entries(parsed).filter((entry): entry is [string, boolean] => {
      return typeof entry[0] === 'string' && typeof entry[1] === 'boolean'
    })

    return Object.fromEntries(validEntries)
  } catch {
    return {}
  }
}

const persistSections = (sections: Record<string, boolean>) => {
  if (!import.meta.client || !panelStateStorageKey.value) return

  try {
    localStorage.setItem(panelStateStorageKey.value, JSON.stringify(sections))
  } catch {
    // Ignore storage errors (quota/private mode) to keep panel functional.
  }
}

const isControlGroup = (
  control: ProjectControlDefinition
): control is ControlGroupDefinition => control.type === 'group'

const normalizedSections = computed<ControlSection[]>(() => {
  const sections: ControlSection[] = []
  const sectionsById = new Map<string, ControlSection>()
  const hasExplicitGroups = props.controls.some((control) => isControlGroup(control))

  const ensureSection = (id: string, label: string | null, collapsible: boolean, defaultOpen: boolean) => {
    const existing = sectionsById.get(id)
    if (existing) return existing

    const section: ControlSection = { id, label, controls: [], collapsible, defaultOpen }
    sectionsById.set(id, section)
    sections.push(section)
    return section
  }

  props.controls.forEach((control) => {
    if (isControlGroup(control)) {
      sections.push({
        id: `group:${control.id}`,
        label: control.label,
        controls: control.controls,
        collapsible: control.collapsible ?? true,
        defaultOpen: control.defaultOpen ?? true,
        randomize: control.randomize,
        visibleWhenSelectKey: control.visibleWhenSelectKey,
        visibleWhenSelectValue: control.visibleWhenSelectValue,
        visibleWhenSelectValues: control.visibleWhenSelectValues
      })
      return
    }

    if (control.group) {
      ensureSection(`meta:${control.group}`, control.group, true, true).controls.push(control)
      return
    }

    ensureSection('default', hasExplicitGroups ? 'sketches' : null, false, true).controls.push(control)
  })

  return sections.filter((section) => section.controls.length > 0)
})

watch(
  normalizedSections,
  (sections) => {
    if (sections.length === 0) {
      openSections.value = {}
      return
    }

    const persisted = readPersistedSections()
    const next: Record<string, boolean> = {}

    sections.forEach((section) => {
      const persistedValue = persisted[section.id]
      if (persistedValue !== undefined) {
        next[section.id] = persistedValue
        return
      }

      const currentValue = openSections.value[section.id]
      if (currentValue !== undefined) {
        next[section.id] = currentValue
        return
      }

      next[section.id] = section.defaultOpen
    })

    openSections.value = next
    persistSections(next)
  },
  { immediate: true }
)

const isSectionOpen = (section: ControlSection) => !section.collapsible || openSections.value[section.id] !== false

const toggleSection = (sectionId: string) => {
  openSections.value[sectionId] = !(openSections.value[sectionId] !== false)
  persistSections(openSections.value)
}

const emit = defineEmits<{
  action: [key: string]
}>()

const asArrayValue = (value: ControlValue | undefined): Array<string | number> => {
  if (!Array.isArray(value)) return []
  return value
}

const isCheckboxOptionSelected = (
  control: CheckboxGroupControlDefinition,
  optionValue: string | number
): boolean => {
  const selected = asArrayValue(controlValues.value[control.key])
  return selected.some((value) => String(value) === String(optionValue))
}

const toggleCheckboxOption = (
  control: CheckboxGroupControlDefinition,
  optionValue: string | number,
  checked: boolean
) => {
  const selected = asArrayValue(controlValues.value[control.key])
  const sample = control.default[0]
  const normalize = (value: string | number) => (
    typeof sample === 'number' ? Number(value) : String(value)
  )
  const current = selected.map(normalize)
  const target = normalize(optionValue)
  const next = checked
    ? (current.some((value) => value === target) ? current : [...current, target])
    : current.filter((value) => value !== target)

  updateControl(control.key, next as number[] | string[])
}

const resolveVisibleCountFromControlValue = (value: ControlValue | undefined): number | null => {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return Math.max(0, Math.floor(value))
  }
  if (Array.isArray(value)) {
    return value.length
  }
  return null
}

const getVisibleCheckboxOptions = (control: CheckboxGroupControlDefinition) => {
  let visibleCount = control.options.length

  if (control.visibleCountFromSelectKey && control.visibleCountBySelectValue) {
    const selectValue = controlValues.value[control.visibleCountFromSelectKey]
    const mapped = control.visibleCountBySelectValue[String(selectValue)]
    if (mapped !== undefined) {
      visibleCount = Math.max(0, Math.floor(mapped))
    }
  }

  if (control.visibleCountFromKey && visibleCount <= 0) {
    const fallbackCount = resolveVisibleCountFromControlValue(controlValues.value[control.visibleCountFromKey])
    if (fallbackCount !== null) {
      visibleCount = fallbackCount
    }
  }

  return control.options.slice(0, Math.max(0, visibleCount))
}

const getCheckboxSelectValue = (control: CheckboxGroupControlDefinition): string | null => {
  if (!control.visibleCountFromSelectKey) return null
  const value = controlValues.value[control.visibleCountFromSelectKey]
  return typeof value === 'string' || typeof value === 'number' ? String(value) : null
}

const getColorListByKey = (key: string | undefined): string[] => {
  if (!key) return []
  const value = controlValues.value[key]
  if (!Array.isArray(value)) return []
  return value
    .map((entry) => String(entry))
    .filter((entry) => /^#[0-9a-fA-F]{6}$/.test(entry))
}

const getCheckboxOptionIndex = (control: CheckboxGroupControlDefinition, option: ControlOptionDefinition): number => {
  return getVisibleCheckboxOptions(control)
    .findIndex((candidate) => String(candidate.value) === String(option.value))
}

const getCheckboxOptionLabel = (
  control: CheckboxGroupControlDefinition,
  option: ControlOptionDefinition
): string => {
  const selectValue = getCheckboxSelectValue(control)
  const optionIndex = getCheckboxOptionIndex(control, option)
  if (optionIndex < 0) return option.label

  if (selectValue && control.optionLabelsBySelectValue?.[selectValue]?.[optionIndex]) {
    return control.optionLabelsBySelectValue[selectValue]![optionIndex]!
  }

  if (selectValue && control.optionLabelsFromKeyBySelectValue?.[selectValue]) {
    const labels = getColorListByKey(control.optionLabelsFromKeyBySelectValue[selectValue])
    if (labels[optionIndex]) return labels[optionIndex]!
  }

  return option.label
}

const getCheckboxOptionSwatch = (
  control: CheckboxGroupControlDefinition,
  option: ControlOptionDefinition
): string | undefined => {
  const selectValue = getCheckboxSelectValue(control)
  const optionIndex = getCheckboxOptionIndex(control, option)
  if (optionIndex < 0) return option.swatch

  if (selectValue && control.optionSwatchesBySelectValue?.[selectValue]?.[optionIndex]) {
    return control.optionSwatchesBySelectValue[selectValue]![optionIndex]!
  }

  if (selectValue && control.optionSwatchesFromKeyBySelectValue?.[selectValue]) {
    const swatches = getColorListByKey(control.optionSwatchesFromKeyBySelectValue[selectValue])
    if (swatches[optionIndex]) return swatches[optionIndex]!
  }

  return option.swatch
}

const getColorListValues = (key: string): string[] => {
  const value = controlValues.value[key]
  if (!Array.isArray(value)) return []
  return value
    .map((entry) => String(entry))
    .filter((entry) => /^#[0-9a-fA-F]{6}$/.test(entry))
}

const isSelectGatedVisible = (visibility: {
  visibleWhenSelectKey?: string
  visibleWhenSelectValue?: ControlValue
  visibleWhenSelectValues?: ControlValue[]
}): boolean => {
  if (!visibility.visibleWhenSelectKey) return true

  const selectValue = controlValues.value[visibility.visibleWhenSelectKey]
  if (selectValue === undefined) return false

  if (visibility.visibleWhenSelectValues && visibility.visibleWhenSelectValues.length > 0) {
    return visibility.visibleWhenSelectValues
      .some((value) => String(value) === String(selectValue))
  }

  if (visibility.visibleWhenSelectValue !== undefined) {
    return String(visibility.visibleWhenSelectValue) === String(selectValue)
  }

  return true
}

const isControlVisible = (control: ControlDefinition): boolean => isSelectGatedVisible({
  visibleWhenSelectKey: control.visibleWhenSelectKey,
  visibleWhenSelectValue: control.visibleWhenSelectValue,
  visibleWhenSelectValues: control.visibleWhenSelectValues
})

const isSectionVisible = (section: ControlSection): boolean => isSelectGatedVisible({
  visibleWhenSelectKey: section.visibleWhenSelectKey,
  visibleWhenSelectValue: section.visibleWhenSelectValue,
  visibleWhenSelectValues: section.visibleWhenSelectValues
})

const canAddColor = (control: ColorListControlDefinition): boolean => {
  const values = getColorListValues(control.key)
  return control.maxItems === undefined || values.length < control.maxItems
}

const canRemoveColor = (control: ColorListControlDefinition): boolean => {
  const values = getColorListValues(control.key)
  const minItems = control.minItems ?? 1
  return values.length > minItems
}

const updateColorListValue = (key: string, index: number, value: string) => {
  const values = getColorListValues(key)
  if (index < 0 || index >= values.length) return
  values[index] = value
  updateControl(key, values)
}

const addColorListValue = (control: ColorListControlDefinition) => {
  if (!canAddColor(control)) return
  const values = getColorListValues(control.key)
  const fallback = values[values.length - 1] ?? '#ffffff'
  updateControl(control.key, [...values, fallback])
}

const removeColorListValue = (control: ColorListControlDefinition, index: number) => {
  if (!canRemoveColor(control)) return
  const values = getColorListValues(control.key)
  if (index < 0 || index >= values.length) return
  const next = values.filter((_, valueIndex) => valueIndex !== index)
  updateControl(control.key, next)
}

const updateSelectControlValue = (control: SelectControlDefinition, value: string) => {
  const key = control.key
  const current = controlValues.value[key]
  const parsed = Number.parseFloat(value)
  const next = typeof current === 'number' ? (Number.isFinite(parsed) ? parsed : current) : value

  // Options can carry values for other controls (e.g. paper presets → margins)
  const sets = control.options.find((option) => String(option.value) === value)?.sets
  if (sets) {
    batchUpdateControls([{ key, value: next }, ...Object.entries(sets).map(([k, v]) => ({ key: k, value: v }))])
    return
  }

  updateControl(key, next)
}
</script>

<style scoped>
.control-panel {
  color: var(--project-text);
}

.control-btn {
  background-color: var(--project-control-bg);
}

.control-btn:hover {
  background-color: var(--project-control-bg-hover);
}

.control-btn-strong {
  background-color: var(--project-control-bg-strong);
}

.control-btn-strong:hover {
  background-color: var(--project-control-bg-strong-hover);
}

.control-section-surface {
  background-color: var(--project-control-section-bg);
}

.control-text-muted {
  color: var(--project-text-muted);
}

.control-input-surface {
  background-color: var(--project-control-input-bg);
  color: var(--project-text);
}

.control-option-bg {
  background-color: var(--project-control-option-bg);
  color: var(--project-text);
}

.control-swatch-border {
  border-color: var(--project-border);
}
</style>
