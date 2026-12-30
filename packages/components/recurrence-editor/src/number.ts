/** The integer a text holds, or undefined. */
export const integer = (text: string | undefined): number | undefined => (text !== undefined && /^[+-]?\d+$/.test(text) ? Number(text) : undefined)

export const inRange = (value: number | undefined, min: number, max: number) => value !== undefined && value >= min && value <= max
