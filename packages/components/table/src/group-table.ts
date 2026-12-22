import { render, html, nothing, unsafeCSS, type PropertyValues } from 'lit'
import { classMap } from 'lit/directives/class-map.js'
import { ifDefined } from 'lit/directives/if-defined.js'
import { styleMap } from 'lit/directives/style-map.js'
import { customElement } from '@c2n/core/element-helper.js'
import { defaultCompare } from '@c2n/core/data-helper.js'
import { property } from '@c2n/core/lit-helper.js'
import type { TypedAddEventListener, TypedRemoveEventListener } from '@c2n/core/event-helper.js'
import type { Checkbox } from '@c2n/checkbox'
import styles from './group-table.scss?inline'
import { Table, type TableEventMap } from './table.js'
import { sortMatches } from './table-state.js'
import { RemoteGroupMetadataError, validateRemoteGroups } from './table-remote-groups.js'
import { aggregate, CHEVRON, columnKey, hierarchyColumn, keyListConverter, SELECTION_FIELD, type PinPlacement, type TableRowLevel } from './table-shared.js'
import {
  getFieldValue,
  groupByConverter,
  type TableColumnConfig,
  type TableExportOptions,
  type TableExportData,
  type TableGroupBy,
  type TableGroupContext,
  type TableGroupDisplay,
  type TableGroupRenderer,
  type TableGroupToggleEventDetail,
  type TableRow,
  type TableDataSource,
  type TableRowsRequest,
  type TableRemoteGroup,
  type TableRemoteGroupsRequest,
  type TableRemoteGroupsResult,
  type TableViewExpansionState,
} from './table-types.js'

/** One group of the row tree, built from the sorted rows whenever they or `groupBy` change. */
interface GroupNode {
  key: string
  level: number
  field: string
  value: unknown
  /** Indices of the group's rows, sub-groups included, in the array the tree was built from. */
  rowIndices: number[]
  remote?: TableRemoteGroup
  remoteKeys?: string[]
  remoteKeySet?: Set<string>
  children: GroupNode[]
  parent?: GroupNode
  /** Where the group's own row sits in the display list; -1 while a closed parent hides it. */
  position: number
  /** The rows, their keys and the aggregates, computed on first use: the tree is rebuilt whenever the rows change. */
  rows?: TableRow[]
  keys?: { predicate: GroupTable['isRowSelectable']; keys: string[] }
  selection?: { value: string[]; keys: string[]; count: number }
  summary?: { inputs: unknown[]; values: Map<string, unknown> }
}

/** One line of a grouped body: a group row, or a data row pointing into the array the tree was built from. */
type DisplayItem = { kind: 'group' | 'subtotal'; node: GroupNode } | { kind: 'row'; rowIndex: number; parent: GroupNode }

interface Grouping {
  levels: TableGroupBy[]
  /** The rows the tree indexes into: the sorted rows, or the transition rows while an update animates. */
  source: TableRow[]
  roots: GroupNode[]
  nodes: Map<string, GroupNode>
  items: DisplayItem[] | RemoteDisplayItems
  allKeys?: string[]
  allKeySet?: Set<string>
}

/** A group tree without its display list: what a report is made of. */
type GroupTree = Omit<Grouping, 'items'>

/** The records, columns and groups of one report, taken from the same view. */
interface Report {
  tree: GroupTree
  data: TableExportData
  columns: TableColumnConfig[]
  /** The columns were chosen by the caller, so they may differ from those on screen. */
  subset: boolean
}

/** One contiguous visible range of remote data rows, or a single group header. */
interface RemoteSegment {
  line: number
  count: number
  node: GroupNode
  subtotal: boolean
  rowStart?: number
}

/** Keeps a remote display list proportional to group count, even when a group has millions of records. */
class RemoteDisplayItems {
  readonly segments: RemoteSegment[] = []
  readonly #rows: RemoteSegment[] = []
  length = 0

  add(node: GroupNode, rowStart?: number, count = 1, subtotal = false) {
    if (count === 0) return
    const segment = { line: this.length, count, node, rowStart, subtotal }
    this.segments.push(segment)
    if (rowStart !== undefined) this.#rows.push(segment)
    this.length += count
  }

  at(line: number): DisplayItem | undefined {
    if (line < 0 || line >= this.length) return undefined
    let low = 0
    let high = this.segments.length - 1
    while (low <= high) {
      const middle = Math.floor((low + high) / 2)
      const segment = this.segments[middle]
      if (line < segment.line) high = middle - 1
      else if (line >= segment.line + segment.count) low = middle + 1
      else
        return segment.rowStart === undefined
          ? { kind: segment.subtotal ? 'subtotal' : 'group', node: segment.node }
          : { kind: 'row', rowIndex: segment.rowStart + line - segment.line, parent: segment.node }
    }
    return undefined
  }

  lineOfRow(index: number): number {
    let low = 0
    let high = this.#rows.length - 1
    while (low <= high) {
      const middle = Math.floor((low + high) / 2)
      const segment = this.#rows[middle]
      const start = segment.rowStart!
      if (index < start) high = middle - 1
      else if (index >= start + segment.count) low = middle + 1
      else return segment.line + index - start
    }
    return -1
  }
}

function itemAt(grouping: Grouping | undefined, line: number): DisplayItem | undefined {
  const items = grouping?.items
  return items instanceof RemoteDisplayItems ? items.at(line) : items?.[line]
}

/** Complete eligible keys for a subtree, or undefined when the source did not enumerate it. */
function completeRemoteKeys(nodes: GroupNode[]): string[] | undefined {
  if (nodes.some((node) => !node.remoteKeys)) return undefined
  return nodes.flatMap((node) => node.remoteKeys!)
}

/** What a render function returned, when it is text a file can hold. */
function plainText(content: unknown): string | undefined {
  return typeof content === 'string' || typeof content === 'number' ? String(content) : undefined
}

/** Group keys are `field=value` pairs joined by `/`, so those characters (and `;`, the list separator) are escaped. */
function encodeGroupPart(value: string): string {
  return value.replace(/[%/=;]/g, (character) => `%${character.charCodeAt(0).toString(16).toUpperCase()}`)
}

/** Groups rows by the string form of their value: `1` and `"1"` share a group, and an empty value is its own. */
function groupBucketId(value: unknown): string {
  if (value === null || value === undefined || value === '') return ''
  if (value instanceof Date) return value.toISOString()
  if (typeof value === 'object') return JSON.stringify(value)
  return String(value)
}

/** Events fired by {@link GroupTable}: those of `c2-table`, and the opening and closing of groups. */
export interface GroupTableEventMap extends TableEventMap {
  'group-toggle': CustomEvent<TableGroupToggleEventDetail>
}

export interface GroupTable {
  addEventListener: TypedAddEventListener<GroupTable, GroupTableEventMap>
  removeEventListener: TypedRemoveEventListener<GroupTable, GroupTableEventMap>
}

