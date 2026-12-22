import { noChange } from 'lit'
import { Directive, directive, PartType, type PartInfo, type PropertyPart } from 'lit/directive.js'

/** Binds `.value` of a number input, leaving text that already reads as the number: `1.0` on the way to `1.05`. */
class NumberValue extends Directive {
  constructor(part: PartInfo) {
    super(part)
    if (part.type !== PartType.PROPERTY) throw new Error('numberValue() binds the value property.')
  }

  render(value: string): unknown {
    return value
  }

  override update(part: PropertyPart, [value]: [string]): unknown {
    const input = part.element as HTMLInputElement
    if (input.value === value || (input.value !== '' && value !== '' && Number(input.value) === Number(value))) return noChange
    // Written here: Lit would skip a value equal to its last one, though the user has typed over it since.
    input.value = value
    return noChange
  }
}

export const numberValue = directive(NumberValue)
