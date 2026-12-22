import type { Page } from '@playwright/test'
import { expect } from './component-fixture'

/** Run against the component's own scenario page, including its normal registration and dependencies. */
export function checkCustomValidity(tag: string) {
  return async ({ page, renderScenario }: { page: Page; renderScenario: (html: string) => Promise<void> }) => {
    await renderScenario(`<form><${tag} name="field"></${tag}></form>`)
    const result = await page.locator(tag).evaluate(async (node) => {
      const field = node as HTMLElement & {
        setCustomValidity(message: string): void
        checkValidity(): boolean
        reportValidity(): boolean
        validationMessage: string
        validity: ValidityState
        updateComplete: Promise<boolean>
      }
      const form = field.closest('form')!
      let submits = 0
      form.addEventListener('submit', (event) => {
        event.preventDefault()
        submits++
      })
      const before = [...new FormData(form)]
      field.setCustomValidity('Rejected')
      const blocked = field.validity.customError && !field.checkValidity() && !field.reportValidity() && !form.checkValidity()
      form.requestSubmit()
      const blockedSubmits = submits
      field.setCustomValidity('Try again')
      form.reset()
      await field.updateComplete
      const afterReset = field.validationMessage
      field.setAttribute('disabled', '')
      await field.updateComplete
      const disabled = form.checkValidity()
      field.removeAttribute('disabled')
      await field.updateComplete
      const restored = !form.checkValidity() && field.validationMessage === 'Try again'
      field.setCustomValidity('')
      const cleared = field.checkValidity() && field.validity.valid && !field.validationMessage && form.checkValidity()
      form.requestSubmit()
      return { blocked, blockedSubmits, afterReset, disabled, restored, cleared, submits, before, after: [...new FormData(form)] }
    })
    expect(result).toEqual({
      blocked: true,
      blockedSubmits: 0,
      afterReset: 'Try again',
      disabled: true,
      restored: true,
      cleared: true,
      submits: 1,
      before: result.before,
      after: result.before,
    })
  }
}

export function checkBuiltInValidity(tag: string, attributes = 'required') {
  return async ({ page, renderScenario }: { page: Page; renderScenario: (html: string) => Promise<void> }) => {
    await renderScenario(`<form><${tag} name="field" ${attributes}></${tag}></form>`)
    const state = await page.locator(tag).evaluate((node) => {
      const field = node as HTMLElement & { setCustomValidity(message: string): void; validationMessage: string; validity: ValidityState }
      const original = field.validationMessage
      field.setCustomValidity('Server error')
      const custom = field.validationMessage
      field.setCustomValidity('')
      return { original, custom, restored: field.validationMessage, valid: field.validity.valid }
    })
    expect(state.original).not.toBe('')
    expect(state.custom).toBe('Server error')
    expect(state.restored).toBe(state.original)
    expect(state.valid).toBe(false)
  }
}
