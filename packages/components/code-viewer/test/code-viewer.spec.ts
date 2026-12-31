import type { Page } from '@playwright/test'
import { test, expect, props, watch, accessible, clipboard, optsOutOfTextEnlargement } from '../../../../tests/component-fixture'

test('initial title and source discovery do not schedule a second Lit update', async ({ page, renderScenario }) => {
  const warnings: string[] = []
  page.on('console', (message) => {
    if (message.type() === 'warning' && message.text().includes('c2-code-viewer scheduled an update')) warnings.push(message.text())
  })
  await renderScenario('<c2-code-viewer><span slot="title">Example</span><template>const ready = true</template></c2-code-viewer>')
  await expect(page.getByText('Example', { exact: true })).toBeVisible()
  expect(warnings).toEqual([])
})

test('highlights code, line numbers and selected lines without changing source text', async ({ page, renderScenario }) => {
  await renderScenario('<c2-code-viewer language="javascript" line-numbers highlight-lines="2" code="const a = 1;\\nconst b = 2;"></c2-code-viewer>')
  await expect(page.locator('pre.shiki:not(.plain)')).toBeVisible()
  await expect(page.locator('pre code')).toHaveText('const a = 1;\nconst b = 2;')
  await expect(page.locator('pre code .line')).toHaveCount(2)
  await accessible(page)
})
test('unrecognized languages render escaped text safely and update', async ({ page, renderScenario }) => {
  await renderScenario('<c2-code-viewer language="not-a-language" code="&lt;script&gt;bad()&lt;/script&gt;"></c2-code-viewer>')
  await expect(page.locator('pre code')).toHaveText('<script>bad()</script>')
  await expect(page.locator('c2-code-viewer script')).toHaveCount(0)
  await props(page.locator('c2-code-viewer'), { code: 'replacement', inline: true })
  await expect(page.locator('code.c2-code-viewer-inline')).toHaveText('replacement')
})
test('copy uses original source and emits code-copy', async ({ page, renderScenario }) => {
  await renderScenario('<c2-code-viewer copyable code="const answer = 42;"><span slot="title">Example</span></c2-code-viewer>')
  await clipboard(page)
  await watch(page.locator('c2-code-viewer'), 'code-copy')
  await page.getByRole('button', { name: 'Copy code' }).click()
  await expect(page.locator('html')).toHaveAttribute('data-clipboard', 'const answer = 42;')
  await expect(page.getByRole('button', { name: 'Copied', exact: true })).toBeVisible()
})

