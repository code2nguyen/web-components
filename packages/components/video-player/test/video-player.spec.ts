import { test, expect, accessible, watch } from '../../../../tests/component-fixture'
import type { Locator, Page } from '@playwright/test'

const MEDIA = '/apps/ui/public/media'
// A 24 s, three-chapter video (Intro, Dashboards, Reports at 0, 8 and 16 s) with English and French captions.
const VIDEO = `<video muted playsinline preload="auto" src="${MEDIA}/tour.webm" poster="${MEDIA}/tour-poster.jpg">
  <track kind="captions" srclang="en" label="English" src="${MEDIA}/tour.en.vtt" />
  <track kind="captions" srclang="fr" label="Français" src="${MEDIA}/tour.fr.vtt" />
  <track kind="chapters" srclang="en" src="${MEDIA}/tour.chapters.vtt" />
</video>`

const player = (page: Page) => page.locator('c2-video-player')
const video = (page: Page) => page.locator('c2-video-player video').first()
const seek = (locator: Locator) => locator.locator('[part="seek"]')
const ready = (page: Page) => expect.poll(() => video(page).evaluate((element) => (element as HTMLVideoElement).readyState >= 1)).toBe(true)
/** With the English captions on. Not a `default` track: in WebKit the settings of the viewer decide about that one. */
const captioned = async (page: Page) => {
  await ready(page)
  await video(page).evaluate((element) => ((element as HTMLVideoElement).textTracks[0].mode = 'showing'))
}
const mediaTime = (page: Page) => video(page).evaluate((element) => (element as HTMLVideoElement).currentTime)
const events = async (locator: Locator) => JSON.parse((await locator.getAttribute('data-events')) ?? '[]')

test('a slotted video gets a named group, a big play button, chapters from its track and the time; it passes axe', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-video-player label="Product tour">${VIDEO}</c2-video-player>`)
  await expect(player(page)).toHaveHostAria('role', 'group')
  await expect(player(page)).toHaveHostAria('aria-label', 'Product tour')
  await expect(page.getByRole('button', { name: 'Play Product tour' })).toBeVisible()
  await ready(page)
  await expect(player(page).locator('.time')).toHaveText(/0:00 \/ 0:24/)
  // The chapters track gives three segments, the first one named in the time.
  await expect(player(page).locator('.segment')).toHaveCount(3)
  await expect(player(page).locator('.time')).toContainText('Intro')
  // The player never writes on the author's video.
  const attributes = (element: Element) => Object.fromEntries(element.getAttributeNames().map((name) => [name, element.getAttribute(name)]))
  expect(await video(page).evaluate(attributes)).toEqual({
    muted: '',
    playsinline: '',
    preload: 'auto',
    src: `${MEDIA}/tour.webm`,
    poster: `${MEDIA}/tour-poster.jpg`,
  })
  expect(await player(page).evaluate((element) => (element as HTMLElement & { media: HTMLVideoElement }).media === element.querySelector('video'))).toBe(true)
  await accessible(page)
})

test('playing, pausing and seeking: the big button starts it, the seek bar says where it is, chapter-change fires', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-video-player label="Product tour">${VIDEO}</c2-video-player>`)
  await watch(player(page), 'chapter-change')
  await ready(page)
  await page.getByRole('button', { name: 'Play Product tour' }).click()
  await expect(page.getByRole('button', { name: 'Play Product tour' })).toHaveCount(0)
  await expect.poll(() => mediaTime(page)).toBeGreaterThan(0.2)
  await expect(player(page)).toHaveState('playing')
  await page.getByRole('button', { name: 'Pause', exact: true }).click()
  await expect(player(page)).not.toHaveState('playing')
  // Seeking into the second chapter.
  await seek(player(page)).focus()
  await page.keyboard.press('4')
  await expect.poll(() => mediaTime(page)).toBeCloseTo(9.6, 0)
  await expect(seek(player(page))).toHaveAttribute('aria-valuetext', '0:09 of 0:24, Dashboards')
  await expect.poll(() => events(player(page))).toContainEqual({ index: 1, chapter: { start: 8, title: 'Dashboards' } })
  await expect(player(page).locator('.time')).toContainText('Dashboards')
})

