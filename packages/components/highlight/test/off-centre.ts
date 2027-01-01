import type { Locator } from '@playwright/test'

/** At 40px, how much more background a marked part shows above its lowercase letters than below them, in pixels. */
export const offCentre = (host: Locator, selector: string) =>
  host.evaluate((el, selector) => {
    el.parentElement!.style.cssText = 'font-size: 40px; line-height: 1.5; white-space: nowrap'
    const marked = el.shadowRoot!.querySelector(selector)!
    // An empty inline-block stands on the baseline, as tall as the lowercase letters.
    const letters = document.createElement('span')
    letters.style.cssText = 'display: inline-block; width: 0; height: 1ex'
    marked.before(letters)
    const background = marked.getBoundingClientRect()
    const ex = letters.getBoundingClientRect()
    letters.remove()
    return ex.top - background.top - (background.bottom - ex.bottom)
  }, selector)
