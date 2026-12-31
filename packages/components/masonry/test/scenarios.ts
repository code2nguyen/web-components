// The app's languages: French and Vietnamese, added as an app would.
import './translations.js'
import { addTranslations } from '@c2n/core/localize.js'
import type { Masonry } from '../src/masonry'
import '../src/masonry'
import '../src/editable-masonry'
import type { MasonryLayoutChangeDetail } from '../src/editable-masonry'

declare global {
  interface Window {
    masonryEvents: MasonryLayoutChangeDetail[]
  }
}
window.masonryEvents = []
Object.assign(window, { addTranslations })

const scenario = new URLSearchParams(location.search).get('scenario') ?? 'default'
// The scenarios with controls are editable masonries, the others plain ones.
const tag = /editing|own-handle|min-spans/.test(scenario) ? 'c2-editable-masonry' : 'c2-masonry'
const main = document.querySelector('main')!
const tile = (index: number, rows = 8, cols = 2) =>
  `<c2-masonry-item item-id="tile-${index}" label="Tile ${index}" rows="${rows}" cols="${cols}" cols-sm="${cols}" cols-md="${cols + 1}" cols-lg="${cols + 2}"><article><h2>Tile ${index}</h2><p>Dashboard metric ${index}</p></article></c2-masonry-item>`

if (scenario === 'empty') {
  main.innerHTML = `<${tag} id="subject"></${tag}>`
} else if (scenario === 'overflow' || scenario === 'overflow-editing') {
  main.innerHTML = `<${tag} id="subject"><c2-masonry-item item-id="long" label="Long notes" rows="4" cols="3"><div style="height: 320px"><button type="button" id="content-button">Open notes</button><p>Long notes</p></div></c2-masonry-item></${tag}><output id="content-activations">0</output>`
  main.querySelector<HTMLButtonElement>('#content-button')!.addEventListener('click', () => {
    main.querySelector('output')!.textContent = String(Number(main.querySelector('output')!.textContent) + 1)
  })
} else if (scenario === 'own-handle') {
  const own = (index: number) =>
    `<c2-masonry-item item-id="tile-${index}" label="Tile ${index}" rows="6" cols="2" move-handle="grip-${index}"><article><header><button type="button" id="grip-${index}" aria-label="Move Tile ${index}" style="touch-action: none">Grip</button><h2>Tile ${index}</h2></header></article></c2-masonry-item>`
  main.innerHTML = `<${tag} id="subject">${[1, 2, 3].map(own).join('')}</${tag}><output id="changes">0</output>`
} else if (scenario === 'pinned' || scenario === 'pinned-editing') {
  const tile = (index: number, pinned: boolean) =>
    `<c2-masonry-item item-id="tile-${index}" label="Tile ${index}" rows="5" cols="2" ${pinned ? 'pinned' : ''}><article><h2>Tile ${index}</h2></article></c2-masonry-item>`
  main.innerHTML = `<${tag} id="subject">${[1, 2, 3, 4].map((index) => tile(index, index % 2 === 0)).join('')}</${tag}><output id="changes">0</output>`
} else if (scenario === 'actions' || scenario === 'actions-editing') {
  const withActions = (index: number) =>
    `<c2-masonry-item item-id="tile-${index}" label="Tile ${index}" rows="6" cols="2"><a href="#tile-${index}"><h2>Tile ${index}</h2></a><button type="button" slot="actions" id="menu-${index}" aria-label="Tile ${index} options">⋮</button></c2-masonry-item>`
  main.innerHTML = `<${tag} id="subject">${[1, 2, 3].map(withActions).join('')}</${tag}><output id="changes">0</output><output id="menu-clicks">0</output>`
  main.querySelector<HTMLButtonElement>('#menu-1')!.addEventListener('click', () => {
    main.querySelector('#menu-clicks')!.textContent = String(Number(main.querySelector('#menu-clicks')!.textContent) + 1)
  })
} else if (scenario === 'min-spans') {
  // Floors: tile-1 by its minimums, tile-2 authored below them, tile-3/4 invalid values, tile-5 a min-cols above every range.
  main.innerHTML = `<div class="width-control"><${tag} id="subject">
    <c2-masonry-item item-id="tile-1" label="Tile 1" rows="10" cols="4" min-rows="6" min-cols="3"><article><h2>Tile 1</h2></article></c2-masonry-item>
    <c2-masonry-item item-id="tile-2" label="Tile 2" rows="3" cols="1" min-rows="6" min-cols="3"><article><h2>Tile 2</h2></article></c2-masonry-item>
    <c2-masonry-item item-id="tile-3" label="Tile 3" rows="3" cols="2" min-rows="abc" min-cols="0"><article><h2>Tile 3</h2></article></c2-masonry-item>
    <c2-masonry-item item-id="tile-4" label="Tile 4" rows="3" cols="2" min-rows="-2" min-cols="1.5"><article><h2>Tile 4</h2></article></c2-masonry-item>
    <c2-masonry-item item-id="tile-5" label="Tile 5" rows="4" cols="6" cols-md="9" min-cols="20"><article><h2>Tile 5</h2></article></c2-masonry-item>
  </${tag}></div><output id="changes">0</output>`
} else {
  const count = scenario === 'small' || scenario === 'editing' ? 3 : 12
  main.innerHTML = `<div class="width-control" ${scenario === 'editing-long' ? 'style="width:500px;height:240px;overflow:auto"' : ''}><${tag} id="subject">${Array.from({ length: count }, (_, i) => tile(i + 1, 5 + (i % 3) * 3, 1 + (i % 3))).join('')}</${tag}></div><output id="changes">0</output>`
}

const subject = main.querySelector<Masonry>('#subject')!
subject.addEventListener('layout-change', (event) => {
  window.masonryEvents.push((event as CustomEvent<MasonryLayoutChangeDetail>).detail)
  const output = main.querySelector<HTMLOutputElement>('#changes')
  if (output) output.textContent = String(Number(output.textContent) + 1)
})
await subject.updateComplete
await new Promise<void>((resolve, reject) => {
  const started = performance.now()
  const ready = () => {
    if (subject.shadowRoot?.querySelectorAll('.tile').length === subject.querySelectorAll(':scope > c2-masonry-item').length) resolve()
    else if (performance.now() - started > 2000) reject(new Error('Masonry scenario did not complete its first layout'))
    else requestAnimationFrame(ready)
  }
  requestAnimationFrame(ready)
})
main.dataset.ready = 'true'
