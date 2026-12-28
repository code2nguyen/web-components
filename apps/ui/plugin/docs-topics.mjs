import { basename } from 'node:path'
import { COMPONENT_TOPICS } from '../src/data/component-topics.mjs'

/** The text of a heading, whatever is inside it (inline code, emphasis), with straight apostrophes. */
const plain = (value) => value.replaceAll('\u2019', "'").trim()
export const headingText = (node) => plain(node.value ?? (node.children ?? []).map(headingText).join(''))

// ---- Conditions -----------------------------------------------------------------------------------------------------
//
// Astro renders what is inside a component before the component decides to show it, islands included, and an island in
// what is then dropped takes the page's hydration script with it. So a part of a page that depends on what the page passes
// to `<Content>` gets a `$when` condition, which `When` turns into a condition around the part in the compiled MDX.

const props = (name) => ({
  type: 'MemberExpression',
  computed: false,
  optional: false,
  object: { type: 'Identifier', name: 'props' },
  property: { type: 'Identifier', name },
})
const literal = (value) => ({ type: 'Literal', value, raw: JSON.stringify(value) })
/** `props.topic === "<name>"` */
const topicIs = (name) => ({ type: 'BinaryExpression', operator: '===', left: props('topic'), right: literal(name) })
/** `!props.only`, a page that shows the whole gallery. */
const whole = () => ({ type: 'UnaryExpression', operator: '!', prefix: true, argument: props('only') })
/** `!props.only || props.only.includes("<label>")` */
const wholeOr = (label) => ({
  type: 'LogicalExpression',
  operator: '||',
  left: whole(),
  right: {
    type: 'CallExpression',
    optional: false,
    callee: { type: 'MemberExpression', computed: false, optional: false, object: props('only'), property: { type: 'Identifier', name: 'includes' } },
    arguments: [literal(label)],
  },
})
const expressionAttribute = (name, expression) => ({
  type: 'mdxJsxAttribute',
  name,
  value: {
    type: 'mdxJsxAttributeValueExpression',
    value: '',
    data: { estree: { type: 'Program', sourceType: 'module', comments: [], body: [{ type: 'ExpressionStatement', expression }] } },
  },
})

/** Recma plugin: `_jsx(Card, { $when: test, …props })` becomes `test ? _jsx(Card, { …props }) : null`. */
export const When = () => (program) => {
  const visit = (node) => {
    if (Array.isArray(node)) return node.map(visit)
    if (!node || typeof node !== 'object' || typeof node.type !== 'string') return node
    for (const key of Object.keys(node)) node[key] = visit(node[key])
    if (node.type !== 'CallExpression' || !/^_jsx/.test(node.callee.name ?? '')) return node
    const given = node.arguments[1]?.properties
    const at = given?.findIndex((property) => property.key?.name === '$when' || property.key?.value === '$when') ?? -1
    if (at === -1) return node
    const [{ value: test }] = given.splice(at, 1)
    return { type: 'ConditionalExpression', test, consequent: node, alternate: { type: 'Literal', value: null, raw: 'null' } }
  }
  visit(program)
}

// ---- Topics ---------------------------------------------------------------------------------------------------------

const element = (name, attributes, children = []) => ({ type: 'mdxJsxFlowElement', name, attributes, children })
const attribute = (name, value) => ({ type: 'mdxJsxAttribute', name, value })

/**
 * Sorts the sections of a component split into topics (`src/data/component-topics.mjs`) into one
 * `<Topic>` each, so a page renders only the topic it passes to `<Content topic="…">`. The
 * live examples of a section go after its first paragraph. Runs after `DocsPageOrder`, which makes the sections titles
 * of depth 2; what comes before them is the topics `start` (the usage example and the import) and `about` (the text).
 *
 * The page of a family of components (`content/overviews/`) is all topics: nothing comes before its sections.
 */
export const DocsTopics =
  (topicsOf = COMPONENT_TOPICS) =>
  (tree, file) => {
    const [, collection] = /[\\/]content[\\/](components|overviews)[\\/]/.exec(file.path ?? '') ?? []
    if (!collection) return
    const component = basename(file.path, '.mdx')
    const topics = topicsOf[component]
    if (!topics) return

    const setup = []
    const sections = new Map([['', []]])
    let current = ''
    for (const node of tree.children) {
      if (node.type === 'mdxjsEsm') setup.push(node)
      else {
        if (node.type === 'heading' && node.depth === 2) {
          current = headingText(node)
          sections.set(current, [])
        }
        sections.get(current).push(node)
      }
    }
    const take = (title) => {
      const nodes = sections.get(plain(title))
      if (!nodes) throw new Error(`component-topics.mjs: ${component}.mdx has no section "${title}"`)
      sections.delete(plain(title))
      return nodes
    }
    const topic = (name, children) => element('Topic', [expressionAttribute('$when', topicIs(name))], children)

    const intro = take('')
    const opening = collection === 'components' ? [topic('start', [...intro, ...take('Usage'), ...take('Import')]), topic('about', take('About'))] : []
    if (!opening.length && intro.length) throw new Error(`${component}.mdx: every text of an overview is in a section`)
    const pages = topics.map(({ id, sections: listed }) =>
      topic(
        id,
        listed.flatMap(({ title, examples = [] }) => {
          const nodes = take(title)
          if (!examples.length) return nodes
          const after = nodes.findIndex((node) => node.type === 'paragraph') + 1
          return [
            ...nodes.slice(0, after),
            element('TopicExamples', [attribute('component', component), attribute('labels', JSON.stringify(examples))]),
            ...nodes.slice(after),
          ]
        }),
      ),
    )
    if (sections.size) throw new Error(`component-topics.mjs: no topic of ${component} names the section "${[...sections.keys()].join('", "')}"`)
    tree.children = [...setup, ...opening, ...pages]
  }

/**
 * Lets a page borrow some cards of a gallery, `<Content only={labels} />`: the other cards and the plain code of the page
 * are left out, and the grids around the cards are told (`only`) that they are not in a gallery.
 */
export const GalleryCards = () => (tree, file) => {
  if (!/[\\/]content[\\/]gallery[\\/]/.test(file.path ?? '')) return
  const walk = (node) => {
    if (node.type === 'mdxJsxFlowElement') {
      const label = node.attributes.find(({ name }) => name === 'label')?.value
      if (node.name === 'MdxCodeBlock') node.attributes.push(expressionAttribute('$when', label ? wholeOr(label) : whole()))
      if (node.name === 'CodeBlock') node.attributes.push(expressionAttribute('$when', whole()))
      if (node.name === 'GalleryGrid') node.attributes.push(expressionAttribute('only', props('only')))
    }
    node.children?.forEach(walk)
  }
  walk(tree)
}