test('the keyboard: K plays, arrows seek, J and L jump 10 s, M mutes, Home and End go to the ends', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-video-player label="Product tour">${VIDEO}</c2-video-player>`)
  await ready(page)
  await page.getByRole('button', { name: 'Play', exact: true }).focus()
  await page.keyboard.press('k')
  await expect(player(page)).toHaveState('playing')
  await page.keyboard.press('k')
  await expect(player(page)).not.toHaveState('playing')
  await page.keyboard.press('End')
  await expect.poll(() => mediaTime(page)).toBeGreaterThan(23)
  await page.keyboard.press('Home')
  await expect.poll(() => mediaTime(page)).toBe(0)
  await page.keyboard.press('l')
  await expect.poll(() => mediaTime(page)).toBeCloseTo(10, 0)
  await page.keyboard.press('ArrowRight')
  await expect.poll(() => mediaTime(page)).toBeCloseTo(15, 0)
  await page.keyboard.press('j')
  await page.keyboard.press('ArrowLeft')
  await expect.poll(() => mediaTime(page)).toBeCloseTo(0, 0)
  // The video starts muted; M unmutes it and mutes it again.
  await page.keyboard.press('m')
  await expect.poll(() => video(page).evaluate((element) => (element as HTMLVideoElement).muted)).toBe(false)
  await expect(page.getByRole('button', { name: 'Mute', exact: true })).toBeVisible()
  await page.keyboard.press('m')
  await expect.poll(() => video(page).evaluate((element) => (element as HTMLVideoElement).muted)).toBe(true)
})

test('hovering the seek bar shows the time, the chapter and the thumbnail from the sprite; a drag seeks', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-video-player label="Product tour" thumbnails="${MEDIA}/tour-thumbs.vtt">${VIDEO}</c2-video-player>`)
  await ready(page)
  const box = (await seek(player(page)).boundingBox())!
  // 75% of 24 s: 18 s, in Reports, on the sprite's tenth tile (row 2, column 1).
  await page.mouse.move(box.x + box.width * 0.75, box.y + box.height / 2)
  const preview = player(page).locator('[part="preview"]')
  await expect(preview.locator('.label')).toHaveText('Reports · 0:18')
  const thumb = preview.locator('img')
  await expect(thumb).toHaveAttribute('src', /tour-thumbs\.jpg$/)
  await expect(thumb).toHaveCSS('width', '160px')
  await expect(thumb).toHaveCSS('object-position', '-160px -180px')
  await page.mouse.down()
  await page.mouse.move(box.x + box.width * 0.25, box.y + box.height / 2, { steps: 4 })
  await page.mouse.up()
  await expect.poll(() => mediaTime(page)).toBeCloseTo(6, 0)
  await page.mouse.move(box.x + box.width / 2, box.y - 120)
  await expect(preview).toHaveCount(0)
})

