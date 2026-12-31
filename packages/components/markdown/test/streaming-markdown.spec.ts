import type { Locator, Page } from '@playwright/test'

/**
 * The element's API as the spec uses it. Importing the source module instead would pull the built declarations of the
 * lazily loaded siblings (c2-math, c2-mermaid) into the test program next to their own specs' source declarations.
 */
type StreamingMarkdown = HTMLElement & {
  value: string
  streaming: boolean
  appendText(chunk: string | null | undefined): void
  updateComplete: Promise<boolean>
}
import { test, expect, props, watch, accessible } from '../../../../tests/component-fixture'

const md = (page: Page) => page.locator('c2-streaming-markdown')

const count = (locator: Locator, selector: string) => locator.evaluate((element, css) => element.shadowRoot!.querySelectorAll(css).length, selector)

const bodyText = (locator: Locator) => locator.evaluate((element) => (element.shadowRoot!.querySelector('.body') as HTMLElement).innerText)

/** Fake time that only moves when the test runs it, so frames cannot fire between a feed and the next assertion. */
async function pausedClock(page: Page, html: string, render: (html: string) => Promise<void>) {
  await page.clock.install({ time: 0 })
  await render(html)
  await page.clock.pauseAt(60_000)
}

const feed = (page: Page, chunk: string) =>
  md(page).evaluate(async (element: StreamingMarkdown, text) => {
    element.appendText(text)
    await element.updateComplete
  }, chunk)

