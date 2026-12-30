import type { JsonSchema, UiCondition, UiElement, UiRule } from '@c2n/json-form'

/** One choice of a question. */
export interface BuilderOption {
  id: string
  /** What the person picks. */
  label: string
  /** What the form stores. It follows the label until the option came from outside the builder. */
  value: unknown
  fixed: boolean
  /** Its label is the one the builder gave it. */
  generated?: boolean
  /** The entry it was read from, with what the builder does not edit (a description, say). */
  source?: JsonSchema
}

export type BuilderOperator = 'is' | 'is-not' | 'includes' | 'includes-not'

/** "Only if question is answer", by id: renaming either changes nothing here. */
export interface BuilderCondition {
  question: string
  operator: BuilderOperator
  answer: string
}

/** One part of the form: a question, a heading, or a part made in code. */
export interface BuilderItem {
  id: string
  /** The property holding the answer; empty for a part that has none. */
  key: string
  /** The key still follows the label: the field was just added and never published. */
  draftKey: boolean
  /** The property's schema. Its title, description, choices and `required` live beside it, below. */
  schema: JsonSchema | undefined
  /** The UI schema element, without its rule. */
  element: UiElement
  label: string
  hint: string
  required: boolean
  /** The label and the help text the property shows without having them itself: from its name, or from what its `$ref` points at. */
  inherited?: { label?: string; hint?: string }
  options: BuilderOption[] | undefined
  /** The options were `oneOf` entries, and stay so. */
  titled: boolean
  condition: BuilderCondition | undefined
  /** A rule the settings cannot show: kept as it is. */
  customRule: UiRule | undefined
  /** A property `customRule` waits for was deleted here. */
  lostRule?: boolean
}

/** The whole form: the parts the builder edits, and what it passes through. */
export interface BuilderForm {
  items: readonly BuilderItem[]
  /** The schema without the edited properties. */
  schema: JsonSchema
  /** The UI schema's root, without its elements. */
  layout: UiElement
  /** Names the parts and options added to this form. */
  uid: Uid
}

export type BrokenRule = 'question' | 'answer' | 'order'

export type ItemProblem =
  | { kind: 'label' }
  | { kind: 'no-options' }
  | { kind: 'empty-option'; option: string }
  | { kind: 'duplicate-option'; option: string }
  | { kind: 'limits' }
  | { kind: 'rule'; cause: BrokenRule }

const LAYOUTS = new Set(['VerticalLayout', 'HorizontalLayout', 'GridLayout', 'Group'])

type Uid = (prefix: string) => string

/** Ids count from 1 for every form read, so a server and the browser that takes over its page name the parts alike. */
function counter(): Uid {
  let last = 0
  return (prefix) => `${prefix}${++last}`
}

/** Compares JSON by value: a database may hand the keys back in another order. */
export function equalJson(a: unknown, b: unknown): boolean {
  if (a === b) return true
  if (typeof a !== 'object' || typeof b !== 'object' || !a || !b || Array.isArray(a) !== Array.isArray(b)) return false
  const [left, right] = [a, b] as Record<string, unknown>[]
  return Object.keys({ ...left, ...right }).every((key) => equalJson(left[key], right[key]))
}