test('the settings menu sets the speed and the captions; the captions button and C turn them off and on again', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-video-player label="Product tour">${VIDEO}</c2-video-player>`)
  await ready(page)
  const settings = page.getByRole('button', { name: 'Settings' })
  await settings.click()
  // Menu rows state their role through ElementInternals, which getByRole cannot read: find them by value.
  const row = (value: string) => player(page).locator(`c2-menu-item[value="${value}"]`)
  await row('rate:1.5').click()
  await expect.poll(() => video(page).evaluate((element) => (element as HTMLVideoElement).playbackRate)).toBe(1.5)
  await expect(player(page).locator('.announcement')).toHaveText('Speed 1.5×')
  await settings.click()
  await expect(row('rate:1.5')).toHaveAttribute('checked', '')
  await expect(row('rate:1.5')).toContainText('1.5×')
  await expect(row('cc:1')).toContainText('Français')
  await row('cc:1').click()
  const modes = () => video(page).evaluate((element) => [...(element as HTMLVideoElement).textTracks].map((track) => `${track.kind}:${track.mode}`))
  await expect.poll(modes).toEqual(['captions:disabled', 'captions:showing', 'chapters:hidden'])
  const cc = page.getByRole('button', { name: 'Turn off captions: Français' })
  await expect(cc).toHaveAttribute('aria-pressed', 'true')
  await cc.click()
  await expect.poll(modes).toEqual(['captions:disabled', 'captions:disabled', 'chapters:hidden'])
  // C brings back the last track.
  await page.getByRole('button', { name: 'Turn on captions: Français' }).focus()
  await page.keyboard.press('c')
  await expect.poll(modes).toEqual(['captions:disabled', 'captions:showing', 'chapters:hidden'])
  await accessible(page)
})

test('while playing, the controls hide once the pointer rests and come back when it moves', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-video-player label="Product tour">${VIDEO}</c2-video-player>`)
  await ready(page)
  await page.getByRole('button', { name: 'Play Product tour' }).click()
  await expect(player(page)).toHaveState('playing')
  const box = (await player(page).boundingBox())!
  await page.mouse.move(box.x + box.width / 2, box.y + 40)
  await expect(player(page)).toHaveState('idle', { timeout: 6000 })
  await expect(player(page).locator('[part="controls"]')).toHaveCSS('opacity', '0')
  await page.mouse.move(box.x + box.width / 2 + 20, box.y + 60)
  await expect(player(page)).not.toHaveState('idle')
  // Paused, the controls stay.
  await page.keyboard.press('Escape')
  await video(page).evaluate((element) => (element as HTMLVideoElement).pause())
  await expect(player(page)).not.toHaveState('playing')
})

test('src renders the player’s own video; a missing file shows the error panel with a way to try again', async ({ page, renderScenario }) => {
  await renderScenario(
    `<c2-video-player id="own" label="Own" src="${MEDIA}/tour.webm" poster="${MEDIA}/tour-poster.jpg" chapters='[{"start":0,"title":"Start"},{"start":12,"title":"End"}]'></c2-video-player>
     <c2-video-player id="broken" label="Broken" src="${MEDIA}/missing.webm"></c2-video-player>`,
  )
  const own = page.locator('#own')
  expect(await own.evaluate((element) => (element as HTMLElement & { media: HTMLVideoElement }).media?.classList.contains('own'))).toBe(true)
  await expect(own.locator('.time')).toHaveText(/0:00 \/ 0:24 · Start/)
  await expect(own.locator('.segment')).toHaveCount(2)
  const broken = page.locator('#broken')
  await expect(broken.getByRole('alert')).toContainText('The video can’t be played')
  await expect(broken.getByRole('alert')).toContainText('not found')
  await expect(broken.getByRole('button', { name: 'Play Broken' })).toHaveCount(0)
  await broken.getByRole('button', { name: 'Try again' }).click()
  await expect(broken.getByRole('alert')).toBeVisible()
})

test('parseVtt reads cue times and text; formatTime writes minutes, and hours past the hour', async ({ page, renderScenario }) => {
  await renderScenario('')
  const result = await page.evaluate(() => {
    const { parseVtt, formatTime } = (window as unknown as { vtt: { parseVtt(text: string): unknown; formatTime(value: number, hours?: boolean): string } }).vtt
    return {
      cues: parseVtt('WEBVTT\n\nintro\n00:00.000 --> 00:08.000 align:start\nIntro\n\n00:01:02.500 --> 01:00:00.000\nTwo\nlines\n'),
      times: [formatTime(0), formatTime(75), formatTime(3725), formatTime(65, true), formatTime(Number.NaN)],
    }
  })
  expect(result.cues).toEqual([
    { start: 0, end: 8, text: 'Intro' },
    { start: 62.5, end: 3600, text: 'Two\nlines' },
  ])
  expect(result.times).toEqual(['0:00', '1:15', '1:02:05', '0:01:05', '0:00'])
})

test('a video whose every <source> fails shows the error panel, though the video itself never fires error', async ({ page, renderScenario }) => {
  await renderScenario(
    `<c2-video-player label="Sources"><video muted playsinline><source src="${MEDIA}/missing.webm" type="video/webm" /><source src="${MEDIA}/missing-too.webm" type="video/webm" /></video></c2-video-player>`,
  )
  await expect(player(page).getByRole('alert')).toContainText('The video can’t be played')
  await expect(player(page).getByRole('button', { name: 'Play Sources' })).toHaveCount(0)
})

