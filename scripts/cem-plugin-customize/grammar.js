/**
 * The composition grammar: what one element expects of another, written as JSDoc tags on the element's class and
 * parsed here into the `grammar` field of its manifest declaration (docs/planning/COMPOSITION-GRAMMAR.md).
 *
 *   @accepts <slot> <match> [count] [closed] [- note]      what goes inside, per `slot="…"` value (`default` for none)
 *                                                          (a count of 0 takes away what a superclass accepts)
 *   @parent <tag> [| <tag>…] [slot] [depth=<n>]            the container an element does nothing without
 *   @provides <protocol>   @consumes <protocol>            a runtime contract; mostly detected, see `detectProtocols`
 *   @reads <attribute> on <child | descendant> [slot] [max=<n>]   an attribute a container reads off its content,
 *                                                          and on how many elements at most it means something
 *   @references <attribute> <match> [requires <a>=<v>]     an attribute that names another element's id
 *   @avoids <match> [on child | descendant] - <reason>     content that works and is usually a mistake (a design
 *                                                          rule, not a refusal); `descendant` when not said
 *
 * `match` is one or more alternatives joined by `|`: a tag (`c2-tab`), `protocol:<name>`, `native:<element>`,
 * `category:<name>` or `*` for any content. A line that does not parse throws, naming the tag and the reason, so a
 * typo fails the package's build instead of leaving a rule out of the registry.
 */

const COUNT = /^(?:\*|\d+|\d+\.\.(?:\d+|\*))$/
const NAME = /^[a-z][a-z0-9-]*$/
const TAG = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)+$/

const fail = (tag, text, reason) => {
  throw new Error(`@${tag} ${text}: ${reason}`)
}

/** `1`, `0..1`, `1..*`, `*` → `{ min, max }`, `max: null` for no limit. */
function parseCount(token) {
  if (token === '*') return { min: 0, max: null }
  const [low, high] = token.split('..')
  if (high === undefined) return { min: Number(low), max: Number(low) }
  return { min: Number(low), max: high === '*' ? null : Number(high) }
}

/** One alternative of a match: a tag, `protocol:x`, `native:x`, `category:x` or `*`. */
function parseAlternative(token, tag, text) {
  if (token === '*') return { any: true }
  const scoped = /^(protocol|native|category):(.+)$/.exec(token)
  if (scoped) {
    // A category is the docs site's name for a group ("Data display"), so it may hold spaces written as hyphens.
    if (!NAME.test(scoped[2])) fail(tag, text, `"${scoped[2]}" is not a ${scoped[1]} name`)
    return { [scoped[1]]: scoped[2] }
  }
  if (TAG.test(token)) return { tag: token }
  return fail(tag, text, `"${token}" is not a tag, protocol:<name>, native:<element>, category:<name> or *`)
}

/**
 * Reads `a | b | c` from the front of `tokens` and returns the alternatives with the tokens left over. The `|` may
 * touch its neighbours or stand alone, so the tokens are rejoined first.
 */
function takeMatch(tokens, tag, text) {
  const alternatives = []
  let index = 0
  let expectAlternative = true
  while (index < tokens.length) {
    const token = tokens[index]
    if (token === '|') {
      if (expectAlternative) fail(tag, text, 'a "|" with nothing before it')
      expectAlternative = true
      index++
      continue
    }
    if (!expectAlternative) break
    alternatives.push(parseAlternative(token, tag, text))
    expectAlternative = false
    index++
  }
  if (alternatives.length === 0) fail(tag, text, 'no match given')
  if (expectAlternative) fail(tag, text, 'a "|" with nothing after it')
  return { match: alternatives, rest: tokens.slice(index) }
}

/** Splits on whitespace, with every `|` a token of its own, and a trailing ` - note` taken off first. */
function tokenize(text) {
  const [body, ...note] = text.split(/\s+-\s+/)
  return { tokens: body.replaceAll('|', ' | ').trim().split(/\s+/).filter(Boolean), note: note.join(' - ').trim() || undefined }
}

