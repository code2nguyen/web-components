import type { Locator } from '@playwright/test'

/** The lowest contrast between the text of a table's heatmap cells and what is painted behind it. */
export const lowestContrast = (table: Locator) =>
  table.evaluate((element) => {
    const context = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!
    const luminance = (...layers: string[]) => {
      context.clearRect(0, 0, 1, 1)
      for (const layer of layers) {
        context.fillStyle = layer
        context.fillRect(0, 0, 1, 1)
      }
      const [r, g, b] = [...context.getImageData(0, 0, 1, 1).data].slice(0, 3).map((channel) => {
        const value = channel / 255
        return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
      })
      return 0.2126 * r + 0.7152 * g + 0.0722 * b
    }
    // A table without a background of its own shows the one of the page.
    const surfaces = [document.body, element.shadowRoot!.querySelector('.scroll')!].map((layer) => getComputedStyle(layer).backgroundColor)
    return Math.min(
      ...[...element.shadowRoot!.querySelectorAll('td.heat')].map((cell) => {
        const { color, backgroundColor } = getComputedStyle(cell)
        const [text, fill] = [luminance(color), luminance('#fff', ...surfaces, backgroundColor)]
        return (Math.max(text, fill) + 0.05) / (Math.min(text, fill) + 0.05)
      }),
    )
  })