test('a new source while playing leaves the player paused, not stuck on Pause', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-video-player label="Product tour">${VIDEO}</c2-video-player>`)
  await ready(page)
  await page.getByRole('button', { name: 'Play Product tour' }).click()
  await expect(player(page)).toHaveState('playing')
  // The app swaps the file: the media resets (emptied) without a pause event.
  await video(page).evaluate((element, src) => ((element as HTMLVideoElement).src = src), `${MEDIA}/tour.webm?next`)
  await expect(player(page)).not.toHaveState('playing')
  await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeVisible()
})

test('a control clicked with the mouse keeps its focus but no longer keeps the controls up', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-video-player label="Product tour">${VIDEO}</c2-video-player>`)
  await ready(page)
  await page.getByRole('button', { name: 'Play Product tour' }).click()
  await page.getByRole('button', { name: 'Pause', exact: true }).click()
  await page.getByRole('button', { name: 'Play', exact: true }).click()
  await expect(player(page)).toHaveState('playing')
  await expect(page.getByRole('button', { name: 'Pause', exact: true })).toBeFocused()
  await expect(player(page)).toHaveState('idle', { timeout: 6000 })
})

test('without a label the group is named in the page language, and follows a change of lang', async ({ page, renderScenario }) => {
  await renderScenario(`<div lang="en"><c2-video-player>${VIDEO}</c2-video-player></div>`)
  await page.evaluate(() =>
    (window as unknown as { addTranslations(map: object): void }).addTranslations({ fr: { 'video-player': { player: 'Lecteur vidéo' } } }),
  )
  await expect(player(page)).toHaveHostAria('aria-label', 'Video player')
  await page.locator('div[lang]').evaluate((element) => element.setAttribute('lang', 'fr'))
  await expect(player(page)).toHaveHostAria('aria-label', 'Lecteur vidéo')
})

test('right to left, the seek bar runs from the right and ← moves forward', async ({ page, renderScenario }) => {
  await renderScenario(`<div dir="rtl"><c2-video-player label="Product tour">${VIDEO}</c2-video-player></div>`)
  await ready(page)
  const box = (await seek(player(page)).boundingBox())!
  // A quarter of the way from the right edge: about 6 s of 24.
  await page.mouse.click(box.x + box.width * 0.75, box.y + box.height / 2)
  await expect.poll(() => mediaTime(page)).toBeCloseTo(6, 0)
  await seek(player(page)).focus()
  await page.keyboard.press('Home')
  await page.keyboard.press('ArrowLeft')
  await expect.poll(() => mediaTime(page)).toBeCloseTo(5, 0)
  // The handle sits right of centre for an early time.
  const handle = (await player(page).locator('.handle').boundingBox())!
  expect(handle.x).toBeGreaterThan(box.x + box.width / 2)
  // The played fill grows from the right edge of the first chapter, the rightmost one.
  const first = (await player(page).locator('.segment').first().boundingBox())!
  const played = (await player(page).locator('.segment').first().locator('.played').boundingBox())!
  expect(played.width).toBeGreaterThan(0)
  expect(played.x + played.width).toBeCloseTo(first.x + first.width, 0)
})