export function parseAccepts(text) {
  const { tokens, note } = tokenize(text)
  const slot = tokens.shift()
  if (!slot || !NAME.test(slot)) fail('accepts', text, 'starts with the slot name (`default` for content with no slot attribute)')
  const closed = tokens.at(-1) === 'closed'
  if (closed) tokens.pop()
  // `default *` is "any content"; `default c2-tab *` is "any number of c2-tab": a count needs a match before it.
  const last = tokens.at(-1) ?? ''
  const counted = tokens.length > 1 && COUNT.test(last) && tokens.at(-2) !== '|'
  const count = counted ? parseCount(tokens.pop()) : { min: 0, max: null }
  if (count.max !== null && count.max < count.min) fail('accepts', text, 'the count ends below where it starts')
  const { match, rest } = takeMatch(tokens, 'accepts', text)
  if (rest.length) fail('accepts', text, `"${rest.join(' ')}" is not understood (expected a count, then "closed")`)
  return { slot, match, ...count, ...(closed ? { closed: true } : {}), ...(note ? { note } : {}) }
}

export function parseParent(text) {
  const { tokens } = tokenize(text)
  const { match, rest } = takeMatch(tokens, 'parent', text)
  if (match.some((alternative) => !alternative.tag)) fail('parent', text, 'a parent is a tag')
  const parent = { tags: match.map((alternative) => alternative.tag) }
  for (const token of rest) {
    const depth = /^depth=(\d+)$/.exec(token)
    if (depth) parent.depth = Number(depth[1])
    else if (NAME.test(token) && parent.slot === undefined && parent.depth === undefined) parent.slot = token
    else fail('parent', text, `"${token}" is not understood (expected a slot name, then depth=<n>)`)
  }
  return parent
}

export function parseProtocol(tag, text) {
  const name = text.trim()
  if (!NAME.test(name)) fail(tag, text, 'expects one protocol name')
  return name
}

export function parseReads(text) {
  const { tokens } = tokenize(text)
  const [attribute, on, where, ...rest] = tokens
  if (!attribute || !NAME.test(attribute)) fail('reads', text, 'starts with the attribute name')
  if (on !== 'on' || (where !== 'child' && where !== 'descendant')) fail('reads', text, 'expects "on child" or "on descendant" after the attribute')
  const read = { attribute, on: where }
  for (const token of rest) {
    const max = /^max=(\d+)$/.exec(token)
    if (max && Number(max[1]) > 0) read.max = Number(max[1])
    else if (NAME.test(token) && read.slot === undefined && read.max === undefined) read.slot = token
    else fail('reads', text, `"${token}" is not understood (expected a slot name, then max=<n>)`)
  }
  return read
}

export function parseAvoids(text) {
  const { tokens, note } = tokenize(text)
  if (!note) fail('avoids', text, 'needs its reason after " - ": the reason is what the finding tells the developer')
  const { match, rest } = takeMatch(tokens, 'avoids', text)
  if (match.some((alternative) => alternative.any)) fail('avoids', text, '"*" would discourage all content')
  if (rest.length && (rest.length !== 2 || rest[0] !== 'on' || (rest[1] !== 'child' && rest[1] !== 'descendant')))
    fail('avoids', text, `"${rest.join(' ')}" is not understood (expected "on child" or "on descendant")`)
  return { match, on: rest[1] ?? 'descendant', reason: note }
}

export function parseReferences(text) {
  const { tokens } = tokenize(text)
  const attribute = tokens.shift()
  if (!attribute || !NAME.test(attribute)) fail('references', text, 'starts with the attribute name')
  const { match, rest } = takeMatch(tokens, 'references', text)
  const reference = { attribute, match }
  if (rest.length) {
    if (rest[0] !== 'requires' || rest.length < 2) fail('references', text, `"${rest.join(' ')}" is not understood (expected "requires <attribute>=<value>")`)
    reference.requires = {}
    for (const pair of rest.slice(1)) {
      const parsed = /^([a-z][a-z0-9-]*)=(.+)$/.exec(pair)
      if (!parsed) fail('references', text, `"${pair}" is not <attribute>=<value>`)
      reference.requires[parsed[1]] = parsed[2]
    }
  }
  return reference
}