/**
 * `c2-table` with groups: the same grid, columns, sorting, selection, pinning, windowing, paging, summary row, editing
 * and realtime updates, plus collapsible groups of rows (`group-by`). Every attribute, property, event, part and CSS
 * variable of `c2-table` works here as well; what follows is what the groups add. Use `c2-table` when the rows are
 * flat, and `c2-tree-table` when they nest: each leaves this code out.
 *
 * ```html
 * <c2-group-table row-key="id" group-by="region" selection="multiple" checkbox-selection>
 *   <c2-table-column field="customer" header="Customer"></c2-table-column>
 *   <c2-table-column field="region" hidden></c2-table-column>
 *   <c2-table-column field="amount" format="currency" align="end" summary="sum"></c2-table-column>
 * </c2-group-table>
 * ```
 *
 * `group-by="region,status"` gathers the rows into collapsible groups, outermost level first; the grid becomes a
 * `treegrid`. With the default `group-display="row"` each group is a row of the grid: its label and row count in the
 * first column (or the one marked `group-column`), and under every column with a `summary` that aggregate over the
 * group's rows, formatted like the column. `group-display="band"` draws one full-width band per group. `group-display="report"` adds a subtotal below each band’s records, including when collapsed. A group
 * is named by its path, `region=EMEA/status=Paid`: `expanded-groups` lists the open ones (every group is open until
 * then, or closed with `groups-collapsed`), `group-toggle` reports a click, and a group's checkbox selects its rows.
 * The groups of the rows at the top stay under the header while their rows scroll, and a page that starts inside a
 * group repeats its headers; pages count display lines, so a closed group takes one. Grouping is done on the client
 * and supports server grouping through `dataSource.getGroups()`.
 *
 * @tag c2-group-table
 *
 * @slot group:{groupKey} - Label of one group, e.g. `slot="group:region=EMEA"`, in place of its formatted value and row count. The copy of the group kept under the header while its rows scroll shows the built-in label.
 *
 * @event {CustomEvent<TableGroupToggleEventDetail>} group-toggle - Fired after the user opens or closes a group, with its `key`, whether it is now `expanded`, and the `group` itself (its rows and aggregates). `expandedGroups` already holds the new state. Does not bubble.
 *
 * @csspart subtotal-row - Aligned totals after each group in report mode.
 * @csspart group-row - Every group row. Also `group-row-level-<n>` (0 for the outermost level), `group-band` with `group-display="band"`, and `group-row-echo` on a copy kept under the header.
 * @csspart group-cell - Every cell of a group row. Each also carries `group-cell-<id>`, named after its column.
 * @csspart group-toggle - The chevron of a group row.
 * @csspart group-label - The group's value, or what `renderGroup` returned.
 * @csspart group-count - The number of rows in the group.
 *
 * @cssproperty {color} [--c2-table__group-row--background=#fafafa]
 * @cssproperty {color} [--c2-table__group-row--color=#18181b]
 * @cssproperty {font-weight} [--c2-table__group-row--font-weight=600]
 * @cssproperty {color} [--c2-table__group-row__hover--background=#f4f4f5]
 * @cssproperty {box-shadow} [--c2-table__group-row__echo--box-shadow=0 1px 0 0 #e4e4e7] - Separator under a group row kept under the header.
 * @cssproperty {color} [--c2-table__group-band--background=#f4f4f5] - Background of a group with `group-display="band"`.
 * @cssproperty {pixel} [--c2-table__group--indent=24px] - Indentation per group level; the default lines rows up with their group's label.
 * @cssproperty {color} [--c2-table__group-count--background=#f4f4f5]
 * @cssproperty {color} [--c2-table__group-count--color=#52525b]
 * @cssproperty {font-size} [--c2-table__group-count--font-size=12px]
 * @cssproperty {font-weight} [--c2-table__group-count--font-weight=600]
 * @cssproperty {padding} [--c2-table__group-count--padding=1px 7px]
 * @cssproperty {border-radius} [--c2-table__group-count--border-radius=999px]
 */
@customElement('c2-group-table')
export class GroupTable extends Table {
  static override styles = [Table.styles, unsafeCSS(styles)]

  /**
   * Groups the rows by these fields, outermost first: `group-by="region,status"` in the attribute, and field names or
   * {@link TableGroupBy} objects in the property. With `dataSource.getGroups`, the source supplies the group tree, counts and summary values.
   */
  @property({ converter: groupByConverter, attribute: 'group-by' }) groupBy: (string | TableGroupBy)[] = []

  /** `row` gives each group a row of the grid with its column aggregates; `band` draws a full-width band per group. `report` adds a subtotal below each group. */
  @property({ type: String, attribute: 'group-display' }) groupDisplay: TableGroupDisplay = 'row'

  /** Report subtotal label template. The localized default is `Subtotal {value} · {count}`. */
  @property({ attribute: 'subtotal-label' }) subtotalLabel = ''

  /** Omit the report's final summary while retaining each group subtotal. */
  @property({ type: Boolean, attribute: 'hide-grand-total' }) hideGrandTotal = false

  protected override hasSummary(columns: TableColumnConfig[]) {
    return !(this.groupDisplay === 'report' && this.hideGrandTotal) && super.hasSummary(columns)
  }

  /**
   * Keys of the open groups (`region=EMEA/status=Paid`). While unset, every group follows `groups-collapsed`; the
   * first toggle writes the full list here, so it can be read, stored and handed back. `;`-separated in the attribute.
   */
  @property({ converter: keyListConverter, attribute: 'expanded-groups' }) expandedGroups?: string[]

  /** Starts every group closed while `expandedGroups` is unset. */
  @property({ type: Boolean, attribute: 'groups-collapsed' }) groupsCollapsed = false

  /** Renders a group's label in place of its formatted value. The slot `group:<key>` wins over both. */
  @property({ attribute: false }) renderGroup?: TableGroupRenderer

  /** Label of the group of rows whose value is empty. Unset, `No value` in the table's language. */
  @property({ type: String, attribute: 'empty-group-label' }) emptyGroupLabel = ''

  #groupingCache?: { treeInputs: unknown[]; itemInputs: unknown[]; grouping: Grouping }

  #remoteResult?: TableRemoteGroupsResult
  #remoteSource?: TableDataSource
  #remoteQueryKey?: string
  #remoteController?: AbortController
  #remotePending = false
  #warnedGroupedSource = false
  #warnedDetail = false

  #headerHeightPx = 0

  /** Keys of the group rows stuck under the header at the last render, to re-render only when they change. */
  #echoSignature = ''

  /** Whether a local or server-supplied group tree is ready. */
  get grouped(): boolean {
    return this.#grouping() !== undefined
  }

