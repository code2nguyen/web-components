import { test, expect } from './fixture'
import { accessible } from '../../../../tests/component-fixture'
import type { Questionnaire } from '../src/questionnaire'

test('questionnaire action parts and assigned replacements use independent styling routes', async ({ page, scenario }) => {
  await scenario()
  await page.addStyleTag({
    content:
      'c2-questionnaire::part(next-button),c2-questionnaire::part(previous-button),c2-questionnaire::part(skip-button),c2-questionnaire::part(submit-button){background-color:rgb(1,2,3)}',
  })
  const host = page.locator('c2-questionnaire')
  await expect(host.locator('[part="next-button"]')).toHaveCSS('background-color', 'rgb(1, 2, 3)')
  await page.getByRole('radio', { name: /Tool call timeline/ }).check()
  await page.getByRole('button', { name: 'Next' }).click()
  for (const part of ['previous-button', 'skip-button', 'next-button'])
    await expect(host.locator(`[part="${part}"]`)).toHaveCSS('background-color', 'rgb(1, 2, 3)')
  await page.getByRole('button', { name: 'Skip' }).click()
  await expect(host.locator('[part="submit-button"]')).toHaveCSS('background-color', 'rgb(1, 2, 3)')

  await scenario('custom-actions')
  await page.locator('c2-questionnaire > [slot]').evaluateAll((nodes) => nodes.forEach((node) => ((node as HTMLElement).style.color = 'rgb(4, 5, 6)')))
  await expect
    .poll(() => page.locator('c2-questionnaire > [slot]').evaluateAll((nodes) => nodes.map((node) => (node as HTMLElement).style.color)))
    .toEqual(Array(4).fill('rgb(4, 5, 6)'))
})

test('moves through single and multiple questions while preserving answers', async ({ page, scenario }) => {
  await scenario()
  const host = page.locator('c2-questionnaire')
  await page.getByRole('radio', { name: /Approval checkpoints/ }).check()
  await page.getByRole('button', { name: 'Next' }).click()
  await expect(host).toHaveJSProperty('current', 1)
  await page.getByRole('checkbox', { name: 'Decisions' }).check()
  await page.getByRole('checkbox', { name: 'Risks' }).check()
  await page.getByRole('button', { name: 'Next' }).click()
  await expect(host).toHaveJSProperty('current', 2)
  await page.getByRole('button', { name: 'Previous' }).click()
  await expect(page.getByRole('checkbox', { name: 'Decisions' })).toBeChecked()
  await expect(page.getByRole('checkbox', { name: 'Risks' })).toBeChecked()
  await accessible(page)
})

test('shows validation and lets a skippable question continue explicitly', async ({ page, scenario }) => {
  await scenario()
  const host = page.locator('c2-questionnaire')
  await page.getByRole('button', { name: 'Next' }).click()
  await expect(page.getByRole('alert')).toHaveText('Choose an answer to continue.')
  await page.getByRole('radio', { name: /Tool call timeline/ }).check()
  await page.getByRole('button', { name: 'Next' }).click()
  await page.getByRole('button', { name: 'Next' }).click()
  await expect(page.getByRole('alert')).toHaveText('Choose an answer or skip this question.')
  await page.getByRole('button', { name: 'Skip' }).click()
  await expect(host).toHaveJSProperty('current', 2)
})

test('emits complete with the accumulated answers', async ({ page, scenario }) => {
  await scenario()
  const host = page.locator('c2-questionnaire')
  await page.getByRole('radio', { name: /Tool call timeline/ }).check()
  await page.getByRole('button', { name: 'Next' }).click()
  await page.getByRole('button', { name: 'Skip' }).click()
  await page.getByRole('radio', { name: 'Next development cycle' }).check()
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(host).toHaveAttribute('data-events', /"type":"complete"/)
  await expect(host).toHaveAttribute('data-events', /"direction":"timeline"/)
  await expect(host).toHaveAttribute('data-events', /"timing":"cycle"/)
})

test('serializes answers into form data and resets with the form', async ({ page, scenario }) => {
  await scenario('form')
  const host = page.locator('c2-questionnaire')
  await page.getByRole('radio', { name: /Approval checkpoints/ }).check()
  await expect.poll(() => page.locator('form').evaluate((form) => new FormData(form as HTMLFormElement).get('plan'))).toBe('{"direction":"approvals"}')
  await page.locator('form').evaluate((form) => (form as HTMLFormElement).reset())
  await expect(host).toHaveJSProperty('current', 0)
  await expect(page.getByRole('radio', { name: /Approval checkpoints/ })).not.toBeChecked()
})

