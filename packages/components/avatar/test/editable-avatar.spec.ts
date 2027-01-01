import { test, expect, props, accessible } from '../../../../tests/component-fixture'
import type { EditableAvatar } from '../src/editable-avatar'

test('editable avatars preview a selected image and emit avatar-change', async ({ page, renderScenario }) => {
  await renderScenario('<c2-editable-avatar name="Ada Lovelace" initial-count="2" style="--c2-avatar--size:72px"></c2-editable-avatar>')
  const avatar = page.locator('c2-editable-avatar')
  await avatar.evaluate((element: EditableAvatar) => {
    element.addEventListener('avatar-change', (event) => {
      element.dataset.changedFile = event.detail.file.name
    })
  })

  await expect(page.getByRole('button', { name: 'Upload Ada Lovelace avatar' })).toBeVisible()
  await avatar.locator('input[type="file"]').setInputFiles({
    name: 'ada.svg',
    mimeType: 'image/svg+xml',
    buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><rect width="10" height="10" fill="blue"/></svg>'),
  })

  await expect(avatar.locator('img')).toBeVisible()
  await expect(avatar.locator('img')).toHaveAttribute('src', /^blob:/)
  await expect(page.getByRole('button', { name: 'Change Ada Lovelace avatar' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Remove Ada Lovelace avatar' })).toBeVisible()
  await expect(avatar).toHaveAttribute('data-changed-file', 'ada.svg')
  await expect.poll(() => avatar.evaluate((element: EditableAvatar) => element.file?.name)).toBe('ada.svg')

  const remoteSource = 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><rect width="10" height="10" fill="green"/></svg>'
  await props(avatar, { src: remoteSource })
  await expect(avatar.locator('img')).toHaveAttribute('src', remoteSource)
  await expect.poll(() => avatar.evaluate((element: EditableAvatar) => element.file)).toBeUndefined()
})

test('removing an editable avatar restores its initials and emits avatar-remove', async ({ page, renderScenario }) => {
  await renderScenario(
    '<c2-editable-avatar name="Ada Lovelace" initial-count="2" src="data:image/svg+xml,<svg xmlns=\'http://www.w3.org/2000/svg\' width=\'10\' height=\'10\'></svg>" style="--c2-avatar--size:72px"></c2-editable-avatar>',
  )
  const avatar = page.locator('c2-editable-avatar')
  await avatar.evaluate((element: EditableAvatar) => {
    element.addEventListener('avatar-remove', () => {
      element.dataset.removed = 'true'
    })
  })

  await page.getByRole('button', { name: 'Remove Ada Lovelace avatar' }).click()

  await expect(avatar.locator('img')).toHaveCount(0)
  await expect(avatar.locator('.c2-avatar')).toHaveText('AL')
  await expect(page.getByRole('button', { name: 'Upload Ada Lovelace avatar' })).toBeVisible()
  await expect(avatar).toHaveAttribute('data-removed', 'true')
  await expect(avatar).toHaveJSProperty('src', undefined)
})

test('the remove button and the edit overlay are hidden through their parts', async ({ page, renderScenario }) => {
  await renderScenario(
    '<style>.plain::part(remove-button), .plain::part(edit-overlay) { display: none }</style>' +
      '<c2-editable-avatar name="Ada Lovelace" initial-count="2" src="data:image/svg+xml,<svg xmlns=\'http://www.w3.org/2000/svg\' width=\'10\' height=\'10\'></svg>" style="--c2-avatar--size:72px"></c2-editable-avatar>',
  )
  const avatar = page.locator('c2-editable-avatar')
  const remove = page.getByRole('button', { name: 'Remove Ada Lovelace avatar' })
  const overlay = avatar.locator('.edit-overlay')
  const trigger = page.getByRole('button', { name: 'Change Ada Lovelace avatar' })
  await expect(remove).toBeVisible()
  await trigger.hover()
  await expect(overlay).toHaveCSS('opacity', '1')
  const box = await avatar.boundingBox()

  await avatar.evaluate((element) => element.classList.add('plain'))
  await expect(remove).toBeHidden()
  await expect(overlay).toBeHidden()
  // Both float over the avatar, so it keeps its size, and it still opens the file picker.
  expect(await avatar.boundingBox()).toEqual(box)
  await expect(trigger).toBeEnabled()
})

test('editable avatars reject unsupported or oversized files', async ({ page, renderScenario }) => {
  await renderScenario('<c2-editable-avatar name="Ada Lovelace" accept="image/png" max-size="4"></c2-editable-avatar>')
  const avatar = page.locator('c2-editable-avatar')
  await avatar.evaluate((element: EditableAvatar) => {
    element.addEventListener('file-reject', (event) => {
      element.dataset.rejection = event.detail.reason
    })
  })
  const input = avatar.locator('input[type="file"]')

  await input.setInputFiles({ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('ok') })
  await expect(avatar).toHaveAttribute('data-rejection', 'type')
  await input.setInputFiles({ name: 'large.png', mimeType: 'image/png', buffer: Buffer.from('too large') })
  await expect(avatar).toHaveAttribute('data-rejection', 'size')
  await expect(avatar.locator('img')).toHaveCount(0)
})

test('disabled editable avatars keep change and remove controls inert', async ({ page, renderScenario }) => {
  await renderScenario(
    "<c2-editable-avatar disabled name=\"Ada Lovelace\" src=\"data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' width='10' height='10'></svg>\"></c2-editable-avatar>",
  )
  await expect(page.getByRole('button', { name: 'Change Ada Lovelace avatar' })).toBeDisabled()
  await expect(page.getByRole('button', { name: 'Remove Ada Lovelace avatar' })).toBeDisabled()
  await expect(page.locator('c2-editable-avatar input[type="file"]')).toBeDisabled()
})

test('editable avatars have no detectable accessibility violations', async ({ page, renderScenario }) => {
  await renderScenario('<c2-editable-avatar name="Ada Lovelace" initial-count="2" style="--c2-avatar--size:72px"></c2-editable-avatar>')
  await accessible(page)
})

test('the file input stays out of the accessibility tree: the button is the one way to it', async ({ page, renderScenario }) => {
  await renderScenario('<c2-editable-avatar name="Ada Lovelace"></c2-editable-avatar>')
  await expect(page.locator('c2-editable-avatar input[type="file"]')).toHaveAttribute('aria-hidden', 'true')
  await expect(page.getByRole('button')).toHaveCount(1)
  await expect(page.getByRole('button', { name: 'Upload Ada Lovelace avatar' })).toBeVisible()
})

test('an avatar taken out of the page and put back shows the chosen image again', async ({ page, renderScenario }) => {
  await renderScenario('<c2-editable-avatar name="Ada Lovelace"></c2-editable-avatar>')
  const avatar = page.locator('c2-editable-avatar')
  await avatar.locator('input[type="file"]').setInputFiles({
    name: 'ada.svg',
    mimeType: 'image/svg+xml',
    buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><rect width="10" height="10" fill="blue"/></svg>'),
  })
  await expect(avatar.locator('img')).toBeVisible()
  await avatar.evaluate((element) => {
    const parent = element.parentElement!
    element.remove()
    parent.append(element)
  })
  await expect.poll(() => avatar.locator('img').evaluate((image) => (image as HTMLImageElement).naturalWidth)).toBe(10)
  await page.getByRole('button', { name: 'Remove Ada Lovelace avatar' }).click()
  await expect(avatar.locator('img')).toHaveCount(0)
})

test('browse() opens the file picker, unless the avatar is disabled', async ({ page, renderScenario }) => {
  await renderScenario('<c2-editable-avatar name="Ada Lovelace"></c2-editable-avatar>')
  const avatar = page.locator('c2-editable-avatar')
  const chooser = page.waitForEvent('filechooser')
  await avatar.evaluate((element: EditableAvatar) => element.browse())
  await chooser
  await props(avatar, { disabled: true })
  let opened = false
  page.on('filechooser', () => (opened = true))
  await avatar.evaluate((element: EditableAvatar) => element.browse())
  await avatar.locator('.edit-overlay').click({ force: true })
  expect(opened).toBe(false)
})

test('its buttons and its status follow the language of the page', async ({ page, renderScenario }) => {
  await renderScenario(`<div lang="fr">
    <c2-editable-avatar name="Ada Lovelace" status="busy"></c2-editable-avatar>
    <c2-editable-avatar src="data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' width='10' height='10'></svg>"></c2-editable-avatar>
  </div>`)
  await expect(page.getByRole('button', { name: 'Téléverser avatar de Ada Lovelace' })).toBeVisible()
  await expect(page.locator('.c2-avatar-status')).toHaveAttribute('aria-label', 'Occupé')
  await expect(page.getByRole('button', { name: "Retirer l'avatar" })).toBeVisible()
})

test('avatar group counts and hides editable avatars like the others', async ({ page, renderScenario }) => {
  await renderScenario(`
    <c2-avatar-group max-visible="2" aria-label="Family" style="--c2-avatar-group--max-width:200px">
      <c2-editable-avatar name="Ada Lovelace"></c2-editable-avatar>
      <c2-avatar name="Grace Hopper"></c2-avatar>
      <c2-editable-avatar name="Alan Turing"></c2-editable-avatar>
    </c2-avatar-group>
  `)
  await expect(page.locator('c2-avatar-group').locator('[part="overflow"]')).toHaveText('+1')
  await expect(page.locator('c2-editable-avatar').first()).toBeVisible()
  await expect(page.locator('c2-editable-avatar').last()).toBeHidden()
  const [first, second] = await Promise.all([page.locator('c2-editable-avatar').first().boundingBox(), page.locator('c2-avatar').boundingBox()])
  expect(second!.x).toBeLessThan(first!.x + first!.width)
})

test('a small camera says at rest that the photo can be changed, unless it cannot', async ({ page, renderScenario }) => {
  await renderScenario('<c2-editable-avatar name="Grace Hopper"></c2-editable-avatar>')
  const host = page.locator('c2-editable-avatar')
  const badge = host.locator('[part="edit-badge"]')
  await expect(badge).toBeVisible()
  const [photo, corner] = await Promise.all([host.locator('.c2-avatar').boundingBox(), badge.boundingBox()])
  expect(photo!.width).toBe(64)
  expect(corner!.x + corner!.width).toBeGreaterThanOrEqual(photo!.x + photo!.width)
  await host.evaluate((element) => element.toggleAttribute('disabled', true))
  await expect(badge).toBeHidden()
})

test('the camera leaves its corner to a badge of the application, also to one that comes later', async ({ page, renderScenario }) => {
  await renderScenario(
    '<c2-editable-avatar name="Ada Lovelace"><span slot="badge">3</span></c2-editable-avatar><c2-editable-avatar name="Ada Lovelace"></c2-editable-avatar>',
  )
  const [first, second] = [page.locator('c2-editable-avatar').first(), page.locator('c2-editable-avatar').last()]
  const apart = async (host: typeof first) => {
    const [camera, badge] = await Promise.all([host.locator('.edit-badge').boundingBox(), host.locator('[slot="badge"]').boundingBox()])
    return camera!.x + camera!.width <= badge!.x
  }
  expect(await apart(first)).toBe(true)
  await second.evaluate((host) => host.insertAdjacentHTML('beforeend', '<span slot="badge">3</span>'))
  await expect.poll(() => apart(second)).toBe(true)
  await second.evaluate((host) => host.querySelector('[slot="badge"]')!.remove())
  const [box, camera] = await Promise.all([second.boundingBox(), second.locator('.edit-badge').boundingBox()])
  await expect.poll(async () => (await second.locator('.edit-badge').boundingBox())!.x).toBeGreaterThan(box!.x + box!.width / 2)
  expect(camera).not.toBeNull()
})

test('the camera leaves its corner to a status', async ({ page, renderScenario }) => {
  await renderScenario('<c2-editable-avatar name="Ada Lovelace" status="busy"></c2-editable-avatar>')
  const camera = (await page.locator('c2-editable-avatar .edit-badge').boundingBox())!
  const status = (await page.locator('c2-editable-avatar .c2-avatar-status').boundingBox())!
  expect(camera.x + camera.width).toBeLessThan(status.x)
})

test('on a small avatar the camera is smaller too, and clear of the remove button', async ({ page, renderScenario }) => {
  await renderScenario(
    `<c2-editable-avatar name="Ada Lovelace" src="data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' width='10' height='10'></svg>" style="--c2-avatar--size: 32px"></c2-editable-avatar>`,
  )
  const host = page.locator('c2-editable-avatar')
  const [camera, remove] = await Promise.all([host.locator('.edit-badge').boundingBox(), host.locator('.remove-action').boundingBox()])
  expect(camera!.width).toBeLessThan(16)
  expect(camera!.width).toBeCloseTo(camera!.height, 0)
  expect(camera!.y).toBeGreaterThanOrEqual(remove!.y + remove!.height - 1)
})

test('in a group, an editable avatar is as large as the others, unless a size is set', async ({ page, renderScenario }) => {
  await renderScenario(
    `<c2-avatar-group><c2-editable-avatar name="Ada Lovelace"></c2-editable-avatar><c2-avatar name="Grace Hopper"></c2-avatar></c2-avatar-group>`,
  )
  const width = (tag: string) => page.locator(tag).evaluate((host) => host.getBoundingClientRect().width)
  expect(await width('c2-editable-avatar')).toBe(32)
  await page.locator('c2-avatar-group').evaluate((group: HTMLElement) => group.style.setProperty('--c2-avatar--size', '40px'))
  expect(await width('c2-editable-avatar')).toBe(40)
  expect(await width('c2-avatar')).toBe(40)
})

test('the camera leaves its corner to a badge forwarded late from another component', async ({ page, renderScenario }) => {
  await renderScenario('<div id="around"></div>')
  await page.locator('#around').evaluate((around) => {
    around.attachShadow({ mode: 'open' }).innerHTML = '<c2-editable-avatar name="Ada Lovelace"><slot name="count" slot="badge"></slot></c2-editable-avatar>'
  })
  const camera = page.locator('#around .edit-badge')
  const right = async () => {
    const [host, badge] = await Promise.all([page.locator('#around c2-editable-avatar').boundingBox(), camera.boundingBox()])
    return badge!.x > host!.x + host!.width / 2
  }
  await expect.poll(right).toBe(true)
  await page.locator('#around').evaluate((around) => around.insertAdjacentHTML('beforeend', '<span slot="count">3</span>'))
  await expect.poll(right).toBe(false)
})
