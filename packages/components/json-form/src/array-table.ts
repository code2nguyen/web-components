import { html, isServer, nothing } from 'lit'
import type { TableColumnConfig } from '@c2n/table/table-types.js'
import type { JsonFormRenderContext } from './registry'
import { deref, getAt, humanize, schemaType, schemaAt, type DataPath } from './schema'
import type { JsonSchema } from './types'

// Lit upgrades the slotted controls in place when these definitions arrive.
let tableElements: Promise<unknown> | undefined
const loadTable = () => (tableElements ??= Promise.all([import('@c2n/table'), import('@c2n/menu')]))

export function fixedLength(schema?: JsonSchema) {
  const size = schema?.prefixItems?.length
  return size && size === schema?.minItems && size === schema.maxItems ? size : 0
}

function columnsOf(ctx: JsonFormRenderContext, row?: JsonSchema) {
  const entries: [string | number, JsonSchema][] = fixedLength(row)
    ? row!.prefixItems!.map((cell, index) => [index, cell])
    : Object.entries(row?.properties ?? {})
  return entries.map(([key, cell]) => {
    const schema = deref(cell, ctx.rootSchema)
    const type = schemaType(schema)
    if (!type || type === 'object' || type === 'array' || type === 'null') return undefined
    return { key, label: schema?.title ?? (typeof key === 'number' ? ctx.t('item', key + 1) : humanize(key)) }
  })
}

// A fixed matrix has one schema per series. Only share a header when the columns agree.
export function tableLayout(ctx: JsonFormRenderContext) {
  if (ctx.options.arrayLayout !== 'table' || ctx.options.detail) return
  const fixed = fixedLength(ctx.schema)
  if (!fixed && ctx.schema?.prefixItems?.length) return
  const schemas = (fixed ? ctx.schema!.prefixItems! : [ctx.schema?.items]).map((row) => deref(row, ctx.rootSchema))
  const columns = columnsOf(ctx, schemas[0])
  if (!columns.length || columns.some((cell) => !cell)) return
  for (const schema of schemas.slice(1)) {
    const other = columnsOf(ctx, schema)
    if (other.length !== columns.length || other.some((cell, i) => !cell || cell.key !== columns[i]?.key || cell.label !== columns[i]?.label)) return
  }
  return { columns: columns.filter((cell) => cell !== undefined), schemas, fixed }
}

type Actions = {
  move: (event: Event, from: number, to: number) => void
  duplicate: (event: Event, index: number) => void
  remove: (event: Event, index: number) => void
  full: boolean
  atMin: boolean
}

// A tuple can accept either a scalar or an annotated value. Edit just its declared
// scalar property so moving or changing the cell preserves the remaining metadata.
function cellPath(ctx: JsonFormRenderContext, path: DataPath) {
  const value = getAt(ctx.value, path.slice(ctx.path.length))
  if (!value || typeof value !== 'object' || Array.isArray(value)) return path
  const schema = schemaAt(ctx.rootSchema, path)
  const keys = Object.keys(schema?.properties ?? {})
  if (!Array.isArray(schema?.type) || !schema.type.includes('object') || keys.length !== 1) return path
  return [...path, keys[0]]
}

function enterCell(event: KeyboardEvent) {
  if (event.key !== 'Enter' || event.isComposing || event.defaultPrevented) return
  const slot = event.currentTarget as HTMLElement
  const input = event.composedPath()[0]
  if (!(input instanceof HTMLInputElement) || !slot.querySelector('c2-text-field,c2-number-input')) return
  event.preventDefault()
  const fields = [...slot.parentElement!.querySelectorAll<HTMLElement & { controlElement?: HTMLElement }>('.table-cell c2-form-field')]
  const current = fields.findIndex((field) => slot.contains(field))
  if (current < 0) return
  const step = event.shiftKey ? -1 : 1
  for (let i = current + step; i >= 0 && i < fields.length; i += step) {
    const control = fields[i].controlElement
    if (control && !control.hasAttribute('disabled')) {
      control.focus()
      return
    }
  }
  input.blur()
}

