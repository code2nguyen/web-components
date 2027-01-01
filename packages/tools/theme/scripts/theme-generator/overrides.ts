/**
 * Hand-curated exceptions to the classifier rules, keyed by full variable name.
 *
 * - `{ token, value? }` maps the variable to a token; `value` is the emitted expression (`{orig}` = the
 *   component default) and defaults to `var(--c2-theme--<token>, {orig})`.
 * - `{ exclude }` keeps the variable out of the base theme with a reason shown in the report.
 */
export type Override = { token: string; value?: string } | { exclude: string }

// On a dark surface a light pastel mix turns grey. Use a smaller amount of the stronger hue.
function notePaper(light: string, dark: string, amount = 23): Override {
  const surface = 'var(--c2-theme--color-surface, #ffffff)'
  return { token: 'color-surface', value: `light-dark(color-mix(in srgb, ${light} ${amount}%, ${surface}), color-mix(in srgb, ${dark} 12%, ${surface}))` }
}

/**
 * A status tint and the text or icon on it. In a light theme they keep the component's own pair; in a dark one, where a
 * fixed pastel would glare, they are the status colour mixed into the surface and lifted towards the ink. On a dark part
 * of a light page `light-dark()` takes the dark half while the tokens, resolved on the root, are still the light ones:
 * the pair stays pale there, and has to stay readable.
 */
const STATUS = {
  success: { token: 'color-success', colour: 'var(--c2-theme--color-success, #4ade80)' },
  warning: { token: 'color-warning', colour: 'var(--c2-theme--color-warning, #facc15)' },
  error: { token: 'color-error', colour: 'var(--c2-theme--color-error, #f87171)' },
}
function statusTint(status: keyof typeof STATUS): Override {
  const { token, colour } = STATUS[status]
  return { token, value: `light-dark({orig}, color-mix(in srgb, ${colour} 14%, var(--c2-theme--color-surface, #18181b)))` }
}
function statusInk(status: keyof typeof STATUS): Override {
  const { token, colour } = STATUS[status]
  return { token, value: `light-dark({orig}, color-mix(in srgb, ${colour} 75%, var(--c2-theme--color-on-surface, #f4f4f5)))` }
}
// No token holds an information hue, so its dark pair is fixed too: a light blue mixed into the default dark surface.
// Mixed into the tokens it would be unreadable in a dark part of a light page without `subtree.css`, where the tokens keep
// the light values of the root. `token` only says which role the colour plays: the value does not read it.
const infoTint: Override = { token: 'color-surface', value: 'light-dark({orig}, #10222c)' }
const infoInk: Override = { token: 'color-on-surface', value: 'light-dark({orig}, #67cbf7)' }

const onPrimary = { token: 'color-on-primary' }

