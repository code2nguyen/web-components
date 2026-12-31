import { visit } from 'unist-util-visit'
import { compileSync } from '@mdx-js/mdx'
import * as changeCase from 'change-case'

// Inspiration from https://github.com/johnzanussi/astro-mdx-code-blocks/blob/main/src/remarkCodeBlock.ts
export const MDXCodeBlockRemark = () => {
  return function transformer(tree) {
    const visitor = function (node, index, parent) {
      if (node.lang && parent && index !== null) {
        const { lang, meta } = node
        try {
          let metaAttributes = {}
          if (!meta) {
            return
          }
          const metaMatches = Array.from(meta.matchAll(/([^=,;\s]+)=([^,;]+)/g))
          metaAttributes = metaMatches.reduce((accum, match) => {
            const [, key, value] = match
            return {
              ...accum,
              [key]: value,
            }
          }, {})

          if (metaAttributes.tag) {
            const code = node.value
            const uid = 'c2n-' + crypto.randomUUID()
            const style = extractStyle(code, uid)
            // A plain CodeBlock only displays its `code` prop, so the body is not compiled as MDX: that lets snippets
            // contain `{`/`}` (JS objects, CSS rules) that MDX would otherwise parse as expressions.
            const compiledCode = metaAttributes.tag === 'CodeBlock' ? [] : compileComponentCode(code, uid, metaAttributes.component)
            const props = {
              code: JSON.stringify(code),
              lang,
              uid,
              style,
              ...metaAttributes,
            }
            const attributes = Object.entries(props).map(([name, value]) => ({
              type: 'mdxJsxAttribute',
              name,
              value,
            }))

            const codeSnippetWrapper = {
              type: 'mdxJsxFlowElement',
              name: metaAttributes.tag,
              position: node.position,
              attributes,
              children: compiledCode,
              data: { _mdxExplicitJsx: true },
            }
            parent.children.splice(index, 1, codeSnippetWrapper)
          }
        } catch (error) {
          // Fail the build instead of silently rendering the fence as plain code.
          const line = node.position?.start?.line
          throw new Error(`MdxCodeBlock fence${line ? ` at line ${line}` : ''} (${meta}) could not be compiled as MDX: ${error.message}`, { cause: error })
        }
      }
    }
    visit(tree, 'code', visitor)
  }
}

function extractStyle(code, uid) {
  const reg = /<style>([^<]*)<\/style>/g
  const result = reg.exec(code)
  let style = result ? result[1] : ''
  return style
    ? `<style>
  ${scopeCss(style, `[data-uid="${uid}"]`)}
  </style>`
    : ''
}

