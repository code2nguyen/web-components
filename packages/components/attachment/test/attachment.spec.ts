import { accessible, pointerClick, watch } from '../../../../tests/component-fixture'
import { test, expect } from './fixture'

test('renders file metadata and the built-in remove action', async ({ page, scenario }) => {
  await scenario()
  await expect(page.getByText('project-brief.pdf')).toBeVisible()
  await expect(page.getByText('PDF', { exact: true })).toBeVisible()
  await expect(page.getByText('2.4 MB')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Remove project-brief.pdf' })).toBeVisible()
  await accessible(page)
})

test('reports upload progress and cancel emits attachment-remove', async ({ page, scenario }) => {
  await scenario('uploading')
  const attachment = page.locator('c2-attachment')
  const progress = page.getByRole('progressbar', { name: 'Uploading video.mp4' })
  await expect(progress).toBeVisible()
  await expect(progress).toHaveJSProperty('value', 42)
  await watch(attachment, 'attachment-remove')
  await pointerClick(page.getByRole('button', { name: 'Cancel upload video.mp4' }))
  await expect(attachment).toHaveAttribute('data-events', '[{"name":"video.mp4"}]')
})

test('failed uploads offer retry and removal', async ({ page, scenario }) => {
  await scenario('error')
  const attachment = page.locator('c2-attachment')
  await expect(page.getByRole('status')).toHaveText('Upload failed')
  await watch(attachment, 'attachment-retry')
  await pointerClick(page.getByRole('button', { name: 'Retry invoice.csv' }))
  await expect(attachment).toHaveAttribute('data-events', '[{"name":"invoice.csv"}]')
  await watch(attachment, 'attachment-remove')
  await pointerClick(page.getByRole('button', { name: 'Remove invoice.csv' }))
  await expect(attachment).toHaveAttribute('data-events', '[{"name":"invoice.csv"}]')
})

test('its text follows the language of the page', async ({ page, scenario }) => {
  await scenario('lang')
  await expect(page.getByRole('list', { name: 'Pièces jointes' })).toBeVisible()
  await expect(page.getByRole('progressbar', { name: 'Envoi de video.mp4' })).toBeVisible()
  await expect(page.getByText(/^Envoi · 42\s%$/)).toBeVisible()
  await expect(page.getByRole('button', { name: "Annuler l'envoi de video.mp4" })).toBeVisible()
  await expect(page.getByRole('status')).toHaveText("Échec de l'envoi")
  await expect(page.getByRole('button', { name: 'Réessayer invoice.csv' })).toBeVisible()
  await expect(page.getByText('Pièce jointe sans nom')).toBeVisible()
})

test('disabled attachments keep built-in actions inert', async ({ page, scenario }) => {
  await scenario('disabled')
  await expect(page.getByRole('button', { name: 'Retry locked.pdf' })).toBeDisabled()
  await expect(page.getByRole('button', { name: 'Remove locked.pdf' })).toBeDisabled()
})

test('custom slots replace all fallback regions', async ({ page, scenario }) => {
  await scenario('slots')
  await expect(page.getByText('CUSTOM', { exact: true })).toBeVisible()
  await expect(page.getByText('Custom name')).toBeVisible()
  await expect(page.getByText('Reviewed today')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Download' })).toBeVisible()
})

test('public parts style media, content, name, metadata and actions regions', async ({ page, scenario }) => {
  await scenario('slots')
  await page.addStyleTag({
    content:
      'c2-attachment::part(media){background:rgb(1,2,3)}c2-attachment::part(content){background:rgb(4,5,6)}c2-attachment::part(name){background:rgb(7,8,9)}c2-attachment::part(metadata){background:rgb(10,11,12)}c2-attachment::part(actions){background:rgb(13,14,15)}',
  })
  const host = page.locator('c2-attachment')
  await expect(host.locator('.media')).toHaveCSS('background-color', 'rgb(1, 2, 3)')
  await expect(host.locator('.content')).toHaveCSS('background-color', 'rgb(4, 5, 6)')
  await expect(host.locator('.name')).toHaveCSS('background-color', 'rgb(7, 8, 9)')
  await expect(host.locator('[part="metadata"]')).toHaveCSS('background-color', 'rgb(10, 11, 12)')
  await expect(host.locator('.actions')).toHaveCSS('background-color', 'rgb(13, 14, 15)')
})

test('attachment groups expose collection semantics and grid layout', async ({ page, scenario }) => {
  await scenario('group')
  const group = page.locator('c2-attachment-group')
  await expect(page.getByRole('list', { name: 'Project files' })).toBeVisible()
  await expect(group.locator('c2-attachment')).toHaveCount(2)
  await expect(group).toHaveAttribute('layout', 'grid')
  await accessible(page)
})

test('mixed groups combine image tiles with full-width file rows', async ({ page, scenario }) => {
  await scenario('mixed')
  const group = page.locator('c2-attachment-group')
  await expect(group).toHaveAttribute('layout', 'mixed')
  await expect(group.locator('c2-attachment[layout="tile"]')).toHaveCount(1)
  await expect(group.locator('c2-attachment:not([layout="tile"])')).toHaveCount(1)
})

test('selects Phosphor icons from the file extension with a generic fallback', async ({ page, scenario }) => {
  await scenario('icons')
  await expect(page.locator('c2-phosphor-file-zip')).toHaveCount(1)
  await expect(page.locator('c2-phosphor-file-ts')).toHaveCount(1)
  await expect(page.locator('c2-phosphor-file-pdf')).toHaveCount(1)
  await expect(page.locator('c2-phosphor-file')).toHaveCount(1)
})

test('an upload under a malformed lang still draws its progress', async ({ page, scenario }) => {
  await scenario('uploading-bad-lang')
  await expect(page.locator('c2-attachment')).toContainText('40%')
})

test('the retry and remove buttons and the metadata separator hide through their parts, leaving no space', async ({ page, scenario }) => {
  await scenario('error')
  const attachment = page.locator('c2-attachment')
  const part = (name: string) => attachment.locator(`[part="${name}"]`)
  for (const name of ['retry-button', 'remove-button', 'separator']) await expect(part(name)).toBeVisible()
  const right = async (name: string) => (await part(name).boundingBox())!.x + (await part(name).boundingBox())!.width
  const width = (await attachment.boundingBox())!.width
  const size = attachment.locator('[part="metadata"] span').last()
  const sizeLeft = (await size.boundingBox())!.x

  await page.addStyleTag({ content: `c2-attachment::part(retry-button), c2-attachment::part(separator) { display: none }` })
  await expect(part('retry-button')).toBeHidden()
  await expect(part('separator')).toBeHidden()
  // The remove button is the whole region: the attachment is narrower by the 28px button and its 4px gap, and the size
  // closes up on the type.
  expect((await part('remove-button').boundingBox())!.x).toBeCloseTo((await part('actions').boundingBox())!.x, 0)
  expect(await right('remove-button')).toBeCloseTo(await right('actions'), 0)
  expect((await attachment.boundingBox())!.width).toBeCloseTo(width - 32, 0)
  expect((await size.boundingBox())!.x).toBeLessThan(sizeLeft)
  const type = (await attachment.locator('[part="metadata"] span').first().boundingBox())!
  expect((await size.boundingBox())!.x).toBeCloseTo(type.x + type.width + 4, 0)

  // Both buttons gone: hiding the region removes the gap before it too.
  await page.addStyleTag({ content: `c2-attachment::part(remove-button), c2-attachment::part(actions) { display: none }` })
  await expect(part('remove-button')).toBeHidden()
  const padding = await attachment.locator('.attachment').evaluate((element) => parseFloat(getComputedStyle(element).paddingRight))
  const box = (await attachment.locator('.attachment').boundingBox())!
  expect(await right('content')).toBeCloseTo(box.x + box.width - padding - 1, 0)
})

test.describe('on a phone', () => {
  test.use({ hasTouch: true, isMobile: true })
  test.skip(({ browserName }) => browserName !== 'chromium', 'Only Chromium lets a test emulate a screen without hover')

  test('the actions on a picture show without hovering', async ({ page, scenario }) => {
    await scenario('tile')
    await expect(page.locator('c2-attachment[layout="tile"] [part="actions"]')).toHaveCSS('opacity', '1')
  })
  test('a picture with nothing to do has no dark dot in its corner', async ({ page, scenario }) => {
    await scenario('tile')
    const picture = `<c2-attachment layout="tile" name="photo.svg" src="data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' width='10' height='10'></svg>">`
    await page
      .locator('main')
      .evaluate((main, html) => (main.innerHTML = html), `${picture}</c2-attachment>${picture}<button slot="actions">Share</button></c2-attachment>`)
    await expect(page.locator('c2-attachment').first().locator('[part="actions"]')).toBeHidden()
    await expect(page.locator('c2-attachment').last().locator('[part="actions"]')).toBeVisible()
    await page
      .locator('c2-attachment')
      .last()
      .evaluate((attachment) => attachment.querySelector('button')!.remove())
    await expect(page.locator('c2-attachment').last().locator('[part="actions"]')).toBeHidden()
  })
})