const escapeKey = (key: string) => key.replace(/~/g, '~0').replace(/\//g, '~1')
const unescapeKey = (key: string) => key.replace(/~1/g, '/').replace(/~0/g, '~')
export const scopeOf = (key: string) => `#/properties/${escapeKey(key)}`

/** The property a scope names at the root of the data, or `undefined` for a deeper one, `#` and `*`. */
export function keyOf(scope: unknown): string | undefined {
  if (typeof scope !== 'string') return undefined
  const pointer = /^#\/properties\/([^/]+)$/.exec(scope)
  if (pointer) return unescapeKey(pointer[1])
  return /^[^#*./][^./]*$/.test(scope) ? scope : undefined
}

function humanize(key: string): string {
  const words = key
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .trim()
    .toLowerCase()
  return words.charAt(0).toUpperCase() + words.slice(1)
}

/** `How will you attend?` → `howWillYouAttend`. Empty when the label has no Latin letter or digit. */
export function keyFromLabel(label: string): string {
  const words = label
    .normalize('NFD')
    .replace(/[\u0300-\u036f'’]/g, '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
  let key = ''
  for (const word of words) {
    if (key && key.length + word.length > 40) break
    key += key ? word.charAt(0).toUpperCase() + word.slice(1) : word
  }
  return key
}

function uniqueKey(wanted: string, taken: ReadonlySet<string>): string {
  const base = wanted || 'field'
  if (!taken.has(base)) return base
  for (let i = 2; ; i++) if (!taken.has(`${base}${i}`)) return `${base}${i}`
}

function takenKeys(form: BuilderForm, except?: string): Set<string> {
  const keys = new Set(Object.keys(form.schema.properties ?? {}))
  for (const item of form.items) if (item.key && item.id !== except) keys.add(item.key)
  return keys
}

// Reading -----------------------------------------------------------------------------------------------------------

function readOptions(schema: JsonSchema | undefined, uid: Uid): Pick<BuilderItem, 'options' | 'titled'> {
  const source = schema?.type === 'array' ? schema.items : schema
  const choice = (value: unknown, label: string, source?: JsonSchema): BuilderOption => ({ id: uid('option-'), value, label, fixed: true, source })
  if (source?.enum) return { titled: false, options: source.enum.map((value) => choice(value, String(value))) }
  if (source?.oneOf?.length && source.oneOf.every((entry) => entry.const !== undefined))
    return { titled: true, options: source.oneOf.map((entry) => choice(entry.const, entry.title ?? String(entry.const), entry)) }
  return { titled: false, options: undefined }
}

/** The schema without what an item holds beside it. */
function bare(schema: JsonSchema | undefined, options: boolean): JsonSchema | undefined {
  if (!schema) return undefined
  const rest: JsonSchema = { ...schema }
  delete rest.title
  delete rest.description
  if (!options) return rest
  const target: JsonSchema = rest.type === 'array' ? (rest.items = { ...rest.items }) : rest
  delete target.enum
  delete target.oneOf
  return rest
}

function readItem(element: UiElement, schema: JsonSchema, uid: Uid): BuilderItem {
  const { rule, ...own } = element
  const key = element.type === 'Control' ? keyOf((element as { scope?: string }).scope) : undefined
  const property = key === undefined ? undefined : schema.properties?.[key]
  const base = { id: uid('item-'), draftKey: false, condition: undefined, customRule: rule, element: own as UiElement }
  if (key === undefined || !property) {
    const text = (element as { text?: unknown }).text
    const label = element.type === 'Label' && typeof text === 'string' ? text : typeof element.label === 'string' ? element.label : ''
    return { ...base, key: '', schema: undefined, label, hint: '', required: false, options: undefined, titled: false }
  }
  const choices = readOptions(property, uid)
  const rest = bare(property, !!choices.options)!
  // The element's own label is the one shown; the title it hides stays in the schema.
  if (typeof element.label === 'string' && property.title !== undefined) rest.title = property.title
  const shown = resolved(property, schema)
  const label = shown.title ?? humanize(key)
  return {
    ...base,
    ...choices,
    key,
    schema: rest,
    label: typeof element.label === 'string' ? element.label : label,
    hint: shown.description ?? '',
    inherited: { label: property.title === undefined ? label : undefined, hint: resolved({ $ref: property.$ref }, schema).description },
    required: !!schema.required?.includes(key),
  }
}

export interface BuilderAnswer {
  id: string
  label: string
  value: unknown
}

/** The answers of a question a condition can wait for, or `undefined` when it has none to list. */
export function answersOf(item: BuilderItem, yes = 'Yes', no = 'No'): BuilderAnswer[] | undefined {
  if (!item.key) return undefined
  if (item.options) return item.options
  if (item.schema?.type !== 'boolean') return undefined
  return [
    { id: 'true', label: yes, value: true },
    { id: 'false', label: no, value: false },
  ]
}

const isList = (item: BuilderItem) => item.schema?.type === 'array'

/** A box to tick. Left alone it has no value, which people read as No. */
const isCheckbox = (item: BuilderItem) => item.schema?.type === 'boolean' && !item.options

export const operatorsOf = (question: BuilderItem): BuilderOperator[] =>
  isCheckbox(question) ? ['is'] : isList(question) ? ['includes', 'includes-not'] : ['is', 'is-not']

/** The condition a rule states when it is one the builder writes, otherwise nothing. */
function readCondition(rule: UiRule | undefined, items: readonly BuilderItem[]): BuilderCondition | undefined {
  const condition = rule?.effect === 'SHOW' ? rule.condition : undefined
  if (!condition || !('scope' in condition) || !condition.schema || Object.keys(condition).length > 2) return undefined
  const key = keyOf(condition.scope)
  if (key === undefined) return undefined
  const { type, ...test } = condition.schema
  const [keyword, ...others] = Object.keys(test)
  if (others.length) return undefined
  const constOf = (schema: unknown) => {
    const entry = schema as JsonSchema | undefined
    return entry && Object.keys(entry).length === 1 && 'const' in entry ? { value: entry.const } : undefined
  }
  const within = (schema: unknown) => {
    const entry = schema as JsonSchema | undefined
    return entry && Object.keys(entry).length === 1 && entry.contains ? constOf(entry.contains) : undefined
  }
  const found: [BuilderOperator, { value: unknown } | undefined] =
    keyword === 'const'
      ? ['is', { value: test.const }]
      : keyword === 'contains'
        ? ['includes', constOf(test.contains)]
        : keyword === 'not'
          ? within(test.not)
            ? ['includes-not', within(test.not)]
            : ['is-not', constOf(test.not)]
          : ['is', undefined]
  const [operator, answer] = found
  if (!answer) return undefined
  const question = items.find((item) => item.key === key)
  // The question is not on the page (a hidden property, or a part made in code): the rule may well work.
  if (!question || !answersOf(question)) return undefined
  if (isCheckbox(question)) {
    // "No" is every state but ticked. `const: false` alone would wait for a box ticked and cleared again.
    const no = operator === 'is-not' && type === undefined
    return answer.value === true && (operator === 'is' || no) ? { question: question.id, operator: 'is', answer: String(!no) } : undefined
  }
  if (!operatorsOf(question).includes(operator)) return undefined
  // Without the type, `not` and `contains` also hold while the question is unanswered. Writing it would change the form.
  if (keyword !== 'const' && !equalJson(type, question.schema?.type)) return undefined
  return { question: question.id, operator, answer: answersOf(question)?.find((entry) => entry.value === answer.value)?.id ?? '' }
}

/** The property at the root of the data that a scope is in: `address` for `address.city`. */
function rootKeyOf(scope: unknown): string | undefined {
  if (typeof scope !== 'string') return undefined
  const first = /^#\/properties\/([^/]+)/.exec(scope)?.[1]
  return first !== undefined ? unescapeKey(first) : /^[^#*./][^./]*/.exec(scope)?.[0]
}

/** The properties a part made in code shows. */
function placedKeys(element: UiElement): string[] {
  const own = rootKeyOf((element as { scope?: unknown }).scope)
  return [...new Set([...(own === undefined ? [] : [own]), ...(element.elements ?? []).flatMap(placedKeys)])]
}

/** Whether a part shows every property no other part places (`*`), or the whole form (`#`). */
function showsRest(element: UiElement): boolean {
  const { scope } = element as { scope?: unknown }
  return scope === '*' || scope === '#' || !!element.elements?.some(showsRest)
}

/** The properties a rule waits for. */
function awaitedKeys(condition: UiCondition | undefined): string[] {
  if (!condition) return []
  if ('conditions' in condition) return (condition.conditions ?? []).flatMap(awaitedKeys)
  const key = rootKeyOf(condition.scope)
  return key === undefined ? [] : [key]
}

/** One step of a `$ref`. A stray `%` stands for itself. */
function pointerKey(part: string): string {
  try {
    return unescapeKey(decodeURIComponent(part))
  } catch {
    return unescapeKey(part)
  }
}

/** What a property's local `$ref`s give it, under what it says itself. */
function resolved(property: JsonSchema, root: JsonSchema): JsonSchema {
  let result = property
  const seen = new Set<string>()
  while (result.$ref?.startsWith('#/') && !seen.has(result.$ref)) {
    seen.add(result.$ref)
    const target = result.$ref
      .slice(2)
      .split('/')
      .reduce<unknown>((at, part) => (at as Record<string, unknown> | undefined)?.[pointerKey(part)], root) as JsonSchema | undefined
    if (!target) break
    const own: JsonSchema = { ...result }
    delete own.$ref
    result = { ...target, ...own }
  }
  return result
}

/** Reads a form. Every part the builder has no settings for is kept and written back unchanged. */
export function readForm(schema: JsonSchema | undefined, uiSchema: UiElement | undefined): BuilderForm {
  const root = schema ?? {}
  const layout: UiElement = uiSchema && LAYOUTS.has(uiSchema.type) ? uiSchema : { type: 'VerticalLayout' }
  const elements: UiElement[] = !uiSchema
    ? Object.keys(root.properties ?? {}).map((key) => ({ type: 'Control', scope: scopeOf(key) }))
    : layout === uiSchema
      ? (uiSchema.elements ?? [])
      : [uiSchema]
  const uid = counter()
  const items = elements.map((element) => readItem(element, root, uid))
  // A property two elements place (one per answer, say) is edited in code: two rows writing one property would fight.
  const seen = new Map<string, number>()
  for (const item of items) for (const key of item.key ? [item.key] : placedKeys(item.element)) seen.set(key, (seen.get(key) ?? 0) + 1)
  const own = items.map((item) => (seen.get(item.key)! > 1 ? { ...item, key: '', schema: undefined, options: undefined, hint: '', required: false } : item))

  const properties = { ...root.properties }
  for (const item of own) if (item.key) delete properties[item.key]
  const rest: UiElement = { ...layout }
  delete rest.elements
  const required = root.required?.filter((key) => !own.some((item) => item.key === key))
  return {
    schema: { ...root, properties, required },
    layout: rest,
    uid,
    items: own.map((item) => {
      const condition = readCondition(item.customRule, own)
      return condition ? { ...item, condition, customRule: undefined } : item
    }),
  }
}

// Rules and problems ------------------------------------------------------------------------------------------------

/** Why a condition no longer works, or `undefined` while it does. */
export function brokenRule(form: BuilderForm, item: BuilderItem): BrokenRule | undefined {
  if (!item.condition) return item.customRule && item.lostRule ? 'question' : undefined
  const at = form.items.findIndex((other) => other.id === item.condition?.question)
  if (at < 0) return 'question'
  if (!answersOf(form.items[at])?.some((answer) => answer.id === item.condition?.answer)) return 'answer'
  return at > form.items.indexOf(item) ? 'order' : undefined
}

/** The questions above `item` a condition can wait for, nearest first. */
export function candidates(form: BuilderForm, item: BuilderItem): BuilderItem[] {
  return form.items
    .slice(0, form.items.indexOf(item))
    .filter((other) => answersOf(other)?.length)
    .reverse()
}

/** The lower and the upper limit keywords of a field's schema. */
export function limitsOf(item: BuilderItem): 'date' | 'number' | 'length' | undefined {
  if (!item.schema || item.options) return undefined
  const { type, format } = item.schema
  if (type === 'number' || type === 'integer') return 'number'
  if (type !== 'string') return undefined
  return format === 'date' ? 'date' : format ? undefined : 'length'
}

export function problemsOf(form: BuilderForm, item: BuilderItem): ItemProblem[] {
  const problems: ItemProblem[] = []
  const { schema } = item
  if ((item.key || item.element.type === 'Label') && !item.label.trim()) problems.push({ kind: 'label' })
  if (item.options) {
    if (!item.options.length) problems.push({ kind: 'no-options' })
    const seen = new Set<string>()
    for (const option of item.options) {
      const label = option.label.trim()
      if (!label) problems.push({ kind: 'empty-option', option: option.id })
      else if (seen.has(label)) problems.push({ kind: 'duplicate-option', option: option.id })
      seen.add(label)
    }
  }
  const limits = limitsOf(item)
  const above = (from: number | string | undefined, to: number | string | undefined) => from !== undefined && to !== undefined && from > to
  const reaches = (from: number | undefined, to: number | undefined) => from !== undefined && to !== undefined && from >= to
  // The settings show no shortest length and no exclusive limit, but a form made elsewhere may have them.
  const impossible =
    limits === 'date'
      ? above(schema?.formatMinimum, schema?.formatMaximum)
      : limits === 'length'
        ? above(schema?.minLength, schema?.maxLength)
        : limits === 'number' &&
          (above(schema?.minimum, schema?.maximum) ||
            reaches(schema?.exclusiveMinimum, schema?.maximum) ||
            reaches(schema?.minimum, schema?.exclusiveMaximum) ||
            reaches(schema?.exclusiveMinimum, schema?.exclusiveMaximum))
  if (impossible) problems.push({ kind: 'limits' })
  const cause = brokenRule(form, item)
  if (cause) problems.push({ kind: 'rule', cause })
  return problems
}

// Writing -----------------------------------------------------------------------------------------------------------

/** What each option stores. Two options never store the same value, or the form could not tell them apart. */
function storedValues(options: readonly BuilderOption[]): Map<string, unknown> {
  const values = new Map<string, unknown>()
  const used = new Set<unknown>()
  // The options that came from outside keep their value; the others give way.
  for (const option of [...options].sort((a, b) => Number(b.fixed) - Number(a.fixed))) {
    let { value } = option
    for (let i = 2; used.has(value); i++) value = typeof option.value === 'number' ? option.value + i - 1 : `${String(option.value)} ${i}`
    used.add(value)
    values.set(option.id, value)
  }
  return values
}

function writeRule(form: BuilderForm, item: BuilderItem): UiRule | undefined {
  // A rule whose question or answer is gone would hide the field for good, so it is left out and the field shows.
  const cause = brokenRule(form, item)
  if (cause === 'question' || cause === 'answer') return undefined
  if (!item.condition) return item.customRule
  const question = form.items.find((other) => other.id === item.condition?.question)!
  const { operator, answer } = item.condition
  const value = question.options ? storedValues(question.options).get(answer) : answer === 'true'
  const type = question.schema?.type as JsonSchema['type']
  const test: JsonSchema =
    operator === 'is'
      ? isCheckbox(question) && !value
        ? { not: { const: true } }
        : { const: value }
      : operator === 'includes'
        ? { type: 'array', contains: { const: value } }
        : // The type keeps the field hidden until the question is answered.
          { ...(type ? { type } : {}), not: operator === 'is-not' ? { const: value } : { contains: { const: value } } }
  return { effect: 'SHOW', condition: { scope: scopeOf(question.key), schema: test } satisfies UiCondition }
}

function writeSchema(item: BuilderItem): JsonSchema {
  const schema: JsonSchema = { ...item.schema }
  // A label the element carries is written there. Otherwise it is the property's title.
  if (typeof item.element.label !== 'string' && item.label !== item.inherited?.label) schema.title = item.label
  if (item.hint !== (item.inherited?.hint ?? '')) schema.description = item.hint
  if (item.options) {
    const stored = storedValues(item.options)
    const plain = !item.titled && item.options.every((option) => String(stored.get(option.id)) === option.label)
    const choices: JsonSchema = plain
      ? { enum: item.options.map((option) => stored.get(option.id)) }
      : {
          oneOf: item.options.map((option) => {
            const value = stored.get(option.id)
            const named = option.source && option.source.title === undefined && option.label === String(value)
            return { ...option.source, const: value, ...(named ? {} : { title: option.label }) }
          }),
        }
    if (schema.type === 'array') schema.items = { ...schema.items, ...choices }
    else Object.assign(schema, choices)
  }
  return schema
}

export function writeForm(form: BuilderForm): { schema: JsonSchema; uiSchema: UiElement } {
  const properties: Record<string, JsonSchema> = {}
  // A property may be called `__proto__`; assigning it would not add it.
  const define = (key: string, value: JsonSchema) => Object.defineProperty(properties, key, { value, enumerable: true, writable: true, configurable: true })
  for (const item of form.items) if (item.key) define(item.key, writeSchema(item))
  for (const [key, value] of Object.entries(form.schema.properties ?? {})) define(key, value)
  const required = [...form.items.filter((item) => item.key && item.required).map((item) => item.key), ...(form.schema.required ?? [])]
  const schema: JsonSchema = { ...form.schema, type: 'object', properties }
  if (required.length) schema.required = required
  else delete schema.required
  const elements = form.items.map((item): UiElement => {
    const rule = writeRule(form, item)
    const element = { ...item.element } as UiElement & { text?: string }
    if (element.type === 'Label') element.text = item.label
    else if (item.key && typeof element.label === 'string') element.label = item.label
    return (rule ? { ...element, rule } : element) as UiElement
  })
  return { schema, uiSchema: { ...form.layout, elements } as UiElement }
}

// Editing -----------------------------------------------------------------------------------------------------------

/** Replaces one part with what `change` returns. */
export function updateItem(form: BuilderForm, id: string, change: Partial<BuilderItem>): BuilderForm {
  return { ...form, items: form.items.map((item) => (item.id === id ? { ...item, ...change } : item)) }
}

/** Renames the property of a part, with the scope that points at it. Conditions follow: they name the part, not the key. */
export function rekey(form: BuilderForm, id: string, wanted: string): BuilderForm {
  const item = form.items.find((other) => other.id === id)
  if (!item?.key) return form
  const key = uniqueKey(wanted, takenKeys(form, id))
  return updateItem(form, id, { key, draftKey: false, element: { ...item.element, scope: scopeOf(key) } as UiElement })
}

/** Writes the label of a part's options, and what they store while they are new. */
export function renameOption(item: BuilderItem, id: string, label: string): Partial<BuilderItem> {
  const number = label.trim() ? Number(label) : NaN
  const fits = numbersOf(item) === 'integer' ? Number.isInteger(number) : Number.isFinite(number)
  const store = (value: unknown) => (!numbersOf(item) ? label : fits ? number : value)
  return {
    options: item.options?.map((option) =>
      option.id === id ? { ...option, label, generated: false, value: option.fixed ? option.value : store(option.value) } : option,
    ),
  }
}

/** The kind of number a question's options store, or nothing when they store text. */
function numbersOf({ schema }: Pick<BuilderItem, 'schema'>): 'integer' | 'number' | undefined {
  const types = [(schema?.type === 'array' ? schema.items : schema)?.type].flat()
  return types.includes('string') ? undefined : types.includes('number') ? 'number' : types.includes('integer') ? 'integer' : undefined
}

/** An option to add to `item`: `label`, or the next number where the answers are numbers. */
export function newOption(form: BuilderForm, label: string, item: Pick<BuilderItem, 'schema' | 'options'>): BuilderOption {
  const next = Math.floor(Math.max(0, ...(item.options ?? []).map(({ value }) => (typeof value === 'number' ? value : 0)))) + 1
  const value = numbersOf(item) ? next : label
  return { id: form.uid('option-'), label: String(value), value, fixed: false, generated: true }
}

/** Ends the draft of every part but `selected`: its property keeps its name, and its written options what they store. */
export function settleForm(form: BuilderForm, selected: string): BuilderForm {
  // A label nobody wrote yet is not an answer to keep.
  const draft = (option: BuilderOption) => !option.fixed && !option.generated && !!option.label.trim()
  if (!form.items.some((item) => item.id !== selected && (item.draftKey || item.options?.some(draft)))) return form
  const items = form.items.map((item) => {
    if (item.id === selected) return item
    const stored = item.options && storedValues(item.options)
    return {
      ...item,
      draftKey: false,
      options: item.options?.map((option) => (draft(option) ? { ...option, value: stored!.get(option.id), fixed: true } : option)),
    }
  })
  return { ...form, items }
}

/** Builds a new part from a field type's schema and element. */
export function createItem(form: BuilderForm, label: string, schema: JsonSchema | undefined, element: Partial<UiElement> | undefined): BuilderItem {
  const choices = readOptions(schema, form.uid)
  const key = schema ? uniqueKey(keyFromLabel(label), takenKeys(form)) : ''
  const type = element?.type ?? (schema ? 'Control' : 'Label')
  return {
    id: form.uid('item-'),
    key,
    draftKey: !!schema,
    schema: bare(schema, !!choices.options),
    element: { ...element, type, ...(schema ? { scope: scopeOf(key) } : {}) } as UiElement,
    label,
    hint: schema?.description ?? '',
    required: false,
    // Yes and no store true and false whatever they are called, and an option with a code of its own keeps the code.
    options: choices.options?.map((option) => ({ ...option, fixed: option.value !== option.label })),
    titled: choices.titled,
    condition: undefined,
    customRule: undefined,
  }
}

export function duplicateItem(form: BuilderForm, id: string): { form: BuilderForm; copy: BuilderItem } | undefined {
  const at = form.items.findIndex((item) => item.id === id)
  const item = form.items[at]
  if (!item) return undefined
  const key = item.key && uniqueKey(keyFromLabel(item.label) || item.key, takenKeys(form))
  const copy: BuilderItem = {
    ...item,
    id: form.uid('item-'),
    key,
    draftKey: !!key,
    inherited: { hint: item.inherited?.hint },
    element: (key ? { ...item.element, scope: scopeOf(key) } : item.element) as UiElement,
    options: item.options?.map((option) => ({ ...option, id: form.uid('option-') })),
  }
  return { form: insertItem(form, copy, at + 1), copy }
}

export function insertItem(form: BuilderForm, item: BuilderItem, index: number): BuilderForm {
  return { ...form, items: [...form.items.slice(0, index), item, ...form.items.slice(index)] }
}

/** A schema that no longer asks for `keys`, by itself or because of another answer. */
function forget(schema: JsonSchema, keys: readonly string[]): JsonSchema {
  const without = (list: string[] | undefined) => list?.filter((key) => !keys.includes(key))
  const next: JsonSchema = { ...schema }
  if (schema.required) next.required = without(schema.required)
  if (schema.dependentRequired) {
    const entries = Object.entries(schema.dependentRequired).filter(([key]) => !keys.includes(key))
    next.dependentRequired = Object.fromEntries(entries.map(([key, list]) => [key, without(list)!]))
  }
  if (schema.allOf) next.allOf = schema.allOf.map((entry) => forget(entry, keys))
  if (schema.then) next.then = forget(schema.then, keys)
  if (schema.else) next.else = forget(schema.else, keys)
  return next
}

/** Removes a part. The properties only it showed go with it: nobody could answer them, and one may be required. */
export function removeItem(form: BuilderForm, id: string): BuilderForm {
  const gone = form.items.find((item) => item.id === id)
  const items = form.items.filter((item) => item.id !== id)
  if (!gone) return form
  const shown = new Set(items.flatMap((item) => (item.key ? [item.key] : placedKeys(item.element))))
  const placed = gone.key ? [gone.key] : showsRest(gone.element) ? Object.keys(form.schema.properties ?? {}) : placedKeys(gone.element)
  const lost = !gone.key && items.some((item) => showsRest(item.element)) ? [] : placed.filter((key) => !shown.has(key))
  if (!lost.length) return { ...form, items }
  const properties = { ...form.schema.properties }
  for (const key of lost) delete properties[key]
  return {
    ...form,
    items: items.map((item) => (awaitedKeys(item.customRule?.condition).some((key) => lost.includes(key)) ? { ...item, lostRule: true } : item)),
    schema: { ...forget(form.schema, lost), properties },
  }
}

/** Moves an entry so that it stands before what is now at `index` (the length for the end). */
export function moveEntry<T extends { id: string }>(list: readonly T[], id: string, index: number): T[] {
  const from = list.findIndex((entry) => entry.id === id)
  if (from < 0) return [...list]
  const rest = list.filter((entry) => entry.id !== id)
  rest.splice(Math.max(0, index > from ? index - 1 : index), 0, list[from])
  return rest
}