test('one malformed thumbnail cue costs only its own preview; a cleared thumbnails URL drops a file still loading', async ({ page, renderScenario }) => {
  await renderScenario('')
  const cues = await page.evaluate(() => {
    const { thumbnailFromCue } = (window as unknown as { vtt: { thumbnailFromCue(text: string, base: string): unknown } }).vtt
    return [
      thumbnailFromCue('http://[bad/sprite.jpg#xywh=0,0,160,90', 'http://example.test/'),
      thumbnailFromCue('sprite.jpg#xywh=160,90,160,90', 'http://example.test/media/thumbs.vtt'),
    ]
  })
  expect(cues).toEqual([null, { url: 'http://example.test/media/sprite.jpg', x: 160, y: 90, w: 160, h: 90 }])
  // A file whose first cue cannot be resolved still previews every other one.
  const sprite = `${MEDIA}/tour-thumbs.jpg`
  const body = [
    'WEBVTT',
    '',
    '00:00.000 --> 00:12.000',
    'http://[bad/x.jpg#xywh=0,0,160,90',
    '',
    '00:12.000 --> 00:24.000',
    `${sprite}#xywh=0,0,160,90`,
    '',
  ].join('\n')
  await page.route('**/mixed-thumbs.vtt', (route) => route.fulfill({ contentType: 'text/vtt', body }))
  let release: () => void = () => undefined
  let requested: () => void = () => undefined
  const intercepted = new Promise<void>((resolve) => (requested = resolve))
  await page.route('**/slow-thumbs.vtt', async (route) => {
    const held = new Promise<void>((resolve) => (release = resolve))
    requested()
    await held
    await route.fulfill({ contentType: 'text/vtt', body })
  })
  await renderScenario(`<c2-video-player id="mixed" label="Mixed" thumbnails="/mixed-thumbs.vtt">${VIDEO}</c2-video-player>`)
  await ready(page)
  const box = (await seek(player(page)).boundingBox())!
  await page.mouse.move(box.x + box.width * 0.75, box.y + box.height / 2)
  await expect(player(page).locator('[part="preview"] img')).toHaveAttribute('src', /tour-thumbs\.jpg$/)
  await page.mouse.move(box.x + box.width / 2, box.y - 120)
  // Cleared while its file is still on the way: the answer must not bring the previews back.
  await player(page).evaluate((element) => ((element as HTMLElement & { thumbnails: unknown }).thumbnails = '/slow-thumbs.vtt'))
  await intercepted
  await player(page).evaluate((element) => ((element as HTMLElement & { thumbnails: unknown }).thumbnails = undefined))
  release()
  await page.evaluate(() => new Promise((resolve) => setTimeout(resolve, 300)))
  await page.mouse.move(box.x + box.width * 0.75, box.y + box.height / 2)
  await expect(player(page).locator('[part="preview"] .label')).toBeVisible()
  await expect(player(page).locator('[part="preview"] img')).toHaveCount(0)
})

test('a removed chapters track takes its chapters along; a detached video leaves nothing of itself on screen', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-video-player label="Product tour">${VIDEO}</c2-video-player>`)
  await ready(page)
  await expect(player(page).locator('.segment')).toHaveCount(3)
  await page.locator('track[kind="chapters"]').evaluate((element) => element.remove())
  await expect(player(page).locator('.segment')).toHaveCount(1)
  await expect(player(page).locator('.time')).not.toContainText('Intro')
  await page.getByRole('button', { name: 'Play Product tour' }).click()
  await expect.poll(() => mediaTime(page)).toBeGreaterThan(0.3)
  await video(page).evaluate((element) => element.remove())
  await expect(player(page).locator('.time')).toHaveText(/^0:00 \/ 0:00/)
  await expect(page.getByRole('button', { name: 'Play Product tour' })).toBeVisible()
})

test('with focus on the closed settings button the player keys still work', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-video-player label="Product tour">${VIDEO}</c2-video-player>`)
  await ready(page)
  await player(page).getByRole('button', { name: 'Settings' }).focus()
  expect(await video(page).evaluate((element) => (element as HTMLVideoElement).muted)).toBe(true)
  await page.keyboard.press('m')
  await expect.poll(() => video(page).evaluate((element) => (element as HTMLVideoElement).muted)).toBe(false)
})

test('inside a centring flex frame the player keeps its width instead of shrinking to nothing', async ({ page, renderScenario }) => {
  await renderScenario(
    `<div id="frame" style="display: flex; justify-content: center; width: 480px">${'<c2-video-player label="Product tour">' + VIDEO + '</c2-video-player>'}</div>`,
  )
  const frame = (await page.locator('#frame').boundingBox())!
  const box = (await player(page).boundingBox())!
  expect(box.width).toBeCloseTo(frame.width, 0)
  expect(box.height).toBeCloseTo((frame.width * 9) / 16, 0)
})

