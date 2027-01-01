import { test, expect } from '../../../tests/component-fixture'
import type { Page } from '@playwright/test'

// Safari on an iPhone zooms the page when a field with text under 16px gets the focus. Every control a form is made of
// therefore writes at least 16px on a touch screen, whatever its size at a mouse (`text-size.field` in @c2n/sass).

/** A control, and what it needs to draw its field. */
const controls: Record<string, string> = {
  'c2-address-field': '',
  'c2-autocomplete': '',
  'c2-card-input': '',
  'c2-chat-input': '',
  'c2-date-fields': '',
  'c2-date-input': '',
  'c2-date-time-picker': '',
  'c2-duration-input': '',
  'c2-emoji-picker': '',
  'c2-input-matrix': `rows='[{"value":"a","label":"A"}]' columns='[{"value":"x","label":"X"}]'`,
  'c2-key-value-editor': '',
  'c2-mask-input': 'mask="999"',
  'c2-mention-field': '',
  'c2-mention-textarea': '',
  'c2-money-input': 'currencies="EUR;USD"',
  'c2-native-select': '',
  'c2-new-password-field': '',
  'c2-number-input': '',
  'c2-otp-input': '',
  'c2-password-field': '',
  'c2-phone-input': '',
  'c2-query-input': '',
  'c2-questionnaire': `questions='[{"id":"q","title":"Which cup?","options":[{"value":"a","label":"Clay"}],"otherPlaceholder":"Another one"}]'`,
  'c2-recent-search-field': '',
  'c2-rich-text-editor': '',
  'c2-search-field': '',
  'c2-tag-input': '',
  'c2-text-field': '',
  'c2-text-field-clear': '',
  'c2-textarea': '',
  'c2-tier-editor': '',
  'c2-time-input': '',
  'c2-unit-input': 'units="ea=1;dozen=12"',
}
/** Fields that open a list: nothing is typed in them, and they keep the size of the fields beside them. */
const triggers: Record<string, string> = { 'c2-select': '.button', 'c2-tree-select': '.field', 'c2-cascader': '.trigger' }

const sizes = async (page: Page) => {
  const markup = Object.entries(controls).map(([tag, attributes]) => `<${tag} ${attributes}></${tag}>`)
  await page.locator('main').evaluate((main, html) => (main.innerHTML = html), [...markup, ...Object.keys(triggers).map((tag) => `<${tag}></${tag}>`)].join(''))
  return page.evaluate(
    async ({ tags, triggers }) => {
      const typed =
        'input:not([type=checkbox], [type=radio], [type=range], [type=file], [type=hidden]), textarea, select, [contenteditable]:not([contenteditable=false])'
      const fields = (root: ShadowRoot | Element): Element[] =>
        [...root.querySelectorAll('*')].flatMap((element) => [
          ...(element.matches(typed) ? [element] : []),
          ...(element.shadowRoot ? fields(element.shadowRoot) : []),
        ])
      const result: Record<string, number> = {}
      for (const tag of [...tags, ...Object.keys(triggers)]) {
        const element = document.querySelector(tag) as Element & { updateComplete: Promise<unknown> }
        await element.updateComplete
        await new Promise(requestAnimationFrame)
        const found = triggers[tag] ? [...element.shadowRoot!.querySelectorAll(triggers[tag])] : fields(element.shadowRoot!)
        result[tag] = Math.min(...found.map((field) => parseFloat(getComputedStyle(field).fontSize)))
      }
      return result
    },
    { tags: Object.keys(controls), triggers },
  )
}

test('at a mouse a field has the size of its variable', async ({ page, renderScenario }) => {
  await renderScenario('')
  const result = await sizes(page)
  expect(result['c2-text-field']).toBe(14)
  expect(result['c2-select']).toBe(14)
})

test.describe('on a touch screen', () => {
  test.use({ hasTouch: true, isMobile: true })
  test.skip(({ browserName }) => browserName !== 'chromium', 'Only Chromium emulates a screen whose pointer is a finger here')

  test('every field has text of at least 16px, and a larger one keeps its size', async ({ page, renderScenario }) => {
    await renderScenario('')
    const result = await sizes(page)
    expect(Object.entries(result).filter(([, size]) => !(size >= 16 && Number.isFinite(size)))).toEqual([])
    await page.locator('main').evaluate((main) => (main.innerHTML = '<c2-text-field style="--c2-text-field--font-size: 20px"></c2-text-field>'))
    await expect(page.locator('c2-text-field input')).toHaveCSS('font-size', '20px')
  })
})
