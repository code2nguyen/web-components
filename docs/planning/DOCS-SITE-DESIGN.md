# Docs site design review

The designer reviews every page of the docs site (`apps/ui`), and the site gets a new look. Started 2026-12-27. The rules that result are in `apps/ui/AGENTS.md` and `docs/agents/ui-design.md`; this file only tracks the work.

| Step                      | What                                                                                                                                     | State       |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | ----------- |
| 1. New look               | Two directions mocked on real pages. Chosen: "Stage", which gives the width to the components                                            | Done        |
| 2. Shared layout          | Header, tabs, section links, cards, code, API reference (filter, sections with counts, methods and properties), component directory      | Built       |
| 3. Gallery columns        | 1, 2 or 3 per row for each grid, measured at the three widths                                                                            | Built       |
| 4. Component by component | Docs, Gallery and API of each component in light, dark and on a phone, by category                                                       | Below       |
| 5. Other pages            | Blocks first (it still has the old dots, gradient and large title), then home, getting started, guides, examples, icons, blog, changelog | Not started |

A few components are products in themselves and get an opening page of their own, in the same shared frame. **Table** has one: a large grid with switches, the code that goes with them, and a page per topic. **Charts** has one: every chart by what it shows, one example to switch between three, and a page per topic. To judge next: flow, scheduler, page editor.

## For the component review

Found while building the layout. A defect of a component is listed here for a decision, not changed on the way.

- Line chart: date labels touch each other on a long time axis, year axes read "2,021" and "2,021.5", and a time axis of less than a minute repeats "8:22 AM".
- Sankey chart: labels overlap at phone width.
- Carousel, and a few other galleries: the example is written for a narrow card, and stays narrow in a wide one.
- Form: a name is squeezed to "Ada Lo" in the repeated group at 360px.
- Filter builder: the value of a chip cuts the bottom of letters such as "g".
- Gauge chart: the needle crosses the value in the middle of the Default card.
- Line chart, gauge chart and others: the title of the card and the title inside the example say the same thing.
- Date selector and progress: their gallery pages log a hydration mismatch now and then (a page script sets a property before the component has taken over its server-rendered markup, as in `HistogramExamplesRuntime.astro`).
- Table: weak contrast in the light theme (3.9 to 4.2:1) in Payroll review, Account statement and Timesheet grid (`gallery:audit`).
- Table: the filter row uses the browser's own selects and date fields, and its "Min amount" hint is cut in a narrow column.
- Table: the label of a right-aligned column does not line up with its numbers when the column can be resized.
- Table: a selected row is a very strong blue in the dark theme.
- Table: the tint of a live update is darker on a pinned column, where it is applied twice.
- Table: the text of a `status` cell sits 1px below the text of the other cells.
- Table: a checkbox cell stands about 3px too high in its row.
- Table: a click that starts an edit also selects the row.
- Area chart: it does not start at zero on its own, so its area says too much; the pages set `y-min="0"`.
- Charts drawn by ECharts: axis labels, slice labels and tooltips do not use the font of the page (`--c2-chart--font-family` is `inherit`).
- Charts drawn by ECharts: no attribute hides the axes or the grid, as `axes` and `grid` do for line, area and bar. The phone cards of the Charts page cut them off instead.
- Gauge chart: `marks="none"` keeps the numbers of the scale, which run into the value on a small one. Without `label-field` it writes the number of the row, "0", under the value, as its own Default card shows.
- Butterfly, bubble and state timeline: the labels of the axis touch each other when narrow. State timeline: two letters and "…" for a name that has room.
- Radar chart: the name at the top is cut when the chart is low.
- Line, area and bar: `color="var(--…)"` on a series draws nothing useful, although other charts take a variable.
- Map chart: when its library cannot load it prints the browser's error, address included, where the others say "Could not load chart".
- Names mix "Address field" and "Angle Slider".

## Charts: what the review found (28 December 2026)

Two designers looked at the Docs, Gallery and API pages of the 26 charts, at rest, in light, dark and at 390px. The frame and the API pages are good; the examples are not. The Bar chart gallery shows the new look of the shared cards.

For every page:

- One title per card: no heading or footer inside the example that says it again, no "↗" that is not a link. A card is named after what it shows ("Side by side"), not after its data.
- No box in a box: `bare=true` on a chart, and no dashed box for a linked tooltip, but one line that says what to point at. `UsageBlock.astro` takes the border of a chart away.
- "Custom legend and action" in place of "Legend · tooltip · actions": a real legend with values in the `legend` slot, and a small quiet icon button in the `actions` slot, at the end of its row. It is a wide card, and half a row for a round chart, beside "Linked legend".
- Every card names what it counts and its unit once, in the legend ("iPhone, US$ bn"), an axis title or its own title ("Visitors by browser"). A source is one line under the cards it covers, and a page without one has no intro.
- An interactive card says what to do: "Drag to select bars".
- The Docs example has two or three rows, each showing what the others do not, named after what it shows. No "Custom legend", "German number format" or "Realtime replay" row, but on a chart made for live data.
- "Loading", "Empty" and "Error" as three small cards, 160px high and without a legend, in place of three boxes in one.
- Years through `label-field`, not "2,021". The "German number format" rows go to one place.
- Fixed colours get a `light-dark()` pair.

