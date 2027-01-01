# Brief: the new look of the Inputs pages

c2n is a design system. These pages are its shop window: every example must look professional, modern, very clean, and be understood in two seconds. You apply the approved look to the pages named in your task, and to nothing else.
`$S` is /tmp/claude-0/s/433393904989/scratchpad.

## Read first

1. Your designer's report, one of: `$S/look/I-A.md` (text fields; mock `I-A-mock.png`, source `i-A/mock.js`), `I-B.md` (choices), `I-C.md` (numbers and colour), `I-D.md` (dates and contact), `I-E.md` (composed forms and capture), each with its mock `I-<L>-mock.png` and source `i-<L>/mock.js`. It holds the rules of the group and, page by page, the cards to keep, merge, rename, drop and add, in order, with their heights and contents, and the Docs examples. Read its rules and the parts on your pages. The owner saw the mocks and approved them: follow them. Where a point does not work, do the nearest good thing and say so.
2. `docs/planning/DOCS-SITE-DESIGN.md`, sections "Layout: what the review found" and "Data display: what the review found", for the spirit.
3. Finished pages as models: `apps/ui/src/content/gallery/{badge,avatar,list,payment-card,file-browser,details}.mdx`, and pictures of the finished group `$S/look/dd-1-figures-and-people.png`, `dd-2-media-and-lists.png`, `dd-3-dark-and-phone.png`: the accepted quality bar.
4. The gallery card rules in `apps/ui/AGENTS.md` (search "gallery"), and `docs/agents/ui-design.md`.

## Files

For a page `<id>`: `apps/ui/src/content/gallery/<id>.mdx` (rewrite the cards) and `apps/ui/src/content/components/<id>.mdx` (the examples inside "## Usage", and a section that takes over an explanation you remove from the gallery, only when the Docs page does not say it yet). Runtime helpers (`apps/ui/src/components/*Runtime.astro`, `apps/ui/src/data/*-examples.ts`) only when your task names them.

Already done, shared, not yours to change (say what you need):