  /** Every group, outermost first and each followed by its sub-groups, whether its parent is open or not. */
  getGroups(): TableGroupContext[] {
    const grouping = this.#grouping()
    if (!grouping) return []
    const groups: TableGroupContext[] = []
    const visit = (node: GroupNode) => {
      groups.push(this.#groupContext(node, grouping))
      node.children.forEach(visit)
    }
    grouping.roots.forEach(visit)
    return groups
  }

  /** Opens the group with `key`. Does not fire `group-toggle`, which reports what the user did. */
  expandGroup(key: string): void {
    this.#setGroupExpanded(key, true)
  }

  /** Closes the group with `key`. */
  collapseGroup(key: string): void {
    this.#setGroupExpanded(key, false)
  }

  /** Opens every group. */
  expandAll(): void {
    const grouping = this.#grouping()
    if (grouping) this.expandedGroups = [...grouping.nodes.keys()]
  }

  /** Closes every group. */
  collapseAll(): void {
    this.expandedGroups = []
  }

  #groupValue(node: GroupNode) {
    if (node.value === null || node.value === undefined || node.value === '') return this.emptyGroupLabel || this.msg.t('emptyGroup')
    const column = this.#fieldColumn(node.field)
    return column ? this.formatValue(column, node.value) : String(node.value)
  }

  /** What `renderGroup` returned, else the formatted value. */
  #groupLabel(node: GroupNode, grouping: GroupTree): unknown {
    return this.renderGroup ? this.renderGroup(this.#groupContext(node, grouping)) : this.#groupValue(node)
  }

  /** The label as text, for exports: a `renderGroup` that returns a template leaves the formatted value. */
  #groupText(node: GroupNode, grouping: GroupTree): string {
    return plainText(this.#groupLabel(node, grouping)) ?? this.#groupValue(node)
  }