Applied to the 26 charts (gallery and Docs example) on 29 December 2026.

Fixed since (#732, #734, #737 and later): the text colour of a heatmap's cells, a sparkline's `tone="auto"` that kept its first colour, buttons over the data, the gap between the x axis and the legend, the dots between bars under the pointer, the colour key of a heatmap in dark, a map stretched to its box, bars that did not start at zero, the needle and the labels of a gauge, and the flicker of a chart that is resized.

Defects of the components, for a decision:

- Heatmap: the end labels of its colour key stick out.
- Map: the bundled world outlines (Natural Earth, the borders in effect on the ground) draw Crimea as Russia, the west of Western Sahara as Morocco and the Golan Heights as Israel; Taiwan, Kosovo, Palestine, Somaliland and Northern Cyprus are regions of their own. Which borders to ship is a decision; no card of the site shades these areas. The outline of a selected region is half covered, and low values look like no data in dark.
- Bar: `y-max` applies to the left and the right axis.
- Gauge: a half circle leaves the lower half of its box empty.
- Line and area: point markers are white in dark; so is the ring of an annotation marker.
- Pie: inside labels have one colour for every slice, and stay when they do not fit; `sort` seems to have no effect.
- Radar and chord: names are cut when narrow.
- Every chart: the `legend` slot is ignored while `legend` is `none`; a legend stays while loading, empty or in error.
- Bar: the dashed line under the pointer cuts through the bars, where a light band behind the group is usual. The focus ring of a legend entry touches its text.
- Scatter has no axis titles, which bubble has. Radial bar: a ring past 100% loses its name.
- A linked `c2-chart-tooltip` shows a name and no amount for a flow of a chord or sankey chart, and neither name nor size for a bubble. The dot of the tooltip is the first colour for every slice of a pie and every level of a pyramid.
- `c2-chart-series color="var(…)"` colours the legend and not the canvas.
- Bullet: the name of the first row is cut at the top, and a legend takes its room from the rows. Overlap: the glow of a highlighted circle is cut at the edge of the plot. Treemap: no `value-suffix`. Pie: no `center` slot. Candlestick: prices lose their last zero ("146.7").
- Annotations and order markers show their name only under the pointer.
- State timeline: "09:00 AM", and green and amber stay dark in the dark theme. Waterfall: grid lines run through the value labels. Bubble: a log axis adds an empty decade when narrow.

## Tables: what the review found (29 December 2026)

Two designers looked at the eight pages of the Table family. The components are calm and readable; the pages hide them: small tables float in wide cards or are cut in the middle of a row, text comes before the first example, and some figures were wrong.

For every page:

- `bare=true` on every card: the border of the card is the only one. A pivot or an aging table fills its card (`MdxCodeBlock.astro`).
- No fixed height, unless the table scrolls or pages: a table is as tall as its rows, 5 to 10 of them. One that scrolls cuts its last row in half, so it reads as "more below". A paged one keeps the height of a full page.
- Full width, or two per row when the columns fit in 460px (four at most, the same number of rows side by side). A report of two columns takes half a row.
- No intro, no heading over all the cards. A section has one sentence at most. How an attribute works belongs on the Docs page. Code that a card needs goes under the grid.
- One title per card, 1 to 4 words, for what it shows; an interactive card says what to do ("Click an amount to list its invoices"). A title in the toolbar names the data, and only beside controls.
- Toolbar: title and count left, controls right, 32px high, outlined or icon only. One blue button at most, when adding or submitting is the point. Pager on the right. Totals in the summary row.
- Data: invented people, companies, orders and devices; no name of a real company, no famous person. Every total, share and weight is computed. One currency per card. Written names in headers ("Region"), a total row says "Total".
- Colour: `format="status"` for a state, red only for a problem. The widest column holds the longest text.
- Slots and states, on the pages that have them: one card "Toolbar and footer", then "Loading", "Empty" and "Error" three per row, about 160px, with two columns.
- No French card: translation has one place, in the Docs.
- Docs examples keep the full frame of the table.
- Phone: the first two columns tell the story at 360px, toolbars wrap, at most one pinned column.

What the components themselves lack, for the maintainer to decide (nothing of this was changed with the pages):

- **High.** Table family, on a phone: pinned columns leave about 40px for the rest; nothing shows that a table scrolls sideways; a detail panel is as wide as the columns.
- **Medium.** Table: in the dark theme an open or hovered filter button is a near-white square (`--c2-table__filter-button__hover--background` is a fixed `#e4e4e7`); a click on an editable cell leaves no mark, the outline appears with the first key; the header of a sortable number column sits 20px left of its numbers; the filter row, the filter panel and the cell editor use the browser's own selects; an excluded value in the filter list is red and struck through instead of unchecked; a cut count in the summary row gives no sign; a table without a summary row ends with a double line in a frame; status text sits 1px low; `scrollToIndex` cannot say where the row lands. Group table: groups sort by name, with no way to keep the order of the data; no summary row of the app's own (tax, total due), and the printed report leaves the footer out; a long subtotal label is cut. Pivot and aging: no way to fill the width without `::part()`; names are indented for an arrow that is not there; the arrow is a text triangle; an empty white cell under "Total" with two fields on the columns; "Grand total" cannot be renamed for one table. Spreadsheet: a frame wider than its columns shows an empty area; the first column cannot stay in place. Flowsheet: dates ignore the `lang` of the page.
- **Low.** Table: the placeholder shapes of a loading row vanish under the pointer; the pager says "0–0 of 0" while a search loads. Filter builder on a phone: "Filters2" without a space, and a value is cut ("Op"). Aging table: "Over 90" is not bold in the total rows. Compact pager: it wraps to two lines at about 330px. Spreadsheet: "Count 1" with nothing selected, and sums without their currency. Table and flowsheet: a low reading has a red cell and a blue letter. Table: a separator after the last column header; the note on a wrong cell covers the value below it.

## Planning: what the review found (30 December 2026)

Two designers looked at the eight pages of the Planning family. The components are calm and dragging feels right; the pages hide it: small calendars with two events and dates in the past, boards at half the width of their card, a dragged booking that jumps back.

For every page:

- `bare=true` on every card. A calendar, a scheduler, a gantt chart and a to-do list lose their own frame in a card, and a board gets its padding and four columns of 260px (`MdxCodeBlock.astro`). A note keeps its shadow.
- No example looks out of date. A calendar is written with plain dates and `data-example-today` or `data-example-month`: `PlannerExamplesRuntime.astro` moves them to now. A schedule that repeats every week has no date. Lists and boards say "Today", "Tomorrow", "Fri".
- `en-GB`, 24-hour clock, weeks from Monday.
- Enough content: 8 to 10 events in a week, 8 to 12 in a month, 7 to 11 cards on a board, 5 tasks in a list. At most one empty column.
- Full width for a scheduler, a month and a week; a half card only to show the phone view. No fixed height: a day runs from 08:00 to 18:00.
- Colour means something (a calendar, a type, a state): one hue by default, four at most, each a `light-dark()` pair. Red once per page.
- An interactive card says what to do ("Drag to reschedule") and tells what happened in a sentence, in the `<output>` under it (`data-planner-demo="editable"` for the planners).
- Every button works, or it is not there. Outlined, 32px.
- Titles fit. One long title per page, in the card about density, called "Compact".
- Phone: at least one event or one whole column is seen before scrolling; a board that scrolls cuts its next column.
- No French card, no card for an arrow or a chevron.

What the components themselves lack, for the maintainer to decide. Fixed since: the drag of a finger on a kanban card, the row names of a narrow matrix board, the order of to-do tasks without an `id`, all-day bookings in the scheduler, events of 15 minutes in the week planner, and today's number on the day scale of the gantt chart.

- **High.** Scheduler: a booking dragged straight down to another row counts as a click; on a phone the names take half the width. Gantt: a long task name makes the list wider than its header, so the bars are under the wrong dates; on a phone it opens with today too far left.
- **Medium.** Week planner: with `paint`, a server-rendered page opens on a phone on the day it was built. Scheduler: "Today" does not scroll to today in the month view; no loading and no empty state; a booking dragged onto another draws two titles over each other; "09–10" stands beside "09:00–10:30". Month planner: no "+3 more" on a full day; the list opens on the first day, not on today; no loading state. The header buttons are outlined in the scheduler and plain in the planners. Gantt: the grid stops before the right edge; two date formats; links cross names. Kanban: no gap in the other board where a card will land; columns cannot share the width with `1fr`; the footer of an empty column moves up. To-do list: the pen stroke of a done task is misplaced over two lines; the keys do nothing after a click on a task. Notepad: "Grid" paper has no grid; `floating-controls` covers the tags; a slotted icon button is not made small on a server-rendered page. Chip: the bottom of a "g" is cut. Copy button: invisible at rest without `reveal="always"`.
- **Low.** Agenda: a three-day event has no "Day 2 of 3". Week planner: the now line crosses the text of an event; two events that start together hide a title; the badge of a two-digit week number is too narrow; an empty header on a phone. Month planner: the last bar of a week touches the line below. To-do list: the dragged row loses its tick; the hint of the add field is cut at 360px; rows start 20px right of the heading. Matrix board: a "0" in each empty box; bands 3 and 4 look the same. Gantt: the loading bars run off a phone; a narrow first year is cut.

## Editors and viewers: what the review found (30 December 2026)

Three designers looked at the eighteen pages of the Editors & viewers family. The components are better than their pages: small boxes in large empty cards, code that lost its indentation, canvases with three nodes, terminals that answer nothing, and cards that only show a colour or hide an icon.

For every page:

- `bare=true`: an editor, a viewer or a canvas fills its card, whose frame is the only one (`MdxCodeBlock.astro`). A row of controls over it is an element with `role="toolbar"`, a flow player stands under its canvas, and what an example tells is an `<output>`.
- Content a developer would keep: a real function, a real config, 8 to 14 lines, at most 60 characters a line in half a card; 6 to 12 nodes on a canvas. Correct indentation. One made-up shop, "acme", with order `A-1042` and the service `web`. No product, company or public body, no trading words.
- Everything follows the theme. Only a terminal is dark in both.
- One card for an application's own colours, called "Your colours". No card for hiding an icon: a sentence in the Docs, under "Hiding the small marks".
- As tall as the content. What scrolls is 240px high in half a card and 360px in a whole one, and cuts its last line in half. A left-to-right flow is 280 to 340px high, a tall one 520px at most.
- It works: a terminal answers, a toolbar filters, and a line says what to try and then what happened.
- The wheel and one finger scroll the page over a canvas. `fit-min-zoom="0.8"` keeps the text of a left-to-right flow readable on a phone.
- Phone: code scrolls sideways inside its card, prose and logs wrap, no title is cut.
- No "Presets", "Slots" or "Look" heading and no text before the first card.

Component defects found on the way, for the owner to decide (fixed with the pages: marks of the image annotator saved in another place, a crop a scrolling finger replaced, the highlight that went when "Ask AI" opened, lines a server-rendered diff lost; and, in the pull request after it: text that starts empty on a server-rendered page, the minimap and `controls` slot of pan zoom, the scrolling and the first view of the mind map, the suggestions, panels, font and spacing of the code editor, the code font under the theme, and the wrapped lines of the log viewer):

- High: Flow has no zoom buttons.
- Medium: code editor hides a slotted help text without `help` and keeps the name "Code editor" with a slotted label. Terminal: grey output below 4.5:1, no way to stop a command without a Ctrl key. Log viewer: `tabular="false"` lost in server rendering, dark in a light theme. JSON editor: errors on a new row before anyone types. Diff viewer: focus lost when a fold opens from the keyboard. Change review: prose never wraps, a white progress bar in dark, four blue buttons for three changes. Flow: a path not taken looks taken, a node stops a scrolling finger. Schema tree: lines cut on a phone, a search ignores the format. File preview: buttons over the picture on a phone, no zoom with `renderViewer`. Image annotator: pins of 10px on a phone, no zone for Copy and Save. Image cropper: no zoom, no rotation. Page editor: wide tables and long code cut on a phone without a sign.

## Layout: what the review found (31 December 2026)

Three designers looked at the twenty-nine pages of the Layout family. The components are calm and mostly sound; their pages show them empty: "Start / End", "Slide 1", "Card title", a pattern with nothing on it, a bar in a dashed box.

For every page:

- A frame is never empty. Each card holds a screen a team would copy: 5 to 8 rows, 4 to 6 navigation items, a form of three fields.
- Three invented stories: the shop "Acme" (orders `A-1042` to `A-1036`, Mira Olsen, Jonas Reyes, Amara Lind), "Quay House", a small house to rent by a harbour, and the cups (`public/images/cup-*.svg`). The euro, a 24-hour clock, sums that add up.
- The behaviour is seen at rest, at every width: an overflow list folds something, a scroll area cuts its last row, a carousel shows its next slide or its dots, a masonry fills its last row.
- The example keeps the application's part of the deal. Save saves, a list opens its record, a closed window has a button that opens it again. A gesture, a key or a scroll is named in the `<output>`, which then says what happened.
- `bare=true` for what fills a card. `tinted=true` for an object by itself (a card): the grey is the table it stands on, not a second frame.
- An effect stands behind, around or between something real, one moving thing per card, and the card makes sense when it stands still.
- The current page of a navigation is marked in quiet grey (`current`), blue stays for the one main action.
- One panel is on the details page, several on the accordion page. Reading tiles are on masonry, arranging them on editable masonry. The page header shows contents at rest, the condensing one what happens on scroll.
- A phone is drawn, not shrunk: a drawer with its button, one pane at a time, a dashboard of one column, a header with brand, menu and one action.

Component defects found on the way, for the owner to decide (fixed with the pages: the drawer of an app shell kept inside its frame, the extra room at the end of a header and its squeezed menu button, the reveal that flickered, the wrong actions behind a wide swipe, dragging and resizing in the editable masonry, and the mouse wheel that moved nothing over a list, a scroll area and eleven others with nothing to scroll):

- Medium: app shell, rail: the mark of the current page is cut at the edge. List item: `selected` in the markup is dropped inside a list without `value`. Split panel: a pane dragged to the edge is lost, its divider invisible at rest. Dashboard on a phone: a fixed track keeps its width unless `layouts` is written. Action bar and save bar, narrow: the round shape becomes an egg. Sticky and scroll area in dark: their shadows cannot be seen. Masonry: a tile cannot be as tall as its content, and nothing fills the last columns. Accordion: the frame and the lines between panels are one variable. Marquee: no visible way to stop it. Backdrop: the pattern is strongest behind the text; meteors are empty for the first seconds and under reduced motion; flicker ignores `light-dark()`. Video tile, small: the name covers the avatar. Device frame: a 16 / 10 picture loses an edge; the body disappears in dark. App shell: a list in the navigation draws its own white box on the grey. Page header: under 600px even one icon action takes a row of its own. Header: actions that are wider than a phone are cut. Details: a press on the description under the title does not open the panel.
- Low: save bar, narrow: unequal room beside the buttons. Dashboard: the hover line lies on the left card, not in the gutter. Editable masonry: blue edges on hover. Carousel: the arrow that is off stays as a smudge on a picture. Overflow list: an `hr` between groups takes the margin of the page. Video tile and video grid: corners. Border beam: 1px is hard to see in light. Marquee with a fade: the first item is half faded at rest. Button with only hidden text: the icon is off centre. Editable masonry: the held tile lets the text under it through, its outline has corners of its own, and in dark its shadow cannot be seen. Chip: the lower part of a g is cut. Skeleton: a height of 100% gives 0. Swipe action: `hidden` has no effect. Terminal: a height of 100% needs it on the element too. Dashboard: an edge beside a column of fixed width leaves an empty strip.

## Data display: what the review found (31 December 2026)

Four designers looked at the fifty pages of the Data display family. The components do their job; the pages showed one small thing in an empty card, often four or five times in another colour, and the same story on several pages. 408 cards became 245.

For every page:

- A page answers one question, and its first sentence says which. The page beside it answers another, and the two link to each other: a badge names a state, an indicator counts on an icon, a status light says whether something works; a meter has a limit, a bar list has a winner, a distribution bar has parts.
- A small component is shown where people meet it: a badge in the row of an order, a delta in a table, a key on its button, a time on a comment. Alone in a card it says nothing.
- The numbers of the measures come from one month at Acme: June, 186 orders, €6,118, 4 returns, 226 cups. Sums and shares add up.
- A list fills its card from edge to edge, five to seven rows, one line between them. Plain rows are `ul.rows`, printed things are `.paper` and stay white in the dark, in `MdxCodeBlock.astro`.
- Times count from now (`data-example-ago` and `data-example-in`, `TimeExamplesRuntime.astro`), so "4 minutes ago" is true whenever the page is read.
- A code can be scanned, in light and in dark, and stands on what it is printed on: a parcel, a price tag, a ticket.
- The film of the site is `public/media/quay-house.webm`, with captions in two languages, chapters and small pictures. The voice note is a hum and is called a sample recording.
- What moves plays once and has "Play again". Only work in progress repeats.

Component defects found on the way, for the owner to decide (fixed with the pages: QR codes that could not be scanned in the dark, formulas without their roots and brackets, the marker's open boxes, the find bar on two lines, the box of a tree row that its text did not tick, an avatar's lost photo, the camera of the editable avatar, an attachment's actions on touch, captions under the controls, diagrams too small to read, the order book on a phone, the number of a payment card, and the row in the hand of a reorder list):

- **High, fixed since:** Audio player: a photo or a transcript in its slots never appeared on a page rendered on the server. Find bar: opened with a word, it scrolled the page as it loaded. Virtual list: with several choices, a press replaced them all, so on a phone several rows could not be chosen.
- Medium, text and figures: indicator: a count of one digit is an oval, and it covers the icon. Badge, indicator and avatar: three ways to put a dot on something, in different greens. Countdown: the boxes cannot shrink. Relative time: late in the evening "tomorrow" can be the day after. Text effect: `rotate` never stops, and in light the shimmer rubs letters out. Marker: no room around a box. Find bar: in a narrow column the close button takes a second line.
- Medium, lists and trees: a chosen row is a strong navy in dark. Reorder list: the row moved with the keys is the palest one, and between two lists nothing shows where the row will land. Virtual list: two lines touch at the default height. Tree: an empty box over a full branch when a row is disabled, and actions that show on hover only. Sortable tree: a branch moved to another tree arrives closed. File browser: a box behind the folder rows (`file-browser.scss` sets `--c2-tree--background-color`, the tree reads `--c2-tree--background`), four rows of controls on a phone, a warning about a second update. Steps: small ticks and crosses, the line through the numbers when narrow, a finished step that keeps its number. Timeline: `split` never stacks. Org chart: wider than its box, it starts at the left edge. Description list: the browser's own select, and a chosen column made of pills. Chip group: "Show less" stays when nothing is folded.
- Medium, people and media: editable avatar: the × removes at once, with no way back. Audio player in dark: what was not played is brighter than what was; the transcript cannot start open. Video player: a beige volume bar, and a settings menu that is cut without a sign. Text annotator: a tag leaves its word, and the keys are shown nowhere. Image: the shimmer flashes in dark, `aspect-ratio` alone changes only the frame, and nothing says that a picture opens. Google map: a message for developers, in red. Mermaid: shadows and borders that are not ours, and the parser's own words on a mistake. Avatar group: two initials are cut. Attachment group: `mixed` fails when a framework wraps each file.
- Medium, measures and codes: distribution bar: the bubble covers the name, and the pressed part keeps no mark. Bar list: the pressed row neither. Trace waterfall: its first bar is broken by its own label, and on a phone every name is cut. Order book: a wrong spread when prices are grouped. Comparison bar: its sides have no name on the screen, and the second is red. Meter: a legend without its unit. Stat in dark: the icon on a pale square. Payment card: a full blue button. Range indicator: a long name is cut, and the numbers stand under the names.
- Low: truncate, a button of 19 to 22px. Kbd, a faint border. Math, left alignment ignored for aligned formulas. Delta and bar list, a hyphen for a minus. Trace waterfall, an axis cut in quarters and "842ms" without its space. QR code, two messages that cannot be translated. Order book, rows of 20px. Payment card, dates that move by 2px. Distribution bar, shares of 99.9%. Image compare, a slotted grip off its middle. Attachment, a failed file 3px higher. File browser, a bar over the last row. Reorder list, the round corners of the first and last row.

## Inputs: what the review found (1 January 2027)

Five designers looked at the 84 pages of the Inputs family. The fields are calm and even; the pages showed them empty, without a label, and the same field up to ten times in another colour. 721 cards became about 390.

For every page:

- A field is never alone. It has a label, a hint when it helps, and the card shows what happens with what is typed or chosen: a sum, a picture that changes, a list that gets shorter, a sentence.
- A card of fields is `fields=true` in `MdxCodeBlock.astro`: they start at the top, one under the other, up to 400px wide. A control without a box (a slider, a dial) stands in `div.setting`, its name at the left and its value at the right.
- A list, a calendar or a panel is seen without a press in one card of a page: `data-example-open` (`OpenExamplesRuntime.astro`) opens it while the card is on the screen, and never again once the reader has closed it.
- A mistake is shown with the sentence that says how to mend it, next to a field that is right, and it goes when the field is right.
- Dates to come stay to come (`data-example-ahead`) and a report is about what is over (`data-example-behind`).
- Every button answers. What is sent is said in the page, and nothing leaves it.
- Each page says which job is its own and links to its neighbours: a switch acts at once and a checkbox waits for the button; a slider is for a feeling and a number field for a number; three fields for a date of birth and a calendar for a day to come.
- On a touch screen a field writes at least 16px (`text-size.field` in `@c2n/sass`), so an iPhone does not zoom the page; the pencil of an inline edit is always there.
- A switch that is off has a track of 3 to 1. The owner chose it over the paler one.

Component defects found on the way, for the owner to decide (fixed with the pages: five full red stars for a missing rating, blank fields in the view options, errors in the console with `error-text`, a server error that was lost, the browser's bubble over the message of a field, limits in cents, the wrong month and lost prices in the calendar, a time list that opened at its start, a file counted before it arrived, unreadable buttons and hidden values in the filter builder, a merge nobody could read on a phone, sliders and dials that took a finger that scrolled, no keyboard mark on the colour slider, and the colour picker, which had no name, no value in a form and a wrong HSL):

- Medium, text fields: clear buttons of 16px. Input matrix: centred headers over numbers at the right, native selects and dates, and a last column outside a phone without a sign. Promo code: the button grows while it checks. Secret field: it grows when the key is shown. Password fields are 2px higher than the others. Two widths of focus line, and no mark of focus on a field in error. A textarea does not grow with its text. The password generator and the recent searches cannot be opened from outside.
- Medium, choices: `open` in the markup does nothing on select, tree select and cascader. Autocomplete says nothing when nothing matches, and is 4px higher than the fields beside it. Cascader: 220px wide everywhere, its third column cut on a phone, three blue rows for one choice. Select has no tick and no boxes for several. Chosen rows are a strong navy in dark. Tree select says "2 selected" and opens closed. Tag input: an empty second line, and "Gift" beside "gift". Scorecard: a verdict before the last answer. Scorecard and choice matrix scroll sideways on a phone without a sign. Facet list: two buttons in every row on touch. Theme select: a first press that can change nothing.
- Medium, numbers and colour: number input: + and − of 28 by 17px, the mouse wheel changes a number in focus, no thousands, a point where the page writes a comma. Range slider: one number covers the other when they are close. Slider: no fill from the middle. Unit input: "1 cases". Quantity picker: its button is called "2 adults" without "Guests". Keypad: its label is never shown. Colour select: the fields of the picker have no border, and nothing shows the picker in place. Angle slider: nothing names the ends of an arc. Currency converter: cut under 360px. Tier editor: no currency, and "16.5" for 16.50.
- Medium, dates and contact: date selector: no range under the pointer before the second press, no language from `lang`, and a month of six weeks moves the page. Three calendars that differ (date selector, date and time picker, time range picker). Native time fields follow the browser and the text beside them the page. A phone number that is too short says "Use the requested format.". Recurrence and cron: Sunday alone on a second line on a phone. Phone input: Norfolk Island before Norway. Address field: other corners on the line with suggestions. Time range picker: `now-1h` for everybody. Card input: an empty left half in a narrow column.
- Medium, forms and capture: form: a summary that does not name the field. Questionnaire: black buttons beside a blue theme, and no way back from the summary. Form builder: an empty column until a field is chosen. Query input: text cut without a sign, and Escape empties it. Document checklist: a blue button in each row. JSON form: frame around frame. Signature pad: a saved signature does not scale. Barcode scanner: the picture goes when the code is read. Camera: the hint lies on the picture. Import mapper: cut on a phone. Mention field: no way to show the list at rest.
- Low: crosses of 18px and a key hint on phones in the search field; underscores of a mask that run into one line; one recent search cannot be removed; a checkbox 7px to the right of its label above; rings that stay grey in a radio group with an error; matching letters not marked in autocomplete; figures in a code font in the tier editor; "Tomorrow" and "This weekend" twice on a Friday; arrows of the calendar heavier than other icons; "application/pdf" for PDF; B, I and U in a serif font; "Ctrl+K" in one key; the colour slider 160px wide in a wide column.
- Typed text under 16px on a touch screen remains in the code editors, the terminal, the spreadsheet, and the text of a notepad or a page: documents, not fields.

## Components

### Chart (26)

- [x] area-chart
- [x] bar-chart
- [x] boxplot-chart
- [x] bubble-chart
- [x] bullet-chart
- [x] butterfly-chart
- [x] candlestick-chart
- [x] chord-chart
- [x] depth-chart
- [x] gauge-chart
- [x] heatmap-chart
- [x] histogram-chart
- [x] line-chart
- [x] map-chart
- [x] overlap-chart
- [x] pie-chart
- [x] pyramid-chart
- [x] radar-chart
- [x] radial-bar-chart
- [x] sankey-chart
- [x] scatter-chart
- [x] sparkline
- [x] state-timeline
- [x] sunburst-chart
- [x] treemap-chart
- [x] waterfall-chart

### Table (8)

- [x] aging-table
- [x] allocation-grid
- [x] flowsheet
- [x] group-table
- [x] pivot-table
- [x] spreadsheet
- [x] table
- [x] tree-table

### Planning (8)

- [x] gantt
- [x] kanban
- [x] matrix-board
- [x] month-planner
- [x] notepad
- [x] scheduler
- [x] todo-list
- [x] week-planner

### Editors & viewers (18)

- [x] change-review
- [x] code-editor
- [x] code-viewer
- [x] diff-viewer
- [x] file-preview
- [x] flow-player
- [x] flow
- [x] image-annotator
- [x] image-cropper
- [x] json-editor
- [x] json-viewer
- [x] log-viewer
- [x] mind-map
- [x] page-editor
- [x] pan-zoom
- [x] schema-tree
- [x] selection-toolbar
- [x] terminal

### Layout (29)

- [x] accordion
- [x] action-bar
- [x] app-shell
- [x] backdrop
- [x] beam
- [x] border-beam
- [x] card
- [x] carousel
- [x] condensing-page-header
- [x] dashboard
- [x] details
- [x] device-frame
- [x] editable-masonry
- [x] floating-panel
- [x] header
- [x] in-view
- [x] marquee
- [x] masonry
- [x] master-detail
- [x] overflow-list
- [x] page-header
- [x] save-bar
- [x] scroll-area
- [x] separator
- [x] split-panel
- [x] sticky
- [x] swipe-action
- [x] video-grid
- [x] visually-hidden

### Data display (50)

- [x] attachment
- [x] audio-player
- [x] audio-visualizer
- [x] avatar
- [x] badge
- [x] bar-list
- [x] barcode
- [x] chip-group
- [x] comparison-bar
- [x] countdown
- [x] delta
- [x] description-list
- [x] distribution-bar
- [x] editable-avatar
- [x] file-browser
- [x] format-date
- [x] format-number
- [x] google-map
- [x] highlight
- [x] image
- [x] image-compare
- [x] indicator
- [x] kbd
- [x] list
- [x] list-item
- [x] marker
- [x] math
- [x] mermaid
- [x] meter
- [x] order-book
- [x] org-chart
- [x] payment-card
- [x] qr-code
- [x] range-indicator
- [x] relative-time
- [x] reorder-list
- [x] sortable-tree
- [x] stat
- [x] status-light
- [x] steps
- [x] text-annotator
- [x] text-effect
- [x] timeline
- [x] trace-waterfall
- [x] transcript
- [x] tree
- [x] truncate
- [x] video-player
- [x] video-tile
- [x] virtual-list

### Inputs (77)

- [ ] address-field
- [ ] angle-slider
- [ ] autocomplete
- [ ] barcode-scanner
- [ ] camera-capture
- [ ] card-input
- [ ] cascader
- [ ] checkbox-group
- [ ] checkbox
- [ ] chip
- [ ] choice-matrix
- [ ] color-area
- [ ] color-select
- [ ] color-slider
- [ ] date-fields
- [ ] date-input
- [ ] date-selector
- [ ] date-strip
- [ ] date-time-picker
- [ ] document-checklist
- [ ] duration-input
- [ ] emoji-picker
- [ ] facet-list
- [ ] fieldset
- [ ] filter-builder
- [ ] form-field
- [ ] form
- [ ] fx-converter
- [ ] image-uploader
- [ ] import-mapper
- [ ] inline-edit
- [ ] input-matrix
- [ ] json-form
- [ ] key-value-editor
- [ ] keypad
- [ ] label
- [ ] mask-input
- [ ] money-input
- [ ] month-picker
- [ ] native-select
- [ ] number-input
- [ ] otp-input
- [ ] password-field
- [ ] phone-input
- [ ] promo-code-field
- [ ] quantity-picker
- [ ] query-input
- [ ] questionnaire
- [ ] quick-time-menu
- [ ] radio
- [ ] rate
- [ ] record-merge
- [ ] recurrence-editor
- [ ] rich-text-editor
- [ ] scorecard
- [ ] search-field
- [ ] secret-field
- [ ] select
- [ ] shortcut-sheet
- [ ] shortcut
- [ ] signature-pad
- [ ] slider
- [ ] switch
- [ ] tag-input
- [ ] text-field
- [ ] textarea
- [ ] theme-select
- [ ] tier-editor
- [ ] time-input
- [ ] time-range-picker
- [ ] time-slot-picker
- [ ] totp-code
- [ ] tree-select
- [ ] unit-input
- [ ] upload
- [ ] view-options
- [ ] wheel-picker

### Buttons (6)

- [ ] button-group
- [ ] button
- [ ] copy-button
- [ ] float-button
- [ ] icon-button
- [ ] split-button

### Navigation (15)

- [ ] bottom-nav
- [ ] breadcrumb
- [ ] command
- [ ] context-menu
- [ ] index-bar
- [ ] link-button
- [ ] menu
- [ ] menubar
- [ ] navigation-menu
- [ ] pagination
- [ ] side-nav
- [ ] skip-link
- [ ] tab-nav
- [ ] table-of-contents
- [ ] tabs

### Feedback (23)

- [ ] banner
- [ ] beacon
- [ ] celebration
- [ ] confirm-dialog
- [ ] hover-card
- [ ] loading-overlay
- [ ] modal
- [ ] navigation-progress
- [ ] notification-center
- [ ] overlay
- [ ] popconfirm
- [ ] progress
- [ ] scroll-progress
- [ ] share-sheet
- [ ] sheet
- [ ] skeleton
- [ ] spinner
- [ ] status-panel
- [ ] toast
- [ ] toggletip
- [ ] tooltip
- [ ] tour
- [ ] working-indicator

### Chat (9)

- [ ] chat-input
- [ ] chat-message-list
- [ ] chat-message
- [ ] citation-list
- [ ] citation
- [ ] comment-thread
- [ ] markdown
- [ ] reaction-bar
- [ ] streaming-text