- The indentation of an attribute that spans several lines is kept: write code and YAML as they are, from column 0 inside the quotes. In an attribute, write `"` as `&quot;` (or use single quotes around it), `<` as `&lt;`, `&` as `&amp;`.
- `MdxCodeBlock.astro`, `bare=true`: the card draws the frame, and its children are as wide as the card. A component that has a frame of its own loses it and follows the lower corners. New for this group: fieldset (keeps its 16px), emoji-picker, fx-converter, form-builder, import-mapper, document-checklist, and date-selector and month-picker, which stand in the middle. An `<output>` that is the last direct child is a grey line at the lower edge of the card. A direct child with `role="toolbar"` is a row of controls over the component (give it an `aria-label`); as the last child it is a bar at the bottom, text left and button right.
- **New: `fields=true`** in the fence (not with bare): a card of fields or a small form. It starts at the top, 20px above, 16px at the sides; its direct children are 100% wide up to 400px, centred, 20px between them. No CSS in the example. Every single field and plain form uses it.
- **New: `<div class="setting"><span>Volume</span><output>40%</output><c2-slider …></c2-slider></div>`**: name left, value right in grey, the control below. For a control without a box. Inside a card with `fields=true`, or in your own layout.
- **New: `data-example-open`** on a control with an `open` property (select, tree-select, cascader, autocomplete, view-options, date and time fields: check the source) and `open=true` in the fence (the card is then at least 344px, content at the top; it goes together with `fields=true`). `import OpenExamplesRuntime from '../../components/OpenExamplesRuntime.astro'` and `<OpenExamplesRuntime />` once at the end of the page. It opens the list while the card is on the screen, one at a time, never after the reader closed it. At most one such card per page.
- **New modes of `data/example-dates.ts`** (import it in your runtime, `import '../data/example-dates'`, or use `<PlannerExamplesRuntime />`): `data-example-ahead="2027-06"` for a choice still to come (moves to this month or the next), `data-example-behind="2027-05"` for what is over (to the last month), `data-example-today="2027-06-09"` for this week (strips and checklists: today itself). The dates in value, from, to, min, max, marked, markers, disabledDates, slots and requirements move; keep the chosen days between the 7th and the 21st. A script that reads or adds dates first awaits `datesMoved(element)`.
- `<ul class="rows">` with plain `<li>`: rows of 52px, 16px at the sides, a line between them, the last child at the right end. No CSS in the example. It is `ul.rows` of report A.
- `<div class="paper">`: something printed, white in both themes.
- `tinted=true` (not with bare or fields): the example stands on a quiet grey. For an object by itself, such as a `c2-card` or a payment card.
- `TimeExamplesRuntime.astro`: `data-example-ago="4m"`, `data-example-in="2d14h"` on `c2-relative-time` and `c2-countdown` set `date` from now; write a plain `date` beside it. Import it once on a page that uses it.
- Pictures `/images/cup-{clay,sea,corn,moss,plum,chalk}.svg` (320 by 220), `/images/image-*.svg` and `/media/avatars/`. In MDX, look at how other gallery pages write the path of an image and do the same.
- **Fixed in the components, so ignore these defects of the reports**: all High ones. In detail: fields write 16px on a touch screen (never set a font size for phones); inline-edit shows its pencil on touch; the switch that is off has a darker track; a plain form shows errors in the fields without the browser's bubble; `c2-form` `errors` always shows on its field; rate with an error shows outlined stars; `error-text` around a select, cascader, autocomplete or rate; view-options on a server page; color-select works in a form (`name`, `value`, `disabled`, `aria-label`, a field label) and its HSL is HSL; color-slider shows its focus; sliders, angle slider and colour slider let a finger scroll; money-input names its limits as amounts; time lists open at the chosen time; date-selector turns to a date set by a script, and `renderDay` no longer breaks the calendar; the document checklist counts a file once it has arrived; filter-builder's buttons are readable and a phone shows the values; record-merge stacks its fields on a phone.
- A `c2-select` with `open` in the markup does nothing: use `data-example-open`.
- Any example that sends a form is in `c2-form`.
- Who sends: nothing leaves the page. A submit is answered in the page ("Saved", a line in the `<output>`).
- `client:only="lit"` on an element draws it in the browser only: use it where the report says that server rendering loses something, and list it.

