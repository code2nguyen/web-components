import { Lexer, Marked, type Links, type Token } from 'marked'
import { mathExtensions, type MathMode } from './math-extension'

export interface LexOptions {
  breaks: boolean
  math: MathMode
}

export interface LexResult {
  /** Top-level blocks to render (spacing tokens dropped). */
  blocks: Token[]
  /** Reference definitions found in the whole document. */
  links: Links
}

const instances = new Map<string, Marked>()

/** marked configured once per option set; only its lexer is used, never its HTML renderer. */
function markedFor(options: LexOptions): Marked {
  const key = `${options.breaks}:${options.math}`
  let instance = instances.get(key)
  if (!instance) {
    instance = new Marked({ gfm: true, breaks: options.breaks, extensions: mathExtensions(options.math) })
    instances.set(key, instance)
  }
  return instance
}

/**
 * Lexes a document into top-level blocks, whose `raw` source the renderer memoizes on. `links` are reference
 * definitions the source may use besides its own: a part of a document is lexed with those of the whole.
 */
export function lexBlocks(source: string, options: LexOptions, links?: Links): LexResult {
  const lexer = new Lexer(markedFor(options).defaults)
  if (links) Object.assign(lexer.tokens.links, links)
  const tokens = lexer.lex(source)
  return { blocks: tokens.filter((token) => token.type !== 'space' && token.type !== 'def'), links: { ...tokens.links } }
}
