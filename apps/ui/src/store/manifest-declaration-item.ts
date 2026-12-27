export interface CSSDeclarationItem {
  cssVariable: string
  type: string
  blocks: string[]
  property: string
  default?: string
  value?: string
  description?: string
}

export interface AttributeDeclarationItem {
  name: string
  type: string
  default?: string
  value?: string
  description?: string
  /** JSON data (`rows`, `items`, `nodes`…), edited in the inspector's Data tab rather than as a prop. */
  data?: boolean
}

/** What only a script can use: a property without an attribute, or a method. */
export interface ScriptDeclarationItem {
  kind: 'property' | 'method'
  name: string
  type?: string
  description?: string
  readonly?: boolean
}

export interface EventDeclarationItem {
  name: string
  type: string
  description?: string
}

export interface SlotDeclarationItem {
  name: string
  description?: string
}

export interface CSSPartDeclarationItem {
  name: string
  description?: string
}

export interface ComponentManifest {
  host: {
    w?: string
    h?: string
  }
  cssProperties: CSSDeclarationItem[]
  allCssProperties: CSSDeclarationItem[]
  internalComponents: string[]
  slotComponents: string[]
  attributes: AttributeDeclarationItem[]
  slots: SlotDeclarationItem[]
  events: EventDeclarationItem[]
  cssParts: CSSPartDeclarationItem[]
  /** Properties without an attribute, and methods. */
  script: ScriptDeclarationItem[]
  description?: string
  tagName: string
  /** Other custom elements declared by the same package (e.g. `c2-tab` for `c2-tabs`), shown on the same API page. */
  siblingTags: string[]
}

export type StudioManifest = Pick<
  ComponentManifest,
  'host' | 'tagName' | 'attributes' | 'cssProperties' | 'allCssProperties' | 'internalComponents' | 'slotComponents'
>

export interface ComponentManifests {
  [tagName: string]: ComponentManifest
}

export interface GroupedCssVariables {
  level: number
  groupName: string
  groups: string[]
  cssProperties: CSSDeclarationItem[]
  subGroups: GroupedCssVariables[]
}

export interface FlattenGroupedCssVariable {
  level: number
  groupName: string
  fullGroupName: string
  cssProperty?: CSSDeclarationItem
}