export const overrides: Record<string, Override> = {
  // The highlighter is a translucent hue on purpose: it tints any surface, light or dark, and the text keeps its colour.
  '--c2-marker__mark--background-color': { exclude: 'translucent highlighter hue' },
  // The selected text a prompt is about: a tint of the primary colour that keeps the text's own ink.
  '--c2-selection-toolbar__selection--background-color': {
    token: 'color-primary',
    value: 'color-mix(in srgb, var(--c2-theme--color-primary, #0265dc) 22%, transparent)',
  },
  // Search matches use the same idea: translucent yellow and orange tints that read on any surface, text colour kept.
  '--c2-highlight__mark--background-color': { exclude: 'translucent highlighter hue' },
  '--c2-highlight__mark__active--background-color': { exclude: 'translucent highlighter hue' },
  '--c2-highlight__mark__active--box-shadow': { exclude: 'outline in the current-match hue' },
  '--c2-tree-select__match--background': { exclude: 'translucent highlighter hue' },
  // A mark is a run of inline text, not a box: no padding and a hairline radius so it never shifts the line.
  '--c2-highlight__mark--padding': { exclude: 'inline text run' },
  '--c2-highlight__mark--border-radius': { exclude: 'inline text run' },
  // Message body text is a slightly softer ink than the title; it is still body text on the surface.
  '--c2-chat-message__message--color': { token: 'color-on-surface' },
  // Terminal typography and colors form one readable palette; a generic sans/light theme must not split it.
  '--c2-log-viewer--background': { exclude: 'default terminal palette' },
  '--c2-log-viewer--color': { exclude: 'default terminal palette' },
  '--c2-log-viewer--font-family': { exclude: 'monospace text layout' },
  '--c2-log-viewer--border': { exclude: 'default terminal frame' },
  '--c2-log-viewer--border-radius': { exclude: 'default terminal frame' },
  // c2-terminal stays dark in both themes: its screen, title bar and muted text are its own palette.
  '--c2-terminal--background-color': { exclude: 'terminal screen stays dark in both themes' },
  '--c2-terminal__titlebar--background-color': { exclude: 'terminal screen stays dark in both themes' },
  '--c2-terminal__muted--color': { exclude: 'terminal palette on its own dark screen' },
  '--c2-terminal__ansi-black--color': { exclude: 'terminal ANSI palette' },
  '--c2-terminal--font-family': { exclude: 'monospace text layout' },
  '--c2-log-viewer__viewport__focus--outline': { exclude: 'terminal focus contrast' },
  '--c2-log-viewer__empty--color': { exclude: 'terminal metadata contrast' },
  '--c2-log-viewer__token--color': { exclude: 'terminal log token contrast' },
  '--c2-log-viewer__timestamp--color': { exclude: 'terminal metadata contrast' },
  '--c2-log-viewer__attribute--color': { exclude: 'terminal metadata contrast' },
  '--c2-log-viewer__level--color': { exclude: 'terminal level contrast' },
  '--c2-log-viewer__level__info--color': { exclude: 'terminal severity contrast' },
  '--c2-log-viewer__level__warning--color': { exclude: 'terminal severity contrast' },
  '--c2-log-viewer__level__error--color': { exclude: 'terminal severity contrast' },
  '--c2-log-viewer__entry--box-shadow': { exclude: 'terminal row divider contrast' },
  '--c2-log-viewer__entry__highlighted--background': { exclude: 'terminal match contrast' },
  '--c2-log-viewer__entry__highlighted--box-shadow': { exclude: 'terminal match accent' },
  '--c2-log-viewer__entry__hover--background': { exclude: 'terminal hover surface contrast' },
  '--c2-log-viewer__copy--background': { exclude: 'terminal copy control contrast' },
  '--c2-log-viewer__copy--color': { exclude: 'terminal copy control contrast' },
  '--c2-log-viewer__copy--border': { exclude: 'terminal copy control contrast' },
  '--c2-log-viewer__copy--border-radius': { exclude: 'terminal copy control shape' },
  '--c2-log-viewer__copy__hover--background': { exclude: 'terminal copy control contrast' },
  '--c2-log-viewer__copy__focus--outline': { exclude: 'terminal copy focus contrast' },
  // Kanban: the drag feedback is the accent and the over-limit pill a light error tint.
  '--c2-kanban-column__card__picked--outline': { token: 'color-primary', value: '2px solid var(--c2-theme--color-primary, rgb(2, 101, 220))' },
  '--c2-kanban-column__card__picked--box-shadow': { token: 'shadow-md' },
  '--c2-kanban-column__card--border': {
    token: 'color-outline-variant',
    value: 'var(--c2-theme--border-width, 1px) solid var(--c2-theme--color-outline-variant, #e4e4e7)',
  },
  '--c2-kanban-column__card__hover--border-color': { token: 'color-outline-strong' },
  '--c2-kanban-column__placeholder--border': { token: 'color-primary', value: '2px dashed var(--c2-theme--color-primary, rgb(2, 101, 220))' },
  '--c2-kanban-column__placeholder--background-color': {
    token: 'color-primary',
    value: 'color-mix(in srgb, var(--c2-theme--color-primary, rgb(2, 101, 220)) 8%, transparent)',
  },
  // Error text on a 10% wash of the same red is 4.1:1; a fifth of ink brings it to about 5.6:1 and stays light in dark mode.
  '--c2-kanban-column__count__over--color': {
    token: 'color-error',
    value: 'color-mix(in srgb, var(--c2-theme--color-error, #b91c1c) 80%, var(--c2-theme--color-on-surface, #18181b))',
  },
  '--c2-kanban-column__count__over--background-color': {
    token: 'color-error',
    value: 'color-mix(in srgb, var(--c2-theme--color-error, #dc2626) 10%, var(--c2-theme--color-surface, #ffffff))',
  },
  '--c2-kanban-column__empty--border': {
    token: 'color-outline',
    value: 'var(--c2-theme--border-width, 1px) dashed var(--c2-theme--color-outline, #bcbcc6)',
  },
  // Matrix board bands are translucent hue washes on purpose: they read over the light and the dark surface alike.
  '--c2-matrix-board__band-1--background-color': { exclude: 'translucent band wash' },
  '--c2-matrix-board__band-2--background-color': { exclude: 'translucent band wash' },
  '--c2-matrix-board__band-3--background-color': { exclude: 'translucent band wash' },
  '--c2-matrix-board__band-4--background-color': { exclude: 'translucent band wash' },
  '--c2-matrix-board__band-5--background-color': { exclude: 'translucent band wash' },
  // The click-to-load placeholder keeps its dashed outline while following the theme outline and surface.
  '--c2-image__load-button--border': {
    token: 'color-outline',
    value: 'var(--c2-theme--border-width, 1px) dashed var(--c2-theme--color-outline, #bcbcc6)',
  },
  '--c2-image__load-button__hover--background': { token: 'color-surface-container' },
  // Masonry defaults have no outer rounding; the edit preview and elevation follow the active brand theme.
  '--c2-masonry--border-radius': { exclude: 'square outer layout by default' },
  '--c2-masonry-item--border-radius': { exclude: 'square tile by default' },
  '--c2-masonry__placeholder--background': {
    token: 'color-primary',
    value: 'color-mix(in srgb, var(--c2-theme--color-primary, #2563eb) 8%, transparent)',
  },
  '--c2-masonry__placeholder--border': {
    token: 'color-primary',
    value: '2px dashed var(--c2-theme--color-primary, #2563eb)',
  },
  '--c2-masonry-item__dragging--box-shadow': { token: 'shadow-md' },
  // Planner tints are the accent at a low strength, so they follow the brand colour and read on a dark surface.
  '--c2-week-planner__day__today--background': {
    token: 'color-primary',
    value: 'color-mix(in srgb, var(--c2-theme--color-primary, rgb(2, 101, 220)) 5%, transparent)',
  },
  // Translucent text colour rather than an opaque grey, so the line still shows over today's tinted column.
  '--c2-week-planner__hour--border': {
    token: 'color-on-surface',
    value: 'var(--c2-theme--border-width, 1px) solid color-mix(in srgb, var(--c2-theme--color-on-surface, #18181b) 6%, transparent)',
  },
  // The editable planner's ghost blocks: the hour under the pointer and where a dragged event lands.
  '--c2-week-planner__slot__hover--background': {
    token: 'color-primary',
    value: 'color-mix(in srgb, var(--c2-theme--color-primary, rgb(2, 101, 220)) 10%, transparent)',
  },
  '--c2-week-planner__preview--background': {
    token: 'color-primary',
    value: 'color-mix(in srgb, var(--c2-theme--color-primary, rgb(2, 101, 220)) 10%, transparent)',
  },
  '--c2-week-planner__preview--border': {
    token: 'color-primary',
    value: '2px dashed var(--c2-theme--color-primary, rgb(2, 101, 220))',
  },
  '--c2-week-planner__event__dragging--opacity': { exclude: 'drag feedback, not a disabled state' },
  '--c2-month-planner__day__today--background': {
    token: 'color-primary',
    value: 'color-mix(in srgb, var(--c2-theme--color-primary, rgb(2, 101, 220)) 5%, transparent)',
  },
  '--c2-month-planner__month__marked--background': {
    token: 'color-primary',
    value: 'color-mix(in srgb, var(--c2-theme--color-primary, rgb(2, 101, 220)) 10%, transparent)',
  },
  '--c2-month-planner__month__marked__hover--background': {
    token: 'color-primary',
    value: 'color-mix(in srgb, var(--c2-theme--color-primary, rgb(2, 101, 220)) 18%, transparent)',
  },
  // Border Beam geometry and timing belong to the decorative effect. Its principal colour and radius follow the
  // active theme while the second gradient stop remains an intentionally coordinated accent.
  '--c2-border-beam--outset': { exclude: 'container border alignment geometry' },
  '--c2-border-beam__beam--width': { exclude: 'decorative stroke geometry' },
  '--c2-border-beam__beam--size': { exclude: 'decorative highlight length' },
  '--c2-border-beam__beam--radius': { token: 'radius-lg' },
  '--c2-border-beam__beam--color-from': { token: 'color-primary' },
  '--c2-border-beam__beam--color-to': { exclude: 'coordinated decorative gradient stop' },
  '--c2-border-beam__beam--opacity': { exclude: 'decorative effect opacity' },
  '--c2-border-beam__beam--filter': { exclude: 'decorative glow effect' },
  '--c2-border-beam__beam--duration': { exclude: 'decorative animation timing' },
  '--c2-border-beam__beam--delay': { exclude: 'decorative animation timing' },
  '--c2-border-beam--z-index': { exclude: 'consumer stacking context' },
  // Beam: like Border Beam, the light's first colour follows the accent and the second stop stays a coordinated
  // accent; geometry and timing belong to the effect.
  '--c2-beam__beam--color-from': { token: 'color-primary' },
  '--c2-beam__beam--color-to': { exclude: 'coordinated decorative gradient stop' },
  '--c2-beam__track--width': { exclude: 'decorative stroke geometry' },
  '--c2-beam__beam--width': { exclude: 'decorative stroke geometry' },
  '--c2-beam__beam--length': { exclude: 'decorative highlight length' },
  '--c2-beam__beam--duration': { exclude: 'decorative animation timing' },
  '--c2-beam__beam--delay': { exclude: 'decorative animation timing' },
  '--c2-beam--z-index': { exclude: 'consumer stacking context' },
  // Barcode Scanner: the same viewfinder as Camera Capture, dark in both themes; the window's ring, the scan line and
  // the light button's "on" colour are drawn on the picture, whatever the page's theme.
  '--c2-barcode-scanner__stage--background': { token: 'color-dark-surface' },
  '--c2-barcode-scanner__stage--color': { token: 'color-on-dark-surface' },
  '--c2-barcode-scanner__stage__muted--color': { token: 'color-on-dark-surface-variant' },
  '--c2-barcode-scanner__window--border-radius': { exclude: 'window shape follows the code it frames' },
  '--c2-barcode-scanner__line--color': { exclude: 'a laser line on the camera picture, not a page colour' },
  '--c2-barcode-scanner__done__icon--color': { exclude: 'a light green on the dark stage in both themes' },
  // Camera Capture: the stage is a viewfinder, dark in both themes like a camera's screen; its text follows the
  // dark-surface roles. The guide's ring stays white on the picture, whatever the page's theme.
  '--c2-camera-capture__stage--background': { token: 'color-dark-surface' },
  '--c2-camera-capture__stage--color': { token: 'color-on-dark-surface' },
  '--c2-camera-capture__stage__muted--color': { token: 'color-on-dark-surface-variant' },
  '--c2-camera-capture__guide--border-radius': { exclude: 'guide shape follows the document or card it frames' },
  // Device Frame: a phone, tablet or laptop body is dark in both themes, like the hardware; its shape is the
  // device's, not the theme's. The browser window, its bar and the deck follow the surface roles.
  '--c2-device-frame__bezel--color': { token: 'color-dark-surface' },
  '--c2-device-frame__island--color': { exclude: 'camera island stays black on the dark bezel' },
  '--c2-device-frame__base--color': { token: 'color-outline' },
  '--c2-device-frame__close-dot--color': { token: 'color-outline' },
  '--c2-device-frame__minimize-dot--color': { token: 'color-outline' },
  '--c2-device-frame__zoom-dot--color': { token: 'color-outline' },
  '--c2-device-frame__frame--box-shadow': { token: 'shadow-md' },
  '--c2-device-frame__phone--border-radius': { exclude: 'device shape' },
  '--c2-device-frame__tablet--border-radius': { exclude: 'device shape' },
  '--c2-device-frame__laptop--border-radius': { exclude: 'device shape' },
  '--c2-device-frame__phone--width': { exclude: 'device size' },
  '--c2-device-frame__tablet--width': { exclude: 'device size' },
  '--c2-device-frame__laptop--width': { exclude: 'device size' },
  '--c2-device-frame__browser--width': { exclude: 'device size' },
  '--c2-device-frame__browser--height': { exclude: 'device size' },
  '--c2-device-frame__phone--aspect-ratio': { exclude: 'device shape' },
  '--c2-device-frame__tablet--aspect-ratio': { exclude: 'device shape' },
  '--c2-device-frame__laptop--aspect-ratio': { exclude: 'device shape' },
  '--c2-device-frame__bezel--width': { exclude: 'device geometry' },
  '--c2-device-frame__island--width': { exclude: 'device geometry' },
  '--c2-device-frame__base--height': { exclude: 'device geometry' },
  '--c2-device-frame__screen--overflow': { exclude: 'scroll behaviour, not a theme value' },
  // Marquee: motion and spacing belong to the strip's composition.
  '--c2-marquee--speed': { exclude: 'decorative animation speed' },
  '--c2-marquee__item--gap': { exclude: 'strip composition spacing' },
  '--c2-marquee__item--align': { exclude: 'strip composition alignment' },
  '--c2-marquee__viewport--fade': { exclude: 'decorative edge fade' },
  '--c2-marquee__viewport--height': { exclude: 'strip composition size' },
  // Status-panel dimensions follow the surrounding page/card composition. Semantic outcome colours stay stable across
  // brand themes so success, warning and error do not inherit unrelated accent colours.
  '--c2-status-panel__container--width': { exclude: 'responsive status-panel width' },
  '--c2-status-panel__container--max-width': { exclude: 'readable status-panel measure' },
  '--c2-status-panel__container--min-height': { exclude: 'status-panel composition height' },
  '--c2-status-panel__container--padding': { exclude: 'status-panel composition spacing' },
  '--c2-status-panel__container--gap': { exclude: 'status-panel composition rhythm' },
  '--c2-status-panel__container--border': { exclude: 'transparent opt-in panel frame' },
  '--c2-status-panel__media--size': { exclude: 'status media geometry' },
  '--c2-status-panel__media-icon--size': { exclude: 'status icon geometry' },
  '--c2-status-panel__illustration--size': { exclude: 'status illustration geometry' },
  // The done mark is a semantic success green; #16a34a keeps 3:1 against both the light and the dark surface.
  '--c2-working-indicator__done--color': { exclude: 'semantic success colour' },
  '--c2-status-panel__media__success--background-color': statusTint('success'),
  '--c2-status-panel__media__success--color': statusInk('success'),
  '--c2-status-panel__media__warning--background-color': statusTint('warning'),
  '--c2-status-panel__media__warning--color': statusInk('warning'),
  '--c2-status-panel__media__error--background-color': statusTint('error'),
  '--c2-status-panel__media__error--color': statusInk('error'),
  '--c2-status-panel__header--gap': { exclude: 'status copy rhythm' },
  '--c2-status-panel__title--font-size': { exclude: 'status heading scale' },
  '--c2-status-panel__title--line-height': { exclude: 'status heading line height' },
  '--c2-status-panel__description--line-height': { exclude: 'status description line height' },
  '--c2-status-panel__description--max-width': { exclude: 'readable status description measure' },
  '--c2-status-panel__actions--gap': { exclude: 'status action rhythm' },
  '--c2-status-panel__content--max-width': { exclude: 'readable status detail measure' },
  '--c2-status-panel__content--padding': { exclude: 'status detail spacing' },
  // A QR code stays dark on white in every theme: many readers do not turn an inverted code round.
  '--c2-qr-code--size': { exclude: 'consumer-controlled QR output size' },
  '--c2-qr-code__module--color': { exclude: 'readers need dark modules on a light field' },
  '--c2-qr-code__background--color': { exclude: 'readers need dark modules on a light field' },
  '--c2-qr-code__center--background-color': { exclude: 'the centre mark sits on the white code field' },
  '--c2-qr-code__center--color': { exclude: 'the centre mark sits on the white code field' },
  '--c2-qr-code__center--size': { exclude: 'center mark constrained by QR scan geometry' },
  '--c2-qr-code__center--padding': { exclude: 'center mark quiet spacing' },
  // A formula needs a math font: the text font draws no root sign and no tall brackets.
  '--c2-math--font-family': { exclude: 'a math font, not the text font' },
  // A barcode stays dark on white in every theme: many 1D scanners cannot read light bars on a dark field.
  '--c2-barcode__bar--color': { exclude: 'scanners need dark bars on a light field' },
  '--c2-barcode__background--color': { exclude: 'scanners need dark bars on a light field' },
  '--c2-barcode__text--color': { exclude: 'the printed value sits on the white code field' },
  // A transcript match keeps dark text on its yellow highlight in every theme.
  '--c2-transcript__mark--background-color': { exclude: 'highlight pair with the match text' },
  '--c2-transcript__mark--color': { exclude: 'dark text on the highlight' },
  // The form builder's page while empty, its selected field and the chosen side of its Edit and Preview switch.
  '--c2-form-builder__page__empty--border': {
    token: 'color-outline-strong',
    value: 'var(--c2-theme--border-width, 1px) dashed var(--c2-theme--color-outline-strong, #a1a1aa)',
  },
  '--c2-form-builder__field__selected--outline': { token: 'color-primary', value: '2px solid var(--c2-theme--color-primary, rgb(2, 101, 220))' },
  '--c2-form-builder__mode__selected--background-color': { token: 'color-outline-variant' },
  '--c2-form-builder__ghost--box-shadow': { token: 'shadow-md' },
  // The filter builder's dashed add button and draft chip keep their style while following the strong outline colour.
  '--c2-filter-builder__add-button--border': {
    token: 'border',
    value: 'var(--c2-theme--border-width, 1px) dashed var(--c2-theme--color-outline-strong, #a1a1aa)',
  },
  '--c2-filter-builder__chip__draft--border': {
    token: 'border',
    value: 'var(--c2-theme--border-width, 1px) dashed var(--c2-theme--color-outline-strong, #a1a1aa)',
  },
  // Upload measurements belong to the drop-zone composition; dashed borders keep their style while following theme colours.
  '--c2-upload--width': { exclude: 'responsive upload width' },
  '--c2-upload__dropzone--padding': { exclude: 'drop-zone spacing' },
  '--c2-upload__dropzone--gap': { exclude: 'drop-zone rhythm' },
  '--c2-upload__dropzone--border': {
    token: 'border',
    value: 'var(--c2-theme--border-width, 1px) dashed var(--c2-theme--color-outline, #bcbcc6)',
  },
  '--c2-upload__dropzone__hover--border': {
    token: 'border',
    value: 'var(--c2-theme--border-width, 1px) dashed var(--c2-theme--color-outline, #a1a1aa)',
  },
  '--c2-upload__dropzone__drag--background': { token: 'color-primary-container' },
  '--c2-upload__dropzone__drag--border': {
    token: 'color-primary',
    value: 'var(--c2-theme--border-width, 1px) dashed var(--c2-theme--color-primary, rgb(2, 101, 220))',
  },
  '--c2-upload__dropzone__focus--outline-offset': { exclude: 'drop-zone focus geometry' },
  '--c2-upload__icon--size': { exclude: 'drop-zone icon size' },
  '--c2-upload__list--gap': { exclude: 'attachment queue rhythm' },
  '--c2-upload__list--margin-top': { exclude: 'attachment queue spacing' },
  '--c2-upload__error--gap': { exclude: 'validation message rhythm' },
  // Document checklist: the meter track and the drop highlight follow the theme; the status badges are light-dark()
  // pairs chosen against each other, so they keep their own colours in both themes.
  '--c2-document-checklist__meter--background': { token: 'color-outline-variant' },
  '--c2-document-checklist__row__drag--background': { token: 'color-primary-container' },
  '--c2-document-checklist__reason--color': { exclude: 'light-dark rejection text pair' },
  '--c2-document-checklist__status__needed--color': { exclude: 'light-dark status badge pair' },
  '--c2-document-checklist__status__needed--background-color': { exclude: 'light-dark status badge pair' },
  '--c2-document-checklist__status__uploaded--color': { exclude: 'light-dark status badge pair' },
  '--c2-document-checklist__status__uploaded--background-color': { exclude: 'light-dark status badge pair' },
  '--c2-document-checklist__status__in-review--color': { exclude: 'light-dark status badge pair' },
  '--c2-document-checklist__status__in-review--background-color': { exclude: 'light-dark status badge pair' },
  '--c2-document-checklist__status__approved--color': { exclude: 'light-dark status badge pair' },
  '--c2-document-checklist__status__approved--background-color': { exclude: 'light-dark status badge pair' },
  '--c2-document-checklist__status__rejected--color': { exclude: 'light-dark status badge pair' },
  '--c2-document-checklist__status__rejected--background-color': { exclude: 'light-dark status badge pair' },
  // Image uploader: the add tile's dashed borders follow theme colours like the upload drop zone; the overlays,
  // corner buttons and badges sit on the photo itself, so they stay dark scrims with light text in both themes.
  '--c2-image-uploader__add--border': {
    token: 'border',
    value: 'var(--c2-theme--border-width, 1px) dashed var(--c2-theme--color-outline, #bcbcc6)',
  },
  '--c2-image-uploader__add__hover--border': {
    token: 'border',
    value: 'var(--c2-theme--border-width, 1px) dashed var(--c2-theme--color-outline-strong, #a1a1aa)',
  },
  '--c2-image-uploader__add__drag--background': { token: 'color-primary-container' },
  '--c2-image-uploader__add__drag--border': {
    token: 'color-primary',
    value: 'var(--c2-theme--border-width, 1px) dashed var(--c2-theme--color-primary, rgb(2, 101, 220))',
  },
  '--c2-image-uploader__overlay--background': { exclude: 'scrim over a photo' },
  '--c2-image-uploader__overlay__error--background': { exclude: 'error scrim over a photo' },
  '--c2-image-uploader__overlay--color': { exclude: 'text on a scrim over a photo' },
  '--c2-image-uploader__action--background': { exclude: 'button scrim over a photo' },
  '--c2-image-uploader__action__hover--background': { exclude: 'button scrim over a photo' },
  '--c2-image-uploader__action--color': { exclude: 'icon on a scrim over a photo' },
  '--c2-image-uploader__badge--background': { exclude: 'badge scrim over a photo' },
  '--c2-image-uploader__badge--color': { exclude: 'text on a scrim over a photo' },
  '--c2-image-uploader__grabbed--box-shadow': { token: 'shadow-md' },
  // Rate geometry and its familiar gold score colour are intentionally independent of the brand accent.
  '--c2-rate__icon--size': { exclude: 'rating icon size' },
  '--c2-rate__container--gap': { exclude: 'rating icon rhythm' },
  '--c2-rate__icon__filled--color': { exclude: 'semantic rating colour' },
  '--c2-rate__icon__preview--color': { exclude: 'semantic rating preview colour' },
  '--c2-rate__icon__hover--scale': { exclude: 'rating hover motion' },
  '--c2-rate__container__focus--outline-offset': { exclude: 'rating focus geometry' },
  // Cascader measurements describe its multi-column interaction geometry rather than the global control scale.
  '--c2-cascader__trigger--min-height': { exclude: 'cascader trigger geometry' },
  '--c2-cascader__trigger--width': { exclude: 'responsive trigger width' },
  '--c2-cascader__trigger--padding': { exclude: 'internal trigger spacing' },
  '--c2-cascader__trigger--gap': { exclude: 'internal trigger spacing' },
  '--c2-cascader__trigger__focus--outline-offset': { exclude: 'flush focus ring offset' },
  '--c2-cascader__icon--size': { exclude: 'cascader affordance size' },
  '--c2-cascader__panel--box-shadow': { token: 'shadow-md' },
  // A floating panel behind the active one sits lower: its shadow steps down from the large one.
  '--c2-floating-panel__inactive--box-shadow': { token: 'shadow-md' },
  // Pan-zoom: the cooperative hint is light text on the inverted surface; the dot grid and minimap follow the greys
  // and the accent, so both read in dark mode.
  '--c2-pan-zoom__hint--color': { token: 'color-on-inverse-surface' },
  '--c2-pan-zoom__grid--color': { token: 'color-outline' },
  '--c2-pan-zoom__minimap-content--background': { token: 'color-outline-variant' },
  '--c2-pan-zoom__minimap-frame--border': { token: 'color-primary', value: '2px solid var(--c2-theme--color-primary, #0265dc)' },
  '--c2-pan-zoom__minimap-frame--background': { token: 'color-primary-glow' },
  // Mind map: the root card is the inverse surface, and the branch colours are the chart palette so they adapt to dark mode.
  '--c2-mind-map__root--color': { token: 'color-on-inverse-surface' },
  '--c2-mind-map__branch-1--color': { token: 'chart-series-1' },
  '--c2-mind-map__branch-2--color': { token: 'chart-series-2' },
  '--c2-mind-map__branch-3--color': { token: 'chart-series-3' },
  '--c2-mind-map__branch-4--color': { token: 'chart-series-4' },
  '--c2-mind-map__branch-5--color': { token: 'chart-series-5' },
  '--c2-mind-map__branch-6--color': { token: 'chart-series-6' },
  '--c2-mind-map__branch-7--color': { token: 'chart-series-7' },
  '--c2-mind-map__branch-8--color': { token: 'chart-series-8' },
  '--c2-mind-map__topic__selected--outline': { token: 'color-primary', value: '2px solid var(--c2-theme--color-primary, #0265dc)' },
  '--c2-cascader__panel--max-width': { exclude: 'viewport-aware panel width' },
  '--c2-cascader__column--min-width': { exclude: 'hierarchy column geometry' },
  '--c2-cascader__column--max-width': { exclude: 'hierarchy column geometry' },
  '--c2-cascader__column--max-height': { exclude: 'viewport-aware column height' },
  '--c2-cascader__column--padding': { exclude: 'internal column spacing' },
  '--c2-cascader__option--min-height': { exclude: 'hierarchy row geometry' },
  '--c2-cascader__option--padding': { exclude: 'internal option spacing' },
  '--c2-cascader__option--gap': { exclude: 'internal option spacing' },
  '--c2-cascader__option__active--background': { token: 'color-primary-container' },
  '--c2-cascader__empty--padding': { exclude: 'empty-state spacing' },
  // Questionnaire dimensions follow its content and embedding context rather than global component sizing tokens.
  '--c2-questionnaire--width': { exclude: 'responsive flow width' },
  '--c2-questionnaire--max-width': { exclude: 'readable flow measure' },
  '--c2-questionnaire__title--font-size': { exclude: 'question heading scale' },
  '--c2-questionnaire__options--gap': { exclude: 'internal option rhythm' },
  '--c2-questionnaire__option--padding': { exclude: 'internal option spacing' },
  '--c2-questionnaire__control--size': { exclude: 'native-choice control size' },
  '--c2-questionnaire__primary-action--color': onPrimary,
  // A date selector is commonly used as a floating booking panel, so its surface follows the shared popover shadow.
  '--c2-date-selector--box-shadow': { token: 'shadow-md' },
  // The comparison band is the second series of the report it filters, so it follows the chart palette's second slot.
  '--c2-date-selector__compare--background': { token: 'chart-series-2' },
  // The calendar's month picker floats over the grid like any popover.
  '--c2-month-planner__picker--box-shadow': { token: 'shadow-md' },
  // The date-time popup floats over the page like any popover.
  '--c2-date-time-picker__picker--box-shadow': { token: 'shadow-md' },
  // The time range popup floats over the page like any popover; a running auto-refresh is outlined in the accent
  // and marked by a semantic "live" green, which has no token.
  '--c2-time-range-picker__popup--box-shadow': { token: 'shadow-md' },
  '--c2-time-range-picker__refresh__active--border': { token: 'color-primary', value: '1px solid var(--c2-theme--color-primary, #0265dc)' },
  '--c2-time-range-picker__live--color': { exclude: 'semantic success colour' },
  // A pressed weekday of the recurrence editor is filled with the accent; its border is the same accent.
  '--c2-recurrence-editor__weekday__selected--border': { token: 'color-primary', value: '1px solid var(--c2-theme--color-primary, #0265dc)' },
  // The From and To fields hold expressions such as now-1d/d, which read best in a monospace face whatever the app font.
  '--c2-time-range-picker__input--font-family': { exclude: 'monospace for typed expressions' },
  // The phrase a typed confirmation asks for is an identifier (a repository's name), set in a monospace face.
  '--c2-confirm-dialog__phrase--font-family': { exclude: 'monospace for the phrase to type' },
  // A suggested password is read character by character (l, 1, I, O, 0), so it stays in a monospace face.
  '--c2-password-field__generator-preview--font-family': { exclude: 'monospace for the suggested password' },
  // The zone chip sits on a muted fill, where the muted text role drops below 4.5:1; a deeper mix of the ink keeps it.
  '--c2-time-range-picker__time-zone--color': {
    token: 'color-on-surface',
    value: 'color-mix(in srgb, var(--c2-theme--color-on-surface, #18181b) 75%, var(--c2-theme--color-surface, #ffffff))',
  },
  // The "More" trigger of an overflow list is outlined in the accent while it holds the current page.
  '--c2-overflow-list__more__current--border': {
    token: 'color-primary',
    value: 'var(--c2-theme--border-width, 1px) solid var(--c2-theme--color-primary, rgb(2, 101, 220))',
  },
  // Org chart: the connector lines are the resting border grey, hovering a card or a toggle takes the hover border,
  // and the selection ring doubles the accent border.
  '--c2-org-chart__connector--color': { token: 'color-outline', value: 'var(--c2-theme--color-outline, #bcbcc6)' },
  '--c2-org-chart__card__hover--border-color': { token: 'color-outline-strong' },
  '--c2-org-chart__toggle__hover--border-color': { token: 'color-outline-strong' },
  '--c2-org-chart__card__selected--box-shadow': { token: 'color-primary', value: '0 0 0 1px var(--c2-theme--color-primary, rgb(2, 101, 220))' },
  // A bullet chart's qualitative bands are a grey ramp from the resting border grey (poor) to the container surface
  // (good), so they sit back behind the bar in both themes.
  '--c2-chart__band-start--color': { token: 'color-outline' },
  '--c2-chart__band-end--color': { token: 'color-surface-container' },
  // The chart's categorical palette is one coordinated set. Series 1 would otherwise follow `color-primary`
  // on its own, so re-tinting a brand would recolour exactly one series out of eight and break the set.
  '--c2-chart__series-1--color': { token: 'chart-series-1' },
  '--c2-chart__series-2--color': { token: 'chart-series-2' },
  '--c2-chart__series-3--color': { token: 'chart-series-3' },
  '--c2-chart__series-4--color': { token: 'chart-series-4' },
  '--c2-chart__series-5--color': { token: 'chart-series-5' },
  '--c2-chart__series-6--color': { token: 'chart-series-6' },
  '--c2-chart__series-7--color': { token: 'chart-series-7' },
  '--c2-chart__series-8--color': { token: 'chart-series-8' },
  '--c2-distribution-bar__segment-8--color': { token: 'chart-series-8' },
  // A gantt task's numeric tone is a slot of the same categorical palette, so a roadmap and a chart agree.
  '--c2-gantt__series-1--color': { token: 'chart-series-1' },
  '--c2-gantt__series-2--color': { token: 'chart-series-2' },
  '--c2-gantt__series-3--color': { token: 'chart-series-3' },
  '--c2-gantt__series-4--color': { token: 'chart-series-4' },
  '--c2-gantt__series-5--color': { token: 'chart-series-5' },
  '--c2-gantt__series-6--color': { token: 'chart-series-6' },
  '--c2-gantt__series-7--color': { token: 'chart-series-7' },
  '--c2-gantt__series-8--color': { token: 'chart-series-8' },
  // A tour dims the page with the dialog scrim and rings its spotlight with the focus ring.
  '--c2-tour__backdrop--color': { token: 'color-scrim' },
  '--c2-tour__spotlight--outline': { token: 'focus-ring' },
  // A file preview dims the page with the dialog scrim, lifts its previous/next buttons off the file like other small
  // floating controls, and shows a text file in a monospace face whatever the app font.
  '--c2-file-preview__backdrop--background': { token: 'color-scrim' },
  '--c2-file-preview__nav--box-shadow': { token: 'shadow-sm' },
  '--c2-file-preview__text--font-family': { exclude: 'monospace face for text files, not the UI font' },
  // A trace waterfall colours each service with the same categorical palette, so its bars match a chart of the same services.
  '--c2-trace-waterfall__series-1--color': { token: 'chart-series-1' },
  '--c2-trace-waterfall__series-2--color': { token: 'chart-series-2' },
  '--c2-trace-waterfall__series-3--color': { token: 'chart-series-3' },
  '--c2-trace-waterfall__series-4--color': { token: 'chart-series-4' },
  '--c2-trace-waterfall__series-5--color': { token: 'chart-series-5' },
  '--c2-trace-waterfall__series-6--color': { token: 'chart-series-6' },
  '--c2-trace-waterfall__series-7--color': { token: 'chart-series-7' },
  '--c2-trace-waterfall__series-8--color': { token: 'chart-series-8' },
  '--c2-trace-waterfall__bar__error--background': { token: 'color-error' },
  '--c2-save-bar__container--box-shadow': { token: 'shadow-md' },
  '--c2-save-bar__indicator__invalid--background': { token: 'color-error' },
  '--c2-save-bar__indicator--background': { exclude: 'unsaved-changes warning hue; the theme has no warning token' },
  '--c2-save-bar__indicator--box-shadow': { exclude: 'halo in the indicator hue' },
  '--c2-save-bar__indicator__invalid--box-shadow': { exclude: 'halo in the indicator hue' },
  // Row dividers and axis lines are fainter than a hairline border: the surface-container grey.
  '--c2-trace-waterfall__grid-line--color': { token: 'color-surface-container' },
  '--c2-trace-waterfall__row--border-bottom': {
    token: 'color-surface-container',
    value: 'var(--c2-theme--border-width, 1px) solid var(--c2-theme--color-surface-container, #f4f4f5)',
  },
  '--c2-trace-waterfall__match--background': { exclude: 'translucent highlighter hue' },
  // Dependency arrows are structure, drawn at the strength of a resting control border rather than as text.
  '--c2-gantt__link--color': { token: 'color-outline-strong' },
  '--c2-gantt__tooltip--box-shadow': { token: 'shadow-md' },
  // A state timeline's numeric tones and automatic colours are slots of the chart palette too.
  '--c2-state-timeline__series-1--color': { token: 'chart-series-1' },
  '--c2-state-timeline__series-2--color': { token: 'chart-series-2' },
  '--c2-state-timeline__series-3--color': { token: 'chart-series-3' },
  '--c2-state-timeline__series-4--color': { token: 'chart-series-4' },
  '--c2-state-timeline__series-5--color': { token: 'chart-series-5' },
  '--c2-state-timeline__series-6--color': { token: 'chart-series-6' },
  '--c2-state-timeline__series-7--color': { token: 'chart-series-7' },
  '--c2-state-timeline__series-8--color': { token: 'chart-series-8' },
  '--c2-state-timeline__tooltip--box-shadow': { token: 'shadow-md' },
  // Segment labels sit on the tone and series fills, which lighten in a dark theme: white text there falls to 2.5:1,
  // so the label flips with them the way on-primary does (white in light, a dark ink in dark).
  '--c2-state-timeline__segment--color': onPrimary,
  '--c2-state-timeline__tone-primary__label--color': { exclude: 'falls back to segment--color, which the theme maps' },
  '--c2-state-timeline__tone-danger__label--color': { exclude: 'falls back to segment--color, which the theme maps' },
  '--c2-state-timeline__tone-neutral__label--color': { exclude: 'falls back to segment--color, which the theme maps' },
  '--c2-state-timeline__tone-success__label--color': { exclude: 'white on a fill that stays deep in both themes' },
  '--c2-state-timeline__tone-warning__label--color': { exclude: 'white on a fill that stays deep in both themes' },
  '--c2-state-timeline__series-1__label--color': { exclude: 'falls back to segment--color, which the theme maps' },
  '--c2-state-timeline__series-2__label--color': { exclude: 'falls back to segment--color, which the theme maps' },
  '--c2-state-timeline__series-3__label--color': { exclude: 'falls back to segment--color, which the theme maps' },
  '--c2-state-timeline__series-4__label--color': { exclude: 'falls back to segment--color, which the theme maps' },
  '--c2-state-timeline__series-5__label--color': { exclude: 'falls back to segment--color, which the theme maps' },
  '--c2-state-timeline__series-6__label--color': { exclude: 'falls back to segment--color, which the theme maps' },
  '--c2-state-timeline__series-7__label--color': { exclude: 'falls back to segment--color, which the theme maps' },
  '--c2-state-timeline__series-8__label--color': { exclude: 'falls back to segment--color, which the theme maps' },
  // Initials on the default event colour, the primary, which lightens in a dark theme.
  '--c2-scheduler__avatar--color': onPrimary,
  // The diff's added green is the semantic success colour, mixed with the ink so it stays readable on a dark page.
  '--c2-change-review__code--font-family': { exclude: 'monospace font, not the UI font' },
  '--c2-change-review__stats__added--color': {
    token: 'color-on-surface',
    value: 'color-mix(in srgb, #15803d 75%, var(--c2-theme--color-on-surface, #18181b))',
  },
  '--c2-change-review__status__accepted--color': statusInk('success'),
  // A table cell's change from its baseline: success and error hues mixed with the ink, readable on a dark page.
  '--c2-table__delta__up--color': {
    token: 'color-on-surface',
    value: 'color-mix(in srgb, #15803d 75%, var(--c2-theme--color-on-surface, #18181b))',
  },
  // The note beside a wrong cell is a filled error: its text is the page's own surface colour in dark, where the red is light.
  '--c2-table__invalid-message--color': { token: 'color-on-inverse-surface' },
  '--c2-table__invalid-message--background': { token: 'color-error' },
  '--c2-table__cell__invalid__focus--outline': { token: 'color-error', value: '2px solid var(--c2-theme--color-error, rgb(211, 21, 16))' },
  // A change in `c2-delta`: the same success and error hues as the table's delta, readable on a dark page.
  '--c2-delta__good--color': {
    token: 'color-on-surface',
    value: 'color-mix(in srgb, #15803d 75%, var(--c2-theme--color-on-surface, #18181b))',
  },
  '--c2-delta__bad--color': {
    token: 'color-on-surface',
    value: 'color-mix(in srgb, var(--c2-theme--color-error, #b91c1c) 80%, var(--c2-theme--color-on-surface, #18181b))',
  },
  // The current time's column of a flowsheet: tints of the primary, so they follow the theme with its text.
  '--c2-flowsheet__now--background': {
    token: 'color-primary',
    value: 'color-mix(in srgb, var(--c2-theme--color-primary, #0265dc) 6%, transparent)',
  },
  '--c2-flowsheet__now-header--background': {
    token: 'color-primary',
    value: 'color-mix(in srgb, var(--c2-theme--color-primary, #0265dc) 12%, transparent)',
  },
  '--c2-flowsheet__now-header--box-shadow': {
    token: 'color-primary',
    value: 'inset 0 -2px 0 0 var(--c2-theme--color-primary, #0265dc)',
  },
  // An allocation's load: success and error hues mixed with the ink, readable on a dark page.
  '--c2-allocation-grid__at--color': {
    token: 'color-on-surface',
    value: 'color-mix(in srgb, #15803d 75%, var(--c2-theme--color-on-surface, #18181b))',
  },
  '--c2-allocation-grid__over--color': {
    token: 'color-on-surface',
    value: 'color-mix(in srgb, var(--c2-theme--color-error, #b91c1c) 80%, var(--c2-theme--color-on-surface, #18181b))',
  },
  '--c2-table__flag__high--color': {
    token: 'color-on-surface',
    value: 'color-mix(in srgb, var(--c2-theme--color-error, #b91c1c) 80%, var(--c2-theme--color-on-surface, #18181b))',
  },
  '--c2-table__delta__down--color': {
    token: 'color-on-surface',
    value: 'color-mix(in srgb, var(--c2-theme--color-error, #b91c1c) 80%, var(--c2-theme--color-on-surface, #18181b))',
  },
  // Direction is not status: a falling candle is not an error, and a brand must be able to recolour the
  // pair (green/red, or blue/orange in Japan) without touching what an error looks like.
  '--c2-chart__positive--color': { token: 'chart-positive' },
  '--c2-chart__negative--color': { token: 'chart-negative' },
  // The zero of a treemap's colour scale: a quiet tile in either theme, which the outline colour is.
  '--c2-chart__neutral--color': { token: 'color-outline' },
  '--c2-chart__tone-positive--color': { token: 'chart-positive' },
  '--c2-chart__tone-negative--color': { token: 'chart-negative' },
  // A depth chart's sides are the chart's own rise and fall colours, not the error role, and its mid price label is
  // drawn like the tooltip: an inverse surface with the text that reads on it.
  '--c2-chart__bid--color': { token: 'chart-positive' },
  '--c2-chart__ask--color': { token: 'chart-negative' },
  '--c2-chart__mid-label--color': { token: 'color-on-inverse-surface' },
  // The comparison bar's end side is the opposing quantity (asks, sellers), not an error: it follows the
  // falling-direction colour so a brand recolours the pair together with the charts.
  '--c2-comparison-bar__end-segment--background-color': { token: 'chart-negative' },
  '--c2-comparison-bar__end-value--color': { token: 'chart-negative' },
  // The neutral middle share (draws, abstentions) reads as a strong outline grey in either theme.
  '--c2-comparison-bar__middle-segment--background-color': { token: 'color-outline-strong' },
  // Handed to the engine to draw marker and slice borders against the card, so it follows the surface
  // rather than reading as white text, which is how the colour rule would otherwise classify it.
  '--c2-chart__surface--color': { token: 'color-surface' },
  // The tooltip is an inverse surface, so its text follows the inverse pair rather than the body colour.
  '--c2-chart__tooltip--color': { token: 'color-on-inverse-surface' },
  // Map regions are drawn on the card, so the borders between them are the surface colour, not white ink.
  '--c2-chart__region--border-color': { token: 'color-surface' },
  // A selected region with no data takes the soft accent surface, as a selected list item does.
  '--c2-chart__region__selected--background-color': { token: 'color-primary-container' },
  // The sequential ramp runs from a whisper of the first series colour on the surface to the series colour pulled
  // toward the text colour: dark navy on a light card, bright blue on a dark one, so "more" always reads as stronger.
  '--c2-chart__scale-start--color': {
    token: 'chart-series-1',
    value: 'color-mix(in srgb, var(--c2-theme--chart-series-1, #0265dc) 15%, var(--c2-theme--color-surface, #ffffff))',
  },
  '--c2-chart__scale-end--color': {
    token: 'chart-series-1',
    value: 'color-mix(in srgb, var(--c2-theme--chart-series-1, #0265dc) 70%, var(--c2-theme--color-on-surface, #18181b))',
  },
  // The diverging scale's negative pole is the second series colour, deepened the same way as the positive end.
  '--c2-chart__scale-negative--color': {
    token: 'chart-series-2',
    value: 'color-mix(in srgb, var(--c2-theme--chart-series-2, #ea580c) 80%, var(--c2-theme--color-on-surface, #18181b))',
  },
  // A heatmap writes each value in the dark or the light label colour by the lightness of its cell's fill, which the
  // scale decides, not the page theme: both stay as they are in either theme.
  '--c2-chart__cell-label--color': { exclude: 'chosen per cell by the fill lightness, not the theme' },
  '--c2-chart__cell-label__inverse--color': { exclude: 'chosen per cell by the fill lightness, not the theme' },
  // Attachment upload completion is a semantic status colour; its progress groove is the standard hairline surface.
  // The success green has no token, but a fixed green fails on a dark surface; pulled towards the ink it reads on both.
  // A resolved thread's mark is the same semantic green, mixed with the ink so it stays readable on a dark page.
  '--c2-comment-thread__resolved--color': {
    token: 'color-on-surface',
    value: 'color-mix(in srgb, #15803d 75%, var(--c2-theme--color-on-surface, #18181b))',
  },
  '--c2-attachment__status__complete--color': {
    token: 'color-on-surface',
    value: 'color-mix(in srgb, rgb(0, 122, 77) 75%, var(--c2-theme--color-on-surface, #18181b))',
  },
  '--c2-attachment__progress--background': { token: 'color-outline-variant' },
  // Marks drawn on the accent background of a selected checkbox.
  '--c2-checkbox__checkmark--color': onPrimary,
  '--c2-checkbox__mixedmark--color': onPrimary,
  '--c2-checkbox__uncheckmark--color': onPrimary,
  // Radio dot drawn on the accent fill of a checked control.
  '--c2-radio__dot--color': onPrimary,
  // Slider: white thumb on the page surface, accent thumb border, white ticks on the accent fill, bubble text on the inverse surface.
  '--c2-slider__thumb--color': { token: 'color-surface' },
  '--c2-slider__thumb--border': { token: 'color-primary', value: '2px solid var(--c2-theme--color-primary, #0265dc)' },
  // The open field of an inline edit is drawn in the accent, like a focused text field.
  '--c2-inline-edit__editor--border': {
    token: 'color-primary',
    value: 'var(--c2-theme--border-width, 1px) solid var(--c2-theme--color-primary, #0265dc)',
  },
  '--c2-slider__tick__filled--color': onPrimary,
  '--c2-slider__value--color': { token: 'color-on-inverse-surface' },
  // Angle slider: the same handle as the slider, a surface disc ringed in the accent.
  '--c2-angle-slider__thumb--color': { token: 'color-surface' },
  '--c2-angle-slider__thumb--border': { token: 'color-primary', value: '2px solid var(--c2-theme--color-primary, rgb(2, 101, 220))' },
  // Keypad: keys are surface-container tiles that darken towards the ink when hovered and pressed; an empty PIN dot
  // is ringed in the secondary text colour, which keeps it 3:1 against the page.
  '--c2-keypad__key__hover--background': {
    token: 'color-surface-container',
    value: 'color-mix(in srgb, var(--c2-theme--color-surface-container, #f4f4f5), var(--c2-theme--color-on-surface, #18181b) 8%)',
  },
  '--c2-keypad__key__active--background': {
    token: 'color-surface-container',
    value: 'color-mix(in srgb, var(--c2-theme--color-surface-container, #f4f4f5), var(--c2-theme--color-on-surface, #18181b) 16%)',
  },
  // An exported signature goes on a white document, whatever the theme of the page it was drawn on.
  '--c2-signature-pad__export__stroke--color': { exclude: 'exported signatures stay dark for a white document' },
  '--c2-keypad__dot--border': { token: 'color-on-surface-variant', value: '2px solid var(--c2-theme--color-on-surface-variant, #71717a)' },
  // Switch: the track of one that is off is a control to find, so it stands at 3:1 on the surface in both themes, which no
  // outline colour does alone; the thumb is a surface.
  '--c2-switch__track--color': {
    token: 'color-outline-strong',
    value: 'color-mix(in srgb, var(--c2-theme--color-outline-strong, #a1a1aa), var(--c2-theme--color-on-surface, #18181b) 18%)',
  },
  '--c2-switch__track__hover--color': {
    token: 'color-outline-strong',
    value: 'color-mix(in srgb, var(--c2-theme--color-outline-strong, #a1a1aa), var(--c2-theme--color-on-surface, #18181b) 32%)',
  },
  '--c2-switch__thumb--color': { token: 'color-surface' },
  // Progress: the unfilled groove is the same hairline grey as the spinner's ring, which the background rule table
  // does not cover; the filled indicator maps to the accent on its own.
  '--c2-progress__track--background-color': { token: 'color-outline-variant' },
  // A milestone's dot is ringed in the page surface so it stands off the track; a dot not reached yet is the strong
  // outline grey. The claimable green and its halo are accents the theme has no token for.
  '--c2-progress__mark--border-color': { token: 'color-surface' },
  '--c2-progress__mark--background-color': { token: 'color-outline-strong' },
  '--c2-flow-player__track--background-color': { token: 'color-outline-variant' },
  '--c2-flow-player__mark--background-color': { token: 'color-outline-strong' },
  '--c2-progress__mark__claimable--background-color': { exclude: 'reward accent, like the meter optimum green' },
  '--c2-progress__mark__claimable--box-shadow': { exclude: 'halo in the claimable accent' },
  '--c2-navigation-progress__indicator--border-radius': { exclude: 'a square bar by default; rounding is a look, not a theme scale' },
  // Secret field: the show button's pressed fill is the same hairline grey, a step above the hover surface.
  '--c2-secret-field__action__selected--background-color': { token: 'color-outline-variant' },
  // Meter: the unused range is the progress track's hairline grey, a critical value is the error colour, and the
  // segment palette is the chart series, so one category reads the same in a chart and a meter. The sub-optimum
  // amber is an accent the theme has no token for.
  '--c2-meter__track--background-color': { token: 'color-outline-variant' },
  '--c2-meter__indicator__critical--background-color': { token: 'color-error' },
  // The overage past a meter's limit is the error colour, and its limit mark is drawn in the text colour.
  '--c2-meter__overage--background-color': { token: 'color-error' },
  // Range indicator: the bare scale is the meter's track, a band without a tone the strong outline grey, and a
  // critical band the error colour. The optimum green and sub-optimum amber are accents the theme has no token for.
  '--c2-range-indicator__track--background-color': { token: 'color-outline-variant' },
  '--c2-range-indicator__band--background-color': { token: 'color-outline-strong' },
  '--c2-range-indicator__band__critical--background-color': { token: 'color-error' },
  ...Object.fromEntries(Array.from({ length: 8 }, (_, i) => [`--c2-meter__segment-${i + 1}--background-color`, { token: `chart-series-${i + 1}` }])),
  ...Object.fromEntries(Array.from({ length: 8 }, (_, i) => [`--c2-distribution-bar__segment-${i + 1}--color`, { token: `chart-series-${i + 1}` }])),
  // The empty bar is a track, like the meter's; the hover bubble is an inverse surface, like the chart tooltip.
  '--c2-distribution-bar__bar--background-color': { token: 'color-outline-variant' },
  '--c2-distribution-bar__tooltip--color': { token: 'color-on-inverse-surface' },
  // Skeleton: the resting block is the same hairline grey as the progress track. The wave highlight is a translucent
  // white sheen rather than a surface colour, and the theme has no token for one.
  '--c2-skeleton--background-color': { token: 'color-outline-variant' },
  '--c2-skeleton__sheen--color': { exclude: 'translucent highlight, not a surface colour' },
  // Table of contents: the rail is the same hairline grey as the progress track; the reading-progress fill is off by
  // default (transparent) and an accent the author picks.
  '--c2-table-of-contents__track--background-color': { token: 'color-outline-variant' },
  // Virtual list: the search highlight is a marker yellow, deliberately outside the surface/accent ramp so a match
  // stands out in every theme.
  '--c2-virtual-list__highlight--background': { exclude: 'marker highlight, not a surface colour' },
  // Tooltip text sits on the inverse surface.
  '--c2-tooltip--color': { token: 'color-on-inverse-surface' },
  // Tabs: the selected indicator is the accent; the baseline is a hairline drawn with an inset shadow.
  '--c2-tabs__indicator--color': { token: 'color-primary' },
  '--c2-tabs--box-shadow': { token: 'color-outline-variant', value: 'inset 0px -2px 0px 0px var(--c2-theme--color-outline-variant, rgb(230, 230, 230))' },
  // Tab nav: the same strip, so the same accent indicator and hairline baseline.
  '--c2-tab-nav__indicator--color': { token: 'color-primary' },
  '--c2-tab-nav--box-shadow': { token: 'color-outline-variant', value: 'inset 0px -2px 0px 0px var(--c2-theme--color-outline-variant, rgb(230, 230, 230))' },
  // Selected + hovered list item: a slightly stronger tint of the selected surface.
  '--c2-list-item__selected__hover--background': {
    token: 'color-primary-container',
    value: 'color-mix(in srgb, var(--c2-theme--color-primary-container, #edf1fe), var(--c2-theme--color-primary, #0265dc) 8%)',
  },
  // Supporting text of a selected row sits on the accent container, hovered included (4.19:1 with the plain variant):
  // the stronger secondary step keeps it above 4.5:1.
  '--c2-list-item__selected__description--color': {
    token: 'color-on-surface-variant-strong',
    value: 'var(--c2-theme--color-on-surface-variant-strong, #4e4e55)',
  },
  // Selected + hovered tree row: the same stronger tint of the selected surface as the list item.
  '--c2-tree-item__selected__hover--background': {
    token: 'color-primary-container',
    value: 'color-mix(in srgb, var(--c2-theme--color-primary-container, #edf1fe), var(--c2-theme--color-primary, #0265dc) 8%)',
  },
  // Selected + hovered table row: the same stronger tint of the selected surface as the list item.
  '--c2-table__row__selected__hover--background': {
    token: 'color-primary-container',
    value: 'color-mix(in srgb, var(--c2-theme--color-primary-container, #edf1fe), var(--c2-theme--color-primary, #0265dc) 8%)',
  },
  // Keep the left edge of the color slider on the same outline token as its siblings.
  '--c2-color-slider--border-left': {
    token: 'border',
    value: 'var(--c2-theme--border, var(--c2-theme--border-width, 1px) solid var(--c2-theme--color-outline, rgb(177, 177, 177)))',
  },
  // Copy button: the pressed surface is a slightly stronger tint of the hover surface (same trick as the selected +
  // hovered list item above), so it follows the theme instead of staying a hard-coded grey. The copied state is a
  // success colour, which the theme has no token for.
  '--c2-copy-button__container__active--background-color': {
    token: 'color-surface-container',
    value: 'color-mix(in srgb, var(--c2-theme--color-surface-container, #f4f4f5), var(--c2-theme--color-on-surface, #18181b) 8%)',
  },
  '--c2-copy-button__container__copied--color': { exclude: 'status colour' },
  // Badge status tones keep their own colours in a light theme and follow the theme in a dark one (`statusTint`); the
  // neutral/primary/danger pairs map in both.
  // The primary text sits on the primary container, where the bare accent falls short of 4.5:1; pulling it a quarter
  // towards the ink deepens it in a light theme and lifts it in a dark one.
  '--c2-badge__primary--color': {
    token: 'color-primary',
    value: 'color-mix(in srgb, var(--c2-theme--color-primary, #0265dc) 75%, var(--c2-theme--color-on-surface, #18181b))',
  },
  '--c2-badge__success--background': statusTint('success'),
  '--c2-badge__success--color': statusInk('success'),
  '--c2-badge__warning--background': statusTint('warning'),
  '--c2-badge__warning--color': statusInk('warning'),
  '--c2-badge__info--background': infoTint,
  // The danger pair is themed together: a fixed pink under an error text that lightens in a dark theme read 2.3:1.
  '--c2-badge__danger--background': {
    token: 'color-error',
    value: 'color-mix(in srgb, var(--c2-theme--color-error, #dc2626) 14%, var(--c2-theme--color-surface, #ffffff))',
  },
  '--c2-badge__danger--color': {
    token: 'color-error',
    value: 'color-mix(in srgb, var(--c2-theme--color-error, #dc2626) 75%, var(--c2-theme--color-on-surface, #18181b))',
  },
  '--c2-badge__info--color': infoInk,
  // Indicator tones are solid fills chosen against their text, readable on a light and a dark page alike. Only the
  // primary pair follows the theme (accent + on-primary flip together); the error token lightens in a dark theme,
  // where white text on it falls below 3:1, and the warning text must stay dark on amber. The saturated status fills
  // take `color-on-fill`; the neutral grey is not one, so its pair stays literal.
  '--c2-indicator__neutral--background': { exclude: 'solid status fill' },
  '--c2-indicator__neutral--color': { exclude: 'white text on a fixed neutral fill' },
  '--c2-indicator__success--background': { exclude: 'solid status fill' },
  '--c2-indicator__success--color': { token: 'color-on-fill' },
  // A citation marker's hover is a stronger tint of its resting surface, so it still shows in the dark theme, where the
  // outline grey equals that surface.
  '--c2-citation__marker__hover--background-color': {
    token: 'color-surface-container',
    value: 'color-mix(in srgb, var(--c2-theme--color-surface-container, #f4f4f5), var(--c2-theme--color-on-surface, #18181b) 8%)',
  },
  // The ring between the icons of a citation list's stack is the surface behind them, like a progress mark's.
  '--c2-citation-list__icon--border-color': { token: 'color-surface' },
  '--c2-indicator__warning--background': { exclude: 'solid status fill' },
  '--c2-indicator__warning--color': { exclude: 'dark text on a fixed amber fill' },
  '--c2-indicator__danger--background': { exclude: 'solid status fill' },
  '--c2-indicator__danger--color': { token: 'color-on-fill' },
  '--c2-indicator__info--background': { exclude: 'solid status fill' },
  '--c2-indicator__info--color': { token: 'color-on-fill' },
  // Status light dots carry no text, so the grey and red follow the theme (both lighten on a dark page); the other
  // status hues have no token.
  '--c2-status-light__dot__neutral--background': { token: 'color-on-surface-variant' },
  '--c2-status-light__dot__danger--background': { token: 'color-error' },
  '--c2-status-light__dot__info--background': { exclude: 'status colour' },
  '--c2-status-light__dot__success--background': { exclude: 'status colour' },
  '--c2-status-light__dot__warning--background': { exclude: 'status colour' },
  // Avatar fallback colours identify a person; leave them alone.
  '--c2-avatar--background': { exclude: 'identity colour' },
  '--c2-avatar--color': { exclude: 'identity colour' },
  '--c2-avatar__editor--color': { exclude: 'white on the dark scrim over a photo, in every theme' },
  '--c2-avatar__editor__focus--outline-offset': { exclude: 'avatar editor focus geometry' },
  '--c2-avatar__editor-icon--size': { exclude: 'avatar editor icon size' },
  '--c2-avatar__remove--size': { exclude: 'avatar remove action geometry' },
  // The accordion's frame and dividers are the same grey as c2-details' borders (rgb(213, 213, 213)), written as hex,
  // so they take the same outline token.
  '--c2-accordion--border-color': { token: 'color-outline' },
  '--c2-avatar__remove--box-shadow': { token: 'shadow-sm' },
  '--c2-avatar__edit-badge--box-shadow': { token: 'shadow-sm' },
  // Avatar-group width, overlap and item measurements are responsive composition controls. The overflow badge uses
  // the inverse surface pair so it remains legible in both light and dark themes.
  '--c2-avatar-group--max-width': { exclude: 'responsive avatar-group width' },
  '--c2-avatar-group--overlap': { exclude: 'avatar stacking geometry' },
  // The ring cuts each avatar out of the one under it, so it is drawn in the surface colour, like the badge's border.
  '--c2-avatar-group__avatar--box-shadow': {
    token: 'color-surface',
    value: '0 0 0 2px var(--c2-theme--color-surface, #ffffff)',
  },
  '--c2-avatar-group__overflow--size': { exclude: 'overflow badge geometry' },
  // A selected questionnaire indicator is filled with the inverse surface; its dot and tick take the matching ink.
  '--c2-questionnaire__control__selected--color': { token: 'color-on-inverse-surface' },
  '--c2-avatar-group__overflow--background': { token: 'color-inverse-surface' },
  '--c2-avatar-group__overflow--color': { token: 'color-on-inverse-surface' },
  // Month planner, compact layout: the selected day is an inverse-surface circle, today's a primary one.
  '--c2-month-planner__date__selected--color': { token: 'color-on-inverse-surface' },
  '--c2-month-planner__date__today__selected--color': onPrimary,
  // Code viewer: monospace font and theme-neutral translucent greys / status colours that work on any syntax theme.
  '--c2-code-viewer--font-family': { exclude: 'monospace font, not the UI font' },
  // JSON viewer: the token colours are syntax hues, so each gets a dark-mode pair readable on the dark surface, mixed
  // with the text colour so a theme's ink still tints them; the font stays monospace and the search highlight is a
  // translucent hue that tints either surface.
  '--c2-json-viewer--font-family': { exclude: 'monospace font, not the UI font' },
  '--c2-json-viewer__key--color': {
    token: 'color-on-surface',
    value: 'color-mix(in srgb, light-dark(#6f42c1, #c297ff) 85%, var(--c2-theme--color-on-surface, #18181b))',
  },
  '--c2-json-viewer__string--color': {
    token: 'color-on-surface',
    value: 'color-mix(in srgb, light-dark(#116329, #7ee787) 85%, var(--c2-theme--color-on-surface, #18181b))',
  },
  '--c2-json-viewer__number--color': {
    token: 'color-on-surface',
    value: 'color-mix(in srgb, light-dark(#0550ae, #79c0ff) 85%, var(--c2-theme--color-on-surface, #18181b))',
  },
  '--c2-json-viewer__boolean--color': {
    token: 'color-on-surface',
    value: 'color-mix(in srgb, light-dark(#b35900, #ffa657) 85%, var(--c2-theme--color-on-surface, #18181b))',
  },
  // The highlighter of a match, thinner on a dark page: the pale syntax hues over it have to stay readable.
  '--c2-json-viewer__match--background-color': { token: 'color-warning', value: 'light-dark({orig}, rgba(250, 204, 21, 0.22))' },
  // Schema tree: its type, option, enum and marker hues are the JSON viewer's syntax hues, paired the same way; the
  // required marker is the error colour.
  '--c2-schema-tree__type--color': {
    token: 'color-on-surface',
    value: 'color-mix(in srgb, light-dark(#0550ae, #79c0ff) 85%, var(--c2-theme--color-on-surface, #18181b))',
  },
  '--c2-schema-tree__option--color': {
    token: 'color-on-surface',
    value: 'color-mix(in srgb, light-dark(#0550ae, #79c0ff) 85%, var(--c2-theme--color-on-surface, #18181b))',
  },
  '--c2-schema-tree__enum--color': {
    token: 'color-on-surface',
    value: 'color-mix(in srgb, light-dark(#116329, #7ee787) 85%, var(--c2-theme--color-on-surface, #18181b))',
  },
  '--c2-schema-tree__mark--color': {
    token: 'color-on-surface',
    value: 'color-mix(in srgb, light-dark(#b35900, #ffa657) 85%, var(--c2-theme--color-on-surface, #18181b))',
  },
  '--c2-schema-tree__required--color': { token: 'color-error' },
  // Query input: the token colours are syntax hues like the JSON viewer's, paired the same way; negations and unknown
  // keys are the error colour, and the selection is a translucent accent wash over either surface.
  '--c2-query-input__key--color': {
    token: 'color-on-surface',
    value: 'color-mix(in srgb, light-dark(#0550ae, #79c0ff) 85%, var(--c2-theme--color-on-surface, #18181b))',
  },
  '--c2-query-input__value--color': {
    token: 'color-on-surface',
    value: 'color-mix(in srgb, light-dark(#116329, #7ee787) 85%, var(--c2-theme--color-on-surface, #18181b))',
  },
  '--c2-query-input__comparator--color': {
    token: 'color-on-surface',
    value: 'color-mix(in srgb, light-dark(#b35900, #ffa657) 85%, var(--c2-theme--color-on-surface, #18181b))',
  },
  '--c2-query-input__operator--color': {
    token: 'color-on-surface',
    value: 'color-mix(in srgb, light-dark(#6f42c1, #c297ff) 85%, var(--c2-theme--color-on-surface, #18181b))',
  },
  '--c2-query-input__negation--color': { token: 'color-error' },
  '--c2-query-input__invalid--color': { token: 'color-error' },
  '--c2-query-input__selection--background': { exclude: 'translucent accent wash works on any surface' },
  '--c2-query-input__term__negated--background': { exclude: 'translucent error wash works on any surface' },
  '--c2-query-input__filter__negated--background': { exclude: 'translucent error wash works on any surface' },
  '--c2-json-viewer__action__hover--background-color': { token: 'color-outline-variant' },
  '--c2-json-viewer__action__copied--color': { exclude: 'success status colour' },
  '--c2-key-value-editor__field--font-family': { exclude: 'monospace font for variable names and values, not the UI font' },
  // The tier a previewed quantity falls in is outlined in the accent, as a selected item is.
  '--c2-tier-editor__from__match--border': {
    token: 'color-primary',
    value: 'var(--c2-theme--border-width, 1px) solid var(--c2-theme--color-primary, rgb(2, 101, 220))',
  },
  '--c2-code-viewer__header--background': { exclude: 'translucent grey works on light and dark syntax themes' },
  '--c2-code-viewer__header--border-bottom': { exclude: 'translucent grey works on light and dark syntax themes' },
  '--c2-code-viewer__copy__hover--background': { exclude: 'translucent grey works on light and dark syntax themes' },
  '--c2-code-viewer__copy__copied--color': { exclude: 'success status colour' },
  // The strength meter ramps red → amber → lime → green and a met requirement ticks green: status hues, not brand roles.
  '--c2-password-field__meter--background': { token: 'color-outline-variant' },
  '--c2-password-field__meter__fair--color': { exclude: 'strength status colour' },
  '--c2-password-field__meter__good--color': { exclude: 'strength status colour' },
  '--c2-password-field__meter__strong--color': { exclude: 'strength status colour' },
  '--c2-password-field__requirement-icon__met--color': { exclude: 'success status colour' },
  '--c2-code-viewer__line__highlighted--background': { exclude: 'highlight colour tied to the syntax theme' },
  '--c2-code-viewer__line__highlighted--border-left': { exclude: 'highlight colour tied to the syntax theme' },
  // Diff viewer: added and removed lines are translucent washes of the positive and error colours, so they tint the
  // surface in either theme and the text keeps its colour; the green text is mixed toward the ink for contrast.
  '--c2-diff-viewer__code--font-family': { exclude: 'monospace font, not the UI font' },
  '--c2-diff-viewer__line__added--background-color': {
    token: 'chart-positive',
    value: 'color-mix(in srgb, var(--c2-theme--chart-positive, #16a34a) 12%, transparent)',
  },
  '--c2-diff-viewer__line-number__added--background-color': {
    token: 'chart-positive',
    value: 'color-mix(in srgb, var(--c2-theme--chart-positive, #16a34a) 20%, transparent)',
  },
  '--c2-diff-viewer__word__added--background-color': {
    token: 'chart-positive',
    value: 'color-mix(in srgb, var(--c2-theme--chart-positive, #16a34a) 30%, transparent)',
  },
  '--c2-diff-viewer__line__removed--background-color': {
    token: 'color-error',
    value: 'color-mix(in srgb, var(--c2-theme--color-error, #dc2626) 12%, transparent)',
  },
  '--c2-diff-viewer__line-number__removed--background-color': {
    token: 'color-error',
    value: 'color-mix(in srgb, var(--c2-theme--color-error, #dc2626) 20%, transparent)',
  },
  '--c2-diff-viewer__word__removed--background-color': {
    token: 'color-error',
    value: 'color-mix(in srgb, var(--c2-theme--color-error, #dc2626) 30%, transparent)',
  },
  '--c2-diff-viewer__marker__added--color': {
    token: 'chart-positive',
    value: 'color-mix(in srgb, var(--c2-theme--chart-positive, #16a34a) 75%, var(--c2-theme--color-on-surface, #18181b))',
  },
  '--c2-diff-viewer__stats__added--color': {
    token: 'chart-positive',
    value: 'color-mix(in srgb, var(--c2-theme--chart-positive, #16a34a) 75%, var(--c2-theme--color-on-surface, #18181b))',
  },
  '--c2-side-nav__scrollbar--color': { exclude: 'translucent scrollbar thumb works on any surface' },
  '--c2-app-shell__scrollbar--color': { exclude: 'translucent scrollbar thumb works on any surface' },
  '--c2-app-shell-toggle__hover--background-color': { exclude: 'translucent wash works on any header surface' },
  // The bar of a condensing page header keeps its translucency over whatever scrolls under it.
  '--c2-page-header__condensed--background-color': {
    token: 'color-surface',
    value: 'color-mix(in srgb, var(--c2-theme--color-surface, #ffffff) 92%, transparent)',
  },
  '--c2-chip__remove-button__hover--background-color': { exclude: 'translucent wash works on any chip background' },
  // Text-entry fields use their accent border as the focus indicator; adding the global ring creates a doubled border.
  '--c2-autocomplete__focus--outline': { exclude: 'focus is indicated by the accent border' },
  '--c2-search-field__focus--outline': { exclude: 'focus is indicated by the accent border' },
  '--c2-query-input__focus--outline': { exclude: 'focus is indicated by the accent border' },
  '--c2-phone-input__focus--outline': { exclude: 'focus is indicated by the accent border' },
  '--c2-password-field__focus--outline': { exclude: 'focus is indicated by the accent border' },
  '--c2-text-field__focus--outline': { exclude: 'focus is indicated by the accent border' },
  '--c2-textarea__container__focus--outline': { exclude: 'focus is indicated by the accent border' },
  '--c2-tag-input__focus--outline': { exclude: 'focus is indicated by the accent border' },
  '--c2-date-input__focus--outline': { exclude: 'focus is indicated by the accent border' },
  '--c2-time-input__focus--outline': { exclude: 'focus is indicated by the accent border' },
  '--c2-number-input__focus--outline': { exclude: 'focus is indicated by the accent border' },
  // A selected tag is marked by a darker fill, not a ring.
  '--c2-tag-input__tag__focus--background': { token: 'color-outline-variant' },
  // The error state is carried by the red border, so no error ring either.
  '--c2-text-field__error__focus--outline': { exclude: 'error state is indicated by the red border' },
  '--c2-date-input__error__focus--outline': { exclude: 'error state is indicated by the red border' },
  '--c2-time-input__error__focus--outline': { exclude: 'error state is indicated by the red border' },
  '--c2-number-input__error__focus--outline': { exclude: 'error state is indicated by the red border' },
  '--c2-tag-input__error__focus--outline': { exclude: 'error state is indicated by the red border' },
  // 1px radii on the colour picker swatch are a detail, not a shape token.
  '--c2-color-select--border-top-left-radius': { exclude: 'swatch detail radius' },
  '--c2-color-select--border-top-right-radius': { exclude: 'swatch detail radius' },
  '--c2-color-select--border-bottom-left-radius': { exclude: 'swatch detail radius' },
  '--c2-color-select--border-bottom-right-radius': { exclude: 'swatch detail radius' },
  // The destructive row tint has no error-container token to hang on; the label itself maps to color-error.
  // The focused row is marked by its highlight, like a hovered one; a ring on top of it is opt-in.
  '--c2-menu-item__focus--outline': { exclude: 'the row highlight is the focus indicator' },
  '--c2-menu-item__destructive__hover--background': { exclude: 'destructive tint (the label maps to color-error)' },
  // The panel description is deliberately the normal weight, which the scale has no token for.
  '--c2-navigation-menu-link__description--font-weight': { exclude: 'normal weight, below the font-weight scale' },
  // Table: the pinned-column separators are hairlines drawn as shadows, so they follow the outline colour (same trick
  // as the tabs baseline above) instead of staying a hard-coded grey on a dark table.
  '--c2-table__pinned-start--box-shadow': {
    token: 'color-outline-variant',
    value: '1px 0 0 0 var(--c2-theme--color-outline-variant, #e4e4e7)',
  },
  '--c2-table__pinned-end--box-shadow': {
    token: 'color-outline-variant',
    value: '-1px 0 0 0 var(--c2-theme--color-outline-variant, #e4e4e7)',
  },
  // The pressed trigger sits one step past the hover surface; the ramp has no token for that step, so it is the hover
  // surface tinted towards the ink, like the copy button's pressed state.
  '--c2-theme-select__trigger__active--background': {
    token: 'color-surface-container',
    value: 'color-mix(in srgb, var(--c2-theme--color-surface-container, #f4f4f5), var(--c2-theme--color-on-surface, #18181b) 8%)',
  },
  // Code editor: the foreground and the syntax palette are themed as one unit. Its surface follows the theme, so a
  // fixed light palette went unreadable on a dark one: the body text takes the ink, and each token hue is pulled
  // towards it, darker on a light surface and lighter on a dark one, at the strength that keeps every token at 4.5:1
  // on both the surface and the low container.
  '--c2-code-editor--color': { token: 'color-on-surface' },
  '--c2-code-editor__theme--token-variable': { token: 'color-on-surface' },
  '--c2-code-editor__theme--token-punctuation': { token: 'color-on-surface' },
  ...Object.fromEntries(
    (
      [
        ['keyword', '#cf222e', 77],
        ['invalid', '#cf222e', 77],
        ['string', '#0969da', 83],
        ['link', '#0969da', 83],
        ['comment', '#636c76', 85],
        ['constant', '#0550ae', 69],
        ['property', '#0550ae', 69],
        ['function', '#6f42c1', 75],
        ['type', '#953800', 70],
        ['tag', '#116329', 72],
      ] as const
    ).map(([name, hue, strength]) => [
      `--c2-code-editor__theme--token-${name}`,
      { token: 'color-on-surface', value: `color-mix(in srgb, ${hue} ${strength}%, var(--c2-theme--color-on-surface, #18181b))` },
    ]),
  ),
  '--c2-code-editor__floating--background': { token: 'color-surface' },
  '--c2-code-editor--font-family': { exclude: 'monospace font, not the UI font' },
  '--c2-code-editor--font-size': { exclude: 'code font size, off the 12/14 text scale' },
  // The editor's three accent tints are alpha blends the colour ramp has no entries for, but they should still
  // follow the app's accent — `color-mix` expresses that without a token per opacity step.
  '--c2-code-editor__active-line--background': {
    token: 'color-primary',
    value: 'color-mix(in srgb, var(--c2-theme--color-primary, #0265dc) 4%, transparent)',
  },
  '--c2-code-editor__selection--background': {
    token: 'color-primary',
    value: 'color-mix(in srgb, var(--c2-theme--color-primary, #0265dc) 18%, transparent)',
  },
  '--c2-code-editor__matching-bracket--background': {
    token: 'color-primary',
    value: 'color-mix(in srgb, var(--c2-theme--color-primary, #0265dc) 16%, transparent)',
  },
  // Steps: success and warning are outcomes, and stay stable across brand themes: they are marks on the page, with no
  // tint behind them that a dark theme would have to change. `error`, `running` and `current` do map, to color-error and color-primary.
  '--c2-step__success--color': { exclude: 'semantic success colour' },
  '--c2-step__warning--color': { exclude: 'semantic warning colour' },
  // The secondary runs are deliberately the normal weight, which the scale has no token for.
  '--c2-step__detail--font-weight': { exclude: 'normal weight, below the font-weight scale' },
  '--c2-step__trailing--font-weight': { exclude: 'normal weight, below the font-weight scale' },
  // A dashboard pane is bare by design — the surface it holds owns the radius — while its resize handle floats over
  // that content, so the bar under the pointer is an accent tint rather than one of the surfaces.
  '--c2-dashboard--border-radius': { exclude: 'square by default; the grid is a frame only once an app fills it' },
  '--c2-dash-card--border-radius': { exclude: 'bare pane; the surface inside it owns the radius' },
  '--c2-dash-card__handle__hover--background': { token: 'color-primary-glow' },
  // Symbols are drawn with colour roles, not parts: each role follows the surface or accent token it stands in for,
  // so a brand theme and dark mode recolour every illustration. The outline is the stronger border grey (the text
  // rule would read #a1a1aa as secondary text); the golden highlight, success and warning stay stable, as steps' do.
  '--c2-symbol__backdrop--color': { token: 'color-surface-container' },
  '--c2-symbol__surface--color': { token: 'color-surface' },
  '--c2-symbol__line--color': { token: 'color-outline-strong' },
  '--c2-symbol__primary-soft--color': { token: 'color-primary-container' },
  '--c2-symbol__accent--color': { exclude: 'decorative golden highlight' },
  '--c2-symbol__success--color': { exclude: 'semantic success colour' },
  '--c2-symbol__warning--color': { exclude: 'semantic warning colour' },
  // Reorder list swipe actions are semantic colours, like the todo list's: they stay put in every theme.
  '--c2-reorder-list__swipe-action__danger--background-color': { token: 'color-error' },
  '--c2-reorder-list__swipe-action__warning--background-color': { exclude: 'semantic warning action' },
  '--c2-reorder-list__swipe-action__success--background-color': { exclude: 'semantic success action' },
  '--c2-reorder-list__swipe-action__neutral--background-color': { exclude: 'neutral action fill under white text' },
  '--c2-reorder-list__swipe-action--color': { exclude: 'white text on the coloured actions' },
  // Its borders, focus ring and drop placeholder follow the outline and brand colour, as masonry's do.
  '--c2-reorder-list--container-border-color': { token: 'color-outline', value: 'var(--c2-theme--color-outline, #bcbcc6)' },
  '--c2-reorder-list--divider-color': { token: 'color-outline', value: 'var(--c2-theme--color-outline, #bcbcc6)' },
  '--c2-reorder-list__item__focus--outline-color': { token: 'color-primary', value: 'var(--c2-theme--color-primary, #2563eb)' },
  '--c2-reorder-list__placeholder--border-color': { token: 'color-primary', value: 'var(--c2-theme--color-primary, #2563eb)' },
  '--c2-reorder-list--placeholder-background': {
    token: 'color-primary',
    value: 'color-mix(in srgb, var(--c2-theme--color-primary, #2563eb) 8%, transparent)',
  },
  '--c2-reorder-list__dragging-item--box-shadow': { token: 'shadow-md' },
  '--c2-reorder-list__dragging-row--background-color': { exclude: 'the row in the hand keeps the surface it was taken from, whatever that is' },
  // Todo list: the pens follow the chart palette and the error colour, so a brand theme and dark mode recolour the
  // ink as they recolour a chart; the highlighters are hues mixed into whatever background the list has, and the
  // swipe actions are semantic colours that stay put.
  '--c2-todo-list__container--box-shadow': { token: 'shadow-md' },
  '--c2-todo-list__on-accent--color': { token: 'color-on-primary' },
  '--c2-todo-list__add--border-color': { token: 'color-outline' },
  '--c2-todo-list__row__divider--color': { token: 'color-surface-container' },
  '--c2-todo-list__mark--color': { token: 'color-outline-strong' },
  '--c2-todo-list__dropped--color': { token: 'color-error' },
  '--c2-todo-list__pen-blue--color': { token: 'chart-series-1' },
  '--c2-todo-list__pen-red--color': { token: 'color-error' },
  '--c2-todo-list__pen-green--color': { token: 'chart-series-3' },
  '--c2-todo-list__pen-violet--color': { token: 'chart-series-6' },
  '--c2-todo-list__pen-graphite--color': { token: 'color-on-surface-variant' },
  '--c2-todo-list__toast--background-color': { token: 'color-inverse-surface' },
  '--c2-todo-list__toast--color': { token: 'color-on-inverse-surface' },
  '--c2-todo-list__highlight-yellow--color': { exclude: 'highlighter hue, mixed into the list background' },
  '--c2-todo-list__highlight-green--color': { exclude: 'highlighter hue, mixed into the list background' },
  '--c2-todo-list__highlight-blue--color': { exclude: 'highlighter hue, mixed into the list background' },
  '--c2-todo-list__highlight-pink--color': { exclude: 'highlighter hue, mixed into the list background' },
  '--c2-todo-list__highlight-orange--color': { exclude: 'highlighter hue, mixed into the list background' },
  '--c2-todo-list__highlight-violet--color': { exclude: 'highlighter hue, mixed into the list background' },
  '--c2-todo-list__heading--font-size': { exclude: 'list heading, one step above body text' },
  // Carousel indicator dots are small fills, not surfaces: they take the strong outline and the muted text colour.
  '--c2-carousel__indicator--background-color': { token: 'color-outline-strong' },
  '--c2-carousel__indicator__hover--background-color': { token: 'color-on-surface-variant' },
  // Timeline: the connector is the standard hairline grey; success and warning markers are semantic status colours.
  '--c2-timeline-item__connector--background': { token: 'color-outline-variant' },
  '--c2-timeline-item__marker__success--border-color': { exclude: 'success status colour' },
  '--c2-timeline-item__marker__success--color': { exclude: 'success status colour' },
  '--c2-timeline-item__marker__warning--border-color': { exclude: 'warning status colour' },
  '--c2-timeline-item__marker__warning--color': { exclude: 'warning status colour' },
  // The image cropper draws its selection outline and handles over the photo being cropped, white in both modes: a
  // dark-mode surface colour would vanish into the dimmed image.
  '--c2-image-cropper__selection--border': { exclude: 'white outline drawn over the image' },
  '--c2-image-cropper__handle--background': { exclude: 'white handle drawn over the image' },
  // The split panel divider is a line drawn as a background: the hairline at rest, the hover border colour under the pointer.
  '--c2-split-panel__divider--background': { token: 'color-outline-variant' },
  '--c2-split-panel__divider__hover--background': { token: 'color-outline-strong' },
  // Flow: the edges of steps that have not run are drawn lines, the resting outline grey; the dot grid is that grey at
  // 40% strength, so it stays a backdrop on any canvas colour in either mode. The success and warning colours are
  // semantic status colours, as on c2-steps.
  '--c2-flow__dot--color': { token: 'color-outline', value: 'color-mix(in srgb, var(--c2-theme--color-outline, #d4d4d8) 40%, transparent)' },
  '--c2-flow__edge--color': { token: 'color-outline' },
  // The frame of a group: the resting outline grey, over a wash of the text colour that shows on either canvas.
  '--c2-flow__group--border-color': { token: 'color-outline' },
  '--c2-flow__group--background-color': {
    token: 'color-on-surface',
    value: 'color-mix(in srgb, var(--c2-theme--color-on-surface, #18181b) 3%, transparent)',
  },
  '--c2-flow__success--color': { exclude: 'success status colour' },
  '--c2-flow__warning--color': { exclude: 'warning status colour' },
  '--c2-flow__message__request--color': { exclude: 'tells requests apart from the other messages' },
  '--c2-flow__message__response--color': { exclude: 'tells responses apart from the other messages' },
  // The lines between a node's rows are a fainter hairline than its outline, and a highlighted row is a wash of the
  // primary colour, so both stay quiet on a dark node.
  '--c2-flow__row--border-top': {
    token: 'color-outline-variant',
    value: 'var(--c2-theme--border-width, 1px) solid color-mix(in srgb, var(--c2-theme--color-outline-variant, #e4e4e7) 60%, transparent)',
  },
  '--c2-flow__row__highlighted--background-color': {
    token: 'color-primary',
    value: 'color-mix(in srgb, var(--c2-theme--color-primary, rgb(2, 101, 220)) 10%, transparent)',
  },
  // Notepad: the paper, rules, margin and inks are mixed from the surface tokens rather than replaced by them, so the
  // sheet stays slightly warm paper with blue rules in light mode and turns into night paper (dark sheet, light ink,
  // dimmed rules, brighter inks). On dark paper the same mix would glare, so the rules and margin take a fainter mix there under a dark theme. Highlighters are translucent on purpose, the washi-tape toolbar
  // and the glued binding are materials with their own colour, and the handwriting face is the component's identity.
  '--c2-notepad__sheet--background': {
    token: 'color-surface',
    value: 'color-mix(in srgb, var(--c2-theme--color-surface, #ffffff) 90%, #f3ead0)',
  },
  '--c2-notepad__writing--color': {
    token: 'color-on-surface',
    value: 'light-dark(color-mix(in srgb, var(--c2-theme--color-on-surface, #18181b) 80%, #2f4fb0), var(--c2-theme--color-on-surface, #f4f4f5))',
  },
  '--c2-notepad__rule--color': {
    token: 'color-surface',
    value:
      'light-dark(color-mix(in srgb, #8fb0dc 50%, var(--c2-theme--color-surface, #ffffff)), color-mix(in srgb, #8fb0dc 22%, var(--c2-theme--color-surface, #ffffff)))',
  },
  '--c2-notepad__margin--color': {
    token: 'color-surface',
    value:
      'light-dark(color-mix(in srgb, #d9534f 50%, var(--c2-theme--color-surface, #ffffff)), color-mix(in srgb, #d9534f 32%, var(--c2-theme--color-surface, #ffffff)))',
  },
  '--c2-notepad__ink-blue--color': { token: 'color-on-surface', value: 'color-mix(in srgb, #3b5bdb 70%, var(--c2-theme--color-on-surface, #18181b))' },
  '--c2-notepad__ink-red--color': { token: 'color-on-surface', value: 'color-mix(in srgb, #e03131 70%, var(--c2-theme--color-on-surface, #18181b))' },
  '--c2-notepad__ink-green--color': { token: 'color-on-surface', value: 'color-mix(in srgb, #2f9e44 70%, var(--c2-theme--color-on-surface, #18181b))' },
  '--c2-notepad__ink-black--color': { token: 'color-on-surface' },
  '--c2-notepad__placeholder--color': { token: 'color-on-surface-variant' },
  '--c2-notepad__header--color': { token: 'color-on-surface-variant' },
  '--c2-notepad__perforation--color': { token: 'color-outline-strong' },
  '--c2-notepad__spiral--color': { token: 'color-outline-strong' },
  '--c2-notepad__selection--background': { exclude: 'translucent highlighter hue' },
  '--c2-notepad__highlight-yellow--background': { exclude: 'translucent highlighter hue' },
  '--c2-notepad__highlight-green--background': { exclude: 'translucent highlighter hue' },
  '--c2-notepad__highlight-pink--background': { exclude: 'translucent highlighter hue' },
  // The washi tape follows each page's paper colour and ink (its unset default); a theme value would fix one tape on
  // every paper.
  '--c2-notepad__toolbar--background': { exclude: 'follows the paper colour of each page' },
  '--c2-notepad__toolbar--color': { exclude: 'follows the ink of each page' },
  '--c2-notepad__toolbar__button__active--background': {
    token: 'color-on-surface',
    value: 'color-mix(in srgb, var(--c2-theme--color-on-surface, #18181b) 14%, transparent)',
  },
  // Paper colours are a pastel of their hue on the surface, so they darken with it and keep the theme ink readable.
  '--c2-notepad__paper-orange--background': notePaper('#f7922c', '#f7922c'),
  '--c2-notepad__paper-orange--color': { token: 'color-on-surface', value: 'color-mix(in srgb, var(--c2-theme--color-on-surface, #18181b) 90%, #f7922c)' },
  '--c2-notepad__paper-violet--background': notePaper('#b197fc', '#9773ff'),
  '--c2-notepad__paper-violet--color': { token: 'color-on-surface', value: 'color-mix(in srgb, var(--c2-theme--color-on-surface, #18181b) 90%, #b197fc)' },
  '--c2-notepad__paper-red--background': notePaper('#f66b6b', '#f66b6b'),
  '--c2-notepad__paper-red--color': { token: 'color-on-surface', value: 'color-mix(in srgb, var(--c2-theme--color-on-surface, #18181b) 90%, #f66b6b)' },
  '--c2-notepad__paper-teal--background': notePaper('#45d9a9', '#23c2c1'),
  '--c2-notepad__paper-teal--color': { token: 'color-on-surface', value: 'color-mix(in srgb, var(--c2-theme--color-on-surface, #18181b) 90%, #45d9a9)' },
  '--c2-notepad__paper-mint--background': notePaper('#63e6be', '#63e6be'),
  '--c2-notepad__paper-mint--color': { token: 'color-on-surface', value: 'color-mix(in srgb, var(--c2-theme--color-on-surface, #18181b) 90%, #63e6be)' },
  '--c2-notepad__paper-lavender--background': notePaper('#d0bfff', '#d0bfff'),
  '--c2-notepad__paper-lavender--color': { token: 'color-on-surface', value: 'color-mix(in srgb, var(--c2-theme--color-on-surface, #18181b) 90%, #d0bfff)' },
  '--c2-notepad__paper-yellow--background': notePaper('#f5d547', '#efae36', 35),
  '--c2-notepad__paper-green--background': notePaper('#bddcb2', '#69db7c', 35),
  '--c2-notepad__paper-blue--background': notePaper('#b8ceee', '#74c0fc', 35),
  '--c2-notepad__paper-pink--background': notePaper('#f4b8c3', '#f783ac', 35),
  // Each paper's ink is the theme text colour with a touch of the paper's hue, so it follows light and dark mode.
  '--c2-notepad__paper-yellow--color': { token: 'color-on-surface', value: 'color-mix(in srgb, var(--c2-theme--color-on-surface, #18181b) 85%, #966800)' },
  '--c2-notepad__paper-green--color': { token: 'color-on-surface', value: 'color-mix(in srgb, var(--c2-theme--color-on-surface, #18181b) 85%, #39cc57)' },
  '--c2-notepad__paper-blue--color': { token: 'color-on-surface', value: 'color-mix(in srgb, var(--c2-theme--color-on-surface, #18181b) 85%, #3390ff)' },
  '--c2-notepad__paper-pink--color': { token: 'color-on-surface', value: 'color-mix(in srgb, var(--c2-theme--color-on-surface, #18181b) 85%, #ff4786)' },
  '--c2-notepad__link--color': { exclude: 'blue follows the lightness of the surrounding ink' },
  '--c2-notepad__hashtag--background': { exclude: 'tint follows hashtag ink' },
  '--c2-notepad__hashtag--color': { exclude: 'follows the surrounding ink on each paper' },
  '--c2-notepad__memo--background': { exclude: 'memo heading follows the paper colour' },
  '--c2-notepad__memo--color': { exclude: 'paired with the memo heading in light and dark modes' },
  // Night paper is a dark sheet with light ink in either mode.
  '--c2-notepad__paper-night--background': { exclude: 'night paper is dark in both modes' },
  '--c2-notepad__paper-night--color': { exclude: 'night paper is dark in both modes' },
  '--c2-notepad__glue--background': { exclude: 'binding material colour' },
  // Each pad's own sheet colour is mixed into the surface like the pastel papers, so a legal pad or a sticky note
  // darkens with a dark theme instead of glowing on it.
  '--c2-notepad__pad-legal--background': notePaper('#f5d547', '#efae36', 35),
  '--c2-notepad__pad-sticky--background': notePaper('#ffd23f', '#ffd23f', 40),
  '--c2-notepad__pad-index-card--background': notePaper('#9ec1e8', '#74c0fc', 6),
  '--c2-notepad__headline--color': { exclude: 'transparent unless a pad draws it' },
  '--c2-notepad__writing--font-family': { exclude: 'the bundled handwriting face is the component identity' },
  '--c2-notepad__sheet--border-radius': { exclude: 'paper corner, not a control radius' },
  '--c2-notepad__sheet--box-shadow': { exclude: 'paper elevation over the desk' },
  '--c2-notepad__sheet__focus--box-shadow': { exclude: 'paper elevation over the desk' },
  // Rich text editor: its popovers and selection follow the page editor's; the quote bar keeps its own width.
  '--c2-rich-text-editor__popover--box-shadow': { token: 'shadow-md' },
  '--c2-rich-text-editor__selection--background': {
    token: 'color-primary',
    value: 'color-mix(in srgb, var(--c2-theme--color-primary, rgb(2, 101, 220)) 18%, transparent)',
  },
  '--c2-rich-text-editor__quote--border-left': { token: 'color-outline', value: '3px solid var(--c2-theme--color-outline, #d4d4d8)' },
  '--c2-rich-text-editor__inline-code--background': { exclude: 'translucent tint, reads on any surface' },
  '--c2-rich-text-editor__code--font-family': { exclude: 'monospace code face' },
  // A selected merge field chip is ringed like a focused control.
  '--c2-rich-text-editor__merge-field__selected--outline': { token: 'focus-ring' },
  // Page editor: the floating toolbar and menus are popovers, and the caret's code block and selection follow the accent.
  '--c2-page-editor__popover--box-shadow': { token: 'shadow-md' },
  '--c2-page-editor__selection--background': {
    token: 'color-primary',
    value: 'color-mix(in srgb, var(--c2-theme--color-primary, rgb(2, 101, 220)) 18%, transparent)',
  },
  '--c2-page-editor__code-block__focus--box-shadow': {
    token: 'color-primary',
    value: '0 0 0 2px color-mix(in srgb, var(--c2-theme--color-primary, rgb(2, 101, 220)) 25%, transparent)',
  },
  '--c2-page-editor__quote--border-left': { exclude: 'follows the text colour' },
  '--c2-page-editor__link--color': { exclude: 'follows the text colour, underlined' },
  '--c2-notepad__code-block--background': { exclude: 'tint follows the ink of the page' },
  '--c2-notepad__code-block--font-family': { exclude: 'monospace code face' },
  '--c2-page-editor__code--font-family': { exclude: 'monospace code face' },
  '--c2-page-editor__inline-code--background': { exclude: 'translucent tint, reads on any surface' },
  '--c2-page-editor__color-gray--color': { exclude: 'named hue, mixed with the text colour inside the component' },
  '--c2-page-editor__color-brown--color': { exclude: 'named hue, mixed with the text colour inside the component' },
  '--c2-page-editor__color-orange--color': { exclude: 'named hue, mixed with the text colour inside the component' },
  '--c2-page-editor__color-yellow--color': { exclude: 'named hue, mixed with the text colour inside the component' },
  '--c2-page-editor__color-green--color': { exclude: 'named hue, mixed with the text colour inside the component' },
  '--c2-page-editor__color-blue--color': { exclude: 'named hue, mixed with the text colour inside the component' },
  '--c2-page-editor__color-purple--color': { exclude: 'named hue, mixed with the text colour inside the component' },
  '--c2-page-editor__color-red--color': { exclude: 'named hue, mixed with the text colour inside the component' },
  '--c2-page-editor__inline-code--color': { exclude: 'named hue, mixed with the text colour inside the component' },
  '--c2-page-editor__background-gray--background': { exclude: 'translucent named tint, reads on any surface' },
  '--c2-page-editor__background-brown--background': { exclude: 'translucent named tint, reads on any surface' },
  '--c2-page-editor__background-orange--background': { exclude: 'translucent named tint, reads on any surface' },
  '--c2-page-editor__background-yellow--background': { exclude: 'translucent named tint, reads on any surface' },
  '--c2-page-editor__background-green--background': { exclude: 'translucent named tint, reads on any surface' },
  '--c2-page-editor__background-blue--background': { exclude: 'translucent named tint, reads on any surface' },
  '--c2-page-editor__background-purple--background': { exclude: 'translucent named tint, reads on any surface' },
  '--c2-page-editor__background-red--background': { exclude: 'translucent named tint, reads on any surface' },
  '--c2-page-editor__syntax-keyword--color': { exclude: 'syntax colours are not themed' },
  '--c2-page-editor__syntax-string--color': { exclude: 'syntax colours are not themed' },
  '--c2-page-editor__syntax-function--color': { exclude: 'syntax colours are not themed' },
  '--c2-page-editor__syntax-constant--color': { exclude: 'syntax colours are not themed' },
  '--c2-page-editor__syntax-comment--color': { exclude: 'syntax colours are not themed' },
  '--c2-page-editor__syntax-parameter--color': { exclude: 'syntax colours are not themed' },
  '--c2-page-editor__syntax-link--color': { exclude: 'syntax colours are not themed' },
  // Neutral literals off the ramp the classifier knows, which stayed light on a dark surface.
  '--c2-color-select__popover--background-color': { token: 'color-surface' },
  '--c2-color-slider--border-top': {
    token: 'color-outline-variant',
    value: 'var(--c2-theme--border-width, 1px) solid var(--c2-theme--color-outline-variant, rgb(248, 248, 248))',
  },
  '--c2-color-slider--border-right': {
    token: 'color-outline-variant',
    value: 'var(--c2-theme--border-width, 1px) solid var(--c2-theme--color-outline-variant, rgb(248, 248, 248))',
  },
  '--c2-color-slider--border-bottom': {
    token: 'color-outline-variant',
    value: 'var(--c2-theme--border-width, 1px) solid var(--c2-theme--color-outline-variant, rgb(248, 248, 248))',
  },
  // The frosted header keeps its translucency over whatever the surface is.
  '--c2-header__blurred--background': {
    token: 'color-surface',
    value: 'color-mix(in srgb, var(--c2-theme--color-surface, #ffffff) 82%, transparent)',
  },
  '--c2-table__summary--box-shadow': {
    token: 'color-outline-variant',
    value: '0 -1px 0 0 var(--c2-theme--color-outline-variant, #e4e4e7)',
  },
  '--c2-table__group-row__echo--box-shadow': {
    token: 'color-outline-variant',
    value: '0 1px 0 0 var(--c2-theme--color-outline-variant, #e4e4e7)',
  },
  '--c2-time-input__picker-separator--color': { token: 'color-outline' },
  '--c2-qr-code__placeholder--border': {
    token: 'color-outline',
    value: 'var(--c2-theme--border-width, 1px) dashed var(--c2-theme--color-outline, #bcbcc6)',
  },
  // The resize grip sits on the event bar's own colour, not on the surface.
  '--c2-month-planner__handle--color': { token: 'color-on-fill' },
  // Popconfirm is a tooltip-style bubble on the inverse surface. The warning sign keeps its amber across brand themes
  // (there is no warning token), and OK while pending dims like any disabled control.
  '--c2-popconfirm--background-color': { token: 'color-inverse-surface' },
  '--c2-popconfirm--color': { token: 'color-on-inverse-surface' },
  '--c2-popconfirm__confirm--color': onPrimary,
  '--c2-popconfirm__cancel--border': { exclude: 'derived from the bubble text colour' },
  '--c2-popconfirm__cancel__hover--background-color': { exclude: 'derived from the bubble text colour' },
  '--c2-popconfirm__icon--color': { exclude: 'semantic warning colour' },
  '--c2-popconfirm__confirm__pending--opacity': { token: 'disabled-opacity' },
  // Confirm dialog: the destructive confirm button is a solid red fill, like the indicator's danger tone. The error
  // token lightens in a dark theme, where white text on it falls below 3:1, so the fill and its states stay fixed and
  // only the text takes `color-on-fill`. Its focus ring matches the red fill instead of the accent focus ring.
  '--c2-confirm-dialog__confirm-button__destructive--background-color': { exclude: 'solid destructive fill' },
  '--c2-confirm-dialog__confirm-button__destructive--color': { token: 'color-on-fill' },
  '--c2-confirm-dialog__confirm-button__destructive__hover--background-color': { exclude: 'solid destructive fill' },
  '--c2-confirm-dialog__confirm-button__destructive__active--background-color': { exclude: 'solid destructive fill' },
  '--c2-confirm-dialog__confirm-button__destructive__focus--outline': { exclude: 'focus ring matches the destructive fill' },
  // Spreadsheet: the current cell and the selected range are the accent (a ring and a light wash of it), and the
  // floating cell editor uses the popover shadow. Formula references 2 to 4 are fixed hues that tell ranges apart.
  '--c2-spreadsheet__cell__active--outline': { token: 'color-primary', value: '2px solid var(--c2-theme--color-primary, rgb(2, 101, 220))' },
  '--c2-spreadsheet__cell__selected--background-color': {
    token: 'color-primary',
    value: 'color-mix(in srgb, var(--c2-theme--color-primary, rgb(2, 101, 220)) 8%, transparent)',
  },
  '--c2-spreadsheet__editor--box-shadow': { token: 'shadow-md' },
  '--c2-spreadsheet__reference-2--color': { exclude: 'fixed hue that tells formula references apart' },
  '--c2-spreadsheet__reference-3--color': { exclude: 'fixed hue that tells formula references apart' },
  '--c2-spreadsheet__reference-4--color': { exclude: 'fixed hue that tells formula references apart' },
  // Form field: a warning and a counter near its limit are a status hue, and the icon glyph sits on that hue or on
  // the error colour, whichever the theme makes it.
  '--c2-form-field__warning--color': statusInk('warning'),
  '--c2-form-field__counter__near-limit--color': { exclude: 'semantic warning colour' },
  // The mark on the error or warning disc, which is pale in a dark theme.
  '--c2-form-field__icon-glyph--color': { token: 'color-surface', value: 'light-dark({orig}, var(--c2-theme--color-surface, #18181b))' },
  // Bottom nav: the pressed indicator is the hover surface tinted a step further (as on the copy button), and the badge
  // ring cuts the badge out of the bar, so it is drawn in the bar's surface colour like the avatar-group ring.
  '--c2-bottom-nav-item__indicator__active--background': {
    token: 'color-surface-container',
    value: 'color-mix(in srgb, var(--c2-theme--color-surface-container, #f4f4f5), var(--c2-theme--color-on-surface, #18181b) 8%)',
  },
  '--c2-bottom-nav-item__badge--box-shadow': {
    token: 'color-surface',
    value: '0 0 0 2px var(--c2-theme--color-surface, #ffffff)',
  },
  // Emoji are drawn at the size of a picture, not on the text scale.
  '--c2-emoji-picker__emoji--font-size': { exclude: 'emoji glyph size' },
  '--c2-emoji-picker__preview__emoji--font-size': { exclude: 'emoji glyph size' },
  '--c2-reaction-bar__emoji--font-size': { exclude: 'emoji glyph size' },
  '--c2-reaction-bar__quick--font-size': { exclude: 'emoji glyph size' },
  // A bar list's hover is a stronger tint of its primary-container bar.
  '--c2-bar-list__bar__hover--background-color': {
    token: 'color-primary-container',
    value: 'color-mix(in srgb, var(--c2-theme--color-primary-container, #edf1fe), var(--c2-theme--color-primary, #476ef9) 10%)',
  },
  // The diverging bars are washes over the surface, so they darken with it in the dark theme; there is no success token.
  '--c2-bar-list__bar__positive--background-color': {
    token: 'color-surface',
    value: 'color-mix(in srgb, #16a34a 16%, var(--c2-theme--color-surface, #ffffff))',
  },
  '--c2-bar-list__bar__negative--background-color': {
    token: 'color-error',
    value: 'color-mix(in srgb, var(--c2-theme--color-error, #dc2626) 14%, var(--c2-theme--color-surface, #ffffff))',
  },
  // Green text mixed with ink: dark enough on white, light enough on the dark surface.
  '--c2-bar-list__value__positive--color': {
    token: 'color-on-surface',
    value: 'color-mix(in srgb, #16a34a 75%, var(--c2-theme--color-on-surface, #18181b))',
  },
  '--c2-choice-matrix__row-header--font-weight': { exclude: 'regular body weight' },
  // Import mapper: mapped and invalid states are washes of the positive and error colours, so they tint the surface in
  // either theme; their text is mixed toward the ink for contrast on the wash.
  '--c2-import-mapper__field__mapped--background-color': {
    token: 'chart-positive',
    value: 'color-mix(in srgb, var(--c2-theme--chart-positive, #16a34a) 12%, transparent)',
  },
  '--c2-import-mapper__field__mapped--color': {
    token: 'chart-positive',
    value: 'color-mix(in srgb, var(--c2-theme--chart-positive, #16a34a) 60%, var(--c2-theme--color-on-surface, #18181b))',
  },
  '--c2-import-mapper__valid--color': {
    token: 'chart-positive',
    value: 'color-mix(in srgb, var(--c2-theme--chart-positive, #16a34a) 70%, var(--c2-theme--color-on-surface, #18181b))',
  },
  '--c2-import-mapper__field__missing--background-color': {
    token: 'color-error',
    value: 'color-mix(in srgb, var(--c2-theme--color-error, #dc2626) 10%, transparent)',
  },
  '--c2-import-mapper__cell__invalid--background-color': {
    token: 'color-error',
    value: 'color-mix(in srgb, var(--c2-theme--color-error, #dc2626) 8%, transparent)',
  },
  '--c2-import-mapper__field__missing--color': {
    token: 'color-error',
    value: 'color-mix(in srgb, var(--c2-theme--color-error, #b91c1c) 80%, var(--c2-theme--color-on-surface, #18181b))',
  },
  '--c2-import-mapper__error--color': {
    token: 'color-error',
    value: 'color-mix(in srgb, var(--c2-theme--color-error, #b91c1c) 80%, var(--c2-theme--color-on-surface, #18181b))',
  },
  // Aging table: the oldest amounts are text on the total row's container surface too, where the error red alone
  // reaches 4.39:1; mixed with the ink like the import mapper's error text.
  '--c2-aging-table__oldest--color': {
    token: 'color-error',
    value: 'color-mix(in srgb, var(--c2-theme--color-error, #b91c1c) 80%, var(--c2-theme--color-on-surface, #18181b))',
  },
}
