/** Elements shared by site chrome. Larger controls are registered only on pages that contain them. */
import '@c2n/components/button'
import '@c2n/components/icon-button'
import '@c2n/components/link-button'
import '@c2n/feather-icons/icons/arrow-left.js'
import '@c2n/feather-icons/icons/arrow-right.js'
import '@c2n/feather-icons/icons/check.js'
import '@c2n/feather-icons/icons/chevron-down.js'
import '@c2n/feather-icons/icons/chevron-right.js'
import '@c2n/feather-icons/icons/code.js'
import '@c2n/feather-icons/icons/copy.js'
import '@c2n/feather-icons/icons/rotate-ccw.js'
import '@c2n/feather-icons/icons/search.js'
import '@c2n/feather-icons/icons/sliders.js'
import '@c2n/feather-icons/icons/sun.js'

const features: Record<string, () => Promise<unknown>> = {
  'c2-checkbox': () => import('@c2n/components/checkbox'),
  'c2-chip': () => import('@c2n/components/chip'),
  'c2-command': () => import('@c2n/components/command'),
  'c2-card': () => import('@c2n/components/card'),
  'c2-details': () => import('@c2n/components/details'),
  'c2-kbd': () => import('@c2n/components/kbd'),
  'c2-label': () => import('@c2n/components/label'),
  'c2-list': () => import('@c2n/components/list'),
  'c2-list-item': () => import('@c2n/components/list-item'),
  'c2-modal': () => import('@c2n/components/modal'),
  'c2-select': () => import('@c2n/components/select'),
  'c2-shortcut': () => import('@c2n/components/shortcut'),
  'c2-table-of-contents': () => import('@c2n/components/table-of-contents'),
  'c2-text-field': () => import('@c2n/components/text-field'),
  'c2-theme-select': () => import('@c2n/components/theme-select'),
  'c2-tree': () => import('@c2n/components/tree'),
}

// Preview canvases have their own viewport-driven loaders. The site controls outside them stay usable immediately.
for (const [tag, load] of Object.entries(features)) {
  if ([...document.querySelectorAll(tag)].some((element) => !element.closest('.showcase, .gallery__canvas, .preview-card__canvas, .sidebar__tree'))) {
    void load().catch((error) => console.error(`Could not load ${tag}`, error))
  }
}