function dragRow(event: PointerEvent, index: number, actions: Actions) {
  if (!event.isPrimary || event.button !== 0) return
  const handle = event.currentTarget as HTMLElement
  const handles = [...handle.parentElement!.querySelectorAll<HTMLElement>('.row-handle')]
  handle.setPointerCapture(event.pointerId)
  let target = index
  handle.onpointermove = (move) => {
    const distance = (item: HTMLElement) => {
      const box = item.getBoundingClientRect()
      return Math.abs(move.clientY - box.top - box.height / 2)
    }
    handles[target].classList.remove('drop-target')
    target = handles.reduce((best, item, i) => (distance(item) < distance(handles[best]) ? i : best), index)
    if (target !== index) handles[target].classList.add('drop-target')
  }
  handle.onpointerup = (up) => {
    if (target !== index) actions.move(up, index, target)
  }
  handle.onlostpointercapture = () => {
    handles[target].classList.remove('drop-target')
    handle.onpointermove = handle.onpointerup = handle.onlostpointercapture = null
  }
}

export function renderTable(ctx: JsonFormRenderContext, layout: NonNullable<ReturnType<typeof tableLayout>>, items: unknown[], actions: Actions) {
  if (!isServer) void loadTable()
  const { columns, fixed, schemas } = layout
  const locked = ctx.disabled || ctx.readOnly
  const rows = Array.from({ length: fixed || items.length }, (_, index) => ({ index }))
  const tracks: TableColumnConfig[] = columns.map(({ label }, i) => ({ field: 'v' + i, header: label, cellSlot: true, minWidth: 110 }))
  if (fixed) tracks.unshift({ field: 'series', header: ctx.t('series'), cellSlot: true, minWidth: 90 })
  else if (!locked) {
    tracks.unshift({ field: 'handle', header: '', cellSlot: true, width: '32px', minWidth: 32 })
    tracks.push({ field: 'actions', header: '', cellSlot: true, width: '56px', minWidth: 56 })
  }
  const menu = (index: number) => {
    const select = (event: CustomEvent<{ value: string }>) => {
      event.stopPropagation()
      switch (event.detail.value) {
        case 'up':
          return actions.move(event, index, index - 1)
        case 'down':
          return actions.move(event, index, index + 1)
        case 'duplicate':
          return actions.duplicate(event, index)
        case 'remove':
          return actions.remove(event, index)
      }
    }
    return html`<c2-menu slot="cell:${index}:actions" aria-label=${ctx.t('rowActions', index + 1)} @menu-select=${select}>
      <c2-button type="button" slot="trigger" aria-label=${ctx.t('rowActions', index + 1)}>⋯</c2-button>
      <c2-menu-item value="duplicate" ?disabled=${actions.full}>${ctx.t('duplicateItem')}</c2-menu-item>
      <c2-menu-item value="up" ?disabled=${!index}>${ctx.t('moveUp')}</c2-menu-item>
      <c2-menu-item value="down" ?disabled=${index === items.length - 1}>${ctx.t('moveDown')}</c2-menu-item>
      <c2-menu-item value="remove" destructive ?disabled=${actions.atMin}>${ctx.t('removeItem')}</c2-menu-item>
    </c2-menu>`
  }
  return html`<div class="table-container">
    <c2-table
      class=${fixed ? 'matrix' : 'records'}
      aria-label=${ctx.label}
      wrap
      virtual="never"
      row-key="index"
      .resizable=${false}
      .rows=${rows}
      .columns=${tracks}
    >
      ${rows.map(({ index }) => {
        const path = [...ctx.path, index]
        const error = ctx.errorFor(path)
        const schema = schemas[fixed ? index : 0]
        return html`
          ${
            fixed
              ? html`<strong slot="cell:${index}:series">${schema?.title ?? ctx.t('item', index + 1)}</strong>`
              : locked
                ? nothing
                : html`<span
                    aria-hidden="true"
                    slot="cell:${index}:handle"
                    class="row-handle"
                    @pointerdown=${(event: PointerEvent) => dragRow(event, index, actions)}
                    >⠿</span
                  >`
          }
          ${columns.map(
            ({ key, label }, i) =>
              html`<div class="table-cell" slot="cell:${index}:v${i}" id="${ctx.id}-row-${index}-${i}" @keydown=${enterCell}>
                ${ctx.renderDetail(cellPath(ctx, [...path, key]), { type: 'Control', scope: '#', label, options: { readonly: schema?.readOnly } })}
                ${!i && error ? html`<div class="group-error" part="group-error">${error}</div>` : nothing}
              </div>`,
          )}
          ${!fixed && !locked ? menu(index) : nothing}
        `
      })}
    </c2-table>
  </div>`
}
