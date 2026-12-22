import { z } from 'zod'
import type { ApiContract } from './contract.ts'

export const framework = z.enum(['html', 'react', 'vue', 'angular', 'svelte', 'lit', 'astro'])
type Framework = z.infer<typeof framework>

export const setup: Record<Framework, string> = {
  html: 'Import modulePath in a module script. Use the upgraded DOM element as el.',
  react:
    'React 19: import modulePath in a client module and @c2n/components/react once for JSX types. Attach ref={ref} to the tag. Import useEffect and useRef from React. For SSR, use the declared attribute spelling for primitives and assign objects through the ref after mount.',
  vue: 'Vue 3: configure compilerOptions.isCustomElement for c2-* tags. Import modulePath before mount and @c2n/components/vue for Volar. Use .prop for objects.',
  angular: 'Import modulePath before rendering and add CUSTOM_ELEMENTS_SCHEMA to the component schemas. Bind properties with their exact case.',
  svelte:
    'Svelte 5: import modulePath before rendering and @c2n/components/svelte once for template types. Attachments require Svelte 5.29+. In SvelteKit register from init in hooks.client.ts before hydration. Keep function properties on the client.',
  lit: 'Import modulePath at module scope. Put template bindings in an html tagged template. Use property bindings for objects and functions.',
  astro:
    'Use a plain tag in the template. Import modulePath in a client script and obtain el there for properties and events. Keep functions out of frontmatter props.',
}

export const bindingSchema = z.object({
  context: z.enum(['template', 'script', 'effect', 'child']),
  code: z.string().describe('Fragment using value, handleEvent, ref or el as placeholders'),
  cleanup: z.string().optional(),
})

// A false flag must leave no attribute behind: the browser disables a form control for `disabled="false"` too.
function booleanAttribute(target: Framework, name: string): z.infer<typeof bindingSchema> {
  switch (target) {
    case 'vue':
      return { context: 'template', code: `:${name}.attr="value ? '' : null"` }
    case 'angular':
      return { context: 'template', code: `[attr.${name}]="value ? '' : null"` }
    case 'lit':
      return { context: 'template', code: '?' + name + '=${value}' }
    case 'html':
      return { context: 'script', code: `el.toggleAttribute('${name}', value)` }
    default:
      // React and Svelte may assign the property instead, where '' would read as false.
      return { context: 'template', code: `${name}={value || undefined}` }
  }
}

// Generate only from declared names. In particular a kebab-case attribute never implies a camelCase property.
export function bindingFor(target: Framework, member: ApiContract['members'][number]): z.infer<typeof bindingSchema> | undefined {
  const { kind, name, readonly } = member
  if (!/^[a-zA-Z_][\w-]*$/.test(name)) return undefined
  if (kind === 'slot') return name === 'default' ? undefined : { context: 'child', code: `slot="${name}"` }
  if (kind === 'cssPart' || kind === 'cssProperty') return undefined
  const script = (code: string) => ({ context: 'script' as const, code })
  const template = (code: string) => ({ context: 'template' as const, code })
  if (kind === 'attribute') {
    if (member.type === 'boolean' && member.default !== 'true') return booleanAttribute(target, name)
    // A flag that is on unless told otherwise reads the literal "false": React and Svelte would drop a kebab-case one.
    const flag = /^boolean\b/.test(member.type ?? '')
    switch (target) {
      case 'vue':
        return template(`:${name}.attr="value"`)
      case 'angular':
        return template(`[attr.${name}]="value"`)
      case 'lit':
        return template(name + '=${value}')
      case 'html':
        return script(`el.setAttribute('${name}', String(value))`)
      default:
        if (!flag || (target !== 'astro' && !name.includes('-'))) return template(`${name}={value}`)
        // An unset optional flag stays off the element: the text "undefined" would turn it on.
        return template(member.default === 'true' ? `${name}={String(value)}` : `${name}={value == null ? undefined : String(value)}`)
    }
  }
  if (kind === 'event') {
    switch (target) {
      case 'vue':
        return template(`@${name}="handleEvent"`)
      case 'angular':
        return template(`(${name})="handleEvent($event)"`)
      case 'svelte':
        return template(`on${name}={handleEvent}`)
      case 'lit':
        return template('@' + name + '=${handleEvent}')
    }
    const add = `el.addEventListener('${name}', handleEvent)`
    const cleanup = `el.removeEventListener('${name}', handleEvent)`
    if (target === 'react')
      return { context: 'effect', code: `useEffect(() => { const el = ref.current; if (!el) return; ${add}; return () => ${cleanup} }, [handleEvent])` }
    return { ...script(add), cleanup }
  }
  if (name.includes('-')) return undefined
  if (kind === 'method') return script(`el.${name}(...args)`)
  if (readonly) return script(`el.${name}`)
  switch (target) {
    case 'vue':
      return template(`:${name}.prop="value"`)
    case 'angular':
      return template(`[${name}]="value"`)
    case 'svelte':
      return template(`{@attach (el) => { el.${name} = value }}`)
    case 'lit':
      return template('.' + name + '=${value}')
    case 'react':
      return { context: 'effect', code: `useEffect(() => { if (ref.current) ref.current.${name} = value }, [value])` }
    default:
      return script(`el.${name} = value`)
  }
}
