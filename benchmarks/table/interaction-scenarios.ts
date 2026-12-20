import type { Scenario } from './scenarios.ts'

export type Interaction =
  | { kind: 'verticalScroll' | 'horizontalScroll'; delta: number }
  | { kind: 'sort'; direction: 'asc' | 'desc' | 'none' }
  | { kind: 'filter'; fraction: number | null }
  | { kind: 'visibility' | 'schema'; visible: boolean }
  | { kind: 'resize'; width: number }

export const keys = { filter: 'F2', visibility: 'F3', schema: 'F4', resize: 'F6' } as const

export function interactionPlan(scenario: Scenario): Interaction[] {
  const wheel = (kind: 'verticalScroll' | 'horizontalScroll'): Interaction[] => [480, 480, 480, -480, -480, -480].map((delta) => ({ kind, delta }))
  const repeat = (actions: Interaction[]) => [...actions, ...actions]
  return [
    ...repeat(wheel('verticalScroll')),
    ...(scenario.mode === 'wide' ? repeat(wheel('horizontalScroll')) : []),
    ...repeat((['asc', 'desc', 'none', 'asc', 'desc', 'none'] as const).map((direction) => ({ kind: 'sort' as const, direction }))),
    ...repeat([0.25, 0.75, null, 0.25, 0.75, null].map((fraction) => ({ kind: 'filter' as const, fraction }))),
    ...repeat([false, true, false, true, false, true].map((visible) => ({ kind: 'visibility' as const, visible }))),
    ...repeat([false, true, false, true, false, true].map((visible) => ({ kind: 'schema' as const, visible }))),
    ...repeat([210, 150, 210, 150, 210, 150].map((width) => ({ kind: 'resize' as const, width }))),
  ]
}

export function interactionLabel(action: Interaction) {
  switch (action.kind) {
    case 'verticalScroll':
      return action.delta > 0 ? 'Scroll down' : 'Scroll up'
    case 'horizontalScroll':
      return action.delta > 0 ? 'Scroll right' : 'Scroll left'
    case 'sort':
      return action.direction === 'none' ? 'Clear sort' : `Sort ${action.direction}`
    case 'filter':
      return action.fraction == null ? 'Clear filter' : `Filter score ≥ ${action.fraction * 100}%`
    case 'visibility':
      return action.visible ? 'Show column' : 'Hide column'
    case 'schema':
      return action.visible ? 'Add column' : 'Remove column'
    case 'resize':
      return action.width === 150 ? 'Restore width' : 'Expand column'
  }
}
