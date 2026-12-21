import type { TableRemoteGroup, TableRemoteGroupField, TableRemoteGroupsResult } from './table-types.js'

export class RemoteGroupMetadataError extends Error {}

/** Validate ranges before they can address the row source or enter the virtualizer. */
export function validateRemoteGroups(result: TableRemoteGroupsResult, levels: TableRemoteGroupField[]): TableRemoteGroupsResult {
  const keys = new Set<string>()
  const fail = () => {
    throw new RemoteGroupMetadataError()
  }
  if (!Number.isSafeInteger(result?.total) || result.total < 0 || !Array.isArray(result.groups)) fail()
  const validate = (groups: TableRemoteGroup[], start: number, count: number, level: number): { eligible: number; known: Set<string> } => {
    let next = start
    let eligible = 0
    const known = new Set<string>()
    for (const group of groups) {
      if (
        !group ||
        typeof group.key !== 'string' ||
        !group.key ||
        keys.has(group.key) ||
        group.field !== levels[level]?.field ||
        group.start !== next ||
        !Number.isSafeInteger(group.count) ||
        group.count < 0 ||
        !Number.isSafeInteger(group.selectableCount) ||
        group.selectableCount < 0 ||
        group.selectableCount > group.count ||
        !group.summary ||
        typeof group.summary !== 'object' ||
        Array.isArray(group.summary)
      )
        fail()
      keys.add(group.key)
      if (
        group.selectableKeys !== undefined &&
        (!Array.isArray(group.selectableKeys) ||
          group.selectableKeys.length !== group.selectableCount ||
          new Set(group.selectableKeys).size !== group.selectableCount ||
          group.selectableKeys.some((key) => typeof key !== 'string'))
      )
        fail()
      const explicit = group.selectableKeys ? new Set(group.selectableKeys) : undefined
      let childKeys: Set<string> | undefined
      if (level + 1 < levels.length) {
        if (!Array.isArray(group.children)) fail()
        const child = validate(group.children!, group.start, group.count, level + 1)
        if (child.eligible !== group.selectableCount) fail()
        childKeys = child.known
        if (explicit && [...childKeys].some((key) => !explicit.has(key))) fail()
      } else if (group.children !== undefined && (!Array.isArray(group.children) || group.children.length)) fail()
      for (const key of explicit ?? childKeys ?? []) {
        if (known.has(key)) fail()
        known.add(key)
      }
      next += group.count
      eligible += group.selectableCount
      if (!Number.isSafeInteger(next)) fail()
    }
    if (next !== start + count) fail()
    return { eligible, known }
  }
  validate(result.groups, 0, result.total, 0)
  return result
}
