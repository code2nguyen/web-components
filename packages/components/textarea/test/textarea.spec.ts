import type { LitElement } from 'lit'
import { test, expect, props, watch, accessible } from '../../../../tests/component-fixture'

test('editing emits input/change, exposes a name, and reset restores the default', async ({ page, renderScenario }) => {
  await renderScenario('<c2-textarea aria-label="Message" value="Original" help="Describe the issue"></c2-textarea><button>Commit</button>')
  const host = page.locator('c2-textarea')
  const input = page.getByRole('textbox', { name: 'Message' })
  await watch(host, 'change')
  await input.fill('Edited')
  await page.getByRole('button', { name: 'Commit' }).click()
  await expect(host).toHaveJSProperty('value', 'Edited')
  await expect(host).toHaveAttribute('data-events', '[null]')
  await host.evaluate((el) => (el as HTMLElement & { reset(): void }).reset())
  await expect(input).toHaveValue('Original')
  await accessible(page)
})
test('readonly and disabled enforce native restrictions', async ({ page, renderScenario }) => {
  await renderScenario('<c2-textarea aria-label="Message" value="Keep" readonly></c2-textarea>')
  const host = page.locator('c2-textarea')
  const input = page.getByRole('textbox')
  await expect(input).not.toBeEditable()
  await input.press('x')
  await expect(input).toHaveValue('Keep')
  await props(host, { readOnly: false, disabled: true })
  await expect(input).toBeDisabled()
  await props(host, { disabled: false, value: 'New' })
  await expect(input).toHaveValue('New')
})
test('maximum length limits real typing and error feedback is visible', async ({ page, renderScenario }) => {
  await renderScenario('<c2-textarea aria-label="Message" maxlength="5" error error-text="Please revise"></c2-textarea>')
  const input = page.getByRole('textbox')
  await input.pressSequentially('1234567')
  await expect(input).toHaveValue('12345')
  await expect(input).toHaveAttribute('aria-invalid', 'true')
  await expect(page.getByText('Please revise', { exact: true })).toBeVisible()
  await expect(page.getByText('5 / 5', { exact: true })).toBeVisible()
})

test('participates in FormData and form reset', async ({ page, renderScenario }) => {
  await renderScenario('<form><c2-textarea name="notes" value="Original" required></c2-textarea></form>')
  const host = page.locator('c2-textarea')
  await page.getByRole('textbox').fill('Edited')
  await expect.poll(() => page.locator('form').evaluate((form) => new FormData(form as HTMLFormElement).get('notes'))).toBe('Edited')
  await page.locator('form').evaluate((form) => (form as HTMLFormElement).reset())
  await expect(host).toHaveJSProperty('value', 'Original')
})

test('a server error arriving while read-only applies once editing resumes', async ({ page, renderScenario }) => {
  await renderScenario('<c2-textarea readonly value="1"></c2-textarea>')
  const field = page.locator('c2-textarea')
  await field.evaluate(async (node) => {
    const control = node as LitElement & { setCustomValidity(message: string): void }
    control.setCustomValidity('Refused by the server.')
    // A read-only control used to throw here.
    control.requestUpdate()
    await control.updateComplete
  })
  await expect(field).toHaveJSProperty('validationMessage', '')
  await field.evaluate((node) => node.removeAttribute('readonly'))
  await expect(field).toHaveJSProperty('validationMessage', 'Refused by the server.')
})

test('the focus border stays while the pointer rests on the field', async ({ page, renderScenario }) => {
  await renderScenario('<c2-textarea aria-label="Note" style="--c2-textarea__container__focus--border: 1px solid rgb(1, 2, 3)"></c2-textarea>')
  const input = page.getByRole('textbox')
  await input.hover()
  await expect(input).not.toHaveCSS('border-top-color', 'rgb(1, 2, 3)')
  await input.click()
  await expect(input).toHaveCSS('border-top-color', 'rgb(1, 2, 3)')
})