// Scopes a fence's stylesheet to its example frame (the `[data-uid]` figure or usage section) by prefixing every
// selector with the frame as an ancestor, so a selector may start with a tag (`c2-chip.person`, `kbd`) as well as a
// class. Rules inside `@media`/`@supports`/`@container`/`@layer` are scoped too; `@keyframes`, `@font-face` and other
// at-rules are left as written. Comments are dropped.
export function scopeCss(css, scope) {
  css = css.replace(/\/\*[\s\S]*?\*\//g, '')
  let output = ''
  let index = 0
  while (index < css.length) {
    const open = css.indexOf('{', index)
    const semicolon = css.indexOf(';', index)
    // A statement at-rule (`@import …;`) before the next block.
    if (semicolon > -1 && (open === -1 || semicolon < open)) {
      output += css.slice(index, semicolon + 1)
      index = semicolon + 1
      continue
    }
    if (open === -1) {
      output += css.slice(index)
      break
    }
    const close = matchingBrace(css, open)
    const prelude = css.slice(index, open)
    const body = css.slice(open + 1, close)
    const leading = prelude.match(/^\s*/)[0]
    const selector = prelude.trim()
    if (/^@(media|supports|container|layer|document)\b/i.test(selector)) {
      output += `${leading}${selector} {${scopeCss(body, scope)}}`
    } else if (selector.startsWith('@')) {
      output += `${leading}${selector} {${body}}`
    } else {
      const scoped = splitSelectors(selector)
        .map((part) => (/^(:root|html|body)\b/.test(part) ? part : `${scope} ${part}`))
        .join(', ')
      output += `${leading}${scoped} {${body}}`
    }
    index = close + 1
  }
  return output
}

function matchingBrace(css, open) {
  let depth = 0
  for (let i = open; i < css.length; i++) {
    if (css[i] === '{') depth++
    else if (css[i] === '}' && --depth === 0) return i
  }
  return css.length
}

// Splits a selector list on its top-level commas, leaving those inside `:is()`/`:where()`/`:not()` alone.
function splitSelectors(selector) {
  const parts = []
  let depth = 0
  let start = 0
  for (let i = 0; i < selector.length; i++) {
    const char = selector[i]
    if (char === '(' || char === '[') depth++
    else if (char === ')' || char === ']') depth--
    else if (char === ',' && depth === 0) {
      parts.push(selector.slice(start, i).trim())
      start = i + 1
    }
  }
  parts.push(selector.slice(start).trim())
  return parts.filter(Boolean)
}

function compileComponentCode(code, uid, componentName) {
  let ast
  const markup = code.replace(/<style>([^<]*)<\/style>/g, '')
  compileSync(guardIndentation(markup), {
    format: 'mdx',
    outputFormat: 'program',
    jsx: false,
    development: false,
    remarkPlugins: [captureEsast],
  })

  function captureEsast() {
    return function (tree) {
      const clone = structuredClone(tree)
      ast = clone
    }
  }

  restoreIndentation(ast)
  unwrapParagraphs(ast)
  const hostComponent = changeComponentName(ast, uid, componentName, markup)
  if (hostComponent) {
    hostComponent.attributes = hostComponent.attributes || []
    hostComponent.attributes.push({
      type: 'mdxJsxAttribute',
      name: 'data-target-uid',
      value: uid,
    })
  }

  return ast.children
}

// MDX drops the spaces at the start of each line of an attribute that spans several, so the code or the YAML in it loses
// its indentation. They go through it as a character nobody writes, one for one, which keeps every offset right.
const INDENT = '\ue0ff'
export function guardIndentation(markup) {
  return markup.replace(/=(["'])([\s\S]*?)\1/g, (attribute) => attribute.replace(/\n +/g, (lead) => `\n${INDENT.repeat(lead.length - 1)}`))
}

export function restoreIndentation(node) {
  for (const part of [node, ...(node.attributes ?? [])]) if (typeof part.value === 'string') part.value = part.value.replaceAll(INDENT, ' ')
  node.children?.forEach(restoreIndentation)
}

// Fence bodies are markup, not prose, but MDX parses text on its own line inside a JSX element as a markdown
// paragraph, which would render `<p>` inside the component's light DOM (and pick up the site's prose styles).
// Replace every paragraph with its own children so multi-line markup renders exactly as authored.
function unwrapParagraphs(node) {
  if (!node.children) return
  node.children = node.children.flatMap((child) => {
    unwrapParagraphs(child)
    return child.type === 'paragraph' ? child.children : [child]
  })
}

// Everything Astro passes to an island arrives as a prop, and `@astrojs/lit` then decides between `setAttribute` and a
// direct property assignment with `name in Ctr.prototype` — the same test on the SSR side and on the hydration side.
// A fence is authored as HTML, so every one of its attributes has to reach the element as an attribute: a direct
// assignment hands over the raw string and skips the property's converter, so `rows='[…]'` lands as a string instead
// of an array, and the element is marked `defer-hydration` for a property that was never really set. Handing the name
// over capitalized misses that prototype check; `setAttribute` lowercases it again (attribute names are
// case-insensitive in HTML), so the element ends up with exactly the attribute the fence author wrote.
// Astro directives (`client:only`, `set:html`), `class` and `slot` are its own to interpret, so they are passed
// through. In particular, Astro must see `slot` to route the child into its parent component's named slot, where
// `@astrojs/lit` stamps it on the `<astro-island>` wrapper; capitalizing it would leave the wrapper in the parent's
// default slot even though the inner custom element eventually receives a lowercase attribute.
function asAttributeName(name) {
  if (name.includes(':') || name.startsWith('data-') || name === 'class' || name === 'slot') return name
  return name.charAt(0).toUpperCase() + name.slice(1)
}

// Client-only children must bypass Astro's renderer entirely. Even plain custom-element tags can be picked up by
// the Lit SSR renderer, losing non-reflected attributes and gaining defer-hydration without a child island to
// restore them. Raw HTML also keeps the children directly slotted, without nested astro-island wrappers.
// The parent module registers its child elements (e.g. accordion imports details).
// Tags that stay plain inside an island rather than becoming islands of their own: their parent's module
// registers them, and nesting an island per row would wrap every one in an element that breaks the parent's
// walk over its own children.
// These are structural/data children whose parent packages register them. Keeping them as plain custom
// elements avoids a nested Astro hydration boundary that can make a parent initialize before its definitions.
const NESTED_CHILD_TAGS = new Set(['c2-chart-series', 'c2-tab', 'c2-tree-item'])
// Tags that stay plain only as direct children of a given parent, because they are islands of their own elsewhere.
// `c2-chip-group` reads the size its chips and badges report, which only reaches it from a direct child.
// `c2-overflow-list` measures its children and builds menu rows from them; an `<astro-island>` wrapper is a
// zero-width `display: contents` box with no label (the buttons are registered by `chrome-modules.ts`, the rows by
// the list's own module).
// `c2-swipe-action` lays its actions out as flex items and clicks the outermost one on a full swipe, which a
// `display: contents` island wrapper defeats; `c2-button` and `c2-icon-button` are registered by `chrome-modules.ts`.
// A slotted child of an island needs no entry: Astro routes it into the island's named slot and `@astrojs/lit` puts
// the `slot` on its `<astro-island>` wrapper, the host's direct child (see `hasSlotAttribute` for the plain-tag case).
const NESTED_CHILDREN_OF = new Map([
  ['c2-chip-group', new Set(['c2-chip', 'c2-badge'])],
  ['c2-overflow-list', new Set(['c2-button', 'c2-icon-button', 'c2-link-button', 'c2-menu-item'])],
  ['c2-swipe-action', new Set(['c2-button', 'c2-icon-button'])],
])

function isNestedChild(tag, parentTag) {
  return NESTED_CHILD_TAGS.has(tag) || !!NESTED_CHILDREN_OF.get(parentTag)?.has(tag)
}

// Astro routes an island's `slot` into its parent's named slot only when that parent is a component (an island); under
// a plain tag (a nested child above) it extracts no slots and the `slot` never reaches the wrapper, so a slotted icon
// inside a nested `c2-button` lands in the label. Such a child stays plain as well.
function hasSlotAttribute(vnode) {
  return !!vnode.attributes?.some((attribute) => attribute.name === 'slot')
}

function changeComponentName(vnode, uid, componentName, markup, parentTag, parentNested = false) {
  const tag = vnode.name
  const nested = isNestedChild(tag, parentTag) || (parentNested && tag?.startsWith('c2-') && hasSlotAttribute(vnode))
  let mainComponent = componentName && vnode.name == componentName ? vnode : null
  const classAttributeIndex = vnode.attributes?.findIndex((item) => item.name == 'class')
  if (classAttributeIndex > -1) {
    const classAttribute = vnode.attributes[classAttributeIndex]
    classAttribute.value = classAttribute.value + ` ${uid}`
  }
  // A nested child is still rendered by Astro's Lit renderer on the server, which assigns any attribute whose name is a
  // property as that property; a non-reflected one (`c2-chart-series`'s `field`) then never reaches the HTML. So its
  // attributes are handed over capitalized as well, even though it does not become an island.
  if (nested) {
    for (const attribute of vnode.attributes ?? []) attribute.name = asAttributeName(attribute.name)
  }
  if (vnode.name?.startsWith('c2-') && !nested) {
    vnode.name = changeCase.pascalCase(vnode.name.replace('c2-', ''))
    vnode.attributes = vnode.attributes || []
    for (const attribute of vnode.attributes) attribute.name = asAttributeName(attribute.name)

    const clientDirective = vnode.attributes.find((item) => item.name.startsWith('client:'))
    if (!clientDirective) {
      vnode.attributes.push({
        type: 'mdxJsxAttribute',
        name: 'client:load',
        value: null,
      })
    } else if (clientDirective.name === 'client:only') {
      const first = vnode.children?.[0]
      const last = vnode.children?.at(-1)
      if (first && last) {
        const children = markup.slice(first.position.start.offset, last.position.end.offset)
        vnode.attributes.push({
          type: 'mdxJsxAttribute',
          name: 'set:html',
          value: children.replace(/\bclass=(['"])(.*?)\1/g, (_, quote, classes) => `class=${quote}${classes} ${uid}${quote}`),
        })
        vnode.children = []
      }
    }
    if (!componentName) mainComponent = vnode
  }
  if (vnode.children) {
    for (const item of vnode.children) {
      const hostNode = changeComponentName(item, uid, componentName, markup, tag, nested)
      if (!mainComponent && hostNode) {
        mainComponent = hostNode
      }
    }
  }
  return mainComponent
}
