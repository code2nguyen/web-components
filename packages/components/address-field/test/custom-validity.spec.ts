import { test, expect } from '../../../../tests/component-fixture'
import { checkBuiltInValidity, checkCustomValidity } from '../../../../tests/custom-validity'

test('c2-address-field custom validity blocks submission until cleared', checkCustomValidity('c2-address-field'))
test('c2-address-field clearing a custom error restores built-in validation', checkBuiltInValidity('c2-address-field'))

test('a custom error can be set right after a partial value', async ({ page, renderScenario }) => {
  await renderScenario('<form><c2-address-field name="ship"></c2-address-field></form>')
  const result = await page.locator('c2-address-field').evaluate((node) => {
    const field = node as HTMLElement & { value: unknown; setCustomValidity(message: string): void; checkValidity(): boolean }
    field.value = { country: 'FR', city: 'Lyon' }
    field.setCustomValidity('Rejected')
    const city = new FormData(field.closest('form')!).get('ship[city]')
    field.value = null
    field.setCustomValidity('')
    return { city, valid: field.checkValidity() }
  })
  expect(result).toEqual({ city: 'Lyon', valid: true })
})