test('every control icon is drawn: its shapes are SVG elements with a size, also the buttons added after the first render', async ({
  page,
  renderScenario,
}) => {
  await renderScenario(`<c2-video-player label="Product tour">${VIDEO}</c2-video-player>`)
  await ready(page)
  // The buttons a browser supports appear once the player knows it: wait for them before reading the icons.
  const fullscreen = await page.evaluate(() => !!document.fullscreenEnabled)
  await expect(page.getByRole('button', { name: 'Full screen' })).toHaveCount(fullscreen ? 1 : 0)
  const icons = await player(page).evaluate((element) =>
    [...element.shadowRoot!.querySelectorAll('button svg')].map((svg) => ({
      button: svg.closest('button')!.getAttribute('aria-label'),
      svgShapes: [...svg.children].every((shape) => shape.namespaceURI === 'http://www.w3.org/2000/svg'),
      drawn: (svg as SVGSVGElement).getBBox().width > 0,
    })),
  )
  expect(icons.length).toBeGreaterThan(3)
  expect(icons.filter((icon) => !icon.svgShapes || !icon.drawn)).toEqual([])
})

test('each bar button, the spinner and the error icon hide through their parts, and the bar closes up', async ({ page, renderScenario }) => {
  await renderScenario(
    `<c2-video-player id="tour" label="Product tour">${VIDEO}</c2-video-player>
     <c2-video-player id="broken" label="Broken" src="${MEDIA}/missing.webm"></c2-video-player>`,
  )
  await ready(page)
  const tour = page.locator('#tour')
  const part = (name: string) => tour.locator(`[part="${name}"]`)
  await page.getByRole('button', { name: 'Play Product tour' }).click()
  await expect(tour).toHaveState('playing')
  await tour.evaluate((element) => (element as HTMLElement & { pause(): void }).pause())
  const fullscreen = await page.evaluate(() => !!document.fullscreenEnabled)
  const pip = await page.evaluate(() => !!document.pictureInPictureEnabled)
  const always = ['play-button', 'volume', 'mute-button', 'volume-slider', 'captions-button', 'settings', 'settings-button']
  const names = [...always, ...(pip ? ['pip-button'] : []), ...(fullscreen ? ['fullscreen-button'] : [])]
  for (const name of names) await expect(part(name)).toBeVisible()
  // The spinner shows while the video buffers.
  await tour.evaluate((element) => ((element as unknown as { waiting: boolean }).waiting = true))
  await expect(part('spinner')).toBeVisible()

  const controls = (await tour.locator('.controls').boundingBox())!
  const time = tour.locator('.time')
  expect((await time.boundingBox())!.x).toBeGreaterThan(controls.x + 60)
  await page.addStyleTag({
    content: `#tour::part(play-button), #tour::part(volume), #tour::part(captions-button), #tour::part(settings), #tour::part(pip-button),
      #tour::part(fullscreen-button), #tour::part(spinner) { display: none }`,
  })
  for (const name of [...names, 'spinner']) await expect(part(name)).toBeHidden()
  // Nothing of the buttons stays: the time starts the bar, after its own 8px margin.
  expect((await time.boundingBox())!.x).toBeCloseTo(controls.x + 8, 0)

  const broken = page.locator('#broken')
  const icon = broken.locator('[part="error-icon"]')
  const message = broken.locator('.error .message')
  const retry = broken.locator('.error .retry')
  await expect(icon).toBeVisible()
  const gap = async () => (await retry.boundingBox())!.y + (await retry.boundingBox())!.height - (await message.boundingBox())!.y
  const iconTop = (await icon.boundingBox())!.y
  const before = (await message.boundingBox())!.y
  const textHeight = await gap()
  await page.addStyleTag({ content: `#broken::part(error-icon) { display: none }` })
  await expect(icon).toBeHidden()
  // The text block is centred on its own: it moves up by half of the 32px icon and its 8px gap, and keeps its size.
  expect((await message.boundingBox())!.y).toBeCloseTo(before - 20, 0)
  expect((await message.boundingBox())!.y).toBeGreaterThan(iconTop)
  expect(await gap()).toBeCloseTo(textHeight, 0)
})

