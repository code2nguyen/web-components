import { defineMessages } from '@c2n/core/localize.js'

const en = {
  vennDiagram: 'Venn diagram',
  vennSummary: (sets: string) => `Venn diagram of ${sets}`,
  /** Name of the region that only one set covers, in `c2-overlap-chart`. */
  vennOnly: (set: string) => `${set} only`,
  /** Name of a region several sets cover: the set names joined. */
  vennJoined: (sets: string) => sets,
  /** Error state of a Venn diagram given too many sets. */
  vennTooMany: (max: number, count: number) => `A Venn diagram shows at most ${max} sets; this one has ${count}.`,
  /** Terms of `c2-overlap-chart`'s tooltip and of its regions table. */
  vennRegion: 'Region',
  vennMembers: 'Members',
  /** Announced for the set the keyboard is on: its name, how many members, their share of the whole. */
  vennFocusedSet: (set: string, count: string, share: string) => `${set}: ${count} members, ${share}`,
  /** Announced for the region the keyboard is on: its name, its size, its share of the whole. */
  vennFocusedRegion: (region: string, count: string, share: string) => `${region}: ${count}, ${share}`,
  vennShare: 'Share',
  vennShareOfTotal: 'Share of total',
  vennInNoOtherSet: 'In no other set',
  vennInThisRegion: 'In this region',
  vennInAllOfThese: 'In all of these',
  vennSetTotal: 'Set total',
  /** Tooltip line naming the visible sets a region is outside of, `{0}` being them as a list ("A or B"). */
  vennNotIn: (sets: string) => `Not in ${sets}`,
}

/**
 * The overlap chart's interface text in English, under the name every chart shares: an app translates it with the other
 * messages of `chart`.
 */
export const overlapMessages = defineMessages('chart', en)
