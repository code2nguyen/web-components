import { accessible } from '../../../../tests/component-fixture'
import type { Cascader } from '../src/cascader'
import { test, expect } from './fixture'

test('opens one column per level and commits a leaf path', async ({ page, scenario }) => {
  await scenario()
  const host = page.locator('c2-cascader')
  const trigger = page.getByRole('button', { name: 'Location' })

  await trigger.click()
  await expect(trigger).toHaveAttribute('aria-expanded', 'true')
  await page.getByRole('treeitem', { name: 'Zhejiang' }).click()
  await page.getByRole('treeitem', { name: 'Hangzhou' }).click()
  await expect(page.getByRole('treeitem', { name: 'West Lake' })).toBeVisible()
  await page.getByRole('treeitem', { name: 'West Lake' }).click()

  await expect(host).toHaveJSProperty('value', ['zhejiang', 'hangzhou', 'west-lake'])
  await expect(trigger).toContainText('Zhejiang / Hangzhou / West Lake')
  await expect(trigger).toHaveAttribute('aria-expanded', 'false')
  await expect(host).toHaveAttribute('data-change', /"complete":true/)
})

test('navigates the hierarchy with the keyboard', async ({ page, scenario }) => {
  await scenario()
  const host = page.locator('c2-cascader')
  const trigger = page.getByRole('button', { name: 'Location' })

  await trigger.focus()
  await trigger.press('ArrowDown')
  await expect(page.getByRole('treeitem', { name: 'Zhejiang' })).toBeFocused()
  await page.keyboard.press('ArrowDown')
  const province = page.getByRole('treeitem', { name: 'Jiangsu' })
  await expect(province).toBeFocused()
  await province.press('ArrowRight')
  const city = page.getByRole('treeitem', { name: 'Nanjing' })
  await expect(city).toBeFocused()
  await city.press('ArrowRight')
  const leaf = page.getByRole('treeitem', { name: 'Xuanwu' })
  await expect(leaf).toBeFocused()
  await leaf.press('Enter')

  await expect(host).toHaveJSProperty('value', ['jiangsu', 'nanjing', 'xuanwu'])
  await expect(trigger).toHaveAttribute('aria-expanded', 'false')
})

test('expands branches on hover when configured', async ({ page, scenario }) => {
  await scenario('hover')
  await page.getByRole('button', { name: 'Location' }).click()
  await page.getByRole('treeitem', { name: 'Zhejiang' }).hover()
  await expect(page.getByRole('treeitem', { name: 'Hangzhou' })).toBeVisible()
  await page.getByRole('treeitem', { name: 'Hangzhou' }).hover()
  await expect(page.getByRole('treeitem', { name: 'West Lake' })).toBeVisible()
})

test('can commit an intermediate branch without closing the panel', async ({ page, scenario }) => {
  await scenario('branch')
  const host = page.locator('c2-cascader')
  const trigger = page.getByRole('button', { name: 'Location' })

  await trigger.click()
  await page.getByRole('treeitem', { name: 'Zhejiang' }).click()

  await expect(host).toHaveJSProperty('value', ['zhejiang'])
  await expect(host).toHaveAttribute('data-change', /"complete":false/)
  await expect(trigger).toHaveAttribute('aria-expanded', 'true')
})

test('submits the path and participates in required validation', async ({ page, scenario }) => {
  await scenario('form')
  const host = page.locator('c2-cascader')

  await expect.poll(() => host.evaluate((element: Cascader) => element.validity.valueMissing)).toBe(true)
  await page.getByRole('button', { name: 'Location' }).click()
  await page.getByRole('treeitem', { name: 'Zhejiang' }).click()
  await page.getByRole('treeitem', { name: 'Ningbo' }).click()

  await expect.poll(() => page.locator('form').evaluate((form) => new FormData(form as HTMLFormElement).get('location'))).toBe('zhejiang;ningbo')
  await expect.poll(() => host.evaluate((element: Cascader) => element.validity.valid)).toBe(true)
})

test('keeps custom rendering inside interactive option rows', async ({ page, scenario }) => {
  await scenario('custom')
  await page.getByRole('button', { name: 'Location' }).click()
  const option = page.getByRole('treeitem', { name: /ZhejiangLevel 1/ })
  await expect(option.locator('strong')).toHaveText('Zhejiang')
  await expect(option.locator('small')).toHaveText('Level 1')
})

test('its built-in text follows the language of the page', async ({ page, scenario }) => {
  await scenario('lang')
  const cascader = page.locator('c2-cascader')
  await expect(cascader.locator('.placeholder')).toHaveText('Sélectionner')
  await cascader.locator('button').first().click()
  await expect(cascader.locator('[role="tree"]')).toHaveAttribute('aria-label', 'Options')
  await expect(cascader.locator('[role="group"]').first()).toHaveAttribute('aria-label', 'Niveau 1')
  await scenario('lang-empty')
  await page.locator('c2-cascader button').first().click()
  await expect(page.getByRole('status')).toHaveText('Aucune option disponible.')
})