/** `selectedTabContext` → `selected-tab`. */
const protocolOf = (contextName) =>
  contextName
    .replace(/Context$/, '')
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
    .toLowerCase()

/**
 * The protocols a class takes part in, read from its source: `@provide({ context: xContext })`,
 * `@consume({ context: xContext })`, `new ContextConsumer(this, { context: xContext })` and the field protocol's
 * own consumer, `new FieldContextConsumer(`. A protocol the code enters another way (the field's provider listens
 * for the consumer's connect event) needs a written `@provides` or `@consumes`.
 */
export function detectProtocols(source) {
  const provides = new Set()
  const consumes = new Set()
  for (const match of source.matchAll(/@provide\(\s*\{\s*context:\s*([A-Za-z0-9_$]+)/g)) provides.add(protocolOf(match[1]))
  for (const match of source.matchAll(/@consume\(\s*\{\s*context:\s*([A-Za-z0-9_$]+)/g)) consumes.add(protocolOf(match[1]))
  for (const match of source.matchAll(/new ContextConsumer\(\s*this\s*,\s*\{\s*context:\s*([A-Za-z0-9_$]+)/g)) consumes.add(protocolOf(match[1]))
  if (/new FieldContextConsumer\(/.test(source)) consumes.add('field')
  return { provides: [...provides], consumes: [...consumes] }
}

/**
 * The grammar of one class: its JSDoc tags (`{ name, text }`, in source order) plus what its source shows. Returns
 * `undefined` for a class that says nothing.
 *
 * Two checks keep the tags true. A `@slotcomponent <tag>` (what the docs demo and `composition.slotted` read) needs
 * an `@accepts` line naming that tag, which says in which slot: the two lists cannot drift apart. And a written
 * `@provides` or `@consumes` is refused when the source already shows it, so a written one always means "the code
 * enters this protocol in a way the detection cannot see", and stays the exception.
 */
export function grammarOf(tags, source = '') {
  const grammar = {}
  const add = (key, value) => (grammar[key] ??= []).push(value)
  const { provides, consumes } = detectProtocols(source)
  for (const name of provides) add('provides', name)
  for (const name of consumes) add('consumes', name)
  const legacy = []
  for (const { name, text: comment } of tags) {
    // A grammar tag is one line: JSDoc hands a tag every paragraph up to the next tag, which is prose, not grammar.
    const text = comment.split('\n')[0].trim()
    if (name === 'accepts') add('accepts', parseAccepts(text))
    else if (name === 'parent') add('parents', parseParent(text))
    else if (name === 'reads') add('reads', parseReads(text))
    else if (name === 'references') add('references', parseReferences(text))
    else if (name === 'avoids') add('avoids', parseAvoids(text))
    else if (name === 'provides' || name === 'consumes') {
      const protocol = parseProtocol(name, text)
      const detected = name === 'provides' ? provides : consumes
      if (detected.includes(protocol)) fail(name, text, 'the source already shows this, so the tag is detected: remove it')
      if (!grammar[name]?.includes(protocol)) add(name, protocol)
    } else if (name === 'slotcomponent' && TAG.test(text)) legacy.push(text)
  }
  const named = new Set((grammar.accepts ?? []).flatMap((accept) => accept.match.map((alternative) => alternative.tag)))
  for (const tag of legacy) {
    if (!named.has(tag)) fail('slotcomponent', tag, `no @accepts line names it: add "@accepts <slot> ${tag}" (\`default\` for content with no slot attribute)`)
  }
  return Object.keys(grammar).length ? grammar : undefined
}