test('disables every interactive control', async ({ page, scenario }) => {
  await scenario('disabled')
  for (const control of await page.getByRole('radio').all()) await expect(control).toBeDisabled()
  await expect(page.getByRole('button', { name: 'Next' })).toBeDisabled()
})

test('uses questionItemRender without replacing native selection behavior', async ({ page, scenario }) => {
  await scenario('custom-render')
  await expect(page.locator('c2-questionnaire').locator('[data-custom-item]')).toHaveCount(3)
  await page.getByRole('radio', { name: /Approval checkpoints/ }).check()
  await expect(page.locator('c2-questionnaire').locator('[data-custom-item]').nth(1)).toContainText('Selected')
  await expect(page.locator('c2-questionnaire')).toHaveJSProperty('answers', { direction: 'approvals' })
})

test('slotted action buttons retain the questionnaire navigation behavior', async ({ page, scenario }) => {
  await scenario('custom-actions')
  const host = page.locator('c2-questionnaire')
  await page.getByRole('button', { name: 'Not now' }).click()
  await expect(host).toHaveJSProperty('current', 2)
  await expect(page.getByRole('button', { name: 'Finish plan' })).toBeVisible()
  await page.getByRole('button', { name: 'Go back' }).click()
  await expect(host).toHaveJSProperty('current', 1)
  await page.getByRole('checkbox', { name: 'Progress' }).check()
  await page.getByRole('button', { name: 'Continue' }).click()
  await expect(host).toHaveJSProperty('current', 2)
})

test('shows the default or slotted summary after submit', async ({ page, scenario }) => {
  await scenario('custom-summary')
  const host = page.locator('c2-questionnaire')
  await page.getByRole('radio', { name: /Tool call timeline/ }).check()
  await page.getByRole('button', { name: 'Next' }).click()
  await page.getByRole('button', { name: 'Skip' }).click()
  await page.getByRole('radio', { name: 'Start now' }).check()
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(host).toHaveAttribute('completed')
  await expect(page.getByRole('heading', { name: 'Your plan' })).toBeVisible()
  await expect(page.getByText('Custom answer summary')).toBeVisible()
})

test('inline asks one question and collapses to the chosen answer', async ({ page, scenario }) => {
  await scenario('inline')
  const host = page.locator('c2-questionnaire')
  await expect(host).toHaveAttribute('inline')
  await expect(page.getByText('Question 1 of 3')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Next' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Submit' }).click()
  await expect(page.getByRole('alert')).toHaveText('Choose an answer to continue.')
  await page.getByRole('radio', { name: /Approval checkpoints/ }).check()
  await page.getByRole('button', { name: 'Submit' }).click()
  await expect(host).toHaveAttribute('completed')
  await expect(page.getByRole('radio')).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'What should the agent build next?' })).toBeVisible()
  await expect(host.locator('[part="answer"]')).toContainText('Approval checkpoints')
  await expect(page.getByRole('heading', { name: 'Summary' })).toHaveCount(0)
  await expect(host).toHaveAttribute('data-events', /"type":"complete","detail":\{"answers":\{"direction":"approvals"\}\}/)
  await accessible(page)
})

test('inline submits from the keyboard, keeps focus on the answer and ignores shortcuts once collapsed', async ({ page, scenario }) => {
  await scenario('inline')
  const host = page.locator('c2-questionnaire')
  await page.getByRole('radio', { name: /Tool call timeline/ }).focus()
  await page.keyboard.press('c')
  await expect(page.getByRole('radio', { name: /Sub-agent handoffs/ })).toBeChecked()
  await page.getByRole('button', { name: 'Submit' }).focus()
  await page.keyboard.press('Enter')
  await expect(host.locator('[part="answer"]')).toBeFocused()
  await expect(host.locator('[part="answer"]')).toContainText('Sub-agent handoffs')
  await page.keyboard.press('a')
  await expect(host).toHaveJSProperty('answers', { direction: 'handoffs' })
})