test('the required message follows the nearest lang', async ({ page, scenario }) => {
  await scenario('lang')
  const cascader = page.locator('c2-cascader')
  await cascader.evaluate((element: Cascader) => (element.required = true))
  await expect(cascader).toHaveJSProperty('validationMessage', 'Veuillez sélectionner une option.')
  await page.locator('div[lang]').evaluate((element) => element.setAttribute('lang', 'en'))
  await expect(cascader).toHaveJSProperty('validationMessage', 'Please select an option.')
  await cascader.evaluate((element: Cascader) => element.setCustomValidity('Not available'))
  await expect(cascader).toHaveJSProperty('validationMessage', 'Not available')
})

test('an empty translation of the required message shows the English one', async ({ page, scenario }) => {
  await scenario('lang')
  const cascader = page.locator('c2-cascader')
  await page.locator('div[lang]').evaluate((element) => element.setAttribute('lang', 'es'))
  await cascader.evaluate((element: Cascader) => (element.required = true))
  await expect(cascader).toHaveJSProperty('validationMessage', 'Please select an option.')
})

test('an empty placeholder shows none', async ({ page, scenario }) => {
  await scenario()
  await page.locator('c2-cascader').evaluate((element) => ((element as HTMLElement & { placeholder: string }).placeholder = ''))
  await expect(page.locator('c2-cascader .placeholder')).toHaveText('')
})

test('supports empty and disabled states', async ({ page, scenario }) => {
  await scenario('empty')
  await page.getByRole('button', { name: 'Location' }).click()
  await expect(page.getByRole('status')).toHaveText('No options available.')

  await scenario('disabled')
  await expect(page.getByRole('button', { name: 'Location' })).toBeDisabled()
})

test('has no detectable accessibility violations', async ({ page, scenario }) => {
  await scenario()
  await accessible(page)
  await page.getByRole('button', { name: 'Location' }).click()
  await page.getByRole('treeitem', { name: 'Zhejiang' }).click()
  await accessible(page)
})

test('consumer-owned state and icon slots remain directly styleable', async ({ page, scenario }) => {
  await scenario()
  const slots = ['empty', 'prefix-icon', 'suffix-icon']
  await page.locator('c2-cascader').evaluate((host, names) => {
    for (const name of names) host.insertAdjacentHTML('beforeend', `<span class="slot-probe" slot="${name}">${name}</span>`)
  }, slots)
  await page.locator('.slot-probe').evaluateAll((nodes) => nodes.forEach((node) => ((node as HTMLElement).style.color = 'rgb(1, 2, 3)')))
  await expect
    .poll(() => page.locator('.slot-probe').evaluateAll((nodes) => nodes.map((node) => (node as HTMLElement).style.color)))
    .toEqual(slots.map(() => 'rgb(1, 2, 3)'))
})

test('the trigger chevron, the option chevrons and the option check are parts an app can hide, with no space left', async ({ page, scenario }) => {
  await scenario()
  const host = page.locator('c2-cascader')
  const trigger = host.locator('#trigger')
  await host.evaluate((element) => ((element as Cascader).value = ['zhejiang', 'hangzhou', 'west-lake']))
  await trigger.click()
  const branch = page.getByRole('treeitem', { name: 'Zhejiang' })
  const leaf = page.getByRole('treeitem', { name: 'West Lake' })
  await expect(host.locator('[part="chevron"]')).toBeVisible()
  await expect(branch.locator('[part="option-chevron"]')).toBeVisible()
  await expect(leaf.locator('[part="option-check"]')).toBeVisible()

  await page.addStyleTag({ content: 'c2-cascader::part(chevron), c2-cascader::part(option-chevron), c2-cascader::part(option-check) { display: none }' })
  await expect(host.locator('[part="chevron"]')).toBeHidden()
  await expect(branch.locator('[part="option-chevron"]')).toBeHidden()
  await expect(leaf.locator('[part="option-check"]')).toBeHidden()

  // Each label now ends at its button's own end padding (10px; the trigger also has a 1px border): no gap, no icon box.
  const endSpace = async (button: typeof trigger, label: string) => {
    const outer = (await button.boundingBox())!
    const inner = (await button.locator(label).boundingBox())!
    return outer.x + outer.width - (inner.x + inner.width)
  }
  await expect.poll(() => endSpace(trigger, '.value')).toBeCloseTo(11, 0)
  await expect.poll(() => endSpace(branch, '.option-content')).toBeCloseTo(10, 0)
  await expect.poll(() => endSpace(leaf, '.option-content')).toBeCloseTo(10, 0)
})