- The first card is `label=Default`: plain markup, no `<style>`, no class, no `--c2-*`.
- `<GalleryGrid columns="1">` or `"2"` per the report; a whole card in a two-column grid gets `wide=true`. Several grids on a page are fine; keep the order of the report. Side by side cards have the same height: no empty white band under a dark terminal. Runtime components go at the end of the MDX, or the first card starts 20px lower.
- One title per card; a card label cannot contain a comma. No heading over the first cards, no caption or box inside the example.
- **Invent nothing under the name of a real company, product, public body or person.** Names look natural ("Harbor Cafe", "Mira Olsen"). `example.com` for addresses. No lorem ipsum, no "Item 1".
- `aria-label` or `label` on every component. Class names start with the component's name, CSS is short, colours come from `--c2-theme--*` tokens or a `light-dark()` pair, spacing on an 8px rhythm. A reader copies this code: keep it minimal. What a card needs in JavaScript stays in the runtime file or under the grid as "Code for …".
- Text contrast at least 4.5:1, light and dark (the syntax colours of `c2-code-viewer` stay as they are: the owner's decision). Buttons outlined or icon only, 32px.
- Labels are linked from elsewhere: before renaming or dropping a card, `git grep -n "<label>" -- apps/ui/src docs packages/tools` and list what must change (do not edit those files).
- Remove imports nothing uses any more, and add those you use (`<ExampleModules />` registers what the page imports).

## Tools and limits

- A docs dev server runs on http://127.0.0.1:4556/web-components/ and reloads by itself. Pictures: `$S/look/shot.sh <id> [gallery|docs|both]` (about 20 s, one at a time across everyone; it waits its turn) writes `$S/look/<id>/*.png` for light, dark and a 390px phone, and prints errors. For a long page put `MAX=40` before it. It clears the folder of the page first, so keep "before" pictures elsewhere if you want them. **Look at every picture with the Read tool**, fix what is not beautiful, take them again. Judge like a designer: cut rows and words, uneven rows, empty space, unreadable text, a column that is too wide or too narrow, a card whose message is unclear.
- Try every interactive card with a small headless Playwright script (click, type): it must do what its title says.
- Names of attributes, slots, events and variables: from `mcp__c2n__get_component` (load through ToolSearch) or the source in `packages/components/<id>/src` (matrix-board is in kanban), never from memory.
- When done, per page: `pnpm run check:docs-mdx <file>` for both files, and `mcp__c2n__validate_markup` on the page's markup if you can.
- Edit only your files. Do not touch components, shared `.astro` files, other pages, tests or planning files; do not commit, push, build, run the test suites, start another server or stop this one, never run "playwright install".
- A flaw of the component itself: do not work around it with tricks, list it. Known ones are in the reports.

## Report (short)

Per page: the final card names in order, what differs from the designer's list and why, renamed and dropped labels that something links to, explanations moved to the Docs, component flaws you met, and anything you are not satisfied with or did not look at.

## More for this group

- Page titles in the front matter of `content/components/<id>.mdx` are in sentence case ("Date input"), changed in your pages only.
- **Runtimes.** Your task names the one runtime file you write (`apps/ui/src/components/<Name>ExamplesRuntime.astro`, with data beside it in `apps/ui/src/data/` when it is long). Everything your pages need in JavaScript goes there. It takes the place of the older runtimes of your pages: delete those and their imports after `git grep` shows that nothing else uses them (a block, another page). Wait for `customElements.whenDefined(...)` and `element.updateComplete` before you set a property. It works again when the page is opened by the site's client navigation: copy the set-up pattern of `ImageAnnotatorExamplesRuntime.astro`.
- Never write a user's text with `innerHTML` in a runtime: `textContent` or DOM nodes.
- Show the end of the job: every button does something or is a link. One blue button per card.
- An input is never alone: it has a label (`c2-form-field`, or its own `label`), and the card shows what happens with what is chosen (a sum, a picture that changes, a sentence).
- One world: the shop "Acme" with its cups (Clay, Sea, Corn, Moss, Plum, Chalk; EUR 18 and 20), orders A-1036 to A-1042, Mira Olsen, Jonas Reyes, Amara Lind; "Quay House" by a harbour in Bergen. Euro, 24-hour clock. Set `locale` where a component would follow the visitor's language, or the text around it will not match ("en-GB" gives 24 hours and the euro before the sum).
- New pictures: only small hand-written SVG files in `apps/ui/public/images/`, under 12 KB, when no existing one fits.
- Each page is seen by people for whom a wrong detail is the first thing they see: check sums, dates, plurals, the case of titles. Try the page with a touch screen too (`hasTouch: true, isMobile: true`, 390px): a list that opens must stay on the screen.
- The dev server and the pictures are shared by five helpers: never more than one picture run at a time each, and MAX=40 for long pages. Other helpers save files all the time and the dev server then reloads the page under a script: in your Playwright scripts call `await page.routeWebSocket(/.*/, () => {})` before goto, as shot.js does.
- Several pages of the group are close to each other: the table "which job belongs to which page" of the report decides. Repeat no card of another page.
- Component tests read some docs files: before you change what a test reads, `git grep -n "gallery/<id>.mdx\|components/<id>.mdx\|<id>/gallery" -- packages tests apps/ui/test`, and say what must follow.
- Do not run git commands that change something (no stash, checkout, restore, reset, add).
