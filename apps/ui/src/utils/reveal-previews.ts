/**
 * Fades in preview canvases (component directory, changelog cards) that render component markup as plain tags.
 *
 * The modules that register the elements load one by one (`virtual:component-loaders`, one loader per import of
 * `data/component-modules.ts`), not as one `import()` of the whole graph: on a phone that graph is hundreds of chunks,
 * and a single chunk that failed to fetch rejected the entire import, so no element upgraded and every card showed an
 * empty canvas. Now a failure only affects the elements of that module, and it is tried again a few times.
 *
 * Chromium fetches a failed chunk again on a retry. WebKit (Safari) does not: it keeps the failure for that URL, even
 * across a reload, so there the card stays empty until a later visit. What a reload does fix is a deploy: the chunks
 * a page loaded before it no longer exist, and the page as served now names new ones. So when a module still fails to
 * fetch after the retries and the page as served now is a different build, the page reloads once per tab session.
 *
 * Each canvas is revealed as soon as the elements it holds are defined; whatever happens to the loads, every canvas is
 * revealed once they settle.
 */
export async function revealPreviews(canvases: Iterable<Element>, loaders: ReadonlyArray<() => Promise<unknown>>, retryDelays = [1000, 3000]): Promise<void> {
  const all = [...canvases]
  for (const canvas of all) {
    const tags = new Set([...canvas.querySelectorAll(':not(:defined)')].map((element) => element.localName))
    void Promise.all([...tags].map((tag) => customElements.whenDefined(tag))).then(() => canvas.classList.add('ready'))
  }
  let pending = [...loaders]
  let errors: unknown[] = []
  for (let attempt = 0; pending.length > 0; attempt++) {
    const results = await Promise.allSettled(pending.map((load) => load()))
    pending = pending.filter((_, index) => results[index].status === 'rejected')
    errors = results.flatMap((result) => (result.status === 'rejected' ? [result.reason] : []))
    if (pending.length === 0 || attempt >= retryDelays.length) break
    await new Promise((resolve) => setTimeout(resolve, retryDelays[attempt]))
  }
  errors.forEach((error) => console.error('A component preview failed to load', error))
  all.forEach((canvas) => canvas.classList.add('ready'))
  if (errors.some(isFetchFailure) && (await deployedSinceLoad())) reloadOnce()
}

type LoaderMap = Readonly<Record<string, ReadonlyArray<() => Promise<unknown>>>>

/** Include template children: client-only Astro islands keep their raw slotted markup there until hydration. */
export function loadersFor(root: ParentNode, loaders: LoaderMap) {
  const selected = new Set<() => Promise<unknown>>()
  for (const element of root.querySelectorAll('*')) {
    if (element.localName.startsWith('c2-')) loaders[element.localName]?.forEach((load) => selected.add(load))
    if (element instanceof HTMLTemplateElement && !element.hasAttribute('data-preview-deferred')) {
      loadersFor(element.content, loaders).forEach((load) => selected.add(load))
    }
  }
  return [...selected]
}

/** Load each canvas independently when it approaches the viewport. One module can serve several canvases. */
export function observePreviews(canvases: Iterable<Element>, loaders: LoaderMap, rootMargin = '160px') {
  const observer = new IntersectionObserver(
    (entries) => {
      for (const { target, isIntersecting } of entries) {
        if (!isIntersecting) continue
        observer.unobserve(target)
        // Keep offscreen custom elements inert even when their tag was registered for another preview.
        const template = target.querySelector<HTMLTemplateElement>(
          ':scope > template[data-preview-mount], :scope > .gallery__fit > template[data-preview-mount]',
        )
        if (template) {
          template.replaceWith(template.content)
          target.dispatchEvent(new CustomEvent('preview-mounted', { bubbles: true }))
        }
        void revealPreviews([target], loadersFor(target, loaders))
      }
    },
    { rootMargin },
  )
  for (const canvas of canvases) observer.observe(canvas)
}

/** A module that could not be fetched, in Chromium's, Firefox's and Safari's wording; not one that threw while it ran. */
function isFetchFailure(error: unknown): boolean {
  return error instanceof TypeError && /dynamically imported module|importing a module script failed/i.test(error.message)
}

/**
 * Whether the site was deployed again since this page loaded: the page as served now no longer references every module
 * script this page loaded (their names carry a content hash). Offline, or when the page cannot be fetched, that is no
 * evidence of a deploy.
 */
async function deployedSinceLoad(): Promise<boolean> {
  const scripts = [...document.querySelectorAll<HTMLScriptElement>('script[type="module"][src]')].map((script) => script.getAttribute('src')!)
  if (scripts.length === 0 || !navigator.onLine) return false
  try {
    const response = await fetch(location.href, { cache: 'no-store' })
    if (!response.ok) return false
    const html = await response.text()
    return scripts.some((src) => !html.includes(src))
  } catch {
    return false
  }
}

const RELOAD_KEY = 'c2n-previews-reloaded'

function reloadOnce(): void {
  try {
    if (sessionStorage.getItem(RELOAD_KEY) === location.pathname) return
    sessionStorage.setItem(RELOAD_KEY, location.pathname)
  } catch {
    return // no session storage: never risk a reload loop
  }
  location.reload()
}
