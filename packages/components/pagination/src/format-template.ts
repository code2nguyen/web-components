/** Substitutes the `{name}` placeholders of a label template; a name that has no value stays as written. */
export function formatTemplate(template: string, values: Record<string, number>): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) => (key in values ? String(values[key]) : match))
}
