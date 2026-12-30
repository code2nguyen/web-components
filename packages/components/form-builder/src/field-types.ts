import type { JsonSchema, UiElement } from '@c2n/json-form'
import type { BuilderItem } from './model'
import type { FormBuilderMessage } from './messages'

/** One kind of field a person can add. */
export interface FormBuilderFieldType {
  /** Names the type, for `addField()`. */
  type: string
  /** Its name in the list, and the label a new field starts with. A built-in type falls back to its translated name. */
  label?: string
  /** Tag name of an icon element shown before the name, e.g. `c2-feather-star`. */
  icon?: string
  /**
   * The property a new field adds, in JSON Schema. An empty `enum` starts with two options to fill in. Leave it out for
   * a part that holds no answer, such as a heading.
   */
  schema?: JsonSchema
  /** The UI schema element a new field adds, such as `{ options: { widget: 'slider' } }`. Its `scope` is filled in. */
  uiSchema?: Partial<UiElement>
}

/** The field types offered by default. Add yours: `builder.fieldTypes = [...formBuilderFieldTypes, { type: 'rating', … }]`. */
export const formBuilderFieldTypes: readonly FormBuilderFieldType[] = Object.freeze([
  { type: 'short-text', schema: { type: 'string' } },
  { type: 'long-text', schema: { type: 'string' }, uiSchema: { options: { widget: 'textarea' } } },
  { type: 'email', schema: { type: 'string', format: 'email' } },
  { type: 'number', schema: { type: 'number' } },
  { type: 'date', schema: { type: 'string', format: 'date' } },
  { type: 'single-choice', schema: { type: 'string', enum: [] } },
  { type: 'multiple-choice', schema: { type: 'array', uniqueItems: true, items: { type: 'string', enum: [] } } },
  { type: 'yes-no', schema: { type: 'boolean', oneOf: [{ const: true }, { const: false }] } },
  { type: 'heading', uiSchema: { type: 'Label', options: { heading: true } } },
] satisfies FormBuilderFieldType[])

export const TYPE_MESSAGES: Record<string, FormBuilderMessage> = {
  'short-text': 'shortText',
  'long-text': 'longText',
  email: 'email',
  number: 'number',
  date: 'date',
  'single-choice': 'singleChoice',
  'multiple-choice': 'multipleChoice',
  'yes-no': 'yesNo',
  heading: 'heading',
}

interface Shape {
  element: string
  type: string
  format: string
  widget: string
  choices: boolean
}

const typeName = (schema: JsonSchema | undefined) => {
  const type = Array.isArray(schema?.type) ? schema.type.find((name) => name !== 'null') : schema?.type
  return type === 'integer' ? 'number' : (type ?? '')
}

const widgetOf = (element: Partial<UiElement> | undefined) => {
  const options = element?.options
  return typeof options?.widget === 'string' ? options.widget : options?.multi ? 'textarea' : ''
}

/** The type of a field: the one whose schema and widget describe it, whoever wrote them. */
export function typeOfItem(item: BuilderItem, types: readonly FormBuilderFieldType[]): FormBuilderFieldType | undefined {
  if (!item.key && item.element.type !== 'Label') return undefined
  const own: Shape = {
    element: item.element.type,
    type: typeName(item.schema),
    format: item.schema?.format ?? '',
    widget: widgetOf(item.element),
    choices: !!item.options,
  }
  const shapes = types.map((type): Shape => {
    const choices = type.schema?.type === 'array' ? type.schema.items : type.schema
    return {
      element: type.uiSchema?.type ?? (type.schema ? 'Control' : 'Label'),
      type: typeName(type.schema),
      format: type.schema?.format ?? '',
      widget: widgetOf(type.uiSchema),
      choices: !!(choices?.enum ?? choices?.oneOf),
    }
  })
  const find = (...keys: (keyof Shape)[]) => types[shapes.findIndex((shape) => keys.every((key) => shape[key] === own[key]))]
  return (
    find('element', 'type', 'format', 'widget', 'choices') ??
    find('element', 'type', 'format', 'choices') ??
    // A plain checkbox is a yes or no question; a web address is a short text.
    (own.type === 'boolean' ? find('element', 'type') : find('element', 'type', 'choices'))
  )
}
