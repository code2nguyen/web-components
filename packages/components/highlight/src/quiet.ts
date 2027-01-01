import type { Highlight } from './highlight.js'

/** The highlights whose next current match is marked where it stands, without scrolling to it. Set by the find bar. */
export const quiet = new WeakSet<Highlight>()