test('terminal variant adds window controls, language and copy action', async ({ page, renderScenario }) => {
  await renderScenario('<c2-code-viewer variant="terminal" language="bash" code="curl https://example.com"></c2-code-viewer>')
  await expect(page.locator('.terminal-dots i')).toHaveCount(3)
  await expect(page.getByText('bash', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Copy code' })).toBeVisible()
})

test('public parts style title, header, body and copy button regions', async ({ page, renderScenario }) => {
  await renderScenario('<c2-code-viewer copyable code="const value = 1"><span slot="title">example.ts</span></c2-code-viewer>')
  await page.addStyleTag({
    content:
      'c2-code-viewer::part(header){background:rgb(1,2,3)}c2-code-viewer::part(title){background:rgb(4,5,6)}c2-code-viewer::part(body){background:rgb(7,8,9)}c2-code-viewer::part(copy-button){background:rgb(10,11,12)}',
  })
  const host = page.locator('c2-code-viewer')
  await expect(host.locator('.c2-code-viewer-header')).toHaveCSS('background-color', 'rgb(1, 2, 3)')
  await expect(host.locator('slot[name="title"]')).toHaveCSS('background-color', 'rgb(4, 5, 6)')
  await expect(host.locator('.c2-code-viewer-body')).toHaveCSS('background-color', 'rgb(7, 8, 9)')
  await expect(host.locator('.c2-code-viewer-copy')).toHaveCSS('background-color', 'rgb(10, 11, 12)')
})

test('the css-variables theme colours tokens and the frame from the --c2-code-viewer__theme--* variables', async ({ page, renderScenario }) => {
  await renderScenario(
    '<c2-code-viewer theme="css-variables" language="javascript" code="const a = 1;" style="--c2-code-viewer__theme--token-keyword: rgb(1, 2, 3); --c2-code-viewer__theme--background: rgb(250, 240, 230)"></c2-code-viewer>',
  )
  await expect(page.locator('pre.shiki:not(.plain)')).toBeVisible()
  await expect(page.locator('pre code span', { hasText: /^const$/ })).toHaveCSS('color', 'rgb(1, 2, 3)')
  await expect(page.locator('c2-code-viewer .c2-code-viewer')).toHaveCSS('background-color', 'rgb(250, 240, 230)')
})

const LIGHT_BG = 'rgb(255, 255, 255)' // github-light
const DARK_BG = 'rgb(13, 17, 23)' // github-dark-default
const dual = (scheme: string) =>
  `<c2-code-viewer data-scheme="${scheme}" ${scheme === 'auto' ? '' : `color-scheme="${scheme}"`} language="ts" theme="github-light" dark-theme="github-dark-default" code="const a = 1"></c2-code-viewer>`
const frame = (page: Page, scheme: string) => page.locator(`c2-code-viewer[data-scheme="${scheme}"] .c2-code-viewer`)
const keyword = (page: Page, scheme: string) => page.locator(`c2-code-viewer[data-scheme="${scheme}"] pre.shiki span`, { hasText: /^const$/ })

test.describe('color-scheme="auto"', () => {
  test('follows a dark color-scheme on the root, on a light OS', async ({ page, renderScenario }) => {
    await page.emulateMedia({ colorScheme: 'light' })
    await renderScenario(`<style>:root { color-scheme: dark }</style>${dual('auto')}${dual('dark')}`)
    await expect(page.locator('pre.shiki:not(.plain)')).toHaveCount(2)
    await expect(frame(page, 'auto')).toHaveCSS('background-color', DARK_BG)
    const darkKeyword = await keyword(page, 'dark').evaluate((el) => getComputedStyle(el).color)
    await expect(keyword(page, 'auto')).toHaveCSS('color', darkKeyword)
    await accessible(page)
  })

  test('follows a light color-scheme on the root, on a dark OS', async ({ page, renderScenario }) => {
    await page.emulateMedia({ colorScheme: 'dark' })
    await renderScenario(`<style>:root { color-scheme: light }</style>${dual('auto')}${dual('light')}`)
    await expect(page.locator('pre.shiki:not(.plain)')).toHaveCount(2)
    await expect(frame(page, 'auto')).toHaveCSS('background-color', LIGHT_BG)
    const lightKeyword = await keyword(page, 'light').evaluate((el) => getComputedStyle(el).color)
    await expect(keyword(page, 'auto')).toHaveCSS('color', lightKeyword)
  })

  test('follows the color-scheme of an ancestor', async ({ page, renderScenario }) => {
    await page.emulateMedia({ colorScheme: 'light' })
    await renderScenario(`<style>:root { color-scheme: light }</style><div style="color-scheme: dark; background: #000">${dual('auto')}</div>`)
    await expect(frame(page, 'auto')).toHaveCSS('background-color', DARK_BG)
  })

  test('switches live with the page theme', async ({ page, renderScenario }) => {
    await page.emulateMedia({ colorScheme: 'light' })
    await renderScenario(`<style>:root { color-scheme: light } :root[data-theme='dark'] { color-scheme: dark }</style>${dual('auto')}`)
    await expect(frame(page, 'auto')).toHaveCSS('background-color', LIGHT_BG)
    await page.evaluate(() => (document.documentElement.dataset.theme = 'dark'))
    await expect(frame(page, 'auto')).toHaveCSS('background-color', DARK_BG)
    await page.evaluate(() => delete document.documentElement.dataset.theme)
    await expect(frame(page, 'auto')).toHaveCSS('background-color', LIGHT_BG)
  })

  test('follows the OS preference while nothing on the page sets color-scheme', async ({ page, renderScenario }) => {
    await page.emulateMedia({ colorScheme: 'dark' })
    await renderScenario(dual('auto'))
    await expect(frame(page, 'auto')).toHaveCSS('background-color', DARK_BG)
    await page.emulateMedia({ colorScheme: 'light' })
    await expect(frame(page, 'auto')).toHaveCSS('background-color', LIGHT_BG)
    await accessible(page)
  })

  test('only a viewer with a dark-theme falls back to the OS, and setting one later opts it in', async ({ page, renderScenario }) => {
    await page.emulateMedia({ colorScheme: 'dark' })
    await renderScenario('<c2-code-viewer data-scheme="single" language="ts" theme="github-light" code="const a = 1"></c2-code-viewer>')
    const host = page.locator('c2-code-viewer')
    await expect(page.locator('pre.shiki:not(.plain)')).toBeVisible()
    // A single light theme keeps its light frame, and its scrollbars are not turned dark under it.
    await expect(frame(page, 'single')).toHaveCSS('background-color', LIGHT_BG)
    await expect(frame(page, 'single')).toHaveCSS('color-scheme', 'normal')
    expect(await host.evaluate((el) => el.matches(':state(scheme-from-os)'))).toBe(false)
    await props(host, { darkTheme: 'github-dark-default' })
    await expect.poll(() => host.evaluate((el) => el.matches(':state(scheme-from-os)'))).toBe(true)
    await expect(frame(page, 'single')).toHaveCSS('background-color', DARK_BG)
  })

  test('an author background that is not a colour still applies', async ({ page, renderScenario }) => {
    await page.emulateMedia({ colorScheme: 'dark' })
    await renderScenario(`<style>c2-code-viewer { --c2-code-viewer--background: linear-gradient(rgb(1, 2, 3), rgb(4, 5, 6)) }</style>${dual('auto')}`)
    await expect(page.locator('pre.shiki:not(.plain)')).toBeVisible()
    await expect(frame(page, 'auto')).toHaveCSS('background-image', /linear-gradient/)
  })

  test('picks up a color-scheme the page sets after the viewer connected', async ({ page, renderScenario }) => {
    await page.emulateMedia({ colorScheme: 'dark' })
    await renderScenario(dual('auto'))
    await expect(frame(page, 'auto')).toHaveCSS('background-color', DARK_BG)
    // A theme stylesheet that arrives late pins the page to light: the OS fallback must step aside.
    await page.addStyleTag({ content: ':root { color-scheme: light }' })
    await expect(frame(page, 'auto')).toHaveCSS('background-color', LIGHT_BG)
    // And a theme set through an attribute on <html>, with the rule already in place.
    await page.addStyleTag({ content: ':root[data-theme="dark"] { color-scheme: dark }' })
    await page.evaluate(() => (document.documentElement.dataset.theme = 'dark'))
    await expect(frame(page, 'auto')).toHaveCSS('background-color', DARK_BG)
  })
})

test('explicit color-scheme values ignore the page and the OS', async ({ page, renderScenario }) => {
  await page.emulateMedia({ colorScheme: 'dark' })
  await renderScenario(`<style>:root { color-scheme: dark }</style>${dual('light')}<div style="color-scheme: light">${dual('dark')}</div>`)
  await expect(page.locator('pre.shiki:not(.plain)')).toHaveCount(2)
  await expect(frame(page, 'light')).toHaveCSS('background-color', LIGHT_BG)
  await expect(frame(page, 'dark')).toHaveCSS('background-color', DARK_BG)
  await page.emulateMedia({ colorScheme: 'light' })
  await page.evaluate(() => (document.documentElement.style.colorScheme = 'light'))
  await expect(frame(page, 'light')).toHaveCSS('background-color', LIGHT_BG)
  await expect(frame(page, 'dark')).toHaveCSS('background-color', DARK_BG)
})

test('the terminal dots hide through ::part(terminal-dots) and the header starts at its padding', async ({ page, renderScenario }) => {
  await renderScenario('<c2-code-viewer variant="terminal" language="bash" code="curl https://example.com"></c2-code-viewer>')
  const dots = page.locator('c2-code-viewer [part="terminal-dots"]')
  const offset = () =>
    page.locator('c2-code-viewer').evaluate((element) => {
      const header = element.shadowRoot!.querySelector('.c2-code-viewer-header')!
      const title = element.shadowRoot!.querySelector('slot[name="title"]')!
      return Math.round(title.getBoundingClientRect().left - header.getBoundingClientRect().left - parseFloat(getComputedStyle(header).paddingLeft))
    })
  await expect(dots).toBeVisible()
  // Three 10px dots, two 6px gaps and the header's 8px gap.
  expect(await offset()).toBeCloseTo(50, 1)

  await page.addStyleTag({ content: 'c2-code-viewer::part(terminal-dots) { display: none }' })
  await expect(dots).toBeHidden()
  expect(await offset()).toBeCloseTo(0, 1)
})

type ScrollableViewer = HTMLElement & { scrollToLine(line: number, last?: number): Promise<void> }

test('scrollToLine brings lines into the middle of a capped viewer, without moving the page or a visible line', async ({ page, renderScenario }) => {
  const code = Array.from({ length: 60 }, (_, index) => `line ${index + 1}`).join('\n')
  await renderScenario(`<div style="height: 1200px"></div><c2-code-viewer style="--c2-code-viewer--max-height: 200px" code="${code}"></c2-code-viewer>`)
  const viewer = page.locator('c2-code-viewer')
  const scroll = (line: number, last?: number) =>
    viewer.evaluate((element: ScrollableViewer, [from, to]) => element.scrollToLine(from!, to), [line, last] as const)
  const offsets = (line: number, last = line) =>
    viewer.evaluate(
      (element, [from, to]) => {
        const body = element.shadowRoot!.querySelector('[part="body"]')!.getBoundingClientRect()
        const lines = element.shadowRoot!.querySelectorAll('.line')
        return { above: lines[from! - 1].getBoundingClientRect().top - body.top, below: body.bottom - lines[to! - 1].getBoundingClientRect().bottom }
      },
      [line, last] as const,
    )
  await scroll(30, 32)
  await expect
    .poll(async () => {
      const { above, below } = await offsets(30, 32)
      return Math.abs(above - below)
    })
    .toBeLessThan(3)
  // More lines than fit: the first one is at the top.
  await scroll(10, 50)
  await expect.poll(async () => Math.abs((await offsets(10)).above)).toBeLessThan(3)
  // Past the end is the last line, and nothing else on the page moved.
  await scroll(900)
  await expect.poll(async () => (await offsets(60)).below).toBeGreaterThanOrEqual(0)
  expect(await page.evaluate(() => window.scrollY)).toBe(0)
  // New code is scrolled once it is drawn.
  await viewer.evaluate(async (element: ScrollableViewer & { code: string }) => {
    element.code = Array.from({ length: 90 }, (_, index) => `row ${index + 1}`).join('\n')
    await element.scrollToLine(80)
  })
  await expect
    .poll(async () => {
      const { above, below } = await offsets(80)
      return Math.abs(above - below)
    })
    .toBeLessThan(3)
})

test('raw changed later keeps the colours of code it does not alter', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-code-viewer language="javascript" code="const a = 1\nconst b = 2"></c2-code-viewer>`)
  const viewer = page.locator('c2-code-viewer')
  await expect(viewer.locator('pre.shiki:not(.plain)')).toBeVisible()
  await props(viewer, { code: 'const a = 1\nconst b = 3', raw: false })
  await expect(viewer.locator('pre.shiki:not(.plain)')).toContainText('b = 3')
  await props(viewer, { raw: true })
  await expect(viewer.locator('pre.shiki:not(.plain)')).toBeVisible()
  await expect(viewer.locator('.line')).toHaveCount(2)
})

test('raw shows a typed \\n as written, copies it so, and adds no line', async ({ page, renderScenario }) => {
  const code = String.raw`text.split('\n')`
  await renderScenario(`<c2-code-viewer copyable language="javascript" code="${code}"></c2-code-viewer>`)
  const viewer = page.locator('c2-code-viewer')
  await expect(viewer.locator('.line')).toHaveCount(2)
  await props(viewer, { raw: true })
  await expect(viewer.locator('.line')).toHaveCount(1)
  await expect(viewer.locator('pre code')).toHaveText(code)
  await expect(viewer.locator('pre.shiki:not(.plain)')).toBeVisible()
  await expect(viewer.locator('.line')).toHaveCount(1)
  await clipboard(page)
  await page.getByRole('button', { name: 'Copy code' }).click()
  await expect(page.locator('html')).toHaveAttribute('data-clipboard', code)
})

test('code that scrolls takes the keyboard focus, named by its title, and code that fits does not', async ({ page, renderScenario, tab }) => {
  const lines = (count: number) => Array.from({ length: count }, (_, index) => `line ${index + 1}`).join('\n')
  await renderScenario(`<button>Before</button>
    <c2-code-viewer style="--c2-code-viewer--max-height: 120px" code="${lines(2)}"><span slot="title">notes.txt</span></c2-code-viewer>`)
  const viewer = page.locator('c2-code-viewer')
  const body = viewer.locator('[part="body"]')
  await expect(body).toContainText('line 2')
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))))
  await expect(body).not.toHaveAttribute('tabindex')

  // The capped body keeps its size: only its content grew.
  await viewer.evaluate((element: HTMLElement & { code: string }, code) => (element.code = code), lines(40))
  await expect(viewer.getByRole('group', { name: 'notes.txt' })).toHaveAttribute('tabindex', '0')
  await page.getByRole('button', { name: 'Before' }).focus()
  await tab()
  await expect(body).toBeFocused()
  await expect(body).toHaveCSS('outline-style', 'solid')
  await page.keyboard.press('End')
  await expect.poll(() => body.evaluate((element) => element.scrollTop)).toBeGreaterThan(0)

  // Shorter code that fits takes the stop away, but not from under a reader.
  await viewer.evaluate((element: HTMLElement & { code: string }, code) => (element.code = code), lines(2))
  await expect(body).not.toContainText('line 3')
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))))
  await expect(body).toBeFocused()
  await page.getByRole('button', { name: 'Before' }).focus()
  await expect(body).not.toHaveAttribute('tabindex')
  // A line too long for a narrower viewer scrolls sideways, and the title is optional.
  await viewer.evaluate((element: HTMLElement & { code: string }) => {
    element.code = 'word '.repeat(12)
    element.querySelector('[slot=title]')!.remove()
  })
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))))
  await expect(body).not.toHaveAttribute('tabindex')
  await viewer.evaluate((element) => (element.style.width = '160px'))
  await expect(viewer.getByRole('group', { name: 'Code', exact: true })).toHaveAttribute('tabindex', '0')

  // Styles alone can make the code outgrow a body that keeps its size, as a late font does.
  await viewer.evaluate((element: HTMLElement & { code: string; language: string }) => {
    element.language = 'ts'
    element.code = 'const a = 1'
  })
  await expect(body.locator('.line span').first()).toBeVisible()
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))))
  await expect(body).not.toHaveAttribute('tabindex')
  await viewer.evaluate((element) => element.style.setProperty('--c2-code-viewer--padding-right', '300px'))
  await expect(body).toHaveAttribute('tabindex', '0')
  await viewer.evaluate((element) => element.style.removeProperty('--c2-code-viewer--padding-right'))
  await expect(body).not.toHaveAttribute('tabindex')

  // The floating copy button is taller than one compact line: that is not code to scroll.
  await viewer.evaluate((element: HTMLElement & { code: string; copyable: boolean }) => {
    element.style.cssText = '--c2-code-viewer--padding-top: 4px; --c2-code-viewer--padding-bottom: 4px; --c2-code-viewer--font-size: 12px'
    element.copyable = true
    element.code = 'one line'
  })
  await expect(body).not.toHaveAttribute('tabindex')
})

test('the interface text follows the page language', async ({ page, renderScenario }) => {
  await renderScenario(`<div lang="fr"><c2-code-viewer copyable style="width: 160px" code="${'word '.repeat(12)}"></c2-code-viewer></div>`)
  await expect(page.getByRole('button', { name: 'Copier le code' })).toBeVisible()
  await expect(page.getByRole('group', { name: 'Code source' })).toBeVisible()
})

test('opts out of the text enlargement of iOS', async ({ page, renderScenario }) => {
  await renderScenario('<c2-code-viewer code="const a = 1"></c2-code-viewer>')
  await optsOutOfTextEnlargement(page.locator('.c2-code-viewer-body'))
})

test('inline code follows the text size adjustment of the sentence around it', async ({ page, renderScenario }) => {
  await renderScenario('<p style="text-size-adjust: 150%">Call <c2-code-viewer inline code="search()"></c2-code-viewer> once</p>')
  const sizes = await page
    .locator('c2-code-viewer')
    .evaluate((host) => [host, host.parentElement!].map((node) => getComputedStyle(node).getPropertyValue('text-size-adjust')))
  expect(sizes[0]).toBe(sizes[1])
})

test('a title forwarded from another component shows when it comes late', async ({ page, renderScenario }) => {
  await renderScenario('<div id="around"></div>')
  await page.locator('#around').evaluate((around) => {
    around.attachShadow({ mode: 'open' }).innerHTML = `<c2-code-viewer><slot name="outer" slot="title"></slot>const total = 12</c2-code-viewer>`
  })
  await page.locator('#around').evaluate((around) => around.insertAdjacentHTML('beforeend', '<span slot="outer">Shipping</span>'))
  await expect(page.locator('#around > span')).toBeVisible()
  await expect(page.locator('#around c2-code-viewer pre')).toHaveText('const total = 12')
})