test('streaming keeps finished blocks in place and never shows raw markers', async ({ page, renderScenario }) => {
  await pausedClock(page, '<c2-streaming-markdown streaming></c2-streaming-markdown>', renderScenario)
  const element = md(page)
  const source = 'First paragraph is done.\n\nSecond has **bold text** and `code` and a [link](https://example.com/path) here.'
  // Feed the first paragraph and settle it, then remember its node.
  await feed(page, source.slice(0, 26))
  await page.clock.runFor(1000)
  await element.evaluate((node) => {
    ;(window as Window & { first?: Element }).first = node.shadowRoot!.querySelector('.body > p')!
  })
  const seen: string[] = []
  for (const char of source.slice(26)) {
    await feed(page, char)
    await page.clock.runFor(32)
    seen.push(await bodyText(element))
  }
  await props(element, { streaming: false })
  await page.clock.runFor(1000)
  for (const text of seen) {
    expect(text).not.toMatch(/\*\*|`|\]\(|\[link/)
  }
  expect(await element.evaluate((node) => node.shadowRoot!.querySelector('.body > p') === (window as Window & { first?: Element }).first)).toBe(true)
  expect(await bodyText(element)).toMatch(/^First paragraph is done\.\n+Second has bold text and code and a link here\.$/)
  expect(await count(element, 'a[href="https://example.com/path"]')).toBe(1)
})

test('an open fence shows as plain code, then highlights once it closes; the caret and reveal-end follow the stream', async ({ page, renderScenario }) => {
  await pausedClock(page, '<c2-streaming-markdown streaming></c2-streaming-markdown>', renderScenario)
  const element = md(page)
  await watch(element, 'reveal-end')
  await feed(page, 'Run this:\n\n```ts\nconst answer = ')
  await page.clock.runFor(1000)
  expect(await count(element, 'pre.code-block--pending')).toBe(1)
  expect(await count(element, 'c2-code-viewer')).toBe(0)
  expect(await count(element, '.caret')).toBe(1)
  expect(await page.locator('.caret').evaluate((caret) => getComputedStyle(caret, '::after').content)).toBe('"▍"')
  await expect(element).toHaveHostAria('aria-busy', 'true')

  await feed(page, '42\n```\n')
  await props(element, { streaming: false })
  await page.clock.runFor(1000)
  await expect.poll(() => count(element, 'c2-code-viewer')).toBe(1)
  expect(await count(element, '.caret')).toBe(0)
  await expect(element).toHaveAttribute('data-events', '[null]')
  await expect(element).toHaveHostAria('aria-busy', null)
})

test('a streaming image is not requested before its markdown is complete', async ({ page, renderScenario }) => {
  const requests: string[] = []
  await page.route('https://img.test/**', (route) => {
    requests.push(route.request().url())
    return route.fulfill({ status: 404 })
  })
  await pausedClock(page, '<c2-streaming-markdown streaming reveal="instant"></c2-streaming-markdown>', renderScenario)
  const image = '![chart](https://img.test/chart.png?secret=abc)'
  for (let end = 1; end < image.length; end++) {
    await md(page).evaluate(
      async (node: StreamingMarkdown, text) => {
        node.value = text
        await node.updateComplete
      },
      image.slice(0, end),
    )
    expect(await count(md(page), 'c2-image')).toBe(0)
  }
  expect(requests).toEqual([])
})

test('heal repairs the unfinished tail of a stream', async ({ page, renderScenario }) => {
  await renderScenario('<c2-streaming-markdown></c2-streaming-markdown>')
  const cases: [string, string][] = [
    ['Some **bold', 'Some **bold**'],
    ['Some **bold and *em', 'Some **bold and *em***'],
    ['Second has **', 'Second has '],
    ['Ends with `co', 'Ends with `co`'],
    ['Ends with `', 'Ends with '],
    ['~~gone', '~~gone~~'],
    ['snake_case stays', 'snake_case stays'],
    ['2 * 3 = 6', '2 * 3 = 6'],
    ['See [the docs](https://exa', 'See [the docs](c2-pending:)'],
    ['See [the do', 'See the do'],
    ['A picture ![chart](https://img.test/c', 'A picture '],
    ['A picture ![chart](https://img.test/c.png) done', 'A picture ![chart](https://img.test/c.png) done'],
    ['Intro\n\n- ', 'Intro'],
    ['```js\nconst a = 1', '```js c2-pending\nconst a = 1\n```'],
    ['$$\nE = mc', '```c2-pending-math\n\nE = mc\n```'],
  ]
  const results = await page.evaluate(
    (inputs) => inputs.map((input) => (window as unknown as { heal: (text: string) => string }).heal(input)),
    cases.map(([input]) => input),
  )
  expect(results).toEqual(cases.map(([, expected]) => expected))
})

test('no dangerous URL, element or handler appears at any point of a stream', async ({ page, renderScenario }) => {
  await renderScenario('<c2-streaming-markdown streaming reveal="instant"></c2-streaming-markdown>')
  const element = md(page)
  const found = await element.evaluate(async (node: StreamingMarkdown) => {
    const source =
      '[a](javascript:alert(1)) [b](java&#x09;script:alert(1)) <img src=x onerror="alert(1)"> [c][ref] ![d](data:image/png;base64,AA)\n\n[ref]: javascript:alert(2)'
    const found: string[] = []
    // A reference whose URL is still arriving is a relative link for a while (`javasc`): only its protocol matters.
    const collect = () => {
      for (const link of node.shadowRoot!.querySelectorAll('a')) if (!/^https?:$/.test(link.protocol)) found.push(link.outerHTML)
      for (const match of node.shadowRoot!.querySelectorAll('c2-image, img, script, [onerror]')) found.push(match.outerHTML)
    }
    for (const char of source) {
      node.appendText(char)
      await node.updateComplete
      collect()
    }
    node.streaming = false
    await node.updateComplete
    collect()
    return found
  })
  expect(found).toEqual([])
})

test('a link whose URL is still arriving shows its label, and urlTransform is not asked about it', async ({ page, renderScenario }) => {
  await renderScenario('<c2-streaming-markdown streaming reveal="instant"></c2-streaming-markdown>')
  const urls = await md(page).evaluate(async (node: StreamingMarkdown & { urlTransform?: (url: string) => string }) => {
    const urls: string[] = []
    node.urlTransform = (url) => {
      urls.push(url)
      return url
    }
    node.value = 'See [the docs](https://exa'
    await node.updateComplete
    return urls
  })
  expect(urls).toEqual([])
  expect(await count(md(page), 'a')).toBe(0)
  expect(await bodyText(md(page))).toBe('See the docs')
})

test('setting a longer value goes on with the stream, another one starts over', async ({ page, renderScenario }) => {
  await pausedClock(page, '<c2-streaming-markdown streaming></c2-streaming-markdown>', renderScenario)
  const element = md(page)
  await props(element, { value: 'First sentence. ' })
  await page.clock.runFor(1000)
  await props(element, { value: 'First sentence. Second sentence. ' })
  expect((await bodyText(element)).trim()).toBe('First sentence.')
  await page.clock.runFor(1000)
  expect((await bodyText(element)).trim()).toBe('First sentence. Second sentence.')
  await props(element, { value: 'Another answer. ' })
  expect((await bodyText(element)).trim()).toBe('')
  await page.clock.runFor(1000)
  expect((await bodyText(element)).trim()).toBe('Another answer.')
})

test('a chunk with no text adds nothing', async ({ page, renderScenario }) => {
  await renderScenario('<c2-streaming-markdown streaming reveal="instant"></c2-streaming-markdown>')
  await md(page).evaluate((element: StreamingMarkdown) => {
    for (const chunk of ['Hello', undefined, null, '']) element.appendText(chunk)
  })
  await expect(md(page)).toHaveJSProperty('value', 'Hello')
})

test('goes on with its stream after it is removed and added again', async ({ page, renderScenario }) => {
  await pausedClock(page, '<c2-streaming-markdown streaming></c2-streaming-markdown>', renderScenario)
  const element = md(page)
  await watch(element, 'reveal-end')
  await feed(page, 'One. ')
  await element.evaluate((node: StreamingMarkdown) => {
    const parent = node.parentElement!
    node.remove()
    node.appendText('Two. ')
    parent.append(node)
  })
  await page.clock.runFor(1000)
  expect((await bodyText(element)).trim()).toBe('One. Two.')
  await props(element, { streaming: false })
  await page.clock.runFor(1000)
  await expect(element).toHaveAttribute('data-events', '[null]')
})

test('its built-in text follows the language of the page, and a settled answer has no caret', async ({ page, renderScenario }) => {
  await renderScenario(`<div lang="fr"><c2-streaming-markdown value="| a | b |
| - | - |
| 1 | 2 |"></c2-streaming-markdown></div>`)
  await expect(page.getByRole('region', { name: 'Tableau' })).toBeVisible()
  expect(await count(md(page), '.caret')).toBe(0)
  await accessible(page)
})
