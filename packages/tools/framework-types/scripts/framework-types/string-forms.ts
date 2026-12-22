import { createRequire } from 'node:module'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import type { DiscoveredPackage } from './manifests.ts'

/** The properties of an element that parse a string assigned to them, by what the string becomes. */
export interface StringForms {
  /** An array or object: `rows='[{"id":1}]'`, `value="a;b"`. */
  structured: string[]
  /** A number: `max="31"`. */
  numeric: string[]
}

interface ElementClass {
  elementProperties?: Map<PropertyKey, { converter?: { fromProperty?: (value: unknown) => unknown } }>
}

const STRUCTURED_SAMPLES = ['["a"]', '{"a":1}', '1,2']

/**
 * Asks each built element class which strings its properties parse, keyed by tag name.
 *
 * A framework may assign a template's string to the property rather than the attribute, and only a converter with
 * `fromProperty` (`@c2n/core/lit-helper.js`) parses it there. The manifest has the type's text but not the converter, so
 * types derived from it would promise `page-size-options={JSON.stringify(…)}` on an element that then stores the string. The
 * component modules load under Node, as they do for server rendering.
 */
export async function readStringForms(packages: DiscoveredPackage[]): Promise<Map<string, StringForms>> {
  const forms = new Map<string, StringForms>()
  for (const pkg of packages) {
    const { resolve } = createRequire(join(pkg.dir, 'package.json'))
    for (const element of pkg.elements) {
      const module = (await import(pathToFileURL(resolve(element.module)).href)) as Record<string, ElementClass | undefined>
      const properties = module[element.className]?.elementProperties
      if (!properties) throw new Error(`[framework-types] ${element.module} exports no Lit element ${element.className}`)
      const form: StringForms = { structured: [], numeric: [] }
      for (const name of new Set(element.attributes.map((attribute) => attribute.fieldName))) {
        const parse = properties.get(name)?.converter?.fromProperty
        if (!parse) continue
        if (STRUCTURED_SAMPLES.some((sample) => isObject(parse(sample)))) form.structured.push(name)
        else if (typeof parse('1') === 'number') form.numeric.push(name)
      }
      forms.set(element.tagName, form)
    }
  }
  return forms
}

function isObject(value: unknown): boolean {
  return typeof value === 'object' && value !== null
}