test('captions stand above the controls while these show, and take their own place back after', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-video-player label="Tour">${VIDEO}</c2-video-player>`)
  await captioned(page)
  const lines = () =>
    video(page).evaluate((element) => [...((element as HTMLVideoElement).textTracks[0].cues ?? [])].slice(0, 1).map((cue) => (cue as VTTCue).line))
  // Paused: the controls show.
  await expect.poll(async () => typeof (await lines())[0]).toBe('number')
  expect((await lines())[0]).toBeLessThan(-2)
  await video(page).evaluate((element) => (element as HTMLVideoElement).play())
  await page.mouse.move(1, 1)
  await expect.poll(() => player(page).evaluate((element: Element) => element.matches(':state(idle)'))).toBe(true)
  await expect.poll(lines).toEqual(['auto'])
})

test('a caption that takes several rows by itself stands above the controls whole', async ({ page, renderScenario }) => {
  await renderScenario(`<div style="width: 300px"><c2-video-player label="Tour">${VIDEO}</c2-video-player></div>`)
  await captioned(page)
  const line = () => video(page).evaluate((element) => (Array.from((element as HTMLVideoElement).textTracks[0].cues ?? [])[0] as VTTCue | undefined)?.line)
  await expect.poll(async () => typeof (await line())).toBe('number')
  const short = (await line()) as number
  await video(page).evaluate((element) => {
    const cue = (element as HTMLVideoElement).textTracks[0].cues![0] as VTTCue
    cue.text = 'word '.repeat(40).trim()
  })
  await player(page).evaluate((element: Element) => (element as HTMLElement & { requestUpdate(): void }).requestUpdate())
  await page.locator('c2-video-player').hover()
  await expect.poll(line).toBeLessThan(short - 1)

  // Marks of the caption file take no room, and a Chinese sign takes that of two letters.
  const write = async (text: string) => {
    await video(page).evaluate((element, text) => (((element as HTMLVideoElement).textTracks[0].cues![0] as VTTCue).text = text), text)
    await player(page).evaluate((element: Element) => (element as HTMLElement & { requestUpdate(): void }).requestUpdate())
  }
  await write('<00:00:01.000>'.repeat(20) + 'One')
  await expect.poll(line).toBe(short)
  await write('\u8336'.repeat(40))
  await expect.poll(line).toBeLessThan(short)

  // Upright text counts its lines from the side: it stays.
  await video(page).evaluate((element) => {
    const cue = (element as HTMLVideoElement).textTracks[0].cues![0] as VTTCue
    cue.vertical = 'rl'
    cue.line = 'auto'
  })
  await write('One')
  await page.evaluate(() => new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))))
  expect(await line()).toBe('auto')
})

test('in a tall player a short caption stands above the controls too', async ({ page, renderScenario }) => {
  await renderScenario(
    `<style>#tall::part(video) { height: 533px; object-fit: cover }</style><div style="width: 300px"><c2-video-player id="tall" label="Tour">${VIDEO.replace('<video ', '<video style="height: 533px" ')}</c2-video-player></div>`,
  )
  await captioned(page)
  await expect.poll(() => video(page).evaluate((element) => element.clientHeight)).toBeGreaterThan(500)
  const line = () => video(page).evaluate((element) => (Array.from((element as HTMLVideoElement).textTracks[0].cues ?? [])[0] as VTTCue | undefined)?.line)
  await expect.poll(async () => typeof (await line())).toBe('number')
  const controls = await page.locator('c2-video-player .controls').evaluate((bar) => bar.getBoundingClientRect().height)
  // A line of captions is about 5% of the shorter side.
  expect(Math.abs((await line()) as number) * 300 * 0.06).toBeGreaterThan(controls)
})

test('with the controls taken away, captions keep their place', async ({ page, renderScenario }) => {
  await renderScenario(`<style>c2-video-player::part(controls) { display: none }</style><c2-video-player label="Tour">${VIDEO}</c2-video-player>`)
  await captioned(page)
  await player(page).hover()
  await expect.poll(() => video(page).evaluate((element) => (element as HTMLVideoElement).textTracks[0].cues?.length ?? 0)).toBeGreaterThan(0)
  await page.waitForFunction(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done(true)))))
  expect(await video(page).evaluate((element) => ((element as HTMLVideoElement).textTracks[0].cues![0] as VTTCue).line)).toBe('auto')
})