test('inline collapses to the free-text answer, a multiple answer or a skip', async ({ page, scenario }) => {
  await scenario('inline')
  const host = page.locator('c2-questionnaire')
  await page.getByRole('textbox', { name: 'Describe another feature…' }).fill('A cost meter')
  await page.getByRole('button', { name: 'Submit' }).click()
  await expect(host.locator('[part="answer"]')).toContainText('A cost meter')

  await scenario('inline-multiple')
  await expect(page.getByRole('button', { name: 'Previous' })).toHaveCount(0)
  await page.getByRole('checkbox', { name: 'Decisions' }).check()
  await page.getByRole('checkbox', { name: 'Risks' }).check()
  await page.getByRole('button', { name: 'Submit' }).click()
  await expect(host.locator('[part="answer"]')).toContainText('Decisions, Risks')

  await scenario('inline-multiple')
  await page.getByRole('button', { name: 'Skip' }).click()
  await expect(host).toHaveAttribute('completed')
  await expect(host.locator('[part="answer"]')).toHaveText(/Skipped/)
  await host.evaluate((element) => element.setAttribute('skipped-label', 'Not answered'))
  await expect(host.locator('[part="answer"]')).toContainText('Not answered')
  await expect(host).toHaveAttribute('data-events', /"type":"skip".*"type":"complete"/)
})

test('inline keeps focus in the answer region when the summary slot replaces it, and stays on its question', async ({ page, scenario }) => {
  await scenario('inline-summary')
  const host = page.locator('c2-questionnaire')
  await host.evaluate((element: Questionnaire) => (element.current = 2))
  await page.getByRole('radio', { name: 'Start now' }).check()
  await page.getByRole('button', { name: 'Submit' }).focus()
  await page.keyboard.press('Enter')
  await expect(page.getByText('Custom answer summary')).toBeVisible()
  await expect(host.locator('[part="answer"]')).toBeFocused()
  await host.evaluate((element: Questionnaire) => element.previous())
  await expect(host).toHaveAttribute('completed')
  await expect(host).toHaveJSProperty('current', 2)
  await host.evaluate((element: Questionnaire) => element.reset())
  await expect(host).toHaveJSProperty('current', 2)
  await expect(page.getByRole('radio', { name: 'Start now' })).not.toBeChecked()
})

test('letter shortcuts no longer change answers once the summary shows', async ({ page, scenario }) => {
  await scenario()
  const host = page.locator('c2-questionnaire')
  await host.evaluate((element: Questionnaire) => (element.current = 2))
  await page.getByRole('radio', { name: 'Start now' }).check()
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(host).toHaveAttribute('completed')
  // An author-focusable host (a summary with its own controls behaves the same): the keydown reaches the host's listener.
  await host.evaluate((element) => (element.tabIndex = 0))
  await host.press('b')
  await expect(host).toHaveJSProperty('answers', { timing: 'now' })
})

test('draws its own text in the language of the page', async ({ page, scenario }) => {
  await scenario('fr')
  const host = page.locator('c2-questionnaire')
  await expect(host.locator('.progress')).toHaveText('Question 1 sur 3')
  await expect(page.getByRole('button', { name: 'Suivant' })).toBeVisible()
  await page.getByRole('button', { name: 'Suivant' }).click()
  await expect(host.getByText('Choisissez une réponse pour continuer.')).toBeVisible()
  await page.getByRole('radio', { name: /Tool call timeline/ }).check()
  await page.getByRole('button', { name: 'Suivant' }).click()
  await expect(page.getByRole('button', { name: 'Précédent' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Passer' })).toBeVisible()
})

test('a label property still overrides its message on one questionnaire', async ({ page, scenario }) => {
  await scenario('own-label')
  await expect(page.getByRole('button', { name: 'Continue' })).toBeVisible()
  expect(await page.locator('c2-questionnaire').evaluate((element: Questionnaire) => element.previousLabel)).toBe('')
})

test('lists a multiple answer under a malformed lang without breaking the summary', async ({ page, scenario }) => {
  await scenario()
  const host = page.locator('c2-questionnaire')
  await host.evaluate((element: Questionnaire) => {
    element.lang = 'en_US'
    element.answers = { direction: 'timeline', updates: ['progress', 'risks'], timing: 'now' }
    element.completed = true
  })
  await expect(host.locator('dd').nth(1)).toHaveText('Progress, Risks')
})

// Svelte and other frameworks assign the property a template names, so the JSON written for the server lands on it.
test('reads questions from a JSON string assigned to the property', async ({ page, scenario }) => {
  await scenario()
  const host = page.locator('c2-questionnaire')
  const assign = (value: string) => host.evaluate((element, json) => Object.assign(element, { questions: json }), value)
  await assign(JSON.stringify([{ id: 'size', title: 'Which size?', type: 'select', options: [{ value: 's', label: 'Small' }] }]))
  await expect(host.getByRole('radio')).toHaveCount(1)
  await expect(host.getByRole('radio', { name: 'Small' })).toBeVisible()
  await assign('{"id":"not-a-list"}')
  await expect(host.getByRole('radio')).toHaveCount(0)
  expect(await host.evaluate((element: Questionnaire) => element.questions)).toEqual([])
})
