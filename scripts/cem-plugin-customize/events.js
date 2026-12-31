// Reviewed exceptions to reading a control's value. A list can hold several fields
// (e.g. the two thumbs of a range slider). CustomEvent payloads are read from detail instead.
const state = {
  'c2-autocomplete': ['value', 'selectedItems'],
  'c2-card-input': ['complete', 'brand'],
  'c2-checkbox': ['checked'],
  'c2-radio': ['checked'],
  'c2-switch': ['checked'],
  'c2-chip': ['selected'],
  'c2-command': ['query'],
  'c2-date-selector': ['value', 'from', 'to'],
  'c2-date-time-picker': ['value', 'timeZone'],
  'c2-image-compare': ['position'],
  'c2-json-editor': ['text', 'value'],
  'c2-key-value-editor': ['entries'],
  'c2-tier-editor': ['tiers'],
  'c2-money-input': ['value', 'currency'],
  'c2-signature-pad': ['strokes'],
  'c2-range-slider': ['valueStart', 'valueEnd'],
  'c2-spreadsheet': ['data'],
}

const namedState = {
  'c2-chip-group/expanded-change': ['expanded'],
  'c2-secret-field/reveal-change': ['revealed'],
  'c2-totp-code/reveal-change': ['revealed'],
  'c2-totp-code/code-change': ['value'],
}

// Only claim silence for reviewed property assignments. Calling a method (e.g. switch.toggle())
// can still emit the event. An omitted list means no promise about writes.
const selectionControls = new Set([
  'c2-list',
  'c2-tree',
  'c2-sortable-tree',
  'c2-table',
  'c2-virtual-list',
  'c2-file-browser',
  'c2-select',
  'c2-tree-select',
  'c2-tree-table',
  'c2-group-table',
  'c2-flowsheet',
  'c2-allocation-grid',
])

const silentWrites = {
  'c2-select': ['value'],
  'c2-tree-select': ['value'],
  'c2-checkbox': ['checked'],
  'c2-switch': ['checked'],
  'c2-radio': ['checked'],
  'c2-checkbox-group': ['value'],
  'c2-radio-group': ['value'],
  'c2-color-slider': ['value'],
  'c2-color-area': ['hue', 'saturation', 'value'],
  'c2-text-field': ['value'],
  'c2-text-field-clear': ['value'],
  'c2-textarea': ['value'],
  'c2-slider': ['value'],
  'c2-range-slider': ['valueStart', 'valueEnd'],
  'c2-signature-pad': ['strokes'],
  'c2-angle-slider': ['value'],
  'c2-button-group': ['value'],
  'c2-choice-matrix': ['value'],
  'c2-date-strip': ['value'],
  'c2-keypad': ['value'],
  'c2-month-picker': ['value'],
  'c2-time-slot-picker': ['value'],
  'c2-wheel-picker': ['value'],
}

export function eventBehavior(tag, event) {
  const name = event.name
  const domain = name.endsWith('-change')
  if (!domain && name !== 'change' && name !== 'input') return
  const detail = event.type?.text?.startsWith('CustomEvent<')
  const properties = domain ? namedState[`${tag}/${name}`] : (state[tag] ?? ['value'])
  const result = detail ? { readFrom: 'detail' } : { readFrom: 'element', properties }
  if (domain) {
    result.timing = name === 'data-state-change' ? 'commit' : 'component-specific'
    if (name === 'page-change' && (tag === 'c2-import-mapper' || selectionControls.has(tag))) {
      result.silentWrites = ['page']
      result.timing = 'commit'
    }
    if (name === 'selection-change' && selectionControls.has(tag)) {
      result.silentWrites = ['value']
      result.timing = 'commit'
    }
    if (name === 'selection-change' && tag === 'c2-tabs') result.silentWrites = ['selectedTab']
    if (name === 'selection-change' && tag === 'c2-steps') result.silentWrites = ['selected']
  } else {
    result.timing = name === 'input' ? 'edit' : 'commit'
    if (tag === 'c2-inline-edit') result.timing = 'commit'
    if (tag === 'c2-color-area' || tag === 'c2-color-select') result.timing = 'continuous'
    if (silentWrites[tag]) result.silentWrites = silentWrites[tag]
  }
  return result
}