  #subtotalLabel(node: GroupNode, label: unknown): unknown[] {
    const count = String(node.remote?.count ?? node.rowIndices.length)
    return (this.subtotalLabel || this.msg.t('subtotal'))
      .split(/(\{(?:value|count)\})/)
      .map((part) => (part === '{value}' ? label : part === '{count}' ? count : part))
  }

  #renderGroupLabel(node: GroupNode, grouping: Grouping, echo: boolean) {
    const label = this.#groupLabel(node, grouping)
    const count = node.remote?.count ?? node.rowIndices.length
    const content = html`<span class="group-label" part="group-label">${label}</span> <span class="group-count" part="group-count">${count}</span>`
    // Two slots of one name would split the slotted label between the row and its stuck copy; the copy shows the fallback.
    return echo ? content : html`<slot name=${`group:${node.key}`}>${content}</slot>`
  }

  #renderGroupCheckbox(node: GroupNode, grouping: Grouping) {
    if (this.selection !== 'multiple') return nothing
    const keys = this.#groupKeys(node, grouping)
    // Counted once per selection rather than on every scroll frame: a group can hold thousands of rows.
    if (node.selection?.value !== this.value || node.selection.keys !== keys) {
      const selected = new Set(this.value)
      node.selection = { value: this.value, keys, count: keys.filter((key) => selected.has(key)).length }
    }
    const count = node.selection.count
    const all = count > 0 && count === keys.length
    return html`<c2-checkbox
      aria-label=${this.msg.t('selectGroupRows')}
      ?checked=${all}
      ?indeterminate=${count > 0 && !all}
      ?disabled=${keys.length === 0}
      @click=${(event: Event) => event.stopPropagation()}
      @change=${(event: Event) => {
        event.stopPropagation()
        const own = new Set(keys)
        const rest = this.value.filter((key) => !own.has(key))
        this.commitSelection((event.target as Checkbox).checked ? [...rest, ...keys] : rest)
      }}
    ></c2-checkbox>`
  }

  /**
   * One group's row. `line` is its display line, or -1 for a copy stuck under the header ("echo"), which is hidden
   * from assistive technology — the real row is further up — holds nothing focusable, and toggles the real group.
   */
  #renderGroupRow(
    node: GroupNode,
    line: number,
    columns: TableColumnConfig[],
    pins: Map<string, PinPlacement>,
    grouping: Grouping,
    echo: boolean,
    subtotal = false,
  ) {
    const expanded = this.#isGroupExpanded(node.key)
    const band = !subtotal && this.groupDisplay !== 'row'
    const treeColumn = hierarchyColumn(columns)
    const focusable = (columnIndex: number) => (echo ? undefined : this.tabIndexFor(line, columnIndex))
    const toggle = html`<span class="group-toggle" part="group-toggle" style=${styleMap({ '--_group-level': String(node.level) })}>${CHEVRON}</span>`
    const rowParts = subtotal
      ? 'subtotal-row'
      : ['group-row', `group-row-level-${node.level}`, band ? 'group-band' : '', echo ? 'group-row-echo' : ''].filter(Boolean).join(' ')

    let cells: unknown
    if (band) {
      const selectionColumn = columns.findIndex((column) => column.field === SELECTION_FIELD)
      cells = html`<div
        class="cell cell--group cell--band"
        role="gridcell"
        part="group-cell"
        aria-colindex="1"
        aria-colspan=${columns.length}
        tabindex=${ifDefined(focusable(this.focusedCell.row === line ? this.focusedCell.column : 0))}
        @click=${() => this.focusLine(line)}
      >
        <span class="band-content">
          ${selectionColumn >= 0 && !echo ? this.#renderGroupCheckbox(node, grouping) : nothing} ${toggle} ${this.#renderGroupLabel(node, grouping, echo)}
        </span>
      </div>`
    } else {
      const values = this.#groupSummary(node, grouping)
      cells = columns.map((column, columnIndex) => {
        const pinClasses = this.pinClasses(column, pins)
        const style = styleMap(this.pinStyle(column, pins))
        if (column.field === SELECTION_FIELD) {
          return html`<div
            class=${classMap({ cell: true, 'cell--selection': true, ...pinClasses })}
            role="gridcell"
            part="group-cell selection-cell"
            aria-colindex=${columnIndex + 1}
            tabindex=${ifDefined(focusable(columnIndex))}
            style=${style}
          >
            ${echo || subtotal ? nothing : this.#renderGroupCheckbox(node, grouping)}
          </div>`
        }
        const part = columnKey(column).replace(/[^\w-]/g, '-')
        if (column === treeColumn) {
          return html`<div
            class=${classMap({ cell: true, 'cell--group': true, 'cell--group-tree': true, ...pinClasses })}
            role="gridcell"
            part="group-cell group-cell-${part}"
            aria-colindex=${columnIndex + 1}
            tabindex=${ifDefined(focusable(columnIndex))}
            style=${style}
            @click=${() => this.focusLine(line, columnIndex)}
          >
            ${subtotal ? this.#subtotalLabel(node, this.#groupLabel(node, grouping)) : html`${toggle} ${this.#renderGroupLabel(node, grouping, echo)}`}
          </div>`
        }
        const value = values.get(columnKey(column))
        const content = value === undefined || value === null || value === '' ? '' : this.formatAggregate(column, value, false)
        return html`<div
          class=${classMap({ cell: true, 'cell--group': true, [`cell--align-${column.summaryAlign ?? column.align ?? 'start'}`]: true, ...pinClasses, ...(column.cellClass ? { [column.cellClass]: true } : {}) })}
          role="gridcell"
          part="group-cell group-cell-${part}"
          aria-colindex=${columnIndex + 1}
          tabindex=${ifDefined(focusable(columnIndex))}
          style=${style}
          @click=${() => this.focusLine(line, columnIndex)}
        >
          <span class="cell-content">${content}</span>
        </div>`
      })
    }

    return html`
      <div
        class=${classMap({ row: true, 'row--group': true, 'row--subtotal': subtotal, 'row--band': band, 'row--group-echo': echo, 'row--group-collapsed': !expanded, [`row--group-level-${node.level}`]: true })}
        role=${ifDefined(echo ? undefined : 'row')}
        part=${rowParts}
        data-group-key=${ifDefined(subtotal ? undefined : node.key)}
        data-line=${ifDefined(echo ? undefined : line)}
        aria-level=${ifDefined(echo ? undefined : node.level + 1)}
        aria-expanded=${ifDefined(echo || subtotal ? undefined : String(expanded))}
        aria-rowindex=${ifDefined(echo ? undefined : line + this.headerRowCount + 1)}
        aria-hidden=${ifDefined(echo ? 'true' : undefined)}
        @click=${subtotal ? nothing : () => this.#toggleGroup(node)}
      >
        ${cells}
      </div>
    `
  }

  /** The grouping levels, normalized from `groupBy`; empty when the table is not grouped. */
  #groupLevels(): TableGroupBy[] {
    if (!Array.isArray(this.groupBy)) return []
    return this.groupBy
      .map((entry) => (typeof entry === 'string' ? { field: entry.trim() } : entry))
      .filter((entry): entry is TableGroupBy => Boolean(entry && typeof entry.field === 'string' && entry.field))
  }

  /**
   * The group tree and the display list, or `undefined` when the rows are not grouped. Cached in two layers on their
   * inputs: the tree only depends on the rows and the levels, and opening a group should not re-bucket 10k rows.
   */
  #grouping(): Grouping | undefined {
    // Read per rendered row, so an ungrouped table leaves before allocating anything.
    if (!this.groupBy?.length) return undefined
    const levels = this.#groupLevels()
    if (!levels.length || (this.dataSource && !this.#remoteResult)) return undefined
    const remote = this.#remoteGrouping ? this.#remoteResult : undefined
    if (this.dataSource && !remote) return undefined
    const source = this.displayRows
    const treeInputs = [remote ?? source, this.groupBy, this.sortModel, this.columnElements, this.columns, this.rowKey, this.getRowKey]
    const itemInputs = [this.expandedGroups, this.groupsCollapsed, this.groupDisplay]
    const cached = this.#groupingCache
    const sameTree = cached && cached.treeInputs.every((input, index) => input === treeInputs[index])
    if (sameTree && cached.itemInputs.every((input, index) => input === itemInputs[index])) return cached.grouping

    const tree = sameTree ? cached.grouping : remote ? this.#buildRemoteTree(remote, levels) : this.#buildGroupTree(source, levels)
    const expanded = this.expandedGroups ? new Set(this.expandedGroups) : undefined
    const items = remote ? new RemoteDisplayItems() : ([] as DisplayItem[])
    const flatten = (node: GroupNode) => {
      node.position = items.length
      if (items instanceof RemoteDisplayItems) items.add(node)
      else items.push({ kind: 'group', node })
      if (expanded ? expanded.has(node.key) : !this.groupsCollapsed) {
        if (node.children.length) node.children.forEach(flatten)
        else if (items instanceof RemoteDisplayItems && node.remote) items.add(node, node.remote.start, node.remote.count)
        else if (Array.isArray(items)) for (const rowIndex of node.rowIndices) items.push({ kind: 'row', rowIndex, parent: node })
      }
      if (this.groupDisplay === 'report') {
        if (items instanceof RemoteDisplayItems) items.add(node, undefined, 1, true)
        else items.push({ kind: 'subtotal', node })
      }
    }
    for (const node of tree.nodes.values()) node.position = -1
    tree.roots.forEach(flatten)

    const grouping: Grouping = { ...tree, items }
    this.#groupingCache = { treeInputs, itemInputs, grouping }
    return grouping
  }

  /**
   * Buckets `source` level by level. Rows keep their order inside a bucket; the buckets of a level are ordered by
   * their value, following the level's `sort`, else the direction the table is sorted by that field, else ascending.
   */
  protected override viewExpansionState(): TableViewExpansionState {
    return { ...super.viewExpansionState(), expandedGroups: this.expandedGroups, groupsCollapsed: this.groupsCollapsed }
  }

  protected override restoreExpansionState(state: TableViewExpansionState) {
    super.restoreExpansionState(state)
    this.expandedGroups = state.expandedGroups
    this.groupsCollapsed = state.groupsCollapsed ?? false
  }

  protected override viewExpansionChanged(changed: PropertyValues): boolean {
    return super.viewExpansionChanged(changed) || changed.has('expandedGroups') || changed.has('groupsCollapsed')
  }

  #buildRemoteTree(result: TableRemoteGroupsResult, levels: TableGroupBy[]): GroupTree {
    const nodes = new Map<string, GroupNode>()
    const build = (groups: TableRemoteGroup[], level: number, parent?: GroupNode): GroupNode[] =>
      groups.map((remote) => {
        const node: GroupNode = { key: remote.key, field: remote.field, value: remote.value, level, parent, position: -1, rowIndices: [], children: [], remote }
        nodes.set(node.key, node)
        node.children = build(remote.children ?? [], level + 1, node)
        node.remoteKeys = remote.selectableCount === 0 ? [] : (remote.selectableKeys ?? (node.children.length ? completeRemoteKeys(node.children) : undefined))
        if (node.remoteKeys) node.remoteKeySet = new Set(node.remoteKeys)
        return node
      })
    const roots = build(result.groups, 0)
    const allKeys = completeRemoteKeys(roots)
    return { levels, source: [], roots, nodes, allKeys, allKeySet: allKeys ? new Set(allKeys) : undefined }
  }

  #buildGroupTree(source: TableRow[], levels: TableGroupBy[]): GroupTree {
    const nodes = new Map<string, GroupNode>()
    const build = (indices: number[], level: number, parent: GroupNode | undefined): GroupNode[] => {
      const spec = levels[level]
      const comparator = this.#groupComparator(spec)
      const column = this.#fieldColumn(spec.field)
      const buckets = new Map<string, { value: unknown; indices: number[] }>()
      for (const index of indices) {
        const row = source[index]
        const value = spec.getValue ? spec.getValue(row) : column?.valueGetter ? this.columnValue(row, column) : getFieldValue(row, spec.field)
        const id = groupBucketId(value)
        const bucket = buckets.get(id)
        if (bucket) bucket.indices.push(index)
        else buckets.set(id, { value, indices: [index] })
      }
      const children = [...buckets].map(([id, bucket]) => {
        const part = `${encodeGroupPart(spec.field)}=${encodeGroupPart(id)}`
        const node: GroupNode = {
          key: parent ? `${parent.key}/${part}` : part,
          level,
          field: spec.field,
          value: bucket.value,
          rowIndices: bucket.indices,
          children: [],
          parent,
          position: -1,
        }
        nodes.set(node.key, node)
        if (level + 1 < levels.length) node.children = build(bucket.indices, level + 1, node)
        return node
      })
      return children.sort((left, right) => comparator(left.value, right.value))
    }
    const roots = build(
      source.map((_, index) => index),
      0,
      undefined,
    )
    return { levels, source, roots, nodes }
  }

  #groupComparator(spec: TableGroupBy): (a: unknown, b: unknown) => number {
    if (typeof spec.sort === 'function') return spec.sort
    const column = this.#fieldColumn(spec.field)
    const compare = column?.comparator ?? defaultCompare
    const direction = spec.sort ?? this.sortModel.find((entry) => (column ? sortMatches(column, entry) : entry.field === spec.field))?.direction ?? 'asc'
    return direction === 'desc' ? (a, b) => -compare(a, b) : compare
  }

  /** The column definition showing `field`, hidden ones included: a grouped column is usually hidden, but formats the label. */
  #fieldColumn(field: string): TableColumnConfig | undefined {
    const source = this.allColumns()
    return source.find((column) => columnKey(column) === field) ?? source.find((column) => column.field === field)
  }

  #isGroupExpanded(key: string): boolean {
    return this.expandedGroups ? this.expandedGroups.includes(key) : !this.groupsCollapsed
  }

  #setGroupExpanded(key: string, expanded: boolean): boolean {
    const grouping = this.#grouping()
    if (!grouping?.nodes.has(key) || this.#isGroupExpanded(key) === expanded) return false
    // Until a group is toggled the list is implicit; write it out whole so it reads back as the state on screen.
    const current = this.expandedGroups ?? (this.groupsCollapsed ? [] : [...grouping.nodes.keys()])
    this.expandedGroups = expanded ? [...current, key] : current.filter((entry) => entry !== key)
    return true
  }

  #toggleGroup(node: GroupNode) {
    const expanded = !this.#isGroupExpanded(node.key)
    if (!this.#setGroupExpanded(node.key, expanded)) return
    const grouping = this.#grouping()
    if (!grouping) return
    this.dispatchEvent(
      new CustomEvent<TableGroupToggleEventDetail>('group-toggle', {
        detail: { key: node.key, expanded, group: this.#groupContext(node, grouping) },
        bubbles: false,
        composed: true,
      }),
    )
  }

  #groupRows(node: GroupNode, grouping: GroupTree): TableRow[] {
    if (node.remote) {
      const entries: { index: number; row: TableRow }[] = []
      const { start, count } = node.remote
      this.forEachLoadedRow((row, _key, index) => {
        if (index >= start && index < start + count) entries.push({ index, row })
      })
      return entries.sort((a, b) => a.index - b.index).map(({ row }) => row)
    }
    node.rows ??= node.rowIndices.map((index) => grouping.source[index])
    return node.rows
  }

  #groupKeys(node: GroupNode, grouping: GroupTree): string[] {
    if (node.remote) return !this.isRowSelectable && (this.rowKey || this.getRowKey) ? (node.remoteKeys ?? []) : []
    if (!node.keys || node.keys.predicate !== this.isRowSelectable) {
      const keys = node.rowIndices.flatMap((index) => {
        const row = grouping.source[index]
        return this.rowSelectable(row, index) ? [this.keyAt(index, row)] : []
      })
      node.keys = { predicate: this.isRowSelectable, keys }
    }
    return node.keys.keys
  }

  #groupContext(node: GroupNode, grouping: GroupTree): TableGroupContext {
    const rows = this.#groupRows(node, grouping)
    const count = node.remote?.count ?? node.rowIndices.length
    return {
      key: node.key,
      level: node.level,
      field: node.field,
      value: node.value,
      rows,
      count,
      selectableCount: node.remote?.selectableCount ?? this.#groupKeys(node, grouping).length,
      complete: rows.length === count,
      expanded: this.#isGroupExpanded(node.key),
      summary: Object.fromEntries(this.#groupSummary(node, grouping)),
    }
  }

  /** The column aggregates of a group's rows, keyed by column id; the same `summary` the totals row uses. */
  #groupSummary(node: GroupNode, grouping: GroupTree): Map<string, unknown> {
    if (node.remote) return new Map(Object.entries(node.remote.summary))
    const columns = this.resolvedColumns
    const inputs = [this.columnElements, this.columns, ...columns.map(columnKey), ...columns.map((column) => column.summary)]
    const cached = node.summary
    if (cached && cached.inputs.length === inputs.length && cached.inputs.every((input, index) => input === inputs[index])) return cached.values
    const values = this.#aggregateRows(this.#groupRows(node, grouping), columns)
    node.summary = { inputs, values }
    return values
  }

  #aggregateRows(rows: TableRow[], columns: TableColumnConfig[]): Map<string, unknown> {
    const values = new Map<string, unknown>()
    for (const column of columns) {
      if (typeof column.summary === 'function') values.set(columnKey(column), column.summary({ column, rows }))
      else if (column.summary && (column.field || column.valueGetter || column.running || column.countValue !== undefined))
        values.set(
          columnKey(column),
          aggregate(
            column.summary,
            rows.map((row) => this.cellValue(row, column)),
          ),
        )
    }
    return values
  }

  /** The item on display line `line`: its group, or the group at `level` above it. */
  #groupAtLevel(item: DisplayItem | undefined, level: number): GroupNode | undefined {
    let node: GroupNode | undefined = item?.kind === 'row' ? item.parent : item?.node
    while (node && node.level > level) node = node.parent
    return node?.level === level ? node : undefined
  }

  /** How many group levels a line sits under: the number of groups that can be stuck above it. */
  #depthOf(item: DisplayItem | undefined): number {
    if (!item) return 0
    return item.kind === 'row' ? item.parent.level + 1 : item.node.level + Number(item.kind === 'subtotal')
  }

  /**
   * Blank lines above a page that starts inside a group, where that group's headers are repeated. Every page counts
   * `pageSize` lines of its own; the repeated headers come on top.
   */
  #pagePrefix(grouping: Grouping): number {
    return this.paginated && this.pageStart > 0 ? this.#depthOf(itemAt(grouping, this.pageStart)) : 0
  }

  /**
   * The groups whose own row has scrolled past the header (or sits on an earlier page) while lines of theirs are
   * still on screen, outermost first. They are drawn stuck under the header, one line per level, the way CSS sticky
   * would place them — the real rows cannot do it themselves, as the virtualizer drops them once off screen.
   */
  #stuckGroups(grouping: Grouping): GroupNode[] {
    const count = this.rowCount
    if (count === 0) return []
    const start = this.pageStart
    const end = start + count - 1
    const scrollTop = Math.max(0, this.viewport?.scrollTop ?? 0)
    // `base + level` is the line behind the level's slot under the header; the page's blank lines come first.
    const base = start + Math.floor(scrollTop / this.rowHeightPx) - this.#pagePrefix(grouping)
    const stuck: GroupNode[] = []
    for (let level = 0; level < grouping.levels.length; level++) {
      const line = Math.min(end, Math.max(start, base + level))
      const node = this.#groupAtLevel(itemAt(grouping, line), level)
      if (!node || node.position >= Math.max(start, base + level)) break
      stuck.push(node)
    }
    return stuck
  }

  /** Where the stuck group rows start: right under the header, whose height is themed. */
  #measureHeaderHeight() {
    if (!this.#grouping()) return
    const height = this.headerHeight()
    if (height > 0 && Math.abs(height - this.#headerHeightPx) > 0.01) {
      this.#headerHeightPx = height
      this.requestUpdate()
    }
  }

  // ---- The hooks of `c2-table` ------------------------------------------------------------------------------------

  /** Sorts, then while grouped gathers the rows of each group together in the order of the groups. */
  protected override orderRows(rows: TableRow[]): TableRow[] {
    const sorted = this.sortBySortModel(rows)
    const levels = this.groupBy?.length ? this.#groupLevels() : []
    if (this.dataSource || !levels.length) return sorted
    const ordered: TableRow[] = []
    const visit = (node: GroupNode) => {
      if (node.children.length) node.children.forEach(visit)
      else for (const index of node.rowIndices) ordered.push(sorted[index])
    }
    this.#buildGroupTree(sorted, levels).roots.forEach(visit)
    return ordered
  }

  protected override needsSort(changed: PropertyValues): boolean {
    return changed.has('groupBy')
  }

  protected override get structured(): boolean {
    return Boolean(this.#grouping())
  }

  protected override lineCount(): number | undefined {
    return this.#grouping()?.items.length
  }

  protected override get rowTotal(): number {
    // While grouped every row counts, including those in closed groups: a group's checkbox selects them too.
    return this.#grouping()?.source.length ?? this.rowCount
  }

  protected override rowIndexAt(line: number): number {
    const grouping = this.#grouping()
    if (!grouping) return line
    const item = itemAt(grouping, line)
    return item?.kind === 'row' ? item.rowIndex : -1
  }

  protected override lineOfRow(index: number): number {
    const grouping = this.#grouping()
    return grouping
      ? grouping.items instanceof RemoteDisplayItems
        ? grouping.items.lineOfRow(index)
        : grouping.items.findIndex((item) => item.kind === 'row' && item.rowIndex === index)
      : index
  }

  protected override renderLine(line: number, columns: TableColumnConfig[], pins: Map<string, PinPlacement>): unknown {
    const grouping = this.#grouping()
    const item = itemAt(grouping, line)
    return item && item.kind !== 'row' ? this.#renderGroupRow(item.node, line, columns, pins, grouping!, false, item.kind === 'subtotal') : undefined
  }

  protected override lineKey(line: number): string | undefined {
    const item = itemAt(this.#grouping(), line)
    return item && item.kind !== 'row' ? `${item.kind}:${item.node.key}` : undefined
  }

  protected override rowLevel(line: number, columns?: TableColumnConfig[]): TableRowLevel | undefined {
    const grouping = this.#grouping()
    const item = itemAt(grouping, line)
    if (item?.kind === 'row') {
      const depth = item.parent.level + 1
      return { level: depth + 1, indent: depth, column: this.groupDisplay === 'row' && columns ? hierarchyColumn(columns) : undefined }
    }
    return undefined
  }

  protected override renderAbove(columns: TableColumnConfig[], pins: Map<string, PinPlacement>): unknown {
    const grouping = this.#grouping()
    if (!grouping) {
      this.#echoSignature = ''
      return nothing
    }
    const stuck = this.#stuckGroups(grouping)
    this.#echoSignature = stuck.map((node) => node.key).join('\n')
    const prefix = this.#pagePrefix(grouping) * this.rowHeightPx
    return html`${
      stuck.length
        ? html`<div class="group-echoes" style=${styleMap({ top: `${this.#headerHeightPx}px` })}>
            ${stuck.map((node) => this.#renderGroupRow(node, -1, columns, pins, grouping, true))}
          </div>`
        : nothing
    }${prefix > 0 ? html`<div class="spacer spacer--group-prefix" style="height:${prefix}px"></div>` : nothing}`
  }

  protected override onViewportScroll() {
    super.onViewportScroll()
    const grouping = this.#grouping()
    if (!grouping) return
    const signature = this.#stuckGroups(grouping)
      .map((node) => node.key)
      .join('\n')
    if (signature !== this.#echoSignature) this.requestUpdate()
  }

  protected override handleLineKey(event: KeyboardEvent, columns: TableColumnConfig[]): boolean {
    let { row, column } = this.focusedCell
    const first = this.pageStart
    const grouping = this.#grouping()
    const groupItem = grouping && row >= 0 ? itemAt(grouping, row) : undefined
    const groupNode = groupItem?.kind === 'group' ? groupItem.node : undefined
    // The treegrid keys act on the cell holding the tree (the whole row in a band): elsewhere ←/→ keep moving between cells.
    const onTree = Boolean(groupNode && (this.groupDisplay !== 'row' || columns[column] === hierarchyColumn(columns)))

    if (groupNode && onTree && (event.key === 'ArrowRight' || event.key === 'ArrowLeft')) {
      event.preventDefault()
      const expanded = this.#isGroupExpanded(groupNode.key)
      if (event.key === 'ArrowRight' && !expanded) this.#toggleGroup(groupNode)
      else if (event.key === 'ArrowLeft' && expanded) this.#toggleGroup(groupNode)
      else if (event.key === 'ArrowLeft' && groupNode.parent && groupNode.parent.position >= first) row = groupNode.parent.position
      else if (event.key === 'ArrowRight' && this.groupDisplay === 'row') column = Math.min(columns.length - 1, column + 1)
      this.focusedCell = { row, column }
      this.pendingFocus = true
      this.scrollToLine(row)
      return true
    }
    // modern-web-ignore: ime-enter the table renders no text field; keys from controls inside a cell (renderCell inputs) are dropped before this grid handler
    if (groupNode && (event.key === 'Enter' || event.key === ' ')) {
      event.preventDefault()
      this.#toggleGroup(groupNode)
      return true
    }
    return false
  }

  /** While grouped: below the header and the groups stuck under it, counting the repeated headers of a page. */
  protected override scrollToStructuredLine(line: number): boolean {
    const grouping = this.#grouping()
    if (!grouping) return false
    const viewport = this.viewport
    if (!viewport) return true
    const height = this.rowHeightPx
    const top = (line - this.pageStart + this.#pagePrefix(grouping)) * height
    const covered = this.#depthOf(itemAt(grouping, line)) * height
    const visible = viewport.clientHeight - this.headerHeight() - this.footerHeight()
    if (top - covered < viewport.scrollTop) viewport.scrollTop = Math.max(0, top - covered)
    else if (top + height > viewport.scrollTop + visible) viewport.scrollTop = top + height - visible
    return true
  }

  protected override lineInputs(): unknown {
    return this.#grouping()?.items
  }

  get #remoteGrouping(): boolean {
    return Boolean(this.dataSource?.getGroups && this.#groupLevels().length)
  }

  protected override sourceQuery(): Omit<TableRowsRequest, 'start' | 'count' | 'signal'> {
    const query = super.sourceQuery()
    if (!this.#remoteGrouping) return query
    const groupBy = this.#groupLevels().map((level) => {
      const column = this.#fieldColumn(level.field)
      const direction = this.sortModel.find((entry) => (column ? sortMatches(column, entry) : entry.field === level.field))?.direction
      return { field: level.field, sort: typeof level.sort === 'string' ? level.sort : (direction ?? ('asc' as const)) }
    })
    const aggregates = this.allColumns().flatMap((column) =>
      column.summary
        ? [{ id: columnKey(column), field: column.field, aggregate: typeof column.summary === 'function' ? ('custom' as const) : column.summary }]
        : [],
    )
    return { ...query, groupBy, aggregates }
  }

  protected override get canLoadSourceRows(): boolean {
    return !this.#remoteGrouping || Boolean(this.#remoteResult)
  }

  protected override get remoteMetadataTotal(): number | undefined {
    return this.#remoteGrouping ? this.#remoteResult?.total : undefined
  }

  protected override get effectiveSummaryValues(): Record<string, unknown> | undefined {
    return super.effectiveSummaryValues ?? (this.#remoteGrouping && this.summaryScope !== 'page' ? this.#remoteResult?.summary : undefined)
  }

  protected override get supportsImplicitSelection(): boolean {
    return !this.#remoteGrouping && super.supportsImplicitSelection
  }

  protected override allSelectionKeys(): string[] {
    if (this.#remoteGrouping && !this.isRowSelectable && (this.rowKey || this.getRowKey)) return this.#grouping()?.allKeys ?? super.allSelectionKeys()
    return super.allSelectionKeys()
  }

  protected override rowSelectable(row: TableRow, index: number, key = this.keyAt(index, row)): boolean {
    if (!super.rowSelectable(row, index, key)) return false
    if (!this.#remoteGrouping) return true
    if (!this.rowKey && !this.getRowKey) return false
    const grouping = this.#grouping()
    if (grouping?.allKeySet) return grouping.allKeySet.has(key)
    const find = (nodes: GroupNode[]): GroupNode | undefined => {
      let low = 0
      let high = nodes.length - 1
      while (low <= high) {
        const middle = Math.floor((low + high) / 2)
        const node = nodes[middle]
        const { start, count } = node.remote!
        if (index < start) high = middle - 1
        else if (index >= start + count) low = middle + 1
        else return node
      }
      return undefined
    }
    let node = find(grouping?.roots ?? [])
    let confirmed = false
    while (node) {
      if (node.remoteKeySet) {
        if (!node.remoteKeySet.has(key)) return false
        confirmed = true
      }
      if (!node.children.length) {
        const { count, selectableCount } = node.remote!
        return Boolean(selectableCount && (confirmed || selectableCount === count || this.sourceRowEligibility(index, key) === true))
      }
      node = find(node.children)
    }
    return false
  }

  #resetGroupingSource() {
    this.#remoteController?.abort()
    this.#remoteController = undefined
    this.#remoteResult = undefined
    this.#remoteQueryKey = undefined
    this.#remoteSource = undefined
    this.#remotePending = false
    this.#groupingCache = undefined
  }

  /** Aborts pending group metadata as well as row requests. */
  override cancelLoad(): void {
    if (this.#remotePending) {
      this.#remoteController?.abort()
      this.#remoteController = undefined
      this.#remotePending = false
      this.setRemoteTotal(0)
      this.requestUpdate()
    }
    super.cancelLoad()
  }

  override refresh(): void {
    if (this.#remoteGrouping) this.#resetGroupingSource()
    super.refresh()
  }

  /** The filtered export includes every group, even when collapsed. Page and selection exports remain record-only. */
  override async getExportData(options: TableExportOptions = {}): Promise<TableExportData> {
    await this.#viewApplied()
    if (this.groupDisplay !== 'report' || (options.scope ?? 'filtered') !== 'filtered') return super.getExportData(options)
    const tree = this.#reportTree()
    if (!tree) {
      if (this.#remoteGrouping) throw new Error(this.error || this.msg.t('remoteGroupLoading'))
      return super.getExportData(options)
    }
    const report = await this.#loadReport(tree, options)
    const sections = this.#reportSections(report, options.formatted ? 'formatted' : 'raw')
    return { columns: report.data.columns, rows: sections.flat().map((line) => line.cells) }
  }

  async #viewApplied() {
    if (this.isConnected)
      while (!(await this.updateComplete)) {
        /* Wait for the applied view. */
      }
  }

  /** The groups of the current records. An animated update still draws the rows it removes, which a report leaves out. */
  #reportTree(): GroupTree | undefined {
    const grouping = this.#grouping()
    return !grouping || this.dataSource || grouping.source === this.sortedRows ? grouping : this.#buildGroupTree(this.sortedRows, grouping.levels)
  }

  /** Fetches the records of `tree`. The view may change meanwhile, so the columns are read first. */
  async #loadReport(tree: GroupTree, options: TableExportOptions): Promise<Report> {
    const all = this.allColumns()
    const columns = options.columns ? options.columns.flatMap((id) => all.find((column) => columnKey(column) === id) ?? []) : this.resolvedColumns
    const remote = this.#remoteResult
    const data = await super.getExportData(options)
    // Opening a group or hiding a column leaves the records alone; other metadata or other rows do not.
    if (remote ? remote !== this.#remoteResult || data.rows.length !== remote.total : tree.source !== this.sortedRows)
      throw new Error(this.msg.t('remoteGroupRowsMismatch'))
    return { tree, data, columns, subset: Boolean(options.columns) }
  }

  /** `print` cells may hold templates; the others hold values or text for a file. */
  #reportSections({ tree, data, columns, subset }: Report, mode: 'raw' | 'formatted' | 'print') {
    const print = mode === 'print'
    // A chosen set of columns may leave out the one that carries the labels: another takes them, but never over a figure.
    const treeColumn = hierarchyColumn(subset ? this.resolvedColumns : columns)
    const labelColumn = columns.find((column) => treeColumn && columnKey(column) === columnKey(treeColumn)) ?? columns.find((column) => !column.summary)
    type Line = { kind: 'caption' | 'detail' | 'subtotal' | 'total'; cells: unknown[] }
    const figure = (column: TableColumnConfig, value: unknown, explicit = false): unknown => {
      if (value === null || value === undefined || value === '') return ''
      if (value instanceof Map && !print)
        return this.tallyEntries(column, value)
          .map(([entry, count]) => `${mode === 'raw' ? String(entry) : this.formatValue(column, entry)}: ${count}`)
          .join(', ')
      if (mode === 'raw') return value
      return Array.isArray(value) ? value.map((entry) => this.formatValue(column, entry)).join(', ') : this.formatAggregate(column, value, explicit)
    }
    const sections = tree.roots.map((root) => {
      const lines: Line[] = []
      const visit = (node: GroupNode) => {
        const label = print ? this.#groupLabel(node, tree) : this.#groupText(node, tree)
        lines.push({ kind: 'caption', cells: columns.map((_, index) => (index === 0 ? label : '')) })
        if (node.children.length) node.children.forEach(visit)
        else if (node.remote) {
          const { start, count } = node.remote
          for (let index = start; index < start + count; index++) lines.push({ kind: 'detail', cells: data.rows[index] })
        } else for (const index of node.rowIndices) lines.push({ kind: 'detail', cells: data.rows[index] })
        const values = subset && !node.remote ? this.#aggregateRows(this.#groupRows(node, tree), columns) : this.#groupSummary(node, tree)
        const subtotal = this.#subtotalLabel(node, label)
        lines.push({
          kind: 'subtotal',
          cells: columns.map((column) => (column === labelColumn ? (print ? subtotal : subtotal.join('')) : figure(column, values.get(columnKey(column))))),
        })
      }
      visit(root)
      return lines
    })
    if (this.summaryScope !== 'page' && this.hasSummary(columns)) {
      const { rows, values } = this.dataSource ? this.summaryData(columns) : { rows: tree.source, values: this.#aggregateRows(tree.source, columns) }
      const explicit = this.effectiveSummaryValues ?? {}
      const cells = columns.map((column) => {
        const key = columnKey(column)
        const given = Object.prototype.hasOwnProperty.call(explicit, key)
        const value = given ? explicit[key] : values.get(key)
        if (column.renderSummary && mode !== 'raw') {
          const content = column.renderSummary({ column, rows, value })
          const text = print ? content : plainText(content)
          if (text !== undefined) return text
        }
        const content = figure(column, value, given)
        return content === '' ? (column.summaryLabel ?? '') : content
      })
      sections.push([{ kind: 'total', cells }])
    }
    return sections
  }

  #printContainer?: HTMLDivElement
  #internals?: ElementInternals

  #showPrintTable(report: Report) {
    const { data, columns } = report
    const sections = this.#reportSections(report, 'print')
    const cells = columns.map((column, index) => ({ column, index, span: 1 }))
    const summary = this.summaryCells(columns)
    const container = this.ownerDocument.createElement('div')
    container.className = 'print-report'
    render(
      html`<table>
        <thead>
          <tr>
            ${data.columns.map((column, i) => html`<th scope="col" style=${styleMap({ textAlign: columns[i].align })}>${column.header}</th>`)}
          </tr>
        </thead>
        ${sections.map(
          (section) =>
            html`<tbody>
              ${section.map(
                (line) =>
                  html`<tr class=${line.kind}>
                    ${
                      line.kind === 'caption'
                        ? html`<th colspan=${columns.length}>${line.cells[0]}</th>`
                        : (line.kind === 'total' ? summary : cells).map(
                            ({ column, index, span }) =>
                              html`<td
                                colspan=${span}
                                style=${styleMap({ textAlign: line.kind === 'detail' ? column.align : (column.summaryAlign ?? column.align) })}
                              >
                                ${line.cells[index]}
                              </td>`,
                          )
                    }
                  </tr>`,
              )}
            </tbody>`,
        )}
      </table>`,
      container,
    )
    this.#clearPrint()
    this.#printContainer = container
    this.#internals ??= this.attachInternals()
    this.#internals.states.add('printing-report')
    this.renderRoot.append(container)
  }

  // Native beforeprint cannot await a data source. Local rows are already available synchronously.
  #beforePrint = () => {
    if (this.#printContainer || this.groupDisplay !== 'report' || this.dataSource) return
    const tree = this.#reportTree()
    if (!tree) return
    const columns = this.resolvedColumns
    const data = this.exportRecords(tree.source, columns, this.exportHeaders(columns), { formatted: true })
    this.#showPrintTable({ tree, data, columns, subset: false })
  }

  #clearPrint = () => {
    this.#printContainer?.remove()
    this.#internals?.states.delete('printing-report')
    this.#printContainer = undefined
  }

  /** Print all filtered records with repeating column headers. Remote reports need dataSource.exportRows for unloaded records. */
  async printReport(): Promise<void> {
    await this.#viewApplied()
    const tree = this.groupDisplay === 'report' && this.isConnected ? this.#reportTree() : undefined
    if (!tree) throw new Error('A connected report with loaded group metadata is required.')
    const report = await this.#loadReport(tree, { formatted: true })
    if (!this.isConnected) return
    this.#showPrintTable(report)
    this.ownerDocument.defaultView?.print()
  }

  override connectedCallback() {
    this.ownerDocument.defaultView?.addEventListener('beforeprint', this.#beforePrint)
    this.ownerDocument.defaultView?.addEventListener('afterprint', this.#clearPrint)
    super.connectedCallback()
    if (this.#remoteGrouping) this.requestUpdate()
  }

  override disconnectedCallback() {
    this.ownerDocument.defaultView?.removeEventListener('beforeprint', this.#beforePrint)
    this.ownerDocument.defaultView?.removeEventListener('afterprint', this.#clearPrint)
    this.#clearPrint()
    if (this.#remoteController) this.#resetGroupingSource()
    super.disconnectedCallback()
  }

  async #loadRemoteGroups() {
    const source = this.dataSource
    if (!this.isConnected || !source?.getGroups || !this.#remotePending || this.#remoteController) return
    const controller = new AbortController()
    this.#remoteController = controller
    const query = JSON.parse(JSON.stringify(this.sourceQuery())) as Omit<TableRemoteGroupsRequest, 'signal'>
    try {
      const result = await source.getGroups({ ...query, signal: controller.signal })
      if (controller.signal.aborted || this.#remoteController !== controller) return
      this.#remoteResult = validateRemoteGroups(result, query.groupBy)
      this.setRemoteTotal(result.total)
    } catch (error) {
      if (controller.signal.aborted || this.#remoteController !== controller) return
      this.error = error instanceof RemoteGroupMetadataError ? this.msg.t('remoteGroupInvalidMetadata') : error instanceof Error ? error.message : String(error)
      this.setRemoteTotal(0)
    } finally {
      if (this.#remoteController === controller) {
        this.#remoteController = undefined
        this.#remotePending = false
        this.requestUpdate()
      }
    }
  }

  protected override willUpdate(changed: PropertyValues) {
    const remote = this.#remoteGrouping
    const signature = remote ? JSON.stringify(this.sourceQuery()) : undefined
    if (signature !== this.#remoteQueryKey || (remote && this.#remoteSource !== this.dataSource)) {
      this.#resetGroupingSource()
      this.#remoteQueryKey = signature
      this.#remoteSource = remote ? this.dataSource : undefined
      this.#remotePending = remote
      this.error = ''
      this.resetRemoteRows()
    }
    super.willUpdate(changed)
    if (this.detailHeight > 0 && !this.#warnedDetail && this.#groupLevels().length) {
      this.#warnedDetail = true
      console.warn('[c2-group-table] detail-height is ignored while the rows are grouped (group-by).')
    }
    if (this.dataSource && this.#groupLevels().length && !this.#remoteGrouping && !this.#warnedGroupedSource) {
      this.#warnedGroupedSource = true
      console.warn(
        '[c2-group-table] group-by is ignored with a dataSource: the table only holds the rows it has fetched, so it cannot know every group. Group the rows yourself, or pass them in rows.',
      )
    }
  }

  protected override updated(changed: PropertyValues) {
    super.updated(changed)
    if (this.#remotePending) void this.#loadRemoteGroups()
    this.#measureHeaderHeight()
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'c2-group-table': GroupTable
  }
}
