/* oxlint-disable no-case-declarations */
import { eventBehavior } from './events.js'
import { grammarOf } from './grammar.js'

export function customLitCemPlugin() {
  const partDescription = (name) => `Shadow DOM styling hook for the ${name.replaceAll('-', ' ')} element.`
  // Classes tagged `@owntemplate` extend a component but draw a template of their own (`c2-image-uploader` over
  // `c2-upload`): the superclass's slots, CSS parts and CSS variables do not reach their shadow DOM, so the manifest
  // keeps only what the class documents itself. Members, attributes and events are still inherited.
  // Declaration → the slot, CSS part and CSS variable names it documents itself, taken before inheritance.
  const ownTemplates = new Map()
  const instanceFields = new Map()
  const ownEvents = new Map()

  return {
    // Make sure to always give your plugins a name, this helps when debugging
    name: 'custom-lit-cem-plugin',
    // Runs for each module
    analyzePhase({ ts, node, moduleDoc }) {
      switch (node.kind) {
        case ts.SyntaxKind.ClassDeclaration:
          const className = node.name.getText()
          const classDeclaration = moduleDoc.declarations.find((declaration) => declaration.name === className)
          if (!classDeclaration) break
          // Lit removes styles and properties by name, including instance fields such as spreadsheet.styles.
          const fields = classDeclaration.members?.filter((item) => item.kind === 'field' && !item.static && ['styles', 'properties'].includes(item.name))
          if (fields?.length) instanceFields.set(classDeclaration, fields)
          // Keep the generic declaration alongside parameter and return types that refer to it.
          for (const member of node.members ?? []) {
            if (!member.typeParameters?.length || !ts.isMethodDeclaration(member)) continue
            const method = classDeclaration.members?.find((item) => item.kind === 'method' && item.name === member.name.getText())
            if (method && !method.privacy && !method.name.startsWith('#')) method.typeParameters = member.typeParameters.map((parameter) => parameter.getText())
          }
          // Every tag of the class, for the composition grammar (`grammar.js`): what the element accepts, where it
          // belongs, the protocols it shares and the attributes it reads or resolves.
          const grammarTags = []
          node.jsDoc?.forEach((jsDoc) => {
            jsDoc.tags?.forEach((tag) => {
              grammarTags.push({ name: tag.tagName.getText(), text: (ts.getTextOfJSDocComment?.(tag.comment) ?? String(tag.comment ?? '')).trim() })
              if (tag.tagName.getText() === 'internalcomponent') {
                classDeclaration.internalComponents = classDeclaration.internalComponents ?? []
                classDeclaration.internalComponents.push(tag.comment)
              } else if (tag.tagName.getText() === 'slotcomponent') {
                classDeclaration.slotComponents = classDeclaration.slotComponents ?? []
                classDeclaration.slotComponents.push(tag.comment)
              } else if (tag.tagName.getText() === 'owntemplate') {
                ownTemplates.set(classDeclaration, undefined)
              }
            })
          })

          // The analyzer handles @csspart, but most c2n components already declare literal `part` attributes in
          // their Lit templates. Keep the manifest synchronized with those real hooks instead of requiring a second
          // hand-maintained list. Explicit @csspart descriptions win when present.
          const source = node.getText()
          // A base class gets its grammar too: the registry reads it along the superclass chain of each element.
          try {
            const grammar = grammarOf(grammarTags, source)
            if (grammar) classDeclaration.grammar = grammar
          } catch (error) {
            throw new Error(`${className} (${moduleDoc.path}): ${error.message}`, { cause: error })
          }
          const names = new Set()
          for (const match of source.matchAll(/(?<![\w-])part\s*=\s*"([^"]+)"/g)) {
            for (const name of match[1].split(/\s+/)) if (/^[a-z][a-z0-9-]*$/.test(name)) names.add(name)
          }
          for (const match of source.matchAll(/(?<![\w-])part\s*=\s*\$\{([^}]+)\}/g)) {
            for (const quoted of match[1].matchAll(/['"]([^'"]+)['"]/g)) {
              // A conditional binding can contain quoted comparison values that are not part names, e.g.
              // `part=${state === 'ready' ? 'editor' : nothing}`. Only collect strings that can contribute to the
              // binding's result; otherwise `ready` would be documented as a CSS part that never exists.
              const before = match[1].slice(0, quoted.index)
              if (/(?:===|!==|==|!=)\s*$/.test(before)) continue
              for (const name of quoted[1].split(/\s+/)) if (/^[a-z][a-z0-9-]*$/.test(name)) names.add(name)
            }
          }
          if (names.size) {
            classDeclaration.cssParts = classDeclaration.cssParts ?? []
            for (const name of names) {
              if (!classDeclaration.cssParts.some((part) => part.name === name)) {
                classDeclaration.cssParts.push({ name, description: partDescription(name) })
              }
            }
          }
      }
    },
    // Runs once for the whole package, after inheritance has been applied.
    packageLinkPhase({ customElementsManifest }) {
      // Bind the contract to the concrete element after inheritance (e.g. tier-editor vs key-value-editor).
      for (const mod of customElementsManifest.modules) {
        for (const declaration of mod.declarations ?? []) {
          for (const field of instanceFields.get(declaration) ?? []) {
            declaration.members ??= []
            if (!declaration.members.some((item) => item.name === field.name && !item.static)) declaration.members.push(field)
          }
          if (!declaration.tagName || !declaration.events) continue
          declaration.events = declaration.events.map((inherited) => {
            // The analyzer can overwrite a subclass's more specific payload (e.g. matrix-board card-move).
            const event = ownEvents.get(declaration)?.get(inherited.name) ?? inherited
            const behavior = eventBehavior(declaration.tagName, event)
            return behavior ? { ...event, behavior } : event
          })
        }
      }
      for (const [declaration, own] of ownTemplates) {
        for (const key of ['slots', 'cssParts', 'cssProperties']) {
          if (!declaration[key]) continue
          declaration[key] = declaration[key].filter((entry) => own?.has(`${key}:${entry.name}`))
          for (const entry of declaration[key]) delete entry.inheritedFrom
          if (declaration[key].length === 0) delete declaration[key]
        }
      }
    },
    // Runs once per module, after every analyze phase.
    moduleLinkPhase({ moduleDoc }) {
      for (const declaration of moduleDoc.declarations ?? []) {
        if (ownTemplates.has(declaration)) {
          const keys = ['slots', 'cssParts', 'cssProperties'].flatMap((key) => (declaration[key] ?? []).map((entry) => `${key}:${entry.name}`))
          ownTemplates.set(declaration, new Set(keys))
        }
        // `dispatchEvent(new CustomEvent(COLUMN_CHANGE_EVENT))` is recorded under the constant's *name*, since the
        // analyzer does not resolve identifiers. Every such event is an undocumented protocol between a component
        // and its parent (`c2-table-column` → `c2-table`, a pager → its host), not public API — a documented one has
        // an `@event` line with its real name — so the manifest drops it rather than publish a name nobody fires.
        // Forwarding new Event(event.type) also produces an unnamed entry alongside the documented events.
        if (declaration.events) {
          declaration.events = declaration.events.filter((event) => event.name && !/^[A-Z_$][A-Z0-9_$]*$/.test(event.name))
          if (declaration.superclass)
            ownEvents.set(
              declaration,
              new Map(declaration.events.filter((event) => event.description && event.type?.text).map((event) => [event.name, { ...event }])),
            )
          if (declaration.events.length === 0) delete declaration.events
        }
        // The TS formatter can introduce a leading pipe and newlines in a string-literal union. Keep the
        // published type text stable across formatting: editor completion treats it as a list of literals.
        for (const entry of [...(declaration.members ?? []), ...(declaration.attributes ?? [])]) {
          const type = entry.type?.text
          if (type && /^\s*\|(?:\s*'[^'\r\n]*'\s*\|)*\s*'[^'\r\n]*'\s*$/.test(type)) {
            entry.type.text = type
              .trim()
              .replace(/^\|\s*/, '')
              .replace(/\s*\n\s*\|\s*/g, ' | ')
          }
        }
        for (const attribute of declaration.attributes ?? []) {
          // The analyzer names an attribute after the field when `@property()` carries no explicit `attribute`
          // option, but Lit derives the observed attribute by *lowercasing* the property name: `readOnly` is
          // observed as `readonly`, `maxLength` as `maxlength`. Emitting the property spelling makes anything
          // generating markup from the manifest (framework types, IDE metadata, an agent) write a name the
          // component never sees; it only ever appeared to work because HTML lowercases attributes too.
          // `fieldName` keeps the property spelling, so both names stay available.
          if (attribute.name === attribute.fieldName && attribute.name !== attribute.name.toLowerCase()) {
            attribute.name = attribute.name.toLowerCase()
          }
        }
      }
    },
  }
}
