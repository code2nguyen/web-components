# Changelog

All `@c2n/*` packages are versioned together. This file is generated from the commit history by
`pnpm run changelog` — do not edit it by hand.

## [1.0.45](https://github.com/code2nguyen/web-components/releases/tag/v1.0.45) — 2026-12-30

### Breaking changes

- **pivot-table:** The numbers on strong heatmap colours can be read, in the pivot and the aging table ([ab503fb](https://github.com/code2nguyen/web-components/commit/ab503fb))

  `--c2-pivot-table__heat--on-color` has no default any more (it was `#ffffff`): set it to keep one colour on every strong cell. On a heatmap, `--c2-aging-table__overdue--color` and `--c2-aging-table__oldest--color` colour the totals only: a tinted amount keeps the text colour of the table.

- **chart:** Write dark heatmap values in black, so every value reaches a contrast of 4.5:1 ([6b165a2](https://github.com/code2nguyen/web-components/commit/6b165a2))

  the default of `--c2-chart__cell-label--color` is now `#000000` instead of `#18181b`. Set the variable to `#18181b` to keep the softer text.

- **chart:** Put the controls of the actions slot beside the legend instead of over the data ([8b88827](https://github.com/code2nguyen/web-components/commit/8b88827))

  the actions of a chart take their room from its height, where they lay over the plot, and offsets set on ::part(actions) (top, right, bottom, left) no longer move them. Raise --c2-chart--height on a very low chart with actions. The zoom buttons of a map still follow those offsets. With actions, the legend is a part of their row: center it with justify-content on ::part(legend), where align-self worked before.

- **chart:** Require ECharts 6, and stop loading all of ECharts for a chord chart ([96dc0a3](https://github.com/code2nguyen/web-components/commit/96dc0a3))

  the optional peer `echarts` is now `^6.0.0`. Any application with ECharts 5 installed upgrades with `npm install echarts@6`, also when only its own code uses ECharts: npm refuses to install the two together, and where the package manager only warns, the build or the chord chart can fail. An application on ECharts 6, or without ECharts, has nothing to do.

- **chart:** Keep the value of a gauge readable, without a needle across it ([38c734a](https://github.com/code2nguyen/web-components/commit/38c734a))

  `c2-gauge-chart` draws no needle any more. With the progress arc (the default), `pointer="show"` draws nothing: the end of the arc is the mark. With `progress="none"`, it draws a mark on the ring at the value.

- **ui:** Save each switch at once in the Notification settings block, and show on its row what failed ([34d41ae](https://github.com/code2nguyen/web-components/commit/34d41ae))

  onSave of the Notification settings block now gets only the preferences that the person changed, such as { digest: true }, not all of them. An application that updates its copy of the block merges them into what it stores.

- **otp-input:** A code field counts as a text field when Enter submits a form ([ee6ab8b](https://github.com/code2nguyen/web-components/commit/ee6ab8b))

  A c2-otp-input now counts as a text field for implicit submission, as a native input does. In a form that has another text field and no submit button, Enter no longer submits from either field: add a submit button.

- **theme:** Give the success, warning and info badges dark colours in the dark theme ([3e44381](https://github.com/code2nguyen/web-components/commit/3e44381))

  in the dark theme, the success, warning and info tones of c2-badge have a dark background and a light text, as the other tones do. An application that sets only one of --c2-badge__\<tone\>--background and --c2-badge__\<tone\>--color sets both.

- **badge:** Draw a dot in the text colour of its tone, not in its pale background ([af1361b](https://github.com/code2nguyen/web-components/commit/af1361b))

  a c2-badge dot with a tone, and the dot of a c2-bottom-nav-item, is drawn in the tone's text colour, as documented, so it is darker in a light theme. --c2-badge__\<tone\>--background no longer colours a dot: set --c2-badge__\<tone\>--color. If your tones are solid with white text, or the dot sits on a dark bar in a light theme, it would hardly show: set --c2-badge--background on the badge or on the c2-bottom-nav-item. A transparent or pale --c2-badge--background, such as an outlined look, still empties a dot with a tone, and leaves a neutral dot as it was.

- **otp-input:** Submit the form on Enter, as the other text fields do ([439c03a](https://github.com/code2nguyen/web-components/commit/439c03a))

  Enter in a c2-otp-input now submits its form by the native rules. An application that does something else on Enter, such as checking the code with fetch, calls preventDefault() on the keydown. One that submits the form from a keydown listener on the field is not submitted twice, but one that submits from keyup, from a capture listener or after an await is: remove that handler. One that submits on complete ignores a second submit while the code is being checked, since the user may press Enter too.

- **notepad:** Add code blocks and lists nested with Tab, and paste HTML source, CSV and tables as lists ([51c25e2](https://github.com/code2nguyen/web-components/commit/51c25e2))

  a line of a saved value that starts with spaces and `- ` is now a nested bullet or checklist item; write `\- ` after the spaces to keep it as text. Lines between two ``` or ~~~ fences are now a code block, not written lines; write `\` before the first fence to keep it as text. Numbered lines in a list with nested items are written with the indentation of their level, not the one they had. In a list, Tab nests the item instead of moving focus: Escape, then Tab, leaves the notepad.

- **components:** Make heavy dependencies optional and expose installation contracts ([0b962fb](https://github.com/code2nguyen/web-components/commit/0b962fb))

  `@c2n/components` no longer installs the libraries only some components need. They are optional peer dependencies: install the ones for the entries you import, or the import fails.
  - `code-viewer`: `npm install shiki`
  - `markdown`: `npm install marked`, plus `shiki` for highlighted code, `temml` for math and `mermaid` for diagrams
  - `math`: `npm install temml`
  - `notepad`, `page-editor`, `rich-text-editor`: `npm install prosemirror-commands prosemirror-history prosemirror-inputrules prosemirror-keymap prosemirror-model prosemirror-state prosemirror-view`, plus `shiki` for highlighted code in `page-editor`
  - `chart/map-chart`: `npm install d3-geo topojson-client echarts`, and in TypeScript `npm install -D @types/geojson @types/topojson-specification`
  - `chart/overlap-chart`: `npm install @upsetjs/venn.js echarts`
  - The `chart` entry, which registers every chart: `npm install d3-geo topojson-client @upsetjs/venn.js`, plus the `uplot` or `echarts` engine of the charts you use
  - `google-map` in TypeScript: `npm install -D @types/google.maps`
  - The `installations` map in `custom-elements.json` lists the peers of every entry.

- **components:** Standardize form, overlay, selection and data APIs across c2n ([93e2dfa](https://github.com/code2nguyen/web-components/commit/93e2dfa))

  Use readOnly, maxLength, minLength and crossOrigin in JavaScript. Replace overlay hide() with close(), shortcut-sheet --hide with --close, tooltip.showing with open, treeSelect.clear() with clearSelection() and mapper.reload() with refresh(). Import preview pages now start at one. Include an AbortSignal when constructing data requests as documented in packages/umbrella/README.md.

### Features

- **chart:** Draw charts with a light engine of our own, `engine="native"` or `setChartEngine()` (experimental) ([ce93cd9](https://github.com/code2nguyen/web-components/commit/ce93cd9))
- **table:** Say beside the cell why a typed value is wrong, and keep the focus on it ([5511004](https://github.com/code2nguyen/web-components/commit/5511004))
- **skill:** Update a block already in the project, keeping local edits and showing the diff first ([477ec80](https://github.com/code2nguyen/web-components/commit/477ec80))
- **theme:** Add subtree.css, a dark or light theme on one part of a page ([c00c2a8](https://github.com/code2nguyen/web-components/commit/c00c2a8))
- **app-shell:** Add --c2-app-shell--min-height, so a short page fills the window with its navigation ([63f413c](https://github.com/code2nguyen/web-components/commit/63f413c))
- **notification-center:** Offer an action on an item with actionLabel and notification-action ([eb0993b](https://github.com/code2nguyen/web-components/commit/eb0993b))
- **flow:** Add commitEdit() to save the label being typed, with or without closing the field ([d6037b4](https://github.com/code2nguyen/web-components/commit/d6037b4))
- **code-viewer:** Add scrollToLine() and a raw attribute that keeps a typed \n as written ([b39eb32](https://github.com/code2nguyen/web-components/commit/b39eb32))
- **mcp:** Explain to coding agents how to connect an API or import a CSV or Excel file ([42fb4fa](https://github.com/code2nguyen/web-components/commit/42fb4fa))
- **data:** Read amounts with spaces between thousands, such as 1 234,50, as numbers ([e1c8843](https://github.com/code2nguyen/web-components/commit/e1c8843))
- **core:** Report component usage to your own analytics with trackComponents, without form values, rows or search text ([6d93c64](https://github.com/code2nguyen/web-components/commit/6d93c64))
- **data:** Connect a table or a virtual list to a REST API with restTableSource and restListSource ([6d98850](https://github.com/code2nguyen/web-components/commit/6d98850))
- **page-editor:** Paste HTML source, CSV, Markdown and lists from Word or Google Docs as blocks, and copy real lists ([7108190](https://github.com/code2nguyen/web-components/commit/7108190))
- **data:** Add @c2n/data, which reads CSV, TSV and Excel files into table columns and rows ([fe6926c](https://github.com/code2nguyen/web-components/commit/fe6926c))
- **core:** Read CSV and TSV text with parseCsv and readCsv from @c2n/core/csv.js ([597e368](https://github.com/code2nguyen/web-components/commit/597e368))
- **chart:** Select points by dragging a rectangle with area-select ([6d295f5](https://github.com/code2nguyen/web-components/commit/6d295f5))
- **flow:** Draw application architectures with nested groups, database, queue and cloud nodes, and dashed edges ([367977d](https://github.com/code2nguyen/web-components/commit/367977d))
- **flow:** Replay a recorded run step by step, with the new flow player ([6a5a8f2](https://github.com/code2nguyen/web-components/commit/6a5a8f2))
- **components:** Type every c2-* tag in Svelte templates with @c2n/components/svelte ([769ffc8](https://github.com/code2nguyen/web-components/commit/769ffc8))
- **theme:** Use the theme tokens as Tailwind v4 utilities with the optional tailwind.css ([af56b3f](https://github.com/code2nguyen/web-components/commit/af56b3f))
- **flow:** Show messages and traffic moving along the edges as beams of light ([e71ff8a](https://github.com/code2nguyen/web-components/commit/e71ff8a))
- **table:** Add printable grouped reports with subtotals and exports ([208a90a](https://github.com/code2nguyen/web-components/commit/208a90a))
- **mcp:** Add block discovery, composition guidance, API contracts, framework bindings and agent evaluations ([821367c](https://github.com/code2nguyen/web-components/commit/821367c))
- **json-editor:** Add Form and Code modes with editable tables in Broker Chatroom ([12c7e68](https://github.com/code2nguyen/web-components/commit/12c7e68))

### Fixes

- **kanban:** A board wider than its place no longer makes the page around it scroll sideways ([3115744](https://github.com/code2nguyen/web-components/commit/3115744))
- **table:** Keep the loading, empty and error messages in view when the columns are wider than the table ([73efe12](https://github.com/code2nguyen/web-components/commit/73efe12))
- **quick-time-menu, overlay:** A menu opened by your own button stands under it on a server-rendered page ([1880861](https://github.com/code2nguyen/web-components/commit/1880861))
- **chart:** Bars of rows that share a date are drawn at full width, and stack ([c74edf7](https://github.com/code2nguyen/web-components/commit/c74edf7))
- **chart:** Bars on a date axis are drawn whole at both ends, each date under its own bar ([fd94e85](https://github.com/code2nguyen/web-components/commit/fd94e85))
- **chart:** A bar chart with a single category centres its bar, under its value label ([e509556](https://github.com/code2nguyen/web-components/commit/e509556))
- **filter-builder:** Opening a filter far down a page no longer scrolls the page to the top ([120fbdf](https://github.com/code2nguyen/web-components/commit/120fbdf))
- **chart:** Draw data that starts with an empty value, and redraw the series when new rows hold other fields ([8fd121d](https://github.com/code2nguyen/web-components/commit/8fd121d))
- **chart:** Place the labels of the native engine again in Safari once a web font has loaded ([099d745](https://github.com/code2nguyen/web-components/commit/099d745))
- **chart:** Write heatmap values in the colour that reads best, and turn a live sparkline when it falls ([97e679d](https://github.com/code2nguyen/web-components/commit/97e679d))
- **chart:** End a page at its content under a heatmap with many cells ([c844845](https://github.com/code2nguyen/web-components/commit/c844845))
- **chart:** Hide the labels that overlap in sankey, chord and pie charts in a production build ([ec502d4](https://github.com/code2nguyen/web-components/commit/ec502d4))
- **chart:** Remove the dots that floated between the bars under the pointer ([61d4091](https://github.com/code2nguyen/web-components/commit/61d4091))
- **chart:** Close the gap between the x axis and the legend of a line, area, bar or histogram chart ([c3b6983](https://github.com/code2nguyen/web-components/commit/c3b6983))
- **chart:** Draw a chart at its new size at once when it is resized ([4f3693b](https://github.com/code2nguyen/web-components/commit/4f3693b))
- **chart:** Keep the labels of a small gauge apart from its value ([d864bde](https://github.com/code2nguyen/web-components/commit/d864bde))
- **chart:** Start bars at zero with only y-max set, and on a right axis ([34be9d0](https://github.com/code2nguyen/web-components/commit/34be9d0))
- **chart:** Keep the proportions of a map in any box, with ECharts 6 ([f2397ec](https://github.com/code2nguyen/web-components/commit/f2397ec))
- **chart:** Give the colour key of a heatmap the colours of its cells in a dark theme ([35f4762](https://github.com/code2nguyen/web-components/commit/35f4762))
- **chart:** Follow new data with the names and the scale of a butterfly, radar, candlestick and scatter chart ([19af3fa](https://github.com/code2nguyen/web-components/commit/19af3fa))
- **chart:** End the zoom with a double click in Firefox ([a0ea92e](https://github.com/code2nguyen/web-components/commit/a0ea92e))
- **chart:** Draw a chart again, with its zoom, after it moves in the page ([d0a7438](https://github.com/code2nguyen/web-components/commit/d0a7438))
- **chart:** Take a click that moves by a few pixels for a click ([6affb9d](https://github.com/code2nguyen/web-components/commit/6affb9d))
- **chart:** Take the colours of the dark theme inside tabs that render later ([b1b1914](https://github.com/code2nguyen/web-components/commit/b1b1914))
- **chart:** Keep the zoom when the look of a chart changes, and fire range-change only for a zoom ([b6a0f3b](https://github.com/code2nguyen/web-components/commit/b6a0f3b))
- **chart:** Show the names of the new rows on the axis after an update ([c5c320c](https://github.com/code2nguyen/web-components/commit/c5c320c))
- **framework-types:** Accept a static attribute the element parses in a strict Vue template ([bde151e](https://github.com/code2nguyen/web-components/commit/bde151e))
- **framework-types:** Accept data-* attributes in a Vue template checked with tsconfig.vue.json ([65721a2](https://github.com/code2nguyen/web-components/commit/65721a2))
- **code-viewer:** Let the keyboard reach code that scrolls, named by its title ([b243d8f](https://github.com/code2nguyen/web-components/commit/b243d8f))
- **save-bar:** Announce a slotted message each time its text changes ([6bb284a](https://github.com/code2nguyen/web-components/commit/6bb284a))
- **button:** Keep the keyboard focus on a button while it is running ([b1c07b6](https://github.com/code2nguyen/web-components/commit/b1c07b6))
- **chart:** Follow a theme set inside the wrapper the chart is slotted into ([ca3c78c](https://github.com/code2nguyen/web-components/commit/ca3c78c))
- **chart:** Follow a theme set on the part of the page the chart is in ([20fe208](https://github.com/code2nguyen/web-components/commit/20fe208))
- **form:** Show the form's own errors on Enter in a form without a submit button ([e173051](https://github.com/code2nguyen/web-components/commit/e173051))
- **app-shell:** Show the navigation header and footer of a server-rendered shell ([8096e9b](https://github.com/code2nguyen/web-components/commit/8096e9b))
- **flow:** Save the label typed over a node drawn in a slot ([aad49a7](https://github.com/code2nguyen/web-components/commit/aad49a7))
- **page-header:** Click a link or submit button folded into More actions itself ([8b19c6f](https://github.com/code2nguyen/web-components/commit/8b19c6f))
- **code-editor:** Fire input once per key in the plain text fallback ([4186d27](https://github.com/code2nguyen/web-components/commit/4186d27))
- **page-editor:** Keep typing a link address from firing input ([36d495d](https://github.com/code2nguyen/web-components/commit/36d495d))
- **tree-select:** Keep typing in the search box from firing input ([ec3ca43](https://github.com/code2nguyen/web-components/commit/ec3ca43))
- **shortcut:** Fire open and close from the shortcut sheet itself ([36566a0](https://github.com/code2nguyen/web-components/commit/36566a0))
- **time-slot-picker:** Fire range-change from the picker itself ([d6ac2b7](https://github.com/code2nguyen/web-components/commit/d6ac2b7))
- **form-field:** Keep a stacked field inside a narrow column ([79b0d9a](https://github.com/code2nguyen/web-components/commit/79b0d9a))
- **theme:** Give the status circles of status-panel dark colours in the dark theme ([e932021](https://github.com/code2nguyen/web-components/commit/e932021))
- **form:** Show a message set with setErrors() or errors that matches no field at once, and let the form be sent again ([bf5f117](https://github.com/code2nguyen/web-components/commit/bf5f117))
- **form:** Show a server or validator message that matches no field in the error summary, and do not submit past it ([8b63aa4](https://github.com/code2nguyen/web-components/commit/8b63aa4))
- **tag-input:** Show the message for an invalid tag in the page's language, from translations the app adds ([06f7140](https://github.com/code2nguyen/web-components/commit/06f7140))
- **table:** Fire row-activate for a click on a DOM node that renderCell made ([06633ec](https://github.com/code2nguyen/web-components/commit/06633ec))
- **app-shell:** Keep the navigation and the aside under the header and in view while the page scrolls ([c1a0b77](https://github.com/code2nguyen/web-components/commit/c1a0b77))
- **rate:** Say the value to screen readers in the page's language, from translations the app adds ([bda8ca3](https://github.com/code2nguyen/web-components/commit/bda8ca3))
- **inputs:** Keep a required or invalid control blocking its form when the translation of its message is empty ([53b2c8a](https://github.com/code2nguyen/web-components/commit/53b2c8a))
- **rate:** Show the required message in the page's language, from translations the app adds ([82db230](https://github.com/code2nguyen/web-components/commit/82db230))
- **components:** Read a JSON string in the remaining list and sort properties ([3c07cb1](https://github.com/code2nguyen/web-components/commit/3c07cb1))
- **flow:** Lead an edge that skips a step round the nodes in between instead of behind them ([c86f47d](https://github.com/code2nguyen/web-components/commit/c86f47d))
- **flow:** Keep the light of a played message in time with the clock on a busy page ([3149568](https://github.com/code2nguyen/web-components/commit/3149568))
- **chart:** Show data set by the application after a window failed to load ([faaca46](https://github.com/code2nguyen/web-components/commit/faaca46))
- **table:** Report a remote page as loading until its rows arrive, and keep the loaded rows on retry ([6cac8c7](https://github.com/code2nguyen/web-components/commit/6cac8c7))
- **virtual-list:** Keep the loaded rows and the position on retry, and report a data source that answers with nothing ([b06d97e](https://github.com/code2nguyen/web-components/commit/b06d97e))
- **inputs:** Keep setCustomValidity working on disabled, just enabled and partly filled controls, and apply it at once ([245acbd](https://github.com/code2nguyen/web-components/commit/245acbd))
- **tree-select:** Let a click take out the only selected row again ([c5ddd70](https://github.com/code2nguyen/web-components/commit/c5ddd70))
- **components:** Read a JSON string assigned to questionnaire questions, reaction-bar quick, theme-select modes and google-map-route waypoints ([c4fd9b3](https://github.com/code2nguyen/web-components/commit/c4fd9b3))
- **flow:** Type the message-arrive and message-click events in Svelte templates ([3b99118](https://github.com/code2nguyen/web-components/commit/3b99118))
- **flow:** Draw the edges of a server-rendered flow with the gaps its style sets ([eec9949](https://github.com/code2nguyen/web-components/commit/eec9949))
- **components:** Type the message events of c2-flow in Svelte templates ([a4aaa8d](https://github.com/code2nguyen/web-components/commit/a4aaa8d))
- **table-of-contents:** Leave the scroll position of a container alone when the list and its content share a shadow root inside it ([b573789](https://github.com/code2nguyen/web-components/commit/b573789))
- **table:** Keep every figure and label right in grouped report exports and prints ([1a5bf53](https://github.com/code2nguyen/web-components/commit/1a5bf53))
- **json-editor:** Preserve integer IDs on submission and accept null after numeric overflow ([f4c4c0d](https://github.com/code2nguyen/web-components/commit/f4c4c0d))
- **form:** Cancel pending validation immediately on reset ([2bdaee4](https://github.com/code2nguyen/web-components/commit/2bdaee4))
- **flow:** Keep short messages visible and show the latest group's label ([757a299](https://github.com/code2nguyen/web-components/commit/757a299))
- **overlay:** Follow a new anchor while open ([1ff927f](https://github.com/code2nguyen/web-components/commit/1ff927f))
- **inputs:** Accept setCustomValidity on a read-only textarea, number, date, time, date-time or mask input ([491b9bd](https://github.com/code2nguyen/web-components/commit/491b9bd))
- **form:** Ignore a second submit while an async validator is deciding ([4ad1e14](https://github.com/code2nguyen/web-components/commit/4ad1e14))
- **tooltip:** Show the hint again on hover after its button was pressed ([6699b5b](https://github.com/code2nguyen/web-components/commit/6699b5b))
- **chat-message-list:** Keep row heights and the reading position when messages are deleted, inserted or replaced ([4c4db10](https://github.com/code2nguyen/web-components/commit/4c4db10))
- **mcp:** Bind boolean attributes in get_api_contract so that false removes the attribute ([6b054f4](https://github.com/code2nguyen/web-components/commit/6b054f4))
- **angular:** Clear c2-json-editor and c2-json-form to an empty document instead of an empty string ([c303d02](https://github.com/code2nguyen/web-components/commit/c303d02))
- **json-editor:** Keep the draft when value is assigned back, submit large numbers as written, and ignore required fields a rule hides ([01b895a](https://github.com/code2nguyen/web-components/commit/01b895a))
- **table:** Keep column order, open filters, unsaved edits and restored pages when columns or rows change, and accept decimals in number filters ([07e6ab5](https://github.com/code2nguyen/web-components/commit/07e6ab5))

### Performance

- **components:** Leave a source comment out of the styles of every component ([1f1603f](https://github.com/code2nguyen/web-components/commit/1f1603f))
- **chart:** Leave the comments of the stylesheet out of the package, about 1.5 kB less for each chart ([c9f83c8](https://github.com/code2nguyen/web-components/commit/c9f83c8))
- **chart:** Download only the parts of ECharts a chart uses ([ca0cda0](https://github.com/code2nguyen/web-components/commit/ca0cda0))
- **chart:** Draw scatter and bubble charts with thousands of points several times faster ([f951d46](https://github.com/code2nguyen/web-components/commit/f951d46))
- **chart:** Redraw faster on new data, highlights, legend toggles and hover ([e908aa8](https://github.com/code2nguyen/web-components/commit/e908aa8))

### Docs site & examples

- **ui:** Clear the broker chat room's message field when Enter comes right after the text ([a7a24c1](https://github.com/code2nguyen/web-components/commit/a7a24c1))
- **ui:** Give Charts a page of its own, with every chart by what it shows and a page per topic ([d3693c1](https://github.com/code2nguyen/web-components/commit/d3693c1))
- **ui:** Give Table a page of its own, with a live grid to configure and a page per topic ([fa9dc06](https://github.com/code2nguyen/web-components/commit/fa9dc06))
- **ui:** Give the component pages of the docs site to the live examples ([023d0b1](https://github.com/code2nguyen/web-components/commit/023d0b1))
- **ui:** Load the histogram and record merge examples without an error on a slow connection ([e10e5c2](https://github.com/code2nguyen/web-components/commit/e10e5c2))
- **ui:** Keep the fields of the Log in block readable while it logs in, in a dark app without the c2n theme ([ac4e0f4](https://github.com/code2nguyen/web-components/commit/ac4e0f4))
- **ui:** Show progress on the button alone in the Validated signup block, and offer to log in when the email has an account ([dd1746a](https://github.com/code2nguyen/web-components/commit/dd1746a))
- **ui:** Show each element of the docs site once on a slow connection ([f8aee31](https://github.com/code2nguyen/web-components/commit/f8aee31))
- **ui:** Give each step of the Log in block one clear screen, and answer on the button that was pressed ([4a1a20d](https://github.com/code2nguyen/web-components/commit/4a1a20d))
- **ui:** Save each email notification at once in the Support Inbox example ([be0fb31](https://github.com/code2nguyen/web-components/commit/be0fb31))
- **ui:** Let Log in and Broker Chatroom compile in a new Angular project ([5b566f8](https://github.com/code2nguyen/web-components/commit/5b566f8))
- **ui:** Show in the Account security block what happens on the row it is about ([70fd7a6](https://github.com/code2nguyen/web-components/commit/70fd7a6))
- **ui:** Say in the Angular instructions of a large block which style budget to raise ([5a7470b](https://github.com/code2nguyen/web-components/commit/5a7470b))
- **ui:** Redesign the Agent workspace block around the conversation ([ca1a585](https://github.com/code2nguyen/web-components/commit/ca1a585))
- **ui:** Give messages of the Chat block standard UUIDs, and let it compile with an older TypeScript library ([049c048](https://github.com/code2nguyen/web-components/commit/049c048))
- **ui:** Give the Broker Chatroom block the clean look of the Chat block, with Discard ([ef0f3b5](https://github.com/code2nguyen/web-components/commit/ef0f3b5))
- **ui:** Show each message at once in the Chat block, with its delivery under it ([cf4f155](https://github.com/code2nguyen/web-components/commit/cf4f155))
- **ui:** Make the Broker Chatroom block compile with a library older than ES2022 ([c61c2bd](https://github.com/code2nguyen/web-components/commit/c61c2bd))
- **ui:** Show the Notification settings block at work in the Support Inbox example ([a9ae20f](https://github.com/code2nguyen/web-components/commit/a9ae20f))
- **ui:** List the entries that hold the searched words side by side first in the docs search ([4d5f5f3](https://github.com/code2nguyen/web-components/commit/4d5f5f3))
- **ui:** Fix the heading order, code contrast and text links of the block pages ([f43ef1d](https://github.com/code2nguyen/web-components/commit/f43ef1d))
- **ui:** Show a typed \n in a code example as written, without a stray backslash ([55ebdfa](https://github.com/code2nguyen/web-components/commit/55ebdfa))
- **ui:** Add log in and account security blocks, and a guide that connects them to Better Auth or Supabase ([7af9da5](https://github.com/code2nguyen/web-components/commit/7af9da5))
- **examples:** Add a reference order application on Next.js, Postgres, Drizzle and Better Auth ([52def3d](https://github.com/code2nguyen/web-components/commit/52def3d))
- **ui:** Add a code walkthrough block that highlights each step's lines as you scroll ([d7744f5](https://github.com/code2nguyen/web-components/commit/d7744f5))
- **examples:** Correct an invalid points value and untyped columns in the SvelteKit workbench ([ca3457d](https://github.com/code2nguyen/web-components/commit/ca3457d))
- **ui:** Reduce homepage requests by merging small preview registration chunks ([2c673aa](https://github.com/code2nguyen/web-components/commit/2c673aa))
- **ui:** Isolate homepage preview dependencies and account for WebKit grid rounding ([4f36973](https://github.com/code2nguyen/web-components/commit/4f36973))
- **ui:** Remove Markdown actions from component and icon pages ([a60035a](https://github.com/code2nguyen/web-components/commit/a60035a))

## [1.0.44](https://github.com/code2nguyen/web-components/releases/tag/v1.0.44) — 2026-12-21

### Breaking changes

- **page-editor:** Distinguish document tables from sheets ([8b42c53](https://github.com/code2nguyen/web-components/commit/8b42c53))

  setBlock('table') now inserts a literal text table. Use setBlock('sheet') for formula-capable blocks and add sheet to restricted blocks lists.

### Features

- **notepad:** Show editable memo titles and restore pad ruling ([b3d5e87](https://github.com/code2nguyen/web-components/commit/b3d5e87))

### Fixes

- **rich-text-editor:** Resolve DOM selection endpoints safely ([795d22d](https://github.com/code2nguyen/web-components/commit/795d22d))

## [1.0.43](https://github.com/code2nguyen/web-components/releases/tag/v1.0.43) — 2026-12-21

### Features

- **table:** Add advanced data grid capabilities and variable-height virtualization ([033a0c6](https://github.com/code2nguyen/web-components/commit/033a0c6))
- **components:** Support AI-native application composition ([ff9ff24](https://github.com/code2nguyen/web-components/commit/ff9ff24))
- **chat-message-list:** Virtualize variable-height histories with per-message estimates ([2c9c778](https://github.com/code2nguyen/web-components/commit/2c9c778))

### Fixes

- **form-field:** Defer inherited markers until hydration completes ([42a8dec](https://github.com/code2nguyen/web-components/commit/42a8dec))
- **form:** Restore hydrated submit handling and guard in-flight requests ([71b586e](https://github.com/code2nguyen/web-components/commit/71b586e))

### Performance

- **table:** Optimize virtualization and column interactions ([c4b740c](https://github.com/code2nguyen/web-components/commit/c4b740c))

### Docs site & examples

- **ui:** Optimize docs shell, themes and showcase previews ([87031e0](https://github.com/code2nguyen/web-components/commit/87031e0))
- **ui:** Defer docs features and consolidate client bundles ([04b7ab7](https://github.com/code2nguyen/web-components/commit/04b7ab7))
- **ui:** Add a validated work signup block with a status panel and login link ([f7de7bc](https://github.com/code2nguyen/web-components/commit/f7de7bc))
- **ui:** Mirror Broker Chatroom JSON message corners by alignment ([7b798d2](https://github.com/code2nguyen/web-components/commit/7b798d2))
- **ui:** Keep Broker Chatroom message colors consistent by sender ([5356d17](https://github.com/code2nguyen/web-components/commit/5356d17))

## [1.0.42](https://github.com/code2nguyen/web-components/releases/tag/v1.0.42) — 2026-12-17

### Fixes

- **table:** Resizing the only flexible column no longer shrinks the table ([1cd7b8c](https://github.com/code2nguyen/web-components/commit/1cd7b8c))
- **mcp:** Distinguish row actions from text selection and show target comparisons ([79190ea](https://github.com/code2nguyen/web-components/commit/79190ea))
- **components:** Activate directly focused rows and align picker, scheduler and editor labels ([58c5132](https://github.com/code2nguyen/web-components/commit/58c5132))

### Docs site & examples

- **ui:** Label the block integration action AI Prompt ([2b3b098](https://github.com/code2nguyen/web-components/commit/2b3b098))
- **ui:** Add copyable Notification Settings, Chat and Broker Chatroom blocks ([499f1dc](https://github.com/code2nguyen/web-components/commit/499f1dc))

## [1.0.41](https://github.com/code2nguyen/web-components/releases/tag/v1.0.41) — 2026-12-17

### Features

- **upload:** Let reviewers inspect document checklists in narrow layouts without upload controls ([ad43939](https://github.com/code2nguyen/web-components/commit/ad43939))

### Fixes

- **tour:** A c2-tour-step whose module loads before its tour's no longer throws ([01fc6af](https://github.com/code2nguyen/web-components/commit/01fc6af))
- **sheet:** Lock page scrolling before the dialog takes focus ([cad6b60](https://github.com/code2nguyen/web-components/commit/cad6b60))

### Performance

- **tree-select:** Defer data rows until opening and retain labels across searches ([de7b805](https://github.com/code2nguyen/web-components/commit/de7b805))

### Docs site & examples

- **ui:** Load the component directory's previews module by module so one failed chunk no longer blanks every card ([b9c826c](https://github.com/code2nguyen/web-components/commit/b9c826c))

## [1.0.40](https://github.com/code2nguyen/web-components/releases/tag/v1.0.40) — 2026-12-17

### Features

- **button:** Click() activates c2-button as a native button's click() does ([59e7ca7](https://github.com/code2nguyen/web-components/commit/59e7ca7))
- **week-planner:** Draw an event block's content with renderEvent ([2fc45c5](https://github.com/code2nguyen/web-components/commit/2fc45c5))
- **notification-center:** Show more of a long body with --c2-notification-center__body--line-clamp ([ab0fb69](https://github.com/code2nguyen/web-components/commit/ab0fb69))
- **autocomplete:** Show the picked label in the input with selection-behavior="label" ([2814379](https://github.com/code2nguyen/web-components/commit/2814379))
- **pivot-table:** Set the row order with sort, and age from 0–30 with merge-current ([a2e46e4](https://github.com/code2nguyen/web-components/commit/a2e46e4))

### Fixes

- **mcp:** Find dispatch checklists and resolve split entries for installed companions ([aa55202](https://github.com/code2nguyen/web-components/commit/aa55202))
- **components:** Expose the registering import for every manifest tag ([2fa5afe](https://github.com/code2nguyen/web-components/commit/2fa5afe))
- **components:** Include visible control text in names and improve contrast on pale surfaces ([d004fde](https://github.com/code2nguyen/web-components/commit/d004fde))
- **truncate:** Clamp with an ellipsis inside a cell that does not wrap ([448b32d](https://github.com/code2nguyen/web-components/commit/448b32d))
- **app-shell:** Keep a c2-bottom-nav in the footer at the bottom of the viewport ([e95fd9e](https://github.com/code2nguyen/web-components/commit/e95fd9e))
- **week-planner:** Start a block's accessible name with the title and time it shows ([e041324](https://github.com/code2nguyen/web-components/commit/e041324))
- **date-strip:** Start each day's accessible name with the text it shows ([24e9975](https://github.com/code2nguyen/web-components/commit/24e9975))
- **select:** Name the trigger with its label and the text it shows ([2a35b50](https://github.com/code2nguyen/web-components/commit/2a35b50))
- **table:** Leave a footer c2-pagination with its own total-items to the app ([2ca2c92](https://github.com/code2nguyen/web-components/commit/2ca2c92))
- **text-field:** Submit the owning form on Enter, as a native input does ([dc407da](https://github.com/code2nguyen/web-components/commit/dc407da))
- **theme:** Keep a selected list item's supporting text readable on hover ([9574d6a](https://github.com/code2nguyen/web-components/commit/9574d6a))

### Performance

- **progress:** Grow c2-navigation-progress with transform instead of width ([0cda5d6](https://github.com/code2nguyen/web-components/commit/0cda5d6))

## [1.0.39](https://github.com/code2nguyen/web-components/releases/tag/v1.0.39) — 2026-12-16

### Features

- **mcp:** Check composition and design in validate_markup, and add a design guide ([0f56ad3](https://github.com/code2nguyen/web-components/commit/0f56ad3))
- **components:** Declare what each container accepts and where each child belongs ([63710e4](https://github.com/code2nguyen/web-components/commit/63710e4))

### Fixes

- **mcp:** Find searchable selects and undo notifications and return full Svelte guidance ([adac8e9](https://github.com/code2nguyen/web-components/commit/adac8e9))
- **side-nav:** Document the drawer, panel, content and backdrop parts ([f0c8891](https://github.com/code2nguyen/web-components/commit/f0c8891))
- **security:** Remove embedded key and sensitive examples ([d02775e](https://github.com/code2nguyen/web-components/commit/d02775e))
- **skill:** Honor disabled=false in Svelte guidance ([b92465b](https://github.com/code2nguyen/web-components/commit/b92465b))

### Docs site & examples

- **docs:** Follow the theme in examples that hard-coded a token's value ([9305490](https://github.com/code2nguyen/web-components/commit/9305490))

## [1.0.38](https://github.com/code2nguyen/web-components/releases/tag/v1.0.38) — 2026-12-14

### Features

- **notepad:** Add memo pad and expanded paper styling ([568ad5a](https://github.com/code2nguyen/web-components/commit/568ad5a))

### Fixes

- **notepad:** Address PR review feedback ([bb0909a](https://github.com/code2nguyen/web-components/commit/bb0909a))
- **swipe-action:** Close the row when focus goes back from its actions to its content ([6681fcf](https://github.com/code2nguyen/web-components/commit/6681fcf))

## [1.0.37](https://github.com/code2nguyen/web-components/releases/tag/v1.0.37) — 2026-12-12

### Fixes

- **autocomplete:** Keep a scrolling status out of the tab order and scroll to the active option once open ([d153154](https://github.com/code2nguyen/web-components/commit/d153154))
- **mcp:** Keep the matched line on a search hit missing from the installed version ([6485f4c](https://github.com/code2nguyen/web-components/commit/6485f4c))
- **mcp:** Say when a search hit's package is not installed ([74042b3](https://github.com/code2nguyen/web-components/commit/74042b3))
- **list:** Drop the rows' tab stop when a combobox takes over focus ([2885536](https://github.com/code2nguyen/web-components/commit/2885536))
- **autocomplete:** Scroll a long status message and the active option into view ([9ba678e](https://github.com/code2nguyen/web-components/commit/9ba678e))
- **select:** Move an early arrow key without a synthetic keydown ([879d6f7](https://github.com/code2nguyen/web-components/commit/879d6f7))
- **list:** Make a row focused by script the current row ([00cdcc7](https://github.com/code2nguyen/web-components/commit/00cdcc7))
- **select:** Reopen on the option reached with an early arrow key ([3db12fc](https://github.com/code2nguyen/web-components/commit/3db12fc))
- **mcp:** Surface specialized fields and their installed APIs in search ([fe70d1d](https://github.com/code2nguyen/web-components/commit/fe70d1d))
- **autocomplete:** Expose suggestion roles and keep focus on the combobox ([530a2fc](https://github.com/code2nguyen/web-components/commit/530a2fc))
- **select:** Keep the first arrow key pressed immediately after opening ([7a4cfb6](https://github.com/code2nguyen/web-components/commit/7a4cfb6))

### Docs site & examples

- **examples:** Delegate Svelte button activation without suppressing warnings ([bde9b5d](https://github.com/code2nguyen/web-components/commit/bde9b5d))

## [1.0.36](https://github.com/code2nguyen/web-components/releases/tag/v1.0.36) — 2026-12-12

### Features

- **mcp:** Serve the dashboard, forms, data-tables and admin-panel recipes through get_workflow_guide ([ee11d01](https://github.com/code2nguyen/web-components/commit/ee11d01))
- **skill:** Add dashboard, forms, data-table and admin-panel recipes to the c2n-components skill ([29eb136](https://github.com/code2nguyen/web-components/commit/29eb136))
- **mcp:** Serve the reporting guide through get_workflow_guide ([1d40a3b](https://github.com/code2nguyen/web-components/commit/1d40a3b))
- **skill:** Shorten the c2n rules block, fit it to each agent, and write it once when CLAUDE.md imports AGENTS.md ([f78cefb](https://github.com/code2nguyen/web-components/commit/f78cefb))
- **components:** Every built-in icon and button can be hidden through a documented part ([748ce2a](https://github.com/code2nguyen/web-components/commit/748ce2a))
- **mcp:** Report_issue asks how a bug's reproduction was run, and marks a bug or gap report without that as unconfirmed ([e435225](https://github.com/code2nguyen/web-components/commit/e435225))
- **skill:** Export the installer as @c2n/skill/install, for a postinstall that skips when the package is absent, and name the scoped package in every install command ([56c837d](https://github.com/code2nguyen/web-components/commit/56c837d))

### Fixes

- **skill:** Use the project's package manager and support Yarn Plug'n'Play in the c2n skills ([955f69d](https://github.com/code2nguyen/web-components/commit/955f69d))
- **skill:** Name the project's package manager when --mcp local finds no @c2n/mcp ([cb0cde0](https://github.com/code2nguyen/web-components/commit/cb0cde0))
- **core:** Declare the MIT license in @c2n/core and @c2n/sass ([2404d5a](https://github.com/code2nguyen/web-components/commit/2404d5a))
- **skill:** Leave a file the app's formatter restyled alone when an install changes nothing in it, and write what Prettier keeps ([36de18e](https://github.com/code2nguyen/web-components/commit/36de18e))
- **time-slot-picker:** Offer a next available day no earlier than min, and say what min and max bound ([13a2c03](https://github.com/code2nguyen/web-components/commit/13a2c03))
- **changelog:** Keep a Replaced-by: line inside a breaking change's migration note ([64adceb](https://github.com/code2nguyen/web-components/commit/64adceb))
- **mcp:** Get_changes for named components leaves out changes that name none, and keeps <name> in a migration note visible ([0e8b1cf](https://github.com/code2nguyen/web-components/commit/0e8b1cf))
- **mcp:** Read a docs page's surrogate pair escape as one character, keep a lone one as written, and read YAML's other escapes ([dcbc7da](https://github.com/code2nguyen/web-components/commit/dcbc7da))

### Docs site & examples

- **ui:** Keep the docs sidebar on the components directory and show cards by title ([3395a2f](https://github.com/code2nguyen/web-components/commit/3395a2f))
- **ui:** Make the copy buttons on the icon pages copy the icon's markup ([0f1a503](https://github.com/code2nguyen/web-components/commit/0f1a503))
- **ui:** Make every component in the home showcase interactive ([0b592ba](https://github.com/code2nguyen/web-components/commit/0b592ba))
- **ui:** Highlight the code editor's syntax on the home showcase ([cdde955](https://github.com/code2nguyen/web-components/commit/cdde955))
- **ui:** Show a plain data table and a clean statistic on the home showcase, and an install command in the intro ([536fd98](https://github.com/code2nguyen/web-components/commit/536fd98))
- **ui:** Draw the area, donut and sparkline charts on the home page ([e3f815d](https://github.com/code2nguyen/web-components/commit/e3f815d))

## [1.0.35](https://github.com/code2nguyen/web-components/releases/tag/v1.0.35) — 2026-12-09

### Breaking changes

- **time-slot-picker:** Let a day without free times be picked, to say it has none ([f3185d5](https://github.com/code2nguyen/web-components/commit/f3185d5))

  days between the first and last slot with no free time, including days slots leaves out, are no longer disabled in the row of days, and the arrow keys no longer skip them. To keep a day closed (a weekly closing day), list it in disabled-dates.

### Features

- **notepad:** Add floating-controls, so a header with tags gets the whole row ([1855adc](https://github.com/code2nguyen/web-components/commit/1855adc))
- **todo-list:** Add a subheading slot, a full-width row under the heading for tags or a description ([b7a1601](https://github.com/code2nguyen/web-components/commit/b7a1601))
- **skill:** Add the c2n-upgrade skill, which moves an app to a newer c2n version ([af4fded](https://github.com/code2nguyen/web-components/commit/af4fded))
- **mcp:** Add get_changes and c2n-mcp changes: what changed between two versions, for an upgrade ([c71dc30](https://github.com/code2nguyen/web-components/commit/c71dc30))
- **core:** Tell a submit attempt or a report from a page's silent form.checkValidity() ([7f8a75b](https://github.com/code2nguyen/web-components/commit/7f8a75b))

### Fixes

- **todo-list:** Reorder tasks in the To do and Done tabs, and keep the focus in the list as a task leaves a tab ([a4f2faf](https://github.com/code2nguyen/web-components/commit/a4f2faf))
- **mcp:** Show an apostrophe in component descriptions, not a doubled one ([51c4525](https://github.com/code2nguyen/web-components/commit/51c4525))
- **form:** Show the errors summary only for a failed submit, not for a check a click or valid-submit handler runs ([172ed6c](https://github.com/code2nguyen/web-components/commit/172ed6c))
- **json-form:** Show errors and move the focus on a submit attempt, not when the page only calls form.checkValidity() ([a8ac8a3](https://github.com/code2nguyen/web-components/commit/a8ac8a3))
- **wheel-picker:** Announce a custom validity message after a failed submit ([635e955](https://github.com/code2nguyen/web-components/commit/635e955))
- **time-slot-picker:** Announce a required picker with no time as invalid after a failed submit ([d9aec34](https://github.com/code2nguyen/web-components/commit/d9aec34))
- **address-field:** Show the errors on a submit attempt, not when the page only calls form.checkValidity() ([2ca0cb1](https://github.com/code2nguyen/web-components/commit/2ca0cb1))
- **duration-input:** Show the message on a submit attempt, not when the page only calls form.checkValidity() ([32f3e3e](https://github.com/code2nguyen/web-components/commit/32f3e3e))
- **date-input:** Show c2-date-fields' message on a submit attempt, not when the page only calls form.checkValidity() ([d4d5ddc](https://github.com/code2nguyen/web-components/commit/d4d5ddc))
- **card-input:** Show and announce a missing card after a failed submit, not after a page's form.checkValidity() ([80c0a23](https://github.com/code2nguyen/web-components/commit/80c0a23))
- **form-field:** Show errors on a submit attempt, not when the page only calls form.checkValidity() ([dce3e4b](https://github.com/code2nguyen/web-components/commit/dce3e4b))
- **working-indicator:** Translate the default label and the elapsed counter ([23fb258](https://github.com/code2nguyen/web-components/commit/23fb258))
- **trace-waterfall:** Translate the span count, the offset and the duration units ([4d3e78e](https://github.com/code2nguyen/web-components/commit/4d3e78e))
- **state-timeline:** Write durations with translatable units ([c5c906e](https://github.com/code2nguyen/web-components/commit/c5c906e))

## [1.0.34](https://github.com/code2nguyen/web-components/releases/tag/v1.0.34) — 2026-12-09

### Features

- **core:** Add a session timeout model and a shared live region announcer ([c42bab0](https://github.com/code2nguyen/web-components/commit/c42bab0))

### Fixes

- **flow:** Add from the toolbar beside the focused node in Safari ([b95a608](https://github.com/code2nguyen/web-components/commit/b95a608))
- **overlay:** Keep a menu or overlay closed when it is moved right after opening ([262255a](https://github.com/code2nguyen/web-components/commit/262255a))
- **components:** Publish exact @c2n/* versions instead of workspace:* ([44f0e8f](https://github.com/code2nguyen/web-components/commit/44f0e8f))

## [1.0.33](https://github.com/code2nguyen/web-components/releases/tag/v1.0.33) — 2026-12-04

### Features

- **mcp:** Search_components finds a component from a requirement written as a full sentence ([6e577ff](https://github.com/code2nguyen/web-components/commit/6e577ff))

### Fixes

- **virtual-list:** A retry button in the more-error slot keeps the focus in the list, and a letter typed on a row no longer filters behind a field in the search slot ([a956144](https://github.com/code2nguyen/web-components/commit/a956144))
- **import-mapper:** The preview no longer says "0 rows, no errors" while the first rows load ([fa25611](https://github.com/code2nguyen/web-components/commit/fa25611))
- **chart:** A linked c2-chart-legend no longer removes the colour key of a heatmap or map, or a bubble chart's size key ([49a3069](https://github.com/code2nguyen/web-components/commit/49a3069))
- **text-field:** C2-text-field-clear shows its clear button for an initial value and fires clear, input and change ([e7f23f4](https://github.com/code2nguyen/web-components/commit/e7f23f4))
- **search-field:** Show a slotted recent-icon in every recent search, not only the first ([54d2cd7](https://github.com/code2nguyen/web-components/commit/54d2cd7))
- **mcp:** Validate_markup no longer reports an attribute that begins with "on" as an event handler ([bb68346](https://github.com/code2nguyen/web-components/commit/bb68346))
- **color-select:** Document the change event's detail as the { h, s, v, a } it carries, not a string ([66a828f](https://github.com/code2nguyen/web-components/commit/66a828f))
- **mcp:** Get_component prints a component's intro, whole, and describes an icon set instead of its first icon ([66b72d7](https://github.com/code2nguyen/web-components/commit/66b72d7))
- **toast:** Draw the variant icon's mark when the toast renders in the browser ([ce88ee7](https://github.com/code2nguyen/web-components/commit/ce88ee7))
- **banner:** Draw the variant icon's mark when the banner renders in the browser ([5633621](https://github.com/code2nguyen/web-components/commit/5633621))
- **video-player:** Draw the control icons when the player renders in the browser ([8e3e9dc](https://github.com/code2nguyen/web-components/commit/8e3e9dc))
- **details:** Leave aria-expanded alone on a form button that sends no command ([45a446b](https://github.com/code2nguyen/web-components/commit/45a446b))
- **overlay:** Stop anchoring to, and reporting expanded, a form button that sends no command ([b4ff20f](https://github.com/code2nguyen/web-components/commit/b4ff20f))

## [1.0.32](https://github.com/code2nguyen/web-components/releases/tag/v1.0.32) — 2026-11-23

### Breaking changes

- **components:** Remove c2-chatbot and the open-packages directory ([53d4708](https://github.com/code2nguyen/web-components/commit/53d4708))

  `@c2n/components` no longer ships c2-chatbot or the `@c2n/components/chatbot` entry. Build a chat from c2-chat-message-list, c2-chat-message and c2-chat-input.

### Features

- **generator:** Scaffold the documented component skeleton, and check it ([a5fbfa0](https://github.com/code2nguyen/web-components/commit/a5fbfa0))
- **address-field:** Fix the field to one country when countries lists a single code ([887acee](https://github.com/code2nguyen/web-components/commit/887acee))

### Fixes

- **overlay:** Open from commandfor triggers through the browser's invoker commands (Safari 26.2+, Firefox 144+) ([9787acb](https://github.com/code2nguyen/web-components/commit/9787acb))
- **keypad:** Fit a long amount completely, not to within a pixel ([49f0fe7](https://github.com/code2nguyen/web-components/commit/49f0fe7))
- **streaming-text:** Show server-rendered text once after hydration ([ae9b20c](https://github.com/code2nguyen/web-components/commit/ae9b20c))
- **overlay:** Open from a commandfor trigger in every browser ([2faf7b3](https://github.com/code2nguyen/web-components/commit/2faf7b3))
- **menu:** Announce the popup on a button named by anchor ([4c55a04](https://github.com/code2nguyen/web-components/commit/4c55a04))
- **mcp:** Stop validate flagging :not() lists, placeholders, test fixtures and published variables ([310fe6b](https://github.com/code2nguyen/web-components/commit/310fe6b))
- **address-field:** Still announce the fixed country when a label names the field ([8450746](https://github.com/code2nguyen/web-components/commit/8450746))
- **cem:** Stop reading data-part attributes as CSS parts ([f397f3a](https://github.com/code2nguyen/web-components/commit/f397f3a))
- **mcp:** Clear the docs site's validator errors and gate app markup in CI ([4682bf9](https://github.com/code2nguyen/web-components/commit/4682bf9))

### Docs site & examples

- **ui:** Use c2 components instead of native buttons in the docs examples ([f5739cc](https://github.com/code2nguyen/web-components/commit/f5739cc))
- **ui:** Mark the deliberate native elements for the markup validator ([0434c22](https://github.com/code2nguyen/web-components/commit/0434c22))
- **ui:** Give gallery cards the row width their component needs ([c46a485](https://github.com/code2nguyen/web-components/commit/c46a485))
- **ui:** Move preview and preset demo frames off the component hosts ([6c58133](https://github.com/code2nguyen/web-components/commit/6c58133))
- **ui:** Frame the find-and-replace highlight card with a wrapper ([5551afb](https://github.com/code2nguyen/web-components/commit/5551afb))
- **ui:** Space the swipe-action and switch usage rows without host box styles ([92283b3](https://github.com/code2nguyen/web-components/commit/92283b3))

## [1.0.31](https://github.com/code2nguyen/web-components/releases/tag/v1.0.31) — 2026-11-21

### Features

- **mcp:** Search component intents, gate icon names, add a held-out benchmark ([7134e1f](https://github.com/code2nguyen/web-components/commit/7134e1f))
- **theme:** Add color-success and color-warning tokens with dark values ([484c057](https://github.com/code2nguyen/web-components/commit/484c057))
- **date-selector:** Close single days with disabled-dates and days by rule with isDateDisabled ([2600722](https://github.com/code2nguyen/web-components/commit/2600722))
- **date-strip:** Read a disabled day with its reason, given as { date, label } in disabled-dates ([2cff296](https://github.com/code2nguyen/web-components/commit/2cff296))
- **core:** Add itemListPropertyConverter for lists of strings or small objects ([a129118](https://github.com/code2nguyen/web-components/commit/a129118))

### Fixes

- **time-slot-picker:** Not invalid on load, times named with their day, and closed days through disabled-dates ([4c87da2](https://github.com/code2nguyen/web-components/commit/4c87da2))
- **radio:** Defer the group's option sync when an option reports a change from its own update ([7a44d6a](https://github.com/code2nguyen/web-components/commit/7a44d6a))
- **wheel-picker:** Stop announcing a custom validity message as invalid before a field shows it ([0ae3ed8](https://github.com/code2nguyen/web-components/commit/0ae3ed8))
- **card-input:** Stop announcing a required empty card as invalid before the user edits it ([ade8e39](https://github.com/code2nguyen/web-components/commit/ade8e39))
- **lab:** Reach a target with its own tab stop by Tab, not by walking a sibling control with the arrow keys ([f5c8a50](https://github.com/code2nguyen/web-components/commit/f5c8a50))

## [1.0.30](https://github.com/code2nguyen/web-components/releases/tag/v1.0.30) — 2026-11-20

### Features

- **tree:** Let rows leave the tree under a drag-kind: a drag handle, a pointer drag carried off it and moveItemTo ([a841d77](https://github.com/code2nguyen/web-components/commit/a841d77))
- **reorder-list:** Let rows leave the list under a drag-kind: a drag handle, a pointer drag carried off it and moveItemTo ([5e81b30](https://github.com/code2nguyen/web-components/commit/5e81b30))
- **kanban:** Let cards leave the board under a drag-kind: a drag handle, a pointer drag carried off it and moveItemTo ([b545fb3](https://github.com/code2nguyen/web-components/commit/b545fb3))
- **core:** Share an in-page item drag session and a registry of item drop targets ([0e808b1](https://github.com/code2nguyen/web-components/commit/0e808b1))
- **core:** Add wrapper, form-control and composed-selection helpers to dom-helper ([76d59f9](https://github.com/code2nguyen/web-components/commit/76d59f9))
- **core:** Add SlotReplayController, which replays a slot handler once after a server-rendered host hydrates ([78c0782](https://github.com/code2nguyen/web-components/commit/78c0782))
- **tree:** Take nodes dropped from another tree under a drop-kind ([3ef097f](https://github.com/code2nguyen/web-components/commit/3ef097f))
- **reorder-list:** Take rows dropped from outside the list under a drop-kind ([2946930](https://github.com/code2nguyen/web-components/commit/2946930))
- **kanban:** Take cards dropped from another board under a drop-kind ([1f08305](https://github.com/code2nguyen/web-components/commit/1f08305))
- **core:** Let a drop zone take the app's own items as a typed payload besides files ([af2af6a](https://github.com/code2nguyen/web-components/commit/af2af6a))
- **core:** Read the clipboard for a paste shortcut that fires no paste event, so a drop zone takes pasted files in Safari ([78fb187](https://github.com/code2nguyen/web-components/commit/78fb187))

### Fixes

- **chatbot:** Keep the class JSDoc on the class, so the manifest keeps its slot, parts and variables ([0b5a434](https://github.com/code2nguyen/web-components/commit/0b5a434))
- **terminal:** Set the translated accessible name after the language is resolved, so it follows a language change ([79c04d2](https://github.com/code2nguyen/web-components/commit/79c04d2))
- **kanban:** Translate the board's move announcements through the kanban message catalog ([d868a77](https://github.com/code2nguyen/web-components/commit/d868a77))
- **radio:** Fire the group's own input with its new value, and keep the options' input inside ([b2c6d58](https://github.com/code2nguyen/web-components/commit/b2c6d58))
- **upload:** Write file sizes with Intl.NumberFormat units in the element's language ([c7cff3f](https://github.com/code2nguyen/web-components/commit/c7cff3f))
- **flow:** Translate the Delete key's shortcut hint through message tokens ([b04a3ca](https://github.com/code2nguyen/web-components/commit/b04a3ca))
- **chart:** Translate the Venn diagram's and the map's text and the candlestick's series name through message tokens ([0bc4509](https://github.com/code2nguyen/web-components/commit/0bc4509))
- **state-timeline:** Translate the timeline name, the band and segment names, the tooltip and the empty text through message tokens ([578f170](https://github.com/code2nguyen/web-components/commit/578f170))
- **gantt:** Translate the column headings, row names, tooltip terms and empty text through message tokens ([a82e6c0](https://github.com/code2nguyen/web-components/commit/a82e6c0))
- **spreadsheet:** Translate the cell editors' names and the row header through message tokens ([e5c6ae3](https://github.com/code2nguyen/web-components/commit/e5c6ae3))
- **trace-waterfall:** Translate the tree name, the empty text and the error mark through message tokens ([955c7ec](https://github.com/code2nguyen/web-components/commit/955c7ec))
- **markdown:** Translate the table region's name through message tokens ([9c82ccc](https://github.com/code2nguyen/web-components/commit/9c82ccc))
- **rate:** Translate the default accessible name through message tokens ([a7847f9](https://github.com/code2nguyen/web-components/commit/a7847f9))
- **query-input:** Translate the field name, suggestions heading, chip remove and clear buttons through message tokens ([29858a1](https://github.com/code2nguyen/web-components/commit/29858a1))
- **date-input:** Translate the calendar button's name through message tokens ([1fe171d](https://github.com/code2nguyen/web-components/commit/1fe171d))
- **avatar:** Translate the edit buttons' names and the group's labels through message tokens ([8aba0d2](https://github.com/code2nguyen/web-components/commit/8aba0d2))
- **chip-group:** Translate the overflow indicator and collapse button through message tokens ([2fd22c3](https://github.com/code2nguyen/web-components/commit/2fd22c3))
- **navigation-menu:** Translate the mobile button's default name through message tokens ([c0387c7](https://github.com/code2nguyen/web-components/commit/c0387c7))
- **header:** Translate the navigation landmark's default name through message tokens ([d426565](https://github.com/code2nguyen/web-components/commit/d426565))
- **virtual-list:** Translate the list name and the search field's placeholder through message tokens ([7998879](https://github.com/code2nguyen/web-components/commit/7998879))
- **tree:** Translate the empty text through message tokens ([52bc302](https://github.com/code2nguyen/web-components/commit/52bc302))
- **kanban:** Translate a column's empty text and keyboard instructions through message tokens ([e45ff1a](https://github.com/code2nguyen/web-components/commit/e45ff1a))
- **key-value-editor:** Translate the column names, placeholders, add button, key errors and empty text through message tokens ([a9c9dc3](https://github.com/code2nguyen/web-components/commit/a9c9dc3))
- **slider:** Translate the range thumbs' names through message tokens ([746432b](https://github.com/code2nguyen/web-components/commit/746432b))
- **phone-input:** Translate the country search label and its empty text through message tokens ([1c9498a](https://github.com/code2nguyen/web-components/commit/1c9498a))
- **cascader:** Translate the placeholder, the panel and column names and the empty text through message tokens ([af9c688](https://github.com/code2nguyen/web-components/commit/af9c688))
- **chat-message-list:** Translate the log name, the jump button and the loading text through message tokens ([8bf31a0](https://github.com/code2nguyen/web-components/commit/8bf31a0))
- **chat-input:** Translate the send button's name through message tokens ([00e59e3](https://github.com/code2nguyen/web-components/commit/00e59e3))
- **popconfirm:** Translate the default button labels through message tokens ([7588dc6](https://github.com/code2nguyen/web-components/commit/7588dc6))
- **command:** Translate the placeholder, the field name and the empty text through message tokens ([99cfc67](https://github.com/code2nguyen/web-components/commit/99cfc67))
- **breadcrumb:** Translate the landmark name and the ellipsis label through message tokens ([18284d7](https://github.com/code2nguyen/web-components/commit/18284d7))
- **pagination:** Translate the default labels and status templates through message tokens ([08ff876](https://github.com/code2nguyen/web-components/commit/08ff876))
- **attachment:** Translate the upload status and action names through message tokens ([1dc5307](https://github.com/code2nguyen/web-components/commit/1dc5307))
- **angular:** Ignore an input or change that bubbled from a control in the element's action zone ([7215656](https://github.com/code2nguyen/web-components/commit/7215656))
- **form-field:** Ignore an input or change that bubbled from a control in its control's action zone ([34194fc](https://github.com/code2nguyen/web-components/commit/34194fc))
- **upload:** Translate the drop prompt, hint and button labels through message tokens ([bc2e77d](https://github.com/code2nguyen/web-components/commit/bc2e77d))
- **navigation-menu:** Let a click close the panel in the page's first moments, after a closed hover-open, and after the pointer re-enters the open item ([8b66726](https://github.com/code2nguyen/web-components/commit/8b66726))
- **description-list:** Translate an empty value's placeholder through a message token ([de6f98e](https://github.com/code2nguyen/web-components/commit/de6f98e))
- **chart:** Translate the no-data and loading texts through message tokens ([ad9a40b](https://github.com/code2nguyen/web-components/commit/ad9a40b))
- **virtual-list:** Translate the empty and no-results messages through message tokens ([24c451f](https://github.com/code2nguyen/web-components/commit/24c451f))
- **table:** Translate the empty message through a message token ([5e01ea0](https://github.com/code2nguyen/web-components/commit/5e01ea0))
- **time-input:** End empty text bindings with nothing so a value set after hydration shows ([ca3feb7](https://github.com/code2nguyen/web-components/commit/ca3feb7))
- **tree:** Follow a slotted label's text when it changes in place, as renderLabel's does ([9a1144c](https://github.com/code2nguyen/web-components/commit/9a1144c))
- **command:** Show a group heading set after hydration when the server rendered none ([2331b0c](https://github.com/code2nguyen/web-components/commit/2331b0c))
- **google-map:** Translate the map notices, and show an error notice for an error with no message ([694ce7e](https://github.com/code2nguyen/web-components/commit/694ce7e))
- **google-map:** Resolve @c2n/core to the workspace package instead of a stale 0.0.19 copy ([136b27e](https://github.com/code2nguyen/web-components/commit/136b27e))
- **tree:** Name a row from its live label when no label is slotted ([4cccdd8](https://github.com/code2nguyen/web-components/commit/4cccdd8))
- **table-of-contents:** Render nothing rather than an empty string in the index bar's bubble ([8575b1c](https://github.com/code2nguyen/web-components/commit/8575b1c))
- **menu:** Render nothing rather than an empty string for an unlabelled menu item, so a hydrated label lands in its text node ([efd2e04](https://github.com/code2nguyen/web-components/commit/efd2e04))
- **list-item:** Render nothing rather than an empty string for an unlabelled item, so a hydrated label lands in its text node ([53e0c6b](https://github.com/code2nguyen/web-components/commit/53e0c6b))
- **tree:** Render nothing rather than an empty string for an unlabelled row, so a label set after hydration shows ([da98b25](https://github.com/code2nguyen/web-components/commit/da98b25))

### Docs site & examples

- **examples:** Keep the observability alerts page within a 768px viewport while its tabs and table lay out ([6d5be46](https://github.com/code2nguyen/web-components/commit/6d5be46))
- **ui:** Let a slotted child of an island stay an island, dropping the image annotator special case ([a10d11e](https://github.com/code2nguyen/web-components/commit/a10d11e))
- **ui:** Bound the date-input range examples with the themed calendar, and say what typing still allows ([afb63d1](https://github.com/code2nguyen/web-components/commit/afb63d1))

## [1.0.29](https://github.com/code2nguyen/web-components/releases/tag/v1.0.29) — 2026-11-19

### Features

- **mcp:** Measure AI readiness from component lab builds ([af0aaf2](https://github.com/code2nguyen/web-components/commit/af0aaf2))
- **mcp:** Keep AI readiness runs in the repo, score changed components by default ([3477a83](https://github.com/code2nguyen/web-components/commit/3477a83))
- **icon-button:** Declare the value a c2-button-group selects it by ([1daf4ae](https://github.com/code2nguyen/web-components/commit/1daf4ae))
- **mcp:** Require CSS variable descriptions only where the name says too little ([05898bb](https://github.com/code2nguyen/web-components/commit/05898bb))
- **mcp:** Shorten a long get_component answer to fit one response ([5b95438](https://github.com/code2nguyen/web-components/commit/5b95438))
- **mcp:** Leave generic and unwritable slots out of the readiness score ([b968cc9](https://github.com/code2nguyen/web-components/commit/b968cc9))
- **mcp:** Search by keywords and serve script-only API in get_component ([2359ec4](https://github.com/code2nguyen/web-components/commit/2359ec4))
- **mcp:** Add an AI readiness score for the components ([be3ec84](https://github.com/code2nguyen/web-components/commit/be3ec84))
- **chart:** Add reference lines, marker-only series and SPC helpers for control charts [chart-1] ([07f1b8d](https://github.com/code2nguyen/web-components/commit/07f1b8d))
- **selection-toolbar:** Act on selections inside the content's shadow roots with composed ([b53fa71](https://github.com/code2nguyen/web-components/commit/b53fa71))
- **card:** Add --c2-card__hover--border for all four sides on hover ([b62c16e](https://github.com/code2nguyen/web-components/commit/b62c16e))
- **password-field:** Translate the field's own text through message tokens ([b7b6a9a](https://github.com/code2nguyen/web-components/commit/b7b6a9a))
- **questionnaire:** Translate built-in text through message tokens ([e0ee7f6](https://github.com/code2nguyen/web-components/commit/e0ee7f6))
- **card:** Add a --c2-card--border shorthand for all four sides ([fa15828](https://github.com/code2nguyen/web-components/commit/fa15828))
- **format-number:** Hide c2-delta's arrow with --c2-delta__arrow--display ([66fbfa8](https://github.com/code2nguyen/web-components/commit/66fbfa8))
- **button-group:** Expose single-selection groups as a radio group ([004c713](https://github.com/code2nguyen/web-components/commit/004c713))

### Fixes

- **chart:** Write SPC rule 2's description as plain text [chart-1] ([267a616](https://github.com/code2nguyen/web-components/commit/267a616))
- **mcp:** Leave the results alone when a readiness run has nothing to score ([69ed92e](https://github.com/code2nguyen/web-components/commit/69ed92e))
- **mcp:** Compare a readiness run with the committed baseline, and list what a full run moved ([f082ec7](https://github.com/code2nguyen/web-components/commit/f082ec7))
- **chart:** Write ECharts value axes in the chart locale ([d2720ae](https://github.com/code2nguyen/web-components/commit/d2720ae))
- **mcp:** Read every usage row and the icon pages' examples ([8ad089b](https://github.com/code2nguyen/web-components/commit/8ad089b))
- **tag-input:** Show a slotted remove-icon on every tag, not only the first ([18fbc04](https://github.com/code2nguyen/web-components/commit/18fbc04))
- **chart:** Render a chart's state, not a series error, on the server ([3caf23d](https://github.com/code2nguyen/web-components/commit/3caf23d))
- **chart:** Zone rules follow the drawn zones, reference-line text follows late translations [chart-1] ([7af899a](https://github.com/code2nguyen/web-components/commit/7af899a))
- **chart:** Fit SPC zones to the drawn limits, keep equal rule labels apart [chart-1] ([4c93458](https://github.com/code2nguyen/web-components/commit/4c93458))
- **chart:** Address review findings on reference lines and SPC rules [chart-1] ([8255462](https://github.com/code2nguyen/web-components/commit/8255462))
- **mcp:** Cap a secondary element's package summary when it has no sentence break ([3543ceb](https://github.com/code2nguyen/web-components/commit/3543ceb))
- **form-field:** Adopt nothing while an island's control is loading, watch nested islands ([f8b0a07](https://github.com/code2nguyen/web-components/commit/f8b0a07))
- **selection-toolbar:** Handle focus and WebKit selections for a toolbar inside a shadow root, read the text lazily ([321ecbc](https://github.com/code2nguyen/web-components/commit/321ecbc))
- **form-field:** Look through Astro's island elements only, not any display: contents element ([bd3cff8](https://github.com/code2nguyen/web-components/commit/bd3cff8))
- **mcp:** End a secondary element's summary at an etc. that ends the sentence ([622bf59](https://github.com/code2nguyen/web-components/commit/622bf59))
- **form-field:** Keep a display: contents control with no inner control, skip hidden and button inputs, watch wrappers' own children ([f91f37c](https://github.com/code2nguyen/web-components/commit/f91f37c))
- **selection-toolbar:** Read focus from the toolbar's own tree, so a toolbar in a shadow root still leaves field selections alone ([c371e9b](https://github.com/code2nguyen/web-components/commit/c371e9b))
- **mcp:** Print no presets of the main element for a secondary element ([410eb5a](https://github.com/code2nguyen/web-components/commit/410eb5a))
- **list:** Replay the server-render sync only when rows reach the slot ([5f70e17](https://github.com/code2nguyen/web-components/commit/5f70e17))
- **scheduler:** Start no text selection from a movable proposal in a scheduler that is not editable ([495e2de](https://github.com/code2nguyen/web-components/commit/495e2de))
- **form-field:** Keep watching wrapper children so a swapped or late native control is adopted, accept other libraries' form controls ([bb59fb9](https://github.com/code2nguyen/web-components/commit/bb59fb9))
- **mcp:** No empty summary for a secondary element, and no cut after an abbreviation ([fbd8806](https://github.com/code2nguyen/web-components/commit/fbd8806))
- **scheduler:** Keep text in a field a renderer draws in a bar selectable ([a08803c](https://github.com/code2nguyen/web-components/commit/a08803c))
- **form-field:** Inside a wrapper adopt only a field control or native input, and watch an empty wrapper for one ([1015ef2](https://github.com/code2nguyen/web-components/commit/1015ef2))
- **list:** Sync a server-rendered list's rows after its first update completes, not inside it ([4744387](https://github.com/code2nguyen/web-components/commit/4744387))
- **mcp:** Name no main element and print no composition for a secondary element ([d5f91f9](https://github.com/code2nguyen/web-components/commit/d5f91f9))
- **selection-toolbar:** Fall back to the variadic getComposedRanges, find shadow roots in one walk ([7924db3](https://github.com/code2nguyen/web-components/commit/7924db3))
- **form-field:** Take the first control inside a wrapper, contain its siblings' connect events, never look through an undefined group ([2a9f675](https://github.com/code2nguyen/web-components/commit/2a9f675))
- **mcp:** Describe a secondary element from the installed manifest, without the main element's composition ([4bded8b](https://github.com/code2nguyen/web-components/commit/4bded8b))
- **inline-edit:** Render nothing rather than an empty string in the read view, so a hydrated value lands in its text node ([c25cc0a](https://github.com/code2nguyen/web-components/commit/c25cc0a))
- **cascader:** Render nothing rather than an empty string on the trigger, so a hydrated label lands in its text node ([0e20ed2](https://github.com/code2nguyen/web-components/commit/0e20ed2))
- **list:** Sync rows on first update only after a server render, so a client render updates once ([dba4cb8](https://github.com/code2nguyen/web-components/commit/dba4cb8))
- **form-field:** Adopt a control laid out with display: contents instead of looking through it ([13ae33d](https://github.com/code2nguyen/web-components/commit/13ae33d))
- **selection-toolbar:** Read composed selections inside a shadow-rooted toolbar and at a shadow root boundary, only where the engine reports a caret ([898fce1](https://github.com/code2nguyen/web-components/commit/898fce1))
- **scheduler:** Start no text selection from an editable row, which WebKit extended into the row headings ([45a90c5](https://github.com/code2nguyen/web-components/commit/45a90c5))
- **select:** Show the hydrated label on the trigger of a server-rendered select ([6846af3](https://github.com/code2nguyen/web-components/commit/6846af3))
- **list:** Join rows a server render assigned before the slotchange listener existed ([f68de78](https://github.com/code2nguyen/web-components/commit/f68de78))
- **mcp:** Lead get_component with a secondary element's own API ([958216e](https://github.com/code2nguyen/web-components/commit/958216e))
- **form-field:** Find the control inside a display: contents wrapper, past a style element ([9c27cdf](https://github.com/code2nguyen/web-components/commit/9c27cdf))
- **month-planner:** Report the move to the visitor's month with month-change ([d114a0b](https://github.com/code2nguyen/web-components/commit/d114a0b))
- **button-group:** Leave a removed group's items alone, set a hydrating item's radio without a full sync ([452ba6f](https://github.com/code2nguyen/web-components/commit/452ba6f))
- **core:** Format a list in the browser's language when the locale is rejected ([6976962](https://github.com/code2nguyen/web-components/commit/6976962))
- **month-planner:** Hydrate on the server's month, then show the visitor's when no month is set ([51470ab](https://github.com/code2nguyen/web-components/commit/51470ab))
- **password-field:** Count the same requirements in the checklist, the validity and the generator ([11f1b5c](https://github.com/code2nguyen/web-components/commit/11f1b5c))
- **button-group:** Release removed groups, restore toggle on reset, queue one radio wait per item ([8d2ef5c](https://github.com/code2nguyen/web-components/commit/8d2ef5c))
- **core:** Cache formatList per locale and fall back on an invalid one ([737b1ea](https://github.com/code2nguyen/web-components/commit/737b1ea))
- **week-planner:** Skip the deferred edge read once disconnected ([73fc376](https://github.com/code2nguyen/web-components/commit/73fc376))
- **scheduler:** Swap the elements the scroll-time retry watches instead of piling them up ([7b3cbb2](https://github.com/code2nguyen/web-components/commit/7b3cbb2))
- **button-group:** Reset radio items when the group is removed, one reset path ([60fbcb5](https://github.com/code2nguyen/web-components/commit/60fbcb5))
- **password-field:** Drop the requirement cache, keep an empty requirements-message meaning valid ([007ae5f](https://github.com/code2nguyen/web-components/commit/007ae5f))
- **questionnaire:** Survive a malformed lang when listing a multiple answer, reuse one formatter per language ([ec479c7](https://github.com/code2nguyen/web-components/commit/ec479c7))
- **button-group:** Set radio after an item's first update instead of patching its DOM ([7f1f42c](https://github.com/code2nguyen/web-components/commit/7f1f42c))
- **questionnaire:** List a multiple answer in the page's language ([ee29a6a](https://github.com/code2nguyen/web-components/commit/ee29a6a))
- **password-field:** Own fieldName message, validity from the requirement check ([fd06780](https://github.com/code2nguyen/web-components/commit/fd06780))
- **scheduler:** Try scroll-time on every update while a retry waits, and watch the grid as drawn ([00a4078](https://github.com/code2nguyen/web-components/commit/00a4078))
- **button-group:** Wait only for c2 items, drop popup ARIA on radio items ([7fc858b](https://github.com/code2nguyen/web-components/commit/7fc858b))
- **month-planner:** Pick the compact layout's day from the client clock only ([e175027](https://github.com/code2nguyen/web-components/commit/e175027))
- **scheduler:** Retry scroll-time until the grid is drawn and the timeline has a width ([1f00800](https://github.com/code2nguyen/web-components/commit/1f00800))
- **button-group:** A radiogroup only when every item can be a radio ([ec77fee](https://github.com/code2nguyen/web-components/commit/ec77fee))
- **password-field:** One Password message, separators inside the requirement messages ([b3f77f9](https://github.com/code2nguyen/web-components/commit/b3f77f9))
- **month-planner:** Open the compact layout on today on the server again ([fb3f4ed](https://github.com/code2nguyen/web-components/commit/fb3f4ed))
- **scheduler:** Resume a scroll-time retry on reconnect for the current key ([a96d4b1](https://github.com/code2nguyen/web-components/commit/a96d4b1))
- **format-number:** Put c2-delta's arrow part back on the visible arrow ([d7f33bc](https://github.com/code2nguyen/web-components/commit/d7f33bc))
- **card:** Theme the border shorthand, let a side override it ([7d8bca0](https://github.com/code2nguyen/web-components/commit/7d8bca0))
- **button-group:** Keep non-radio items' toggle state, answer to every arrow in a radio group ([38c47e7](https://github.com/code2nguyen/web-components/commit/38c47e7))
- **password-field:** Keep capsLockText a string that reads as its message ([9f9961c](https://github.com/code2nguyen/web-components/commit/9f9961c))
- **month-planner:** Read the clock on every render once hydrated ([9a37c0d](https://github.com/code2nguyen/web-components/commit/9a37c0d))
- **scheduler:** Keep the scroll-time retry across updates and reconnects ([a66ffb4](https://github.com/code2nguyen/web-components/commit/a66ffb4))
- **button-group:** Share the radio semantics, reset items that leave the group ([3b3ad00](https://github.com/code2nguyen/web-components/commit/3b3ad00))
- **scheduler:** Apply scroll-time once a scheduler drawn without a size is laid out ([ca6b972](https://github.com/code2nguyen/web-components/commit/ca6b972))
- **month-planner:** Draw today from the visitor's clock after hydration ([d95b61e](https://github.com/code2nguyen/web-components/commit/d95b61e))
- **week-planner:** Read the strip's edges after a week change, not inside the update ([881f911](https://github.com/code2nguyen/web-components/commit/881f911))
- **table:** No change-in-update warning without virtualization, centre renderer nodes ([4df08c6](https://github.com/code2nguyen/web-components/commit/4df08c6))

### Performance

- **selection-toolbar:** Check for getComposedRanges before walking, never walk the toolbar's own shadow root ([e86b0a7](https://github.com/code2nguyen/web-components/commit/e86b0a7))
- **selection-toolbar:** Resolve a composed selection only for a caret right before a shadow host ([87c05c5](https://github.com/code2nguyen/web-components/commit/87c05c5))
- **scheduler:** Read no layout on updates while the scroll-time retry waits ([1dbcf37](https://github.com/code2nguyen/web-components/commit/1dbcf37))

### Docs site & examples

- **gallery:** Show every named slot in a gallery card ([7bd72ad](https://github.com/code2nguyen/web-components/commit/7bd72ad))

## [1.0.28](https://github.com/code2nguyen/web-components/releases/tag/v1.0.28) — 2026-11-18

### Features

- **skill:** Ask the developer whether to report what c2n could improve ([90f113f](https://github.com/code2nguyen/web-components/commit/90f113f))
- **mcp:** Draft component issues from a coding session with report_issue ([165d1b8](https://github.com/code2nguyen/web-components/commit/165d1b8))
- **week-planner:** Paint a weekly schedule of ranges [week-planner-1] ([4d345f9](https://github.com/code2nguyen/web-components/commit/4d345f9))
- **week-planner:** Paint a weekly schedule of ranges by dragging across days and times ([6f1b08e](https://github.com/code2nguyen/web-components/commit/6f1b08e))
- **scheduler:** Add a proposed meeting with free/busy columns [scheduler-2] ([bec7c20](https://github.com/code2nguyen/web-components/commit/bec7c20))
- **scheduler:** Add a proposed-meeting block that shows who is busy, for finding a time ([051cdd4](https://github.com/code2nguyen/web-components/commit/051cdd4))
- **month-planner:** Add an agenda view and background events for change calendars ([0343fe1](https://github.com/code2nguyen/web-components/commit/0343fe1))
- **core:** Add a drop zone controller and a sync status model [core-1] ([db9db7e](https://github.com/code2nguyen/web-components/commit/db9db7e))
- **upload:** Take drops and pastes through the core drop zone controller ([ef8093a](https://github.com/code2nguyen/web-components/commit/ef8093a))
- **core:** Add a drop zone controller, file filtering and a sync status model ([26dd8e2](https://github.com/code2nguyen/web-components/commit/26dd8e2))
- **image-annotator:** Add extraction review, pinned comments and a detail card [image-annotator-1] ([dfd72ad](https://github.com/code2nguyen/web-components/commit/dfd72ad))
- **rich-text-editor:** Add merge field chips [rich-text-editor-1] ([966ab96](https://github.com/code2nguyen/web-components/commit/966ab96))
- **attachment:** Add a lazy file preview and c2-file-preview [attachment-1] ([5d2471c](https://github.com/code2nguyen/web-components/commit/5d2471c))
- **lab:** Record runs and replay them to follow the library over time ([4022bfd](https://github.com/code2nguyen/web-components/commit/4022bfd))
- **chart:** Add c2-histogram-chart, binned distributions with density and percentile overlays [chart-3] ([ad979c8](https://github.com/code2nguyen/web-components/commit/ad979c8))
- **highlight:** Add c2-text-annotator, labelled spans over text [highlight-3] ([261471c](https://github.com/code2nguyen/web-components/commit/261471c))
- **secret-field:** Add c2-totp-code, a rotating TOTP code [secret-field-1] ([7061fb4](https://github.com/code2nguyen/web-components/commit/7061fb4))
- **lab:** Add eight specs and extend the capability vocabulary ([92a6267](https://github.com/code2nguyen/web-components/commit/92a6267))
- **lab:** Build apps from specs and add up the gaps ([412f9fc](https://github.com/code2nguyen/web-components/commit/412f9fc))
- **selection-toolbar:** Add an inline prompt mode [selection-toolbar-1] ([1431e93](https://github.com/code2nguyen/web-components/commit/1431e93))
- **lab:** Add the component lab, human-like testing of apps built with c2n ([867f270](https://github.com/code2nguyen/web-components/commit/867f270))
- **date-input:** Add c2-date-fields, a date typed as day, month and year [date-input-2] ([4f2df9e](https://github.com/code2nguyen/web-components/commit/4f2df9e))

### Fixes

- **mcp:** Address the code review of report_issue ([9a302ab](https://github.com/code2nguyen/web-components/commit/9a302ab))
- **core:** Draw a server-rendered host in the locale its hydration assumes ([b454e12](https://github.com/code2nguyen/web-components/commit/b454e12))
- Address the docs screenshot review ([249dc85](https://github.com/code2nguyen/web-components/commit/249dc85))
- Address code review findings ([f6c32e5](https://github.com/code2nguyen/web-components/commit/f6c32e5))
- **week-planner:** Keep queued paint changes in step with a late app, and end a clamped first cell on the grid ([b7da3ee](https://github.com/code2nguyen/web-components/commit/b7da3ee))
- **week-planner:** End a paint stroke on the cell it is released on ([121cf69](https://github.com/code2nguyen/web-components/commit/121cf69))
- Resolve component feedback for button, checkbox, switch, avatar, number-input, search-field, text-field, table, toast and facet-list ([a80a952](https://github.com/code2nguyen/web-components/commit/a80a952))
- **theme:** Darken color-on-surface-variant to reach 4.5:1 on tinted surfaces ([3f1001f](https://github.com/code2nguyen/web-components/commit/3f1001f))
- **mcp:** Print manifest types as text and rank search by title and description ([1216c13](https://github.com/code2nguyen/web-components/commit/1216c13))
- **reorder-list:** Keep the committed order, add a value attribute and follow label changes ([0125186](https://github.com/code2nguyen/web-components/commit/0125186))
- **core:** Merge repeated defineMessages catalogs and hydrate localized hosts in the server locale ([0204a6b](https://github.com/code2nguyen/web-components/commit/0204a6b))
- **scheduler:** Keep a native drag or text selection from cancelling a drag ([73c8a3a](https://github.com/code2nguyen/web-components/commit/73c8a3a))
- **scheduler:** End a drag released outside its row ([09121bd](https://github.com/code2nguyen/web-components/commit/09121bd))
- **scheduler:** Keep the proposal in range, out of editable rows' way, and readonly on request ([717ff60](https://github.com/code2nguyen/web-components/commit/717ff60))
- **month-planner:** Give band titles rows of their own and keep focus above bands ([7302dfb](https://github.com/code2nguyen/web-components/commit/7302dfb))
- **core:** Address review findings in the drop zone and sync status ([61b1103](https://github.com/code2nguyen/web-components/commit/61b1103))
- **image-annotator:** Show a server-rendered detail slot; fix the review gallery cards ([114828d](https://github.com/code2nguyen/web-components/commit/114828d))
- **checkbox:** Keep the hover layer on the touch target, behind the box ([bc4244b](https://github.com/code2nguyen/web-components/commit/bc4244b))
- **lab:** Address the code review of run records and replay ([4e81f08](https://github.com/code2nguyen/web-components/commit/4e81f08))
- **lab:** Address the code review of the lab ([a993985](https://github.com/code2nguyen/web-components/commit/a993985))
- **selection-toolbar:** Keep the caret a control in the content took focus from [selection-toolbar-1] ([c985aad](https://github.com/code2nguyen/web-components/commit/c985aad))

### Performance

- **checkbox:** Draw the default marks on demand and the hover layer as a pseudo-element ([0bd7fd9](https://github.com/code2nguyen/web-components/commit/0bd7fd9))

### Docs site & examples

- **ui:** Escape the committed values the lab pages put in raw links ([20d4341](https://github.com/code2nguyen/web-components/commit/20d4341))
- **ui:** Address the code review of the lab pages ([aa92b65](https://github.com/code2nguyen/web-components/commit/aa92b65))
- **ui:** Show the component lab at /lab ([58278b3](https://github.com/code2nguyen/web-components/commit/58278b3))

## [1.0.27](https://github.com/code2nguyen/web-components/releases/tag/v1.0.27) — 2026-11-17

### Breaking changes

- **table:** C2-tree-table variant split from c2-group-table [table-11] ([8a01995](https://github.com/code2nguyen/web-components/commit/8a01995))

  `children-field`, `expanded-rows`, `tree-expanded`, `loadChildren`, `expandRow()`, `collapseRow()`, `row-toggle` and `children-error` move from `c2-group-table` to `c2-tree-table`.

- **table:** Move groups and trees to c2-group-table, keep c2-table flat [table-split-1] ([0eea1b4](https://github.com/code2nguyen/web-components/commit/0eea1b4))

  `c2-table` no longer groups or nests rows. Its `group-by`, `group-display`, `expanded-groups`, `groups-collapsed`, `empty-group-label`, `children-field`, `expanded-rows`, `tree-expanded`, `loadChildren` and `renderGroup`, the `grouped` getter, `getGroups()`, `expandGroup()`, `collapseGroup()`, `expandAll()`, `collapseAll()`, `expandRow()` and `collapseRow()`, the `group-toggle`, `row-toggle` and `children-error` events, the `group:{groupKey}` slot and the group and tree parts are now `c2-group-table`'s. Replace `<c2-table>` with `<c2-group-table>` where you use them, and import `@c2n/components/table/group-table`.

### Features

- **tabs:** Add overflow="menu", folding the tabs that do not fit into a More menu ([2ca9eaf](https://github.com/code2nguyen/web-components/commit/2ca9eaf))
- **tabs:** Add overflow="scroll" for strips wider than their container ([13cdd8c](https://github.com/code2nguyen/web-components/commit/13cdd8c))
- **dashboard:** Read layouts from a JSON attribute ([1d7eb10](https://github.com/code2nguyen/web-components/commit/1d7eb10))
- **search-field:** Let the field fill its container ([ff9dc9c](https://github.com/code2nguyen/web-components/commit/ff9dc9c))
- **overflow-list:** Add --c2-overflow-list--justify-content ([1f3ab77](https://github.com/code2nguyen/web-components/commit/1f3ab77))
- **password-field:** Add a lazy password generator [password-field-1] ([aa429c9](https://github.com/code2nguyen/web-components/commit/aa429c9))
- **citation:** Add c2-citation-list, the sources line under an answer ([d22ee51](https://github.com/code2nguyen/web-components/commit/d22ee51))
- **shortcut:** Add c2-shortcut-sheet, the keyboard shortcuts sheet [shortcut-1] ([20ea98a](https://github.com/code2nguyen/web-components/commit/20ea98a))
- **date-selector:** Add a comparison range and a footer slot to c2-date-selector ([d6e102b](https://github.com/code2nguyen/web-components/commit/d6e102b))
- **json-viewer:** Add c2-schema-tree, a JSON Schema / OpenAPI property tree [json-viewer-1] ([d391be6](https://github.com/code2nguyen/web-components/commit/d391be6))
- **questionnaire:** Add an inline agent-question mode ([eb5b470](https://github.com/code2nguyen/web-components/commit/eb5b470))
- **progress:** Milestone marks and c2-navigation-progress companion [progress-1] ([409f880](https://github.com/code2nguyen/web-components/commit/409f880))
- **tour:** Add c2-beacon, pulsing hotspots that open a tip [tour-1] ([7304c69](https://github.com/code2nguyen/web-components/commit/7304c69))
- **page-header:** Add large-title, a mobile navigation bar that collapses on scroll ([0073acf](https://github.com/code2nguyen/web-components/commit/0073acf))
- **table-of-contents:** Add c2-index-bar, an A to Z rail with drag scrubbing ([f426933](https://github.com/code2nguyen/web-components/commit/f426933))
- **reorder-list:** Ranking with rank badges and form association ([72b955c](https://github.com/code2nguyen/web-components/commit/72b955c))
- **checkbox:** Min and max selections on c2-checkbox-group and a trailing slot on c2-checkbox ([4e64ca7](https://github.com/code2nguyen/web-components/commit/4e64ca7))
- **slider:** Event markers on the track and seekMarker() for time scrubbers ([737e5fe](https://github.com/code2nguyen/web-components/commit/737e5fe))
- **format-number:** Add c2-delta, a change with an arrow and good or bad colour ([1e907f2](https://github.com/code2nguyen/web-components/commit/1e907f2))
- **scroll-area:** Add row scroller controls and mouse drag ([4c13e4c](https://github.com/code2nguyen/web-components/commit/4c13e4c))
- **steps:** Group progress, a locked status and a reason line for lesson lists [steps-2] ([a0f2416](https://github.com/code2nguyen/web-components/commit/a0f2416))
- **list-item:** Add the control slot for settings rows [list-item-2] ([bf34d44](https://github.com/code2nguyen/web-components/commit/bf34d44))
- **sticky:** Add show-when-hidden for a sticky call to action [sticky-1] ([ec249a4](https://github.com/code2nguyen/web-components/commit/ec249a4))
- **button:** Forward invoker commands and aria state to the inner button ([ef62dcd](https://github.com/code2nguyen/web-components/commit/ef62dcd))
- **tabs:** C2-tab-nav link tabs and sync-key code tabs [tabs-1] ([8596ccd](https://github.com/code2nguyen/web-components/commit/8596ccd))
- **action-bar:** Floating toolbar with open and hide-on-scroll [action-bar-1] ([5792a05](https://github.com/code2nguyen/web-components/commit/5792a05))
- **details:** Add headless collapse mode driven by invoker commands [details-1] ([fbf5de7](https://github.com/code2nguyen/web-components/commit/fbf5de7))
- **key-value-editor:** C2-tier-editor, contiguous tiers with a live pricing preview [key-value-editor-1] ([dfec7c9](https://github.com/code2nguyen/web-components/commit/dfec7c9))
- **meter:** Seat meter overage and c2-range-indicator companion [meter-1] ([57f097b](https://github.com/code2nguyen/web-components/commit/57f097b))
- **number-input:** Unit input companion [number-input-1] ([6215f9a](https://github.com/code2nguyen/web-components/commit/6215f9a))
- **steps:** Task list links, summary header and stage path chevrons [steps-1] ([69370b6](https://github.com/code2nguyen/web-components/commit/69370b6))
- **upload:** Document checklist and image uploader companions [upload-1] ([d99d764](https://github.com/code2nguyen/web-components/commit/d99d764))
- **pivot-table:** C2-aging-table, receivables and payables aging by bucket of days past due [pivot-table-3] ([6373224](https://github.com/code2nguyen/web-components/commit/6373224))
- **select:** Add c2-native-select, a field around the browser's select [select-2] ([14a8d30](https://github.com/code2nguyen/web-components/commit/14a8d30))
- **confirm-dialog:** Typed confirmation and prompt dialog [confirm-dialog-1] ([7646d90](https://github.com/code2nguyen/web-components/commit/7646d90))
- **select:** Search, option groups, create row and footer actions [select-1] ([18bb2ae](https://github.com/code2nguyen/web-components/commit/18bb2ae))
- **kanban:** Add c2-matrix-board, a kanban laid out in rows by columns [kanban-1] ([0585c16](https://github.com/code2nguyen/web-components/commit/0585c16))
- **autocomplete:** Record picker with multiple picks, a create row and recent items [autocomplete-1] ([fda9695](https://github.com/code2nguyen/web-components/commit/fda9695))
- **description-list:** Sections, calculation lines and editable properties [description-list-2] ([baa5a2c](https://github.com/code2nguyen/web-components/commit/baa5a2c))
- **choice-matrix:** Add c2-scorecard and row details [choice-matrix-2] ([9d85fe0](https://github.com/code2nguyen/web-components/commit/9d85fe0))
- **choice-matrix:** Add c2-input-matrix and c2-record-merge [choice-matrix-1] ([e80c421](https://github.com/code2nguyen/web-components/commit/e80c421))
- **virtual-list:** Infinite scroll [virtual-list-1] ([e650e37](https://github.com/code2nguyen/web-components/commit/e650e37))
- **view-options:** Saved views [view-options-1] ([7eb7fce](https://github.com/code2nguyen/web-components/commit/7eb7fce))
- **table:** Flowsheet now column, dose grid and requirement tree examples [table-10] ([091c2a3](https://github.com/code2nguyen/web-components/commit/091c2a3))
- **table:** Bulk select menu, selection scope and page-aware selection [table-9] ([82a4cf7](https://github.com/code2nguyen/web-components/commit/82a4cf7))
- **table:** C2-allocation-grid variant, cellPart, goal tree and gradebook examples [table-8] ([860e320](https://github.com/code2nguyen/web-components/commit/860e320))
- **table:** C2-flowsheet variant; table variants audit and rule ([f220904](https://github.com/code2nguyen/web-components/commit/f220904))
- **table:** Flowsheet series columns and reference-range flags [table-7] ([4b28fcf](https://github.com/code2nguyen/web-components/commit/4b28fcf))
- **table:** Column filters and baseline comparisons [table-6] ([9d88c4e](https://github.com/code2nguyen/web-components/commit/9d88c4e))
- **table:** Summary-target, and line items and allocation examples [table-5] ([8078c61](https://github.com/code2nguyen/web-components/commit/8078c61))
- **table:** Status columns, tally counts and running balances [table-4] ([3564184](https://github.com/code2nguyen/web-components/commit/3564184))
- **table:** Edit cells in place with editable, loaded on the first edit [table-3] ([2154879](https://github.com/code2nguyen/web-components/commit/2154879))

### Fixes

- **tabs:** Scroll the selected tab into view instantly, as c2-tab-nav does ([8167ab1](https://github.com/code2nguyen/web-components/commit/8167ab1))
- **tabs:** Harden the overflow modes after review ([5a81511](https://github.com/code2nguyen/web-components/commit/5a81511))
- **list:** No focus entry without an enabled row; cover rows slotted from c2-select ([d45e31d](https://github.com/code2nguyen/web-components/commit/d45e31d))
- **master-detail:** Fire layout-change once with the initial layout ([2ac8667](https://github.com/code2nguyen/web-components/commit/2ac8667))
- **sass:** Show hover feedback only where a pointer can hover ([2bd1396](https://github.com/code2nguyen/web-components/commit/2bd1396))
- **list:** Defer the roving tabindex until the list is first used ([527b440](https://github.com/code2nguyen/web-components/commit/527b440))
- **citation:** Clear a card's highlight in Firefox when the pointer or focus leaves [citation-1] ([61b8ed6](https://github.com/code2nguyen/web-components/commit/61b8ed6))
- **reorder-list:** Reflect name so a list named as a property is submitted [reorder-list-1] ([c293ebc](https://github.com/code2nguyen/web-components/commit/c293ebc))
- **scroll-area:** Record the control icon slots in the slot styling audit [scroll-area-1] ([9c4a85d](https://github.com/code2nguyen/web-components/commit/9c4a85d))
- **steps:** Record the reason slot in the slot styling audit [steps-2] ([9ecce51](https://github.com/code2nguyen/web-components/commit/9ecce51))
- **details:** Close same-name panels without a c2-accordion parent ([1a542b7](https://github.com/code2nguyen/web-components/commit/1a542b7))
- **code-viewer:** Let color-scheme auto follow the page's color-scheme ([1ace0a1](https://github.com/code2nguyen/web-components/commit/1ace0a1))
- **action-bar:** Bring a hide-on-scroll bar back even without a scrollend ([a53e445](https://github.com/code2nguyen/web-components/commit/a53e445))
- **core:** Re-render localized text after hydration with the client locale ([7c20b51](https://github.com/code2nguyen/web-components/commit/7c20b51))
- **number-input:** Unit input review fixes [number-input-1] ([7b79b77](https://github.com/code2nguyen/web-components/commit/7b79b77))
- **meter:** Review fixes for c2-range-indicator and the meter header [meter-1] ([77f88d1](https://github.com/code2nguyen/web-components/commit/77f88d1))
- **steps:** Wrap header actions and shorten stage path cards after screenshot review [steps-1] ([f866a2c](https://github.com/code2nguyen/web-components/commit/f866a2c))
- **table:** Widen the selection column for the bulk select caret ([7f6c2f9](https://github.com/code2nguyen/web-components/commit/7f6c2f9))
- **table:** Flowsheet docs frontmatter, card heights and sizes ([9ab2fe8](https://github.com/code2nguyen/web-components/commit/9ab2fe8))
- **table:** Review fixes for series columns and flags ([55e5258](https://github.com/code2nguyen/web-components/commit/55e5258))
- **table:** Focus the filter without scrolling the page ([a10f12e](https://github.com/code2nguyen/web-components/commit/a10f12e))
- **table:** Readable variance mark and deltas in both themes ([e1fd043](https://github.com/code2nguyen/web-components/commit/e1fd043))

### Performance

- **list-item:** Load the settings-row behaviour lazily [list-item-2] ([9871622](https://github.com/code2nguyen/web-components/commit/9871622))
- **mcp:** Parse the installed umbrella manifest once ([d3264be](https://github.com/code2nguyen/web-components/commit/d3264be))
- **table:** Load the realtime update code only with animate-updates ([258496d](https://github.com/code2nguyen/web-components/commit/258496d))

### Improvements

- **tab-nav:** Revert "fix(tabs): scroll the selected tab into view instantly, as c2-tab-nav does" ([85e1e3c](https://github.com/code2nguyen/web-components/commit/85e1e3c))
- Revert "build: give @lit-labs/ssr the root @types/node" ([c676ba6](https://github.com/code2nguyen/web-components/commit/c676ba6))

## [1.0.26](https://github.com/code2nguyen/web-components/releases/tag/v1.0.26) — 2026-11-12

### Features

- **barcode-scanner:** Add c2-barcode-scanner ([272c3cd](https://github.com/code2nguyen/web-components/commit/272c3cd))
- **date-input:** Open a themed calendar popover with picker="calendar" ([3338cb3](https://github.com/code2nguyen/web-components/commit/3338cb3))
- **table:** Open a detail panel under a row with detail-height ([a71ebcd](https://github.com/code2nguyen/web-components/commit/a71ebcd))
- **todo-list:** Remember the selected filter tab with storage-key ([862198e](https://github.com/code2nguyen/web-components/commit/862198e))
- **notepad:** Open web addresses written on the page as links ([dfe1fde](https://github.com/code2nguyen/web-components/commit/dfe1fde))

### Fixes

- **barcode-scanner:** Keep focus, read several codes in one picture and retry a failed decoder load ([fe8e400](https://github.com/code2nguyen/web-components/commit/fe8e400))
- **date-input:** Keep the calendar's state, focus and events right when it closes ([b6a5ceb](https://github.com/code2nguyen/web-components/commit/b6a5ceb))
- **table:** Keep panel keys with their content, find closed panels in page search, name the chevron by a message ([1b075f3](https://github.com/code2nguyen/web-components/commit/1b075f3))
- **mcp:** List, search and describe the components only the installed @c2n/components knows ([44f8430](https://github.com/code2nguyen/web-components/commit/44f8430))
- **mcp:** Serve a component the installed @c2n/components added after this server was built ([410a15a](https://github.com/code2nguyen/web-components/commit/410a15a))

## [1.0.25](https://github.com/code2nguyen/web-components/releases/tag/v1.0.25) — 2026-11-12

### Breaking changes

- **state-timeline:** Give each tone and series slot its own segment label colour ([5aa2cbd](https://github.com/code2nguyen/web-components/commit/5aa2cbd))

  --c2-state-timeline__segment--color no longer applies to success and warning segments; set --c2-state-timeline__tone-success__label--color / tone-warning__label--color instead.

### Fixes

- **log-viewer:** Keep the copy button a scroll hid hidden until the pointer really moves ([5c339b7](https://github.com/code2nguyen/web-components/commit/5c339b7))
- **terminal:** Keep the screen at its end when WebKit measures our own scroll after the output grew ([4a3f1cc](https://github.com/code2nguyen/web-components/commit/4a3f1cc))
- **chart:** Keep the hidden data table from widening a scroller, and document aria-label ([e1ccbaa](https://github.com/code2nguyen/web-components/commit/e1ccbaa))
- **theme:** Map label colours that sit on fills which lighten in a dark theme ([0f3f596](https://github.com/code2nguyen/web-components/commit/0f3f596))
- **components:** Adopt modern platform patterns from the platform audit ([e63fa0a](https://github.com/code2nguyen/web-components/commit/e63fa0a))
- **dashboard:** Keep grid placement off the host's inline style ([33a7016](https://github.com/code2nguyen/web-components/commit/33a7016))
- **color-area:** Place the thumb in percent and shrink to its container ([a28986a](https://github.com/code2nguyen/web-components/commit/a28986a))

### Docs site & examples

- **gallery:** Fix contrast, overflow and registration found by the gallery audit ([0619a85](https://github.com/code2nguyen/web-components/commit/0619a85))

## [1.0.24](https://github.com/code2nguyen/web-components/releases/tag/v1.0.24) — 2026-11-11

### Features

- **form:** Add c2-form-list, a repeatable group of fields ([89c6b01](https://github.com/code2nguyen/web-components/commit/89c6b01))
- **filter-builder:** Add a rule builder of nested AND/OR groups behind `groups` ([58e8430](https://github.com/code2nguyen/web-components/commit/58e8430))
- **highlight:** Add c2-find-bar, a find bar that drives c2-highlight ([2963681](https://github.com/code2nguyen/web-components/commit/2963681))
- **banner:** Add a callout presentation for in-content admonitions ([35e9759](https://github.com/code2nguyen/web-components/commit/35e9759))
- **tree:** Add reorderable rows with drag, keyboard moves and max-depth ([28650f5](https://github.com/code2nguyen/web-components/commit/28650f5))
- **scheduler:** Pending events, background bands and a summary row for absence calendars ([3a7d741](https://github.com/code2nguyen/web-components/commit/3a7d741))
- **description-list:** Compare values with highlight, differences-only and a selectable column ([c256638](https://github.com/code2nguyen/web-components/commit/c256638))
- **import-mapper:** Add c2-import-mapper ([24e4688](https://github.com/code2nguyen/web-components/commit/24e4688))
- **camera-capture:** Add c2-camera-capture, a camera viewfinder for documents, cards and faces ([c092bce](https://github.com/code2nguyen/web-components/commit/c092bce))
- **pivot-table:** Add computed value columns and per-group sign inversion for financial statements ([5754a27](https://github.com/code2nguyen/web-components/commit/5754a27))
- **list-item:** Add current rows and the c2-list-group companion for navigation lists ([7d263c1](https://github.com/code2nguyen/web-components/commit/7d263c1))
- **date-selector:** Add single and multiple modes, marked dates and renderDay ([f03b301](https://github.com/code2nguyen/web-components/commit/f03b301))
- **recurrence-editor:** Add c2-recurrence-editor with RRULE and cron output ([ff6c5e1](https://github.com/code2nguyen/web-components/commit/ff6c5e1))
- **month-picker:** Add quarters, half-years, a fiscal start and a period stepper ([0cb1cce](https://github.com/code2nguyen/web-components/commit/0cb1cce))
- **table:** Add tree rows through children-field [table-1] ([a5a05c9](https://github.com/code2nguyen/web-components/commit/a5a05c9))

### Fixes

- **camera-capture:** Judge movement only between new frames, and draw no default under a filled slot ([4dfc7d7](https://github.com/code2nguyen/web-components/commit/4dfc7d7))
- **form:** Document c2-form-list's change event, audit its slots, add a Default gallery card ([f1cbc4e](https://github.com/code2nguyen/web-components/commit/f1cbc4e))
- **form:** Document c2-form-list change event, Default gallery card and slot audit ([f459e89](https://github.com/code2nguyen/web-components/commit/f459e89))
- **camera-capture:** Notice a camera that ends in Firefox, and keep slotted screens out of WebKit's fallback ([cfe1263](https://github.com/code2nguyen/web-components/commit/cfe1263))
- **highlight:** Record the c2-find-bar actions slot in the slot styling audit ([698e6e3](https://github.com/code2nguyen/web-components/commit/698e6e3))
- **form:** Narrow c2-form-list to form controls and match FormData ([d5d3a95](https://github.com/code2nguyen/web-components/commit/d5d3a95))
- **highlight:** Address review findings on c2-find-bar ([35478fc](https://github.com/code2nguyen/web-components/commit/35478fc))
- **filter-builder:** Record the then slot in the slot styling audit ([e8c7b0c](https://github.com/code2nguyen/web-components/commit/e8c7b0c))
- **import-mapper:** Match a file written in markup and fill the container ([5eadab8](https://github.com/code2nguyen/web-components/commit/5eadab8))
- **list-item:** Record c2-list-group slots in the slot styling audit ([1c819b6](https://github.com/code2nguyen/web-components/commit/1c819b6))
- **tree:** Serialize keyboard moves and harden reordering edge cases ([2a258fc](https://github.com/code2nguyen/web-components/commit/2a258fc))
- **month-picker:** Name a page of fiscal years once, in its title ([bf7f5a1](https://github.com/code2nguyen/web-components/commit/bf7f5a1))
- **banner:** Key the callout on a class and render actions once ([214249e](https://github.com/code2nguyen/web-components/commit/214249e))
- **recurrence-editor:** Address review findings ([640d7d2](https://github.com/code2nguyen/web-components/commit/640d7d2))
- **description-list:** Keep single-value items under differences-only, read the first number ([08439c6](https://github.com/code2nguyen/web-components/commit/08439c6))
- **recurrence-editor:** Wrap rows on narrow widths, dim only own parts when disabled ([129f72e](https://github.com/code2nguyen/web-components/commit/129f72e))
- **pivot-table:** Flip a record once across inverted groups, allow chained computed values ([0d19eac](https://github.com/code2nguyen/web-components/commit/0d19eac))
- **list-item:** Keep suffix controls out of the group's button, and review fixes ([0392530](https://github.com/code2nguyen/web-components/commit/0392530))
- **table:** Name the expanded-rows converter and refresh generated types [table-1] ([e03f414](https://github.com/code2nguyen/web-components/commit/e03f414))

### Docs site & examples

- **ui:** Add AI-era article series ([f9477ae](https://github.com/code2nguyen/web-components/commit/f9477ae))

## [1.0.23](https://github.com/code2nguyen/web-components/releases/tag/v1.0.23) — 2026-11-07

### Features

- **angle-slider, keypad, signature-pad:** Add c2-angle-slider, c2-keypad and c2-signature-pad ([5ce8d3b](https://github.com/code2nguyen/web-components/commit/5ce8d3b))
- Add c2-marquee, c2-device-frame and c2-beam ([202defa](https://github.com/code2nguyen/web-components/commit/202defa))

### Fixes

- **theme:** Derive on-surface-variant-strong from the two text roles ([70aff81](https://github.com/code2nguyen/web-components/commit/70aff81))
- **theme, comment-thread:** Resolve the two open component feedback entries ([22caad7](https://github.com/code2nguyen/web-components/commit/22caad7))
- **keypad:** Measure a long amount to fit it, instead of estimating digit widths ([e13d656](https://github.com/code2nguyen/web-components/commit/e13d656))
- **angle-slider, keypad, signature-pad:** Address cubic review findings ([bb12b32](https://github.com/code2nguyen/web-components/commit/bb12b32))
- **keypad:** Fit the landing preview in its card ([b1e0961](https://github.com/code2nguyen/web-components/commit/b1e0961))
- **angle-slider, keypad, signature-pad:** Address code review findings ([0961c96](https://github.com/code2nguyen/web-components/commit/0961c96))
- **flow:** Read the hover card's status line in the secondary text colour ([5fdede2](https://github.com/code2nguyen/web-components/commit/5fdede2))
- **flow:** Draw the hover card's status line in readable text ([3ef59db](https://github.com/code2nguyen/web-components/commit/3ef59db))
- **marquee:** Make the strip a tab stop only when it has something to scroll ([9b2ee1d](https://github.com/code2nguyen/web-components/commit/9b2ee1d))
- **stat:** Hide the icon box and description line when they are empty ([a0aac2d](https://github.com/code2nguyen/web-components/commit/a0aac2d))
- **marquee:** Take keyboard focus under reduced motion ([685c18b](https://github.com/code2nguyen/web-components/commit/685c18b))
- **marquee, beam, device-frame:** Fix Firefox and WebKit CI, address review comments ([2634c56](https://github.com/code2nguyen/web-components/commit/2634c56))
- **device-frame:** Keep device sizes in shrink-to-fit containers; fix(marquee): match server markup when hydrating ([42c1bd1](https://github.com/code2nguyen/web-components/commit/42c1bd1))

### Docs site & examples

- **examples:** Keep the footer's link column a navigation landmark ([1de574c](https://github.com/code2nguyen/web-components/commit/1de574c))
- **examples:** Address cubic's review of the marketing site ([f5f0952](https://github.com/code2nguyen/web-components/commit/f5f0952))
- **examples:** Address code review findings in the marketing site ([3475196](https://github.com/code2nguyen/web-components/commit/3475196))
- **examples:** Keep the testimonial loops full and the hand-off heading whole ([2d172a4](https://github.com/code2nguyen/web-components/commit/2d172a4))
- **examples:** Centre the rotating hero word on its own line ([3e41591](https://github.com/code2nguyen/web-components/commit/3e41591))
- **examples:** Add the Wayline marketing site, an Astro example app ([d9d5e77](https://github.com/code2nguyen/web-components/commit/d9d5e77))

## [1.0.22](https://github.com/code2nguyen/web-components/releases/tag/v1.0.22) — 2026-11-06

### Features

- **chart:** Add c2-bullet-chart, c2-boxplot-chart and c2-sunburst-chart ([41ab6f1](https://github.com/code2nguyen/web-components/commit/41ab6f1))
- **video-player:** Add c2-video-player ([c83ab72](https://github.com/code2nguyen/web-components/commit/c83ab72))
- **audio-player:** Add c2-audio-player ([bf16724](https://github.com/code2nguyen/web-components/commit/bf16724))
- **image-compare:** Add c2-image-compare ([39cd49b](https://github.com/code2nguyen/web-components/commit/39cd49b))
- **file-browser:** Add c2-file-browser ([96ec235](https://github.com/code2nguyen/web-components/commit/96ec235))
- **terminal, change-review:** Add c2-terminal and c2-change-review ([803a66a](https://github.com/code2nguyen/web-components/commit/803a66a))
- **quick-time-menu:** Add c2-quick-time-menu ([a015071](https://github.com/code2nguyen/web-components/commit/a015071))
- **scheduler:** Add c2-scheduler ([fa20683](https://github.com/code2nguyen/web-components/commit/fa20683))
- **form-field:** Let a control write its own bounds in the range message ([031e1c5](https://github.com/code2nguyen/web-components/commit/031e1c5))
- **duration-input:** Add c2-duration-input ([52217cd](https://github.com/code2nguyen/web-components/commit/52217cd))

### Fixes

- **floating-panel:** Keep overflowing dock lines inside the boundary; release the minimap art when it is turned off ([0a98ed1](https://github.com/code2nguyen/web-components/commit/0a98ed1))
- **pan-zoom:** Pan by the pointer's travel since the drag started; test(floating-panel,mind-map): keep drags inside the window, dispatch the copy event ([637734a](https://github.com/code2nguyen/web-components/commit/637734a))
- **mind-map:** Colour syntax only, sides resolved on one-sided maps, unfold-then-edit selects its topic, posinset in drawing order ([1873ffd](https://github.com/code2nguyen/web-components/commit/1873ffd))
- **floating-panel:** Docked panels share the dock line or wrap upward instead of leaving the boundary ([f9c808c](https://github.com/code2nguyen/web-components/commit/f9c808c))
- **floating-panel:** A panel at its CSS place stays inside its boundary and shrinks to fit it ([6c904bc](https://github.com/code2nguyen/web-components/commit/6c904bc))
- **pan-zoom:** The minimap copies content through a display: contents wrapper; the floor-plan card opens on the meeting rooms ([707ccbc](https://github.com/code2nguyen/web-components/commit/707ccbc))
- **pan-zoom, mind-map:** Keep a width in a flex or centring parent; gallery boxes take the card width ([2fd3ce8](https://github.com/code2nguyen/web-components/commit/2fd3ce8))
- **chart:** Bullet band names translate per band count, bands below min no longer use up the five, markers follow the entry kind ([be2908a](https://github.com/code2nguyen/web-components/commit/be2908a))
- **chart:** Sunburst keeps the author's root, refocuses the group it left and reads lengths in any unit ([29ae202](https://github.com/code2nguyen/web-components/commit/29ae202))
- **chart:** Boxplot reads rem lengths as pixels and keeps unlabelled rows apart ([777c26d](https://github.com/code2nguyen/web-components/commit/777c26d))
- **chart:** Bullet bands follow the theme in dark mode; a horizontal boxplot's unit no longer covers the first tick ([7c0dd04](https://github.com/code2nguyen/web-components/commit/7c0dd04))
- **audio-player, video-player:** A player starting to load is not a failed one ([065d515](https://github.com/code2nguyen/web-components/commit/065d515))
- **video-player:** A very narrow player drops the big play and mute buttons ([71d7fb6](https://github.com/code2nguyen/web-components/commit/71d7fb6))
- **audio-player:** Address the code review and the narrow gallery cards ([7c4f3de](https://github.com/code2nguyen/web-components/commit/7c4f3de))
- **video-player:** Address the code review and the empty gallery cards ([0ca1d35](https://github.com/code2nguyen/web-components/commit/0ca1d35))
- **image-compare:** One change per drag in hover mode; cache the percent format ([b52ee7b](https://github.com/code2nguyen/web-components/commit/b52ee7b))
- **file-browser:** A right-click menu still waiting for the button no longer opens late ([9b64836](https://github.com/code2nguyen/web-components/commit/9b64836))
- **terminal:** See text selected in the output in WebKit and Firefox too ([e2052d0](https://github.com/code2nguyen/web-components/commit/e2052d0))
- **file-browser, terminal:** Fixes from the docs screenshot review ([7ff0b80](https://github.com/code2nguyen/web-components/commit/7ff0b80))
- **terminal, file-browser, change-review:** Address the code review ([28bc133](https://github.com/code2nguyen/web-components/commit/28bc133))

### Improvements

- Revert "chore: remove the cubic review config" ([ad56917](https://github.com/code2nguyen/web-components/commit/ad56917))
- Revert "ci(release): stop labelling the version PR skip-review for cubic" ([fe4ee24](https://github.com/code2nguyen/web-components/commit/fe4ee24))

## [1.0.21](https://github.com/code2nguyen/web-components/releases/tag/v1.0.21) — 2026-11-04

### Features

- **address-field:** Add c2-address-field with Google Places and Mapbox providers ([528cdac](https://github.com/code2nguyen/web-components/commit/528cdac))
- **image-annotator:** Add c2-image-annotator ([c9cc25b](https://github.com/code2nguyen/web-components/commit/c9cc25b))
- **pivot-table:** Add c2-pivot-table ([3eead84](https://github.com/code2nguyen/web-components/commit/3eead84))
- **barcode, transcript, chart:** Add c2-barcode, c2-transcript and c2-radial-bar-chart ([9597086](https://github.com/code2nguyen/web-components/commit/9597086))
- **text-effect, backdrop, celebration:** Regenerate the bundle, catalogs and framework types ([466adda](https://github.com/code2nguyen/web-components/commit/466adda))
- **text-effect, backdrop, celebration:** Add the motion components ([8bdb09f](https://github.com/code2nguyen/web-components/commit/8bdb09f))
- **video-grid:** Size from the width when no height is set, and regenerate the bundle and catalogs ([835cbe4](https://github.com/code2nguyen/web-components/commit/835cbe4))
- **video-grid, video-tile, audio-visualizer:** Add call-screen media components ([1d9ff0e](https://github.com/code2nguyen/web-components/commit/1d9ff0e))

### Fixes

- **address-field:** Keep the validity anchor out of focus ([1c33f36](https://github.com/code2nguyen/web-components/commit/1c33f36))
- **address-field:** Anchor validity on a plain element, not a part's host ([9988bef](https://github.com/code2nguyen/web-components/commit/9988bef))
- **pivot-table, image-annotator, address-field:** Code review fixes ([03f8c7b](https://github.com/code2nguyen/web-components/commit/03f8c7b))
- **image-annotator, pivot-table:** Read an image loaded before hydration; swatch ring; wrap the field list ([19e81bf](https://github.com/code2nguyen/web-components/commit/19e81bf))
- **address-field, pivot-table:** Describe disabled; expose pivot() to the tests through the scenario page ([be7c21b](https://github.com/code2nguyen/web-components/commit/be7c21b))
- **transcript:** A reader's scroll pauses following until it comes to rest ([c98d673](https://github.com/code2nguyen/web-components/commit/c98d673))
- **chart:** Draw radial ring names only once the plot is measured, so hydration matches ([6488a76](https://github.com/code2nguyen/web-components/commit/6488a76))
- **chart:** Set radial ring names along each ring's arc ([1ab997b](https://github.com/code2nguyen/web-components/commit/1ab997b))
- **barcode, transcript, chart:** Shrink barcodes in grid tracks, keep match text dark, never truncate ring names ([754d7aa](https://github.com/code2nguyen/web-components/commit/754d7aa))
- **chart, barcode, transcript:** Draw radial tracks, keep barcodes dark on white, review fixes ([816c48f](https://github.com/code2nguyen/web-components/commit/816c48f))
- **chart, transcript:** List the radial bar chart in the manifest and tolerate non-array segments ([cb690a5](https://github.com/code2nguyen/web-components/commit/cb690a5))
- **text-effect, backdrop, celebration:** Address review findings (WIP, tests pending) ([92b349e](https://github.com/code2nguyen/web-components/commit/92b349e))
- **notepad:** Count the image block's padding toward its whole rules ([66d3b0a](https://github.com/code2nguyen/web-components/commit/66d3b0a))
- **audio-visualizer:** Pull every analyser through a muted path to the speakers ([fe8e51c](https://github.com/code2nguyen/web-components/commit/fe8e51c))
- **video-tile, audio-visualizer:** Keep the avatar clear of the name pill on small tiles, and soften the thinking orb ([8a35bf3](https://github.com/code2nguyen/web-components/commit/8a35bf3))
- **video-grid:** Match the server's render on hydration, and size and read tiles through a wrapper ([4ed9964](https://github.com/code2nguyen/web-components/commit/4ed9964))
- **video-grid, video-tile, audio-visualizer:** Address review findings ([f211aa5](https://github.com/code2nguyen/web-components/commit/f211aa5))

## [1.0.20](https://github.com/code2nguyen/web-components/releases/tag/v1.0.20) — 2026-11-03

### Fixes

- **breadcrumb:** Re-measure when an item changes width after the trail was measured ([997fca6](https://github.com/code2nguyen/web-components/commit/997fca6))
- **comment-thread:** Keep the add button of a comment without reactions in its header ([e5ab7b4](https://github.com/code2nguyen/web-components/commit/e5ab7b4))
- **components:** Resolve the open component feedback ([712908f](https://github.com/code2nguyen/web-components/commit/712908f))

## [1.0.19](https://github.com/code2nguyen/web-components/releases/tag/v1.0.19) — 2026-11-03

### Features

- **quantity-picker:** Add c2-quantity-picker and c2-quantity ([220ad08](https://github.com/code2nguyen/web-components/commit/220ad08))
- **payment-card, promo-code-field:** Add c2-payment-card and c2-promo-code-field ([77098f3](https://github.com/code2nguyen/web-components/commit/77098f3))
- **order-book, fx-converter:** Add c2-order-book and c2-fx-converter ([7a514ee](https://github.com/code2nguyen/web-components/commit/7a514ee))
- **scroll-area, in-view, scroll-progress:** Add c2-scroll-area, c2-in-view and c2-scroll-progress (sources) ([786a4c3](https://github.com/code2nguyen/web-components/commit/786a4c3))
- **wheel-picker, share-sheet:** Add c2-wheel-picker and c2-share-sheet (sources) ([3737e53](https://github.com/code2nguyen/web-components/commit/3737e53))
- **comment-thread, selection-toolbar:** Add c2-comment-thread and c2-selection-toolbar (sources) ([5996b54](https://github.com/code2nguyen/web-components/commit/5996b54))
- **time-slot-picker, card-input:** Add c2-time-slot-picker and c2-card-input; date-strip gets disabled-dates and range-change (sources) ([ad7076a](https://github.com/code2nguyen/web-components/commit/ad7076a))
- **month-picker, date-strip:** Generated files, theme pairs, reveal the picked day ([e97e500](https://github.com/code2nguyen/web-components/commit/e97e500))
- **month-picker, date-strip:** Add c2-month-picker and c2-date-strip (sources) ([f55def6](https://github.com/code2nguyen/web-components/commit/f55def6))

### Fixes

- **payment-card:** Stop the copy button's events, which carry the copied number, at the card ([26afab8](https://github.com/code2nguyen/web-components/commit/26afab8))
- **payment-card, promo-code-field, quantity-picker:** Code review ([09cbd69](https://github.com/code2nguyen/web-components/commit/09cbd69))
- **quantity-picker, payment-card, promo-code-field:** Hydration in the docs site, Button imports, generated files ([925cbd7](https://github.com/code2nguyen/web-components/commit/925cbd7))
- **quantity-picker, promo-code-field:** singular/plural nouns instead of one/other, prop docs, Quantity import in the docs ([af349d4](https://github.com/code2nguyen/web-components/commit/af349d4))
- **order-book:** Focus a clicked row, so the tab stop follows in WebKit ([c721dcc](https://github.com/code2nguyen/web-components/commit/c721dcc))
- Code review of c2-order-book and c2-fx-converter ([6ee3442](https://github.com/code2nguyen/web-components/commit/6ee3442))
- Screenshot review of c2-order-book and c2-fx-converter ([1107757](https://github.com/code2nguyen/web-components/commit/1107757))
- **order-book, fx-converter:** Literal event names, prop docs, and a best-price loop for deep books ([4760f35](https://github.com/code2nguyen/web-components/commit/4760f35))
- **scroll-progress:** A visible track by default, so the bar shows before any scroll ([7ad3029](https://github.com/code2nguyen/web-components/commit/7ad3029))
- **scroll-progress, in-view:** Follow only a real scroll area's viewport; a load-more snippet that stops at the last page ([92395a9](https://github.com/code2nguyen/web-components/commit/92395a9))
- **scroll-area, in-view, scroll-progress:** Address code review findings ([540da3f](https://github.com/code2nguyen/web-components/commit/540da3f))
- **share-sheet:** Render the same on the server and in the browser's first pass ([0aec68c](https://github.com/code2nguyen/web-components/commit/0aec68c))
- **share-sheet:** Offer nothing, not even the copy field, for a link that is not http(s) ([88e8aa2](https://github.com/code2nguyen/web-components/commit/88e8aa2))
- **comment-thread:** Transparent quote background for dark mode, shorter reply box ([c74523b](https://github.com/code2nguyen/web-components/commit/c74523b))
- **comment-thread, selection-toolbar:** Name events literally, slot audit entries, local test types ([d32a41e](https://github.com/code2nguyen/web-components/commit/d32a41e))
- **selection-toolbar:** Treat focus inside a form-associated component as a form field ([b6827de](https://github.com/code2nguyen/web-components/commit/b6827de))
- **card-input, time-slot-picker:** Fixes from the docs screenshot review ([d341f7c](https://github.com/code2nguyen/web-components/commit/d341f7c))
- **month-picker, date-strip:** Review and screenshot fixes ([802f620](https://github.com/code2nguyen/web-components/commit/802f620))

## [1.0.18](https://github.com/code2nguyen/web-components/releases/tag/v1.0.18) — 2026-10-27

### Features

- **facet-list, notification-center:** Wire the docs app and build graph ([1f6694f](https://github.com/code2nguyen/web-components/commit/1f6694f))
- **facet-list, notification-center:** Add c2-facet-list and c2-notification-center (sources) ([bd7a8f5](https://github.com/code2nguyen/web-components/commit/bd7a8f5))
- **bar-list, choice-matrix:** Add c2-bar-list and c2-choice-matrix ([e98504e](https://github.com/code2nguyen/web-components/commit/e98504e))
- **emoji-picker, reaction-bar:** Add c2-emoji-picker and c2-reaction-bar ([1fa1a6e](https://github.com/code2nguyen/web-components/commit/1fa1a6e))
- **tool-call, citation:** Add c2-tool-call and c2-citation ([e17ba64](https://github.com/code2nguyen/web-components/commit/e17ba64))
- **distribution-bar:** Add c2-distribution-bar, one 100% stacked bar of a breakdown ([9130143](https://github.com/code2nguyen/web-components/commit/9130143))
- **chart:** Add c2-waterfall-chart and c2-treemap-chart ([256aa0c](https://github.com/code2nguyen/web-components/commit/256aa0c))
- **loading-overlay:** Add c2-loading-overlay for regions that refresh in place ([1024e78](https://github.com/code2nguyen/web-components/commit/1024e78))
- **secret-field:** Add c2-secret-field for API keys and other secrets ([fd1712e](https://github.com/code2nguyen/web-components/commit/fd1712e))
- **toggletip:** Add c2-toggletip, a help bubble opened by a press ([7a654aa](https://github.com/code2nguyen/web-components/commit/7a654aa))
- **meter:** Add c2-meter for measurements inside a known range ([7979b8b](https://github.com/code2nguyen/web-components/commit/7979b8b))
- **visually-hidden:** Add c2-visually-hidden for screen-reader-only content ([0023c21](https://github.com/code2nguyen/web-components/commit/0023c21))

### Fixes

- **facet-list, notification-center:** Keep hidden facet actions from shortening labels, wrap the inbox header ([21c65cb](https://github.com/code2nguyen/web-components/commit/21c65cb))
- **bar-list, choice-matrix:** Fit the diverging labels and the scale card ([83637d0](https://github.com/code2nguyen/web-components/commit/83637d0))
- **bar-list, choice-matrix:** Fixes from the screenshot review ([ba24f28](https://github.com/code2nguyen/web-components/commit/ba24f28))
- **bar-list, choice-matrix:** Address review findings ([c4ddd0a](https://github.com/code2nguyen/web-components/commit/c4ddd0a))
- **emoji-picker:** Shrink the category icons with a narrow picker ([5846e4e](https://github.com/code2nguyen/web-components/commit/5846e4e))
- **emoji-picker:** Fit the grid and the categories to the picker's width ([09bc186](https://github.com/code2nguyen/web-components/commit/09bc186))
- **distribution-bar:** Fill the bar whatever the values add up to, and hover one part at a time ([58dcd16](https://github.com/code2nguyen/web-components/commit/58dcd16))
- **chart:** Address review findings on the waterfall and treemap charts ([288adc9](https://github.com/code2nguyen/web-components/commit/288adc9))
- **loading-overlay:** Announce reliably, server-render safely, keep the scrim on top ([c214136](https://github.com/code2nguyen/web-components/commit/c214136))
- **generator:** Register the umbrella devDependency when scaffolding ([44a23a9](https://github.com/code2nguyen/web-components/commit/44a23a9))
- **toggletip:** Announce reliably, keep Escape to itself, survive a move ([7d1626b](https://github.com/code2nguyen/web-components/commit/7d1626b))
- **meter:** Match native meter boundaries, chart palette and fitted segments ([d56cd67](https://github.com/code2nguyen/web-components/commit/d56cd67))
- **visually-hidden:** Keep focusable="false" hidden and tidy the examples ([edc1eb4](https://github.com/code2nguyen/web-components/commit/edc1eb4))
- **float-button:** Keep a tapped hover dial open on iOS Safari ([afc37b7](https://github.com/code2nguyen/web-components/commit/afc37b7))

## [1.0.17](https://github.com/code2nguyen/web-components/releases/tag/v1.0.17) — 2026-10-25

### Breaking changes

- **mermaid:** Make mermaid an optional peer dependency ([f2f741d](https://github.com/code2nguyen/web-components/commit/f2f741d))

  apps that draw Mermaid diagrams (c2-mermaid, or mermaid fences in c2-markdown) must install mermaid themselves: npm install mermaid.

### Features

- **sticky:** Add c2-sticky and share stuck detection with c2-header ([2f11f4f](https://github.com/code2nguyen/web-components/commit/2f11f4f))
- **notepad, page-editor:** A web image pasted from another page is copied through imageUpload, or keeps its address when the site refuses ([18b9a19](https://github.com/code2nguyen/web-components/commit/18b9a19))
- **list:** Swipe rows only with the opt-in swipeable attribute ([6796ba4](https://github.com/code2nguyen/web-components/commit/6796ba4))
- **menubar:** Add c2-menubar and c2-menubar-menu ([461fbe9](https://github.com/code2nguyen/web-components/commit/461fbe9))
- **swipe-action:** Keyboard shortcuts for actions, and swipe rows in a c2-list ([9934148](https://github.com/code2nguyen/web-components/commit/9934148))
- **float-button:** Add c2-float-button, a floating action button with a speed dial ([16dc67c](https://github.com/code2nguyen/web-components/commit/16dc67c))
- **master-detail:** Add c2-master-detail ([c598bf9](https://github.com/code2nguyen/web-components/commit/c598bf9))
- **overflow-list:** Add c2-overflow-list, a row that folds what does not fit into a More menu ([e311172](https://github.com/code2nguyen/web-components/commit/e311172))
- **swipe-action:** Add c2-swipe-action, a list row that swipes to reveal actions ([ba25011](https://github.com/code2nguyen/web-components/commit/ba25011))
- **table-of-contents:** Add c2-table-of-contents ([ad10dab](https://github.com/code2nguyen/web-components/commit/ad10dab))
- **bottom-nav:** Add c2-bottom-nav, the mobile tab bar ([4bebaae](https://github.com/code2nguyen/web-components/commit/4bebaae))
- **save-bar:** Add c2-save-bar for unsaved form changes ([e51666d](https://github.com/code2nguyen/web-components/commit/e51666d))
- **app-shell:** Add c2-app-shell, c2-app-shell-toggle and c2-page-header ([c203eb1](https://github.com/code2nguyen/web-components/commit/c203eb1))
- **sheet:** Add swipe-close and content-sized sheets ([1704b8c](https://github.com/code2nguyen/web-components/commit/1704b8c))
- **chart:** Add c2-sankey-chart, flows between stages ([918804f](https://github.com/code2nguyen/web-components/commit/918804f))
- **rich-text-editor:** Add c2-rich-text-editor, a compact formatted-text field ([81992ec](https://github.com/code2nguyen/web-components/commit/81992ec))
- **chart:** Add c2-depth-chart, cumulative order-book depth around the mid price ([bd6cd99](https://github.com/code2nguyen/web-components/commit/bd6cd99))
- **countdown:** Add c2-countdown ([98847f9](https://github.com/code2nguyen/web-components/commit/98847f9))
- **org-chart:** Add c2-org-chart, a hierarchy drawn as connected cards ([49d6ebe](https://github.com/code2nguyen/web-components/commit/49d6ebe))
- **status-light:** Add c2-status-light ([65ba1ab](https://github.com/code2nguyen/web-components/commit/65ba1ab))

### Fixes

- **sticky:** Track scrollers rendered late, body scrollers and content growth ([66cc51e](https://github.com/code2nguyen/web-components/commit/66cc51e))
- **app-shell:** A navigationOpened set before the first measurement wins over the side default ([4a8ecff](https://github.com/code2nguyen/web-components/commit/4a8ecff))
- **swipe-action:** Measure flick speed over the last 100ms, and keep the CDP touch test to Chromium ([caf21af](https://github.com/code2nguyen/web-components/commit/caf21af))
- **page-header:** Defer resize work a frame and render the derived parent link only without a slotted one ([3f68600](https://github.com/code2nguyen/web-components/commit/3f68600))
- **overflow-list:** Settle in a declarative shadow root and copy wrapped icons ([80f9f85](https://github.com/code2nguyen/web-components/commit/80f9f85))
- **menu:** Read a deferred-hydration shadow root in connectedCallback ([817a506](https://github.com/code2nguyen/web-components/commit/817a506))
- **swipe-action:** Address code review findings ([32d4f2a](https://github.com/code2nguyen/web-components/commit/32d4f2a))
- **menubar:** Keyboard into a hovered menu, one tab stop after SSR and disabled changes ([18902e5](https://github.com/code2nguyen/web-components/commit/18902e5))
- **table-of-contents:** Tolerate whole-pixel scrolling in WebKit ([22a6c75](https://github.com/code2nguyen/web-components/commit/22a6c75))
- **page-header:** Fill the width, refold on late upgrades, docs screenshots pass ([679fbf3](https://github.com/code2nguyen/web-components/commit/679fbf3))
- **master-detail:** Address review findings ([2d788ea](https://github.com/code2nguyen/web-components/commit/2d788ea))
- **list:** Find a row's c2-list-item inside wrappers, past whitespace and nested wrappers ([f05ae0f](https://github.com/code2nguyen/web-components/commit/f05ae0f))
- **bottom-nav:** Find items inside wrapper elements and fill the bar's width ([fafa7e8](https://github.com/code2nguyen/web-components/commit/fafa7e8))
- **menu:** Skip the trigger lookup while server rendering ([0a49c15](https://github.com/code2nguyen/web-components/commit/0a49c15))
- **app-shell:** Address review of the shell and page header ([faa839d](https://github.com/code2nguyen/web-components/commit/faa839d))
- **save-bar:** Keep the message at the start of a full-width bar and Save solid while saving ([74632dd](https://github.com/code2nguyen/web-components/commit/74632dd))
- **sheet:** Tighten swipe-close grab area, flick and handle placement ([50c3cfc](https://github.com/code2nguyen/web-components/commit/50c3cfc))
- **chart:** Keep sankey outside labels inside the plot ([89d8bc3](https://github.com/code2nguyen/web-components/commit/89d8bc3))
- **chart:** Draw the depth chart's mid label inside its pill, in both themes ([a3e1b97](https://github.com/code2nguyen/web-components/commit/a3e1b97))
- **page-editor, rich-text-editor:** Refuse links that browsers read as javascript: ([7fa1799](https://github.com/code2nguyen/web-components/commit/7fa1799))
- **chart:** Address review findings on c2-sankey-chart ([e6224e2](https://github.com/code2nguyen/web-components/commit/e6224e2))
- **chart:** Address depth chart review findings ([22180af](https://github.com/code2nguyen/web-components/commit/22180af))
- **rich-text-editor:** Keep the linked text highlighted while the link popover is open ([284e811](https://github.com/code2nguyen/web-components/commit/284e811))
- **rich-text-editor:** Describe its parts' slots and cover it in the FormData suite ([078de5b](https://github.com/code2nguyen/web-components/commit/078de5b))
- **rich-text-editor:** Document attributes and slots, add its dependencies to the lockfile ([6298a93](https://github.com/code2nguyen/web-components/commit/6298a93))
- **status-light:** Keep the pulse ring and icon dot right in every state ([f65f438](https://github.com/code2nguyen/web-components/commit/f65f438))
- **mermaid:** Keep the loader's error when mermaid cannot be loaded ([539eafe](https://github.com/code2nguyen/web-components/commit/539eafe))
- **table:** Isolate the grid viewport rather than the host ([c5e5901](https://github.com/code2nguyen/web-components/commit/c5e5901))
- **table:** Keep pinned and sticky cells' stacking inside the table ([56e92ce](https://github.com/code2nguyen/web-components/commit/56e92ce))

### Performance

- **chart:** Keep the depth chart's messages out of the shared chunk ([84493b3](https://github.com/code2nguyen/web-components/commit/84493b3))
- **components:** Write the merged custom-elements.json without indentation ([c380723](https://github.com/code2nguyen/web-components/commit/c380723))

### Docs site & examples

- **examples:** Make Log Lens tabs and shortcuts respond after a file loads ([9b3b541](https://github.com/code2nguyen/web-components/commit/9b3b541))

## [1.0.16](https://github.com/code2nguyen/web-components/releases/tag/v1.0.16) — 2026-10-23

### Features

- **sheet:** Style the body's scrollbar through CSS variables ([ae63bcc](https://github.com/code2nguyen/web-components/commit/ae63bcc))
- **page-editor, notepad:** Paste, drop, copy and resize images ([ef0edcb](https://github.com/code2nguyen/web-components/commit/ef0edcb))
- **split-panel:** Style the panels' scrollbars through CSS variables ([39010c0](https://github.com/code2nguyen/web-components/commit/39010c0))

### Fixes

- **flow:** A node being dragged shows the closed hand ([dd1a939](https://github.com/code2nguyen/web-components/commit/dd1a939))
- **page-editor:** A table's frame and outline end with its last column ([e98a300](https://github.com/code2nguyen/web-components/commit/e98a300))
- **page-editor, notepad:** Images pasted, copied and resized hold up across apps and edits ([2298461](https://github.com/code2nguyen/web-components/commit/2298461))
- **flow:** A node shows the default cursor, not the pointer, over its title and rows ([85071e9](https://github.com/code2nguyen/web-components/commit/85071e9))
- **action-bar:** No scrollbar on a container the content just fills, open or closed ([74b73f3](https://github.com/code2nguyen/web-components/commit/74b73f3))

## [1.0.15](https://github.com/code2nguyen/web-components/releases/tag/v1.0.15) — 2026-10-23

### Breaking changes

- **mask-input:** Search only the group choices when fitting a mask ([33f0a38](https://github.com/code2nguyen/web-components/commit/33f0a38))

  `[` and `]` in a mask now wrap an optional group; write `\[` and `\]` for literal brackets.

### Features

- **search-field:** Escape="none" leaves Escape to the container ([fc7dfb6](https://github.com/code2nguyen/web-components/commit/fc7dfb6))
- **tree-select:** Add c2-tree-select, a form-associated dropdown over c2-tree ([336b902](https://github.com/code2nguyen/web-components/commit/336b902))
- **log-viewer:** Add a keyboard active entry and entry-activate ([9393fad](https://github.com/code2nguyen/web-components/commit/9393fad))
- **tour:** Skip-delay waits before a skipped tour autostarts again ([bada9cd](https://github.com/code2nguyen/web-components/commit/bada9cd))
- **tour:** Skip-limit sets how many skips turn autostart off ([eaf0eb7](https://github.com/code2nguyen/web-components/commit/eaf0eb7))
- **tour:** Remember progress in localStorage, autostart and a Skip button ([0b40df5](https://github.com/code2nguyen/web-components/commit/0b40df5))
- **image-cropper:** Add c2-image-cropper ([bbbd1f6](https://github.com/code2nguyen/web-components/commit/bbbd1f6))
- **tour:** Add c2-tour guided product tour ([f63ea8d](https://github.com/code2nguyen/web-components/commit/f63ea8d))
- **log-viewer:** Keyboard active entry with entry-activate, and Ctrl/Command+F find ([c44a50b](https://github.com/code2nguyen/web-components/commit/c44a50b))
- **time-range-picker:** Add c2-time-range-picker ([27cc778](https://github.com/code2nguyen/web-components/commit/27cc778))
- **split-button:** Add c2-split-button, a main action with a caret menu of alternatives ([93f243a](https://github.com/code2nguyen/web-components/commit/93f243a))
- **menu:** Let a split button mark rows as choices without writing their attributes ([fb533ed](https://github.com/code2nguyen/web-components/commit/fb533ed))
- **chart:** Add annotations, markers at an x value and shaded x ranges ([a0e8ea4](https://github.com/code2nguyen/web-components/commit/a0e8ea4))
- **button, link-button:** Add selected states for the new shadow and border variables ([0cdbb34](https://github.com/code2nguyen/web-components/commit/0cdbb34))
- **link-button:** Add --c2-link-button__container--border and its hover state ([fdcab5f](https://github.com/code2nguyen/web-components/commit/fdcab5f))
- **button:** Add --c2-button__container--box-shadow and its hover state ([f67e8e1](https://github.com/code2nguyen/web-components/commit/f67e8e1))
- **log-viewer:** Add scrollToStart() and an entry-click event ([0a5060a](https://github.com/code2nguyen/web-components/commit/0a5060a))
- **mask-input:** Add optional groups anywhere in a mask ([73c085a](https://github.com/code2nguyen/web-components/commit/73c085a))

### Fixes

- **chart:** Skip filtered ticks when sizing a value axis ([9e0e190](https://github.com/code2nguyen/web-components/commit/9e0e190))
- **gantt:** Cap beside-labels at their side's room, and pick the roomier side ([845e00c](https://github.com/code2nguyen/web-components/commit/845e00c))
- **search-field:** Escape that closes the recent searches does not reach the container ([aec537b](https://github.com/code2nguyen/web-components/commit/aec537b))
- **core:** A blank string assigned to a Number property unsets it ([a799cb5](https://github.com/code2nguyen/web-components/commit/a799cb5))
- **tree-select:** Address review findings ([1398fa5](https://github.com/code2nguyen/web-components/commit/1398fa5))
- **kanban:** Keep an empty lane's hint under its header ([7401528](https://github.com/code2nguyen/web-components/commit/7401528))
- **gantt:** Keep labels beside short bars inside the timeline ([b4bbf24](https://github.com/code2nguyen/web-components/commit/b4bbf24))
- **chart:** Size value axes to their widest label, warn when the plot collapses ([214846b](https://github.com/code2nguyen/web-components/commit/214846b))
- **core:** Parse a numeric string assigned to a Number property ([07ef5f4](https://github.com/code2nguyen/web-components/commit/07ef5f4))
- **tour:** Code-review findings ([6c237b9](https://github.com/code2nguyen/web-components/commit/6c237b9))
- **log-viewer:** Leave the copy area selectable, as before ([237c91f](https://github.com/code2nguyen/web-components/commit/237c91f))
- **log-viewer:** Cross-browser keyboard, selection and copy-cell fixes ([8c7d89e](https://github.com/code2nguyen/web-components/commit/8c7d89e))
- **image-cropper:** Cancel interrupted drags, fit authored crops to aspect-ratio ([c658b60](https://github.com/code2nguyen/web-components/commit/c658b60))
- **image-cropper:** No focus ring on the selection after a pointer drag ([e93951b](https://github.com/code2nguyen/web-components/commit/e93951b))
- **log-viewer:** Address review findings on keyboard and find ([f76aaff](https://github.com/code2nguyen/web-components/commit/f76aaff))
- **time-range-picker:** Centre the zoom icon and shorten same-day labels ([2df9ba3](https://github.com/code2nguyen/web-components/commit/2df9ba3))
- **chart:** Address review findings on annotations ([c1fdca5](https://github.com/code2nguyen/web-components/commit/c1fdca5))
- **split-button:** Address code review findings ([0f674c1](https://github.com/code2nguyen/web-components/commit/0f674c1))
- **log-viewer:** Keep scrollToStart() instant and pinned, ignore drag clicks ([f196699](https://github.com/code2nguyen/web-components/commit/f196699))
- **button-group:** Keep app-wide button shadows off segmented items ([74c3dc2](https://github.com/code2nguyen/web-components/commit/74c3dc2))
- **theme:** Keep color-scheme outside the theme layer ([90ea833](https://github.com/code2nguyen/web-components/commit/90ea833))
- **theme:** Ship tokens.css and base.css in the c2n-theme cascade layer ([ae2e2ae](https://github.com/code2nguyen/web-components/commit/ae2e2ae))
- **action-bar:** Stack the count above the actions on a phone ([6163d17](https://github.com/code2nguyen/web-components/commit/6163d17))
- **action-bar:** Keep the actions on one line on narrow screens ([0e5dca1](https://github.com/code2nguyen/web-components/commit/0e5dca1))

### Performance

- **tree-select:** Skip the host's own value attribute in the row observer, build the row index once per render ([6aa21ea](https://github.com/code2nguyen/web-components/commit/6aa21ea))

### Improvements

- Revert "feat(log-viewer): add a keyboard active entry and entry-activate" ([943cb70](https://github.com/code2nguyen/web-components/commit/943cb70))

### Docs site & examples

- **ui:** Swiss cross logo built from the four brand-colour parts ([7e1baac](https://github.com/code2nguyen/web-components/commit/7e1baac))
- **examples:** Close workbench code-review findings ([3603d4a](https://github.com/code2nguyen/web-components/commit/3603d4a))
- **examples:** Visual pass on the close workbench against the mockups ([2a9e52f](https://github.com/code2nguyen/web-components/commit/2a9e52f))
- **examples:** Carry the close workbench mockups into the SvelteKit app ([5573d37](https://github.com/code2nguyen/web-components/commit/5573d37))
- **examples:** Address code review findings on the Angular orders admin ([67a9f74](https://github.com/code2nguyen/web-components/commit/67a9f74))
- **examples:** Add a SvelteKit month-end close workbench ([df462f5](https://github.com/code2nguyen/web-components/commit/df462f5))
- **examples:** Address code review findings on the Vue support inbox ([19ed825](https://github.com/code2nguyen/web-components/commit/19ed825))
- **examples:** Address code review findings on the React trading dashboard ([560d58d](https://github.com/code2nguyen/web-components/commit/560d58d))
- **examples:** Relative times, highlighted search and a validated reply in the Vue support inbox ([c6d799d](https://github.com/code2nguyen/web-components/commit/c6d799d))
- **examples:** Order ticket, action bar and formatted totals in the React trading dashboard ([36b9024](https://github.com/code2nguyen/web-components/commit/36b9024))
- **examples:** Display popover and split-button bulk actions in the Angular orders admin ([e3f05e6](https://github.com/code2nguyen/web-components/commit/e3f05e6))

## [1.0.14](https://github.com/code2nguyen/web-components/releases/tag/v1.0.14) — 2026-10-21

### Features

- **chart:** Add c2-chord-chart, flows between groups around a circle ([82da00f](https://github.com/code2nguyen/web-components/commit/82da00f))
- **skip-link:** Add c2-skip-link, a "Skip to main content" link ([4212ef4](https://github.com/code2nguyen/web-components/commit/4212ef4))
- **table:** Focus() moves focus to the roving cell ([2b1960e](https://github.com/code2nguyen/web-components/commit/2b1960e))
- **action-bar:** Add c2-action-bar, a floating bar for the current selection ([0cd87d5](https://github.com/code2nguyen/web-components/commit/0cd87d5))
- **view-options:** Add c2-view-options, the Display popover of a collection ([c94932c](https://github.com/code2nguyen/web-components/commit/c94932c))

### Fixes

- **skip-link:** Address code review findings ([bc30804](https://github.com/code2nguyen/web-components/commit/bc30804))
- **table:** Focus() waits only before the first render, and keeps its options ([ee48bb8](https://github.com/code2nguyen/web-components/commit/ee48bb8))
- **view-options:** Do not query the light DOM while server rendering ([d5b1368](https://github.com/code2nguyen/web-components/commit/d5b1368))
- **select:** Pick an option from the keyboard and return focus to the trigger ([749738d](https://github.com/code2nguyen/web-components/commit/749738d))
- **view-options:** Render the Display button beside the trigger slot, not as its fallback ([e2c72e5](https://github.com/code2nguyen/web-components/commit/e2c72e5))
- **view-options:** Leave the Display button out when a trigger is slotted ([9b0dfc7](https://github.com/code2nguyen/web-components/commit/9b0dfc7))
- **view-options:** Cap the panel height, stack the ordering levels and outline secondary buttons ([4a92b80](https://github.com/code2nguyen/web-components/commit/4a92b80))
- **view-options:** Address review findings ([61a1090](https://github.com/code2nguyen/web-components/commit/61a1090))
- **view-options:** Read wrapped and server-rendered children; fix the docs imports ([add168f](https://github.com/code2nguyen/web-components/commit/add168f))

## [1.0.13](https://github.com/code2nguyen/web-components/releases/tag/v1.0.13) — 2026-10-19

### Features

- **flow:** Reorder rows by drag and drop in editable flows ([a205444](https://github.com/code2nguyen/web-components/commit/a205444))
- **chart:** Hide the heatmap key's text line by line, or draw the cells alone ([1d51e63](https://github.com/code2nguyen/web-components/commit/1d51e63))
- **flow:** Fold rows past a row limit into a "+ N more" row ([c94b3f2](https://github.com/code2nguyen/web-components/commit/c94b3f2))
- **chart:** Stand the heatmap's colour key upright beside the plot ([e76298b](https://github.com/code2nguyen/web-components/commit/e76298b))
- **chart:** Add c2-heatmap-chart, a heatmap on any two keys or a calendar ([f511824](https://github.com/code2nguyen/web-components/commit/f511824))
- **flow:** Rows with ports and crow's-foot edge ends for schema diagrams ([b069bb6](https://github.com/code2nguyen/web-components/commit/b069bb6))

### Fixes

- **flow:** Address review findings on rows, ports and reordering ([877110c](https://github.com/code2nguyen/web-components/commit/877110c))
- **chart:** Heatmap review fixes: wall-clock times, stale focus, grouped listed rows ([3679a6a](https://github.com/code2nguyen/web-components/commit/3679a6a))
- **flow:** Route row edges round other nodes, and theme the row lines ([1e1a75d](https://github.com/code2nguyen/web-components/commit/1e1a75d))

## [1.0.12](https://github.com/code2nguyen/web-components/releases/tag/v1.0.12) — 2026-10-19

### Features

- **spreadsheet:** A right-click menu of its own, and a selection hidden on blur ([c601772](https://github.com/code2nguyen/web-components/commit/c601772))
- **page-editor:** Tables, built on c2-spreadsheet ([0d03a65](https://github.com/code2nguyen/web-components/commit/0d03a65))
- **spreadsheet:** Column names, cell styles, formula help and quick totals ([f989c94](https://github.com/code2nguyen/web-components/commit/f989c94))
- **json-form:** Publish c2-json-form in @c2n/components with docs and gallery ([7f47b3e](https://github.com/code2nguyen/web-components/commit/7f47b3e))
- **json-form:** Rebuild on JSON Schema with UI-schema layouts, markup fields and renderers ([316b518](https://github.com/code2nguyen/web-components/commit/316b518))
- **fieldset:** Add c2-fieldset ([d4fa97d](https://github.com/code2nguyen/web-components/commit/d4fa97d))
- **form:** Add c2-form with submit validation, an error summary and dirty tracking ([c87c557](https://github.com/code2nguyen/web-components/commit/c87c557))
- **form-field:** Add c2-form-field, a label, hint and error wrapper for any control ([f731908](https://github.com/code2nguyen/web-components/commit/f731908))
- **relative-time:** Add min-unit to stop counting below a unit ([db8914d](https://github.com/code2nguyen/web-components/commit/db8914d))

### Fixes

- **page-editor:** A web page's lines pasted as one paragraph become blocks of their own ([6c334b0](https://github.com/code2nguyen/web-components/commit/6c334b0))
- **page-editor:** A table hides its selection through the sheet's hide-selection-on-blur ([8ddec0a](https://github.com/code2nguyen/web-components/commit/8ddec0a))
- **page-editor:** Type the test's editor by its value, so test:type-check passes ([3c59936](https://github.com/code2nguyen/web-components/commit/3c59936))
- **json-form:** Leave a nested object absent when no default fills it ([d47a49c](https://github.com/code2nguyen/web-components/commit/d47a49c))
- **json-form:** Connect fields parsed before the form, and polish the layout ([ec86ddc](https://github.com/code2nguyen/web-components/commit/ec86ddc))
- **button-group:** Move the role onto an inner wrapper while a form field wraps the group ([f9cf120](https://github.com/code2nguyen/web-components/commit/f9cf120))
- **button-group:** Describe the group by text as well as by reference ([37ad2ac](https://github.com/code2nguyen/web-components/commit/37ad2ac))

### Docs site & examples

- **ui:** Reveal gallery previews per card instead of after every module loads ([3f705e5](https://github.com/code2nguyen/web-components/commit/3f705e5))

## [1.0.11](https://github.com/code2nguyen/web-components/releases/tag/v1.0.11) — 2026-10-17

### Fixes

- **components:** Reflect name on form-associated elements ([e4c61a9](https://github.com/code2nguyen/web-components/commit/e4c61a9))

## [1.0.10](https://github.com/code2nguyen/web-components/releases/tag/v1.0.10) — 2026-10-17

### Features

- **diff-viewer:** Add c2-diff-viewer, a read-only line diff of two texts ([21867d1](https://github.com/code2nguyen/web-components/commit/21867d1))
- **spreadsheet:** Delete rows and columns, and answer c2-context-menu ([b882856](https://github.com/code2nguyen/web-components/commit/b882856))
- **spreadsheet:** Insert rows and columns, and grow the sheet on paste ([71c86d7](https://github.com/code2nguyen/web-components/commit/71c86d7))
- **spreadsheet:** Resize columns by dragging the header edge ([10936be](https://github.com/code2nguyen/web-components/commit/10936be))
- **format-date:** Add c2-format-date ([c9d1cbc](https://github.com/code2nguyen/web-components/commit/c9d1cbc))
- **format-number:** Add c2-format-number for locale number, currency, percent, compact and byte formatting ([9f84219](https://github.com/code2nguyen/web-components/commit/9f84219))
- **highlight:** Add c2-highlight to mark the parts of a text that match a query ([9efb47d](https://github.com/code2nguyen/web-components/commit/9efb47d))
- **mask-input:** Add c2-mask-input for pattern masks (IBAN, tax ID, postcode) ([49d611d](https://github.com/code2nguyen/web-components/commit/49d611d))
- **date-time-picker:** Add c2-date-time-picker with calendar, time and time zone ([6ba7975](https://github.com/code2nguyen/web-components/commit/6ba7975))
- **money-input:** Add c2-money-input, a currency amount field that stores minor units ([04ca971](https://github.com/code2nguyen/web-components/commit/04ca971))

### Fixes

- **mask-input:** Fire change on blur and Enter in Firefox too ([0ac1dba](https://github.com/code2nguyen/web-components/commit/0ac1dba))
- **highlight:** Match the server-rendered slot on the first hydrated render ([76606ea](https://github.com/code2nguyen/web-components/commit/76606ea))

### Docs site & examples

- **ui:** Fit the date-time-picker gallery cards in two columns ([2d60918](https://github.com/code2nguyen/web-components/commit/2d60918))

## [1.0.9](https://github.com/code2nguyen/web-components/releases/tag/v1.0.9) — 2026-10-14

### Features

- Localize built-in text, float the to-do list's customize panel, give the page editor Notion's look ([61bfe13](https://github.com/code2nguyen/web-components/commit/61bfe13))
- **spreadsheet:** Add c2-spreadsheet, a small editable grid with basic formulas ([9493378](https://github.com/code2nguyen/web-components/commit/9493378))

### Fixes

- **spreadsheet:** Fit gallery and docs examples, draw the focus ring around the frame ([8c11e17](https://github.com/code2nguyen/web-components/commit/8c11e17))

### Docs site & examples

- **docs:** Give c2-modal's open its description back; the built-in text is English ([c4c9e4b](https://github.com/code2nguyen/web-components/commit/c4c9e4b))

## [1.0.8](https://github.com/code2nguyen/web-components/releases/tag/v1.0.8) — 2026-10-10

### Features

- **markdown:** Add c2-markdown, a safe markdown renderer that streams ([7af032a](https://github.com/code2nguyen/web-components/commit/7af032a))
- **mermaid:** Add c2-mermaid, themed and sandboxed Mermaid diagrams ([7dc060e](https://github.com/code2nguyen/web-components/commit/7dc060e))
- **math:** Add c2-math, TeX rendered as native MathML with Temml ([cc28f16](https://github.com/code2nguyen/web-components/commit/cc28f16))
- **image:** Add c2-image with placeholder, fallback, click-to-load and preview ([2e6cd8e](https://github.com/code2nguyen/web-components/commit/2e6cd8e))
- **streaming-text:** Add c2-streaming-text and the shared stream-reveal controller ([13de7cc](https://github.com/code2nguyen/web-components/commit/13de7cc))
- **query-input:** Add a key-less field offered after a bare colon ([41213cf](https://github.com/code2nguyen/web-components/commit/41213cf))

### Fixes

- **image:** Name the host of an absolute URL only, so a server-rendered click-to-load image hydrates ([d03335d](https://github.com/code2nguyen/web-components/commit/d03335d))
- **phone-input:** Keep the page from scrolling when the country picker opens ([badc0cd](https://github.com/code2nguyen/web-components/commit/badc0cd))
- **umbrella:** Stop checking the index entry against a fixed size budget ([5a58d00](https://github.com/code2nguyen/web-components/commit/5a58d00))

### Docs site & examples

- **ui:** Load the streaming-text and markdown demo scripts on their docs pages ([8590347](https://github.com/code2nguyen/web-components/commit/8590347))
- **ui:** Keep the GitHub link in the header on small screens ([8b14cba](https://github.com/code2nguyen/web-components/commit/8b14cba))

## [1.0.7](https://github.com/code2nguyen/web-components/releases/tag/v1.0.7) — 2026-10-09

### Features

- **flow:** Edges attach to the side of a node they were drawn from ([714a307](https://github.com/code2nguyen/web-components/commit/714a307))
- **flow:** Fit-min-zoom keeps a fitted flow readable ([80663e7](https://github.com/code2nguyen/web-components/commit/80663e7))
- **masonry:** Min-rows and min-cols bound how small a user can resize a tile ([a76ec6c](https://github.com/code2nguyen/web-components/commit/a76ec6c))
- **query-input:** Show key:value filters as c2-chip elements that switch off and on or are removed ([6ae81ab](https://github.com/code2nguyen/web-components/commit/6ae81ab))
- **phone-input:** Add --c2-phone-input__country--display to hide the country prefix ([bf5cf93](https://github.com/code2nguyen/web-components/commit/bf5cf93))
- **state-timeline:** Quiet baseline, row summaries and a shared time line ([8422ffa](https://github.com/code2nguyen/web-components/commit/8422ffa))
- **popconfirm:** Style c2-popconfirm as a tooltip bubble with an arrow ([55579b6](https://github.com/code2nguyen/web-components/commit/55579b6))
- **key-value-editor:** Add view mode and locked keys ([6395686](https://github.com/code2nguyen/web-components/commit/6395686))
- **query-input:** Draw key:value terms as chips; reopen suggestions when the caret moves ([655efd7](https://github.com/code2nguyen/web-components/commit/655efd7))
- **phone-input:** A single allowed country is a fixed prefix with no picker ([76324c7](https://github.com/code2nguyen/web-components/commit/76324c7))
- **confirm-dialog:** Add c2-confirm-dialog with a promise-based confirm() ([7e2a0d7](https://github.com/code2nguyen/web-components/commit/7e2a0d7))
- **state-timeline:** Add c2-state-timeline ([49a13a4](https://github.com/code2nguyen/web-components/commit/49a13a4))
- **popconfirm:** Add c2-popconfirm, an "Are you sure?" popup anchored to its trigger ([1f60cfd](https://github.com/code2nguyen/web-components/commit/1f60cfd))
- **query-input:** Add c2-query-input, a key:value query field with highlighting and suggestions ([fe7c0a5](https://github.com/code2nguyen/web-components/commit/fe7c0a5))
- **trace-waterfall:** Add c2-trace-waterfall, a span tree with offset duration bars on one time axis ([bcb8081](https://github.com/code2nguyen/web-components/commit/bcb8081))
- **key-value-editor:** Add c2-key-value-editor ([ef13328](https://github.com/code2nguyen/web-components/commit/ef13328))
- **phone-input:** Add c2-phone-input, a phone field with a country picker and an E.164 value ([ee63d69](https://github.com/code2nguyen/web-components/commit/ee63d69))
- **relative-time:** Add c2-relative-time ([24028dc](https://github.com/code2nguyen/web-components/commit/24028dc))
- **password-field:** Add c2-password-field, a password input with reveal toggle, strength meter and requirements checklist ([a90a06f](https://github.com/code2nguyen/web-components/commit/a90a06f))
- **checkbox:** Add c2-checkbox-group ([78b67b9](https://github.com/code2nguyen/web-components/commit/78b67b9))

### Fixes

- **flow:** Delete removes an edge selected by a click when focus was outside the flow ([d2a3e7a](https://github.com/code2nguyen/web-components/commit/d2a3e7a))
- **query-input:** Keep the icon and clear button in place while the chips wrap ([a425221](https://github.com/code2nguyen/web-components/commit/a425221))
- **trace-waterfall:** Fit narrow containers and keep every duration label readable ([d014f28](https://github.com/code2nguyen/web-components/commit/d014f28))
- **state-timeline:** Fill the container and drop labels from narrow segments ([7150ba2](https://github.com/code2nguyen/web-components/commit/7150ba2))
- **phone-input:** Fit narrow columns, rank name-prefix search matches first, darken the calling code ([63e3746](https://github.com/code2nguyen/web-components/commit/63e3746))

### Docs site & examples

- **ui:** Open the confirm-dialog examples by id, since each c2-* in an MDX fence is its own island ([8fea850](https://github.com/code2nguyen/web-components/commit/8fea850))
- **ui:** Alias the share-2 icon import as FeatherShare_2 in the todo-list docs ([0a69d86](https://github.com/code2nguyen/web-components/commit/0a69d86))

## [1.0.6](https://github.com/code2nguyen/web-components/releases/tag/v1.0.6) — 2026-10-08

### Features

- **todo-list:** Editable heading and actions-placement ([f0c979a](https://github.com/code2nguyen/web-components/commit/f0c979a))
- **filter-builder:** Add c2-filter-builder ([4087141](https://github.com/code2nguyen/web-components/commit/4087141))
- **description-list:** Bold column names that can be restyled or removed ([7b7b942](https://github.com/code2nguyen/web-components/commit/7b7b942))
- **truncate:** Add c2-truncate, text clamped to N lines with a Show more button ([a26ebca](https://github.com/code2nguyen/web-components/commit/a26ebca))
- **description-list:** Several values per label, aligned in columns that stack on small screens ([da431fd](https://github.com/code2nguyen/web-components/commit/da431fd))
- **chip-group:** Add c2-chip-group, a row of chips or badges that collapses overflow into +N ([ca766ce](https://github.com/code2nguyen/web-components/commit/ca766ce))
- **chip:** Add c2-chip-part for chips made of interactive segments ([6bfc0ad](https://github.com/code2nguyen/web-components/commit/6bfc0ad))
- **json-viewer:** Add c2-json-viewer, a collapsible, searchable JSON tree with copy-path ([4d63d3c](https://github.com/code2nguyen/web-components/commit/4d63d3c))
- **description-list:** Add c2-description-list, read-only label and value pairs for detail pages ([a183ea2](https://github.com/code2nguyen/web-components/commit/a183ea2))

### Fixes

- **autocomplete:** Fill the input with the row's label, not its index, when there is no item-key ([3b7b916](https://github.com/code2nguyen/web-components/commit/3b7b916))
- **autocomplete:** Hide the header and footer only when the list would drop below its minimum ([88a7097](https://github.com/code2nguyen/web-components/commit/88a7097))
- **autocomplete:** Hide the header and footer when the panel has little room ([a4578c3](https://github.com/code2nguyen/web-components/commit/a4578c3))
- **json-viewer:** Address review findings and Firefox failures ([748fc36](https://github.com/code2nguyen/web-components/commit/748fc36))
- **table:** Give flexible columns a minimum width ([955d886](https://github.com/code2nguyen/web-components/commit/955d886))
- **chip-group:** Register chip and badge, and keep them direct children on the docs site ([3d951a2](https://github.com/code2nguyen/web-components/commit/3d951a2))
- **chip:** Keep framework comment markers out of the remove button name ([0675843](https://github.com/code2nguyen/web-components/commit/0675843))
- **description-list:** Render the empty dash the same on the server and the client ([6a70a91](https://github.com/code2nguyen/web-components/commit/6a70a91))
- **working-indicator:** Keep the glyph off iOS emoji and slow its frames ([5363090](https://github.com/code2nguyen/web-components/commit/5363090))

### Performance

- **json-viewer:** Render only the lines in view so large documents stay fast ([1109f8d](https://github.com/code2nguyen/web-components/commit/1109f8d))

### Docs site & examples

- **ui:** Show the autocomplete examples' selection below the field ([94ede91](https://github.com/code2nguyen/web-components/commit/94ede91))
- **ui:** Scope example styles by frame so tag-led selectors apply ([de420c3](https://github.com/code2nguyen/web-components/commit/de420c3))
- **ui:** Scope chip usage styles so the avatar prefix is sized ([129392b](https://github.com/code2nguyen/web-components/commit/129392b))
- **ui:** Remove a chip in the chip examples when its remove button is clicked ([2b6ea3b](https://github.com/code2nguyen/web-components/commit/2b6ea3b))

## [1.0.5](https://github.com/code2nguyen/web-components/releases/tag/v1.0.5) — 2026-10-07

### Features

- **flow:** A node's shape, its own colours and an icon ([d07b331](https://github.com/code2nguyen/web-components/commit/d07b331))
- **menu:** C2-menu-row, a line of small choices such as swatches, walked with the arrow keys ([46cc332](https://github.com/code2nguyen/web-components/commit/46cc332))
- Icon slots size Phosphor icons as they size Feather ones ([1081584](https://github.com/code2nguyen/web-components/commit/1081584))
- **toast:** Action-placement="end" puts the action in line with the message ([ffc5b31](https://github.com/code2nguyen/web-components/commit/ffc5b31))
- **masonry:** Pinned tiles stay first, an actions slot beside the move handle, and a move-handle element of the app's own ([7b763a9](https://github.com/code2nguyen/web-components/commit/7b763a9))
- **theme:** Cool navy dark palette and fainter notepad rules on dark paper ([e55dd48](https://github.com/code2nguyen/web-components/commit/e55dd48))
- **notepad:** Add actions-placement to put the actions slot after the Paper and Tear off buttons ([77e789c](https://github.com/code2nguyen/web-components/commit/77e789c))
- **masonry:** Resize columns and rows together from a tile's bottom-right corner ([491bc80](https://github.com/code2nguyen/web-components/commit/491bc80))

### Fixes

- **flow:** A drawn node's connection cue wins over its status colour, and its focus ring has its own variables ([71297f7](https://github.com/code2nguyen/web-components/commit/71297f7))
- Review follow-ups on details, toast, masonry and overlay ([14bec95](https://github.com/code2nguyen/web-components/commit/14bec95))
- **flow:** Diamond labels stay inside the shape, drawn shapes take the status colours and a focus ring on their outline, and edges meet a slanted node's sides ([b51b3ad](https://github.com/code2nguyen/web-components/commit/b51b3ad))
- **menu:** A menu that is one row steps through it, rows never wrap, the checked choice shows keyboard focus, and a moved or relabelled choice keeps its name ([c6e89dc](https://github.com/code2nguyen/web-components/commit/c6e89dc))
- **overlay:** Reposition on the next frame after the first placement, so a growing surface never loops its ResizeObserver ([acf26d2](https://github.com/code2nguyen/web-components/commit/acf26d2))
- **notepad:** The toolbar takes the paper's colour, and the caret stays the height of the writing ([80fd6f7](https://github.com/code2nguyen/web-components/commit/80fd6f7))
- **details:** Content that arrives while opening slides open without a jump ([fde69c7](https://github.com/code2nguyen/web-components/commit/fde69c7))

### Improvements

- **theme:** Restore the zinc dark palette ([e7bea59](https://github.com/code2nguyen/web-components/commit/e7bea59))

## [1.0.4](https://github.com/code2nguyen/web-components/releases/tag/v1.0.4) — 2026-10-06

### Features

- **indicator:** Add c2-indicator, a dot or count pinned to an edge of any element ([c510627](https://github.com/code2nguyen/web-components/commit/c510627))
- **chip:** Add c2-chip, a selectable and removable chip for filters and choices ([b6c13a1](https://github.com/code2nguyen/web-components/commit/b6c13a1))
- **search-field:** Add c2-search-field, a search box with debounce, clear, shortcut hint and recent searches ([723b679](https://github.com/code2nguyen/web-components/commit/723b679))

### Fixes

- **indicator:** Keep the pulse behind the text, hide invalid counts, dot on the server ([6efab77](https://github.com/code2nguyen/web-components/commit/6efab77))
- **list-item:** Recognise menu item checkbox/radio and input widget roles as row content ([862ff18](https://github.com/code2nguyen/web-components/commit/862ff18))
- **list-item:** Count nested component controls and keep keyboard activation in disabled rows ([9fb0d49](https://github.com/code2nguyen/web-components/commit/9fb0d49))
- **list-item:** Let controls inside a row keep their own click and key events ([3a92bb7](https://github.com/code2nguyen/web-components/commit/3a92bb7))
- **chip:** Keep the label text current and free of icon text, compose change ([9700da9](https://github.com/code2nguyen/web-components/commit/9700da9))
- **reorder-list:** Theme the list in dark mode ([ed008c9](https://github.com/code2nguyen/web-components/commit/ed008c9))
- **inline-edit, flow:** Resize the fallback field outside the ResizeObserver callback, test the middle placement on empty canvas ([9ea8665](https://github.com/code2nguyen/web-components/commit/9ea8665))
- **mcp:** Skip regex literals and JSX elements when masking comments in expressions ([ae7bbd8](https://github.com/code2nguyen/web-components/commit/ae7bbd8))
- **inline-edit, reorder-list:** Regrow the fallback field on width changes, keep focus when the focused item leaves the list ([3f3726a](https://github.com/code2nguyen/web-components/commit/3f3726a))
- **mcp:** Budget every JSON list, mask comments inside expressions, anchor c2n-ignore ranges, file new tags under their family ([9e7eaf5](https://github.com/code2nguyen/web-components/commit/9e7eaf5))
- **search-field:** Escape on the recent-searches Clear button closes the panel ([9c01cfa](https://github.com/code2nguyen/web-components/commit/9c01cfa))
- **search-field:** Address review: keyboard-reachable Clear, history-key switch, reset dedupe ([e9452ba](https://github.com/code2nguyen/web-components/commit/e9452ba))
- **components:** Tighten slot observers in breadcrumb and reorder-list, guard assignSlot, clamp the gantt tooltip ([70392fb](https://github.com/code2nguyen/web-components/commit/70392fb))
- **inline-edit:** Address release review: disabled form state, non-bubbling editor change, focus and multiline fallbacks ([3380f07](https://github.com/code2nguyen/web-components/commit/3380f07))
- **reorder-list:** Read slotted children safely while server rendering ([8ad28cd](https://github.com/code2nguyen/web-components/commit/8ad28cd))
- **mcp:** Address release review of validate_markup, installed-tag discovery and the skill installer ([8470830](https://github.com/code2nguyen/web-components/commit/8470830))
- **flow:** Forget the last focused node when focus leaves from the toolbar, and only the visible toolbar refuses a drop ([f849fc7](https://github.com/code2nguyen/web-components/commit/f849fc7))

### Docs site & examples

- **ui:** Mark the current example nav link with selected, give Discord its own header class and a footer link ([41e05e5](https://github.com/code2nguyen/web-components/commit/41e05e5))

## [1.0.3](https://github.com/code2nguyen/web-components/releases/tag/v1.0.3) — 2026-10-06

### Features

- **inline-edit:** Add c2-inline-edit, click-to-edit text with any control as the editor ([22223c6](https://github.com/code2nguyen/web-components/commit/22223c6))
- **mcp:** Add validate_markup and the c2n-mcp validate CLI and hook ([252c2b8](https://github.com/code2nguyen/web-components/commit/252c2b8))
- **skill:** Make agents use c2-* elements instead of native HTML by default ([6243645](https://github.com/code2nguyen/web-components/commit/6243645))
- **flow:** DragNewNode() drags a new node onto the canvas from a toolbar button ([ce024d2](https://github.com/code2nguyen/web-components/commit/ce024d2))
- **flow:** No-double-click-add, and addNode() places the node where it is easy to see ([673a841](https://github.com/code2nguyen/web-components/commit/673a841))

### Fixes

- **mcp:** Read TYPE and SLOT case-insensitively, and reject onDblClick in JSX ([6477b8c](https://github.com/code2nguyen/web-components/commit/6477b8c))
- **inline-edit:** Address review: keep vetoed blur drafts, close on disable, reflect name ([cd077b9](https://github.com/code2nguyen/web-components/commit/cd077b9))
- **mcp:** Check on* handlers and tighten validate_markup's exemptions ([d1c2980](https://github.com/code2nguyen/web-components/commit/d1c2980))
- **mcp:** Address second review of validate_markup ([39126f8](https://github.com/code2nguyen/web-components/commit/39126f8))
- **breadcrumb:** Follow slot changes on existing children under manual assignment ([25843fc](https://github.com/code2nguyen/web-components/commit/25843fc))
- **gantt:** Hide the tooltip without popover support, batch its placement ([b767f3e](https://github.com/code2nguyen/web-components/commit/b767f3e))
- **flow:** A new-node drag released over the toolbar drops nothing ([45a03ba](https://github.com/code2nguyen/web-components/commit/45a03ba))
- **flow:** AddNode() from the toolbar goes beside the node the keyboard was on ([6fbac4e](https://github.com/code2nguyen/web-components/commit/6fbac4e))
- **mcp:** Address review of validate_markup ([3d822b3](https://github.com/code2nguyen/web-components/commit/3d822b3))
- **gantt:** Keep the tooltip whole and the task list above scrolled bars ([104d0b2](https://github.com/code2nguyen/web-components/commit/104d0b2))
- **mcp:** Do not flag border-radius on a c2 host, and check .mdx files ([40a4d8b](https://github.com/code2nguyen/web-components/commit/40a4d8b))
- **components:** Assign item slots by hand instead of writing slot on children ([d8bc79c](https://github.com/code2nguyen/web-components/commit/d8bc79c))
- **skill:** Limit the c2-table default to data grids and cover AGENTS.md re-install ([57af24d](https://github.com/code2nguyen/web-components/commit/57af24d))
- **week-planner:** One pair of arrows on a narrow dated planner ([b756f13](https://github.com/code2nguyen/web-components/commit/b756f13))

### Docs site & examples

- **ui:** Use the non-expiring Discord invite ([d85471c](https://github.com/code2nguyen/web-components/commit/d85471c))
- **ui:** Set the Discord invite link ([3e88130](https://github.com/code2nguyen/web-components/commit/3e88130))
- **ui:** Link the c2n-webcomponents Discord from the site header ([e13bab8](https://github.com/code2nguyen/web-components/commit/e13bab8))
- **ui:** Tone instead of variant on c2-badge, no size on c2-button in the table gallery ([8a0c810](https://github.com/code2nguyen/web-components/commit/8a0c810))
- **examples:** Replace no-op c2 attributes and slots found by c2n-mcp validate ([4df79c8](https://github.com/code2nguyen/web-components/commit/4df79c8))

## [1.0.2](https://github.com/code2nguyen/web-components/releases/tag/v1.0.2) — 2026-10-05

### Fixes

- **log-viewer:** Recognize the scroll event echoing a clamped tail write ([b4ffda7](https://github.com/code2nguyen/web-components/commit/b4ffda7))
- **log-viewer:** Bound append renders by time in tests and on disconnect ([85fc73c](https://github.com/code2nguyen/web-components/commit/85fc73c))
- **log-viewer:** Throttle append renders by time instead of animation frames ([e2d19cf](https://github.com/code2nguyen/web-components/commit/e2d19cf))
- **log-viewer:** Stay on the latest entry when an app replaces its snapshot ([2969b92](https://github.com/code2nguyen/web-components/commit/2969b92))
- **log-viewer:** Keep realtime appends responsive with frame-coalesced updates ([ac66641](https://github.com/code2nguyen/web-components/commit/ac66641))

## [1.0.1](https://github.com/code2nguyen/web-components/releases/tag/v1.0.1) — 2026-10-05

### Fixes

- **pagination:** Read document focus only once it has left the pagination ([49ae73e](https://github.com/code2nguyen/web-components/commit/49ae73e))
- **pagination:** Leave focus that a page-change handler moved elsewhere ([6c1de80](https://github.com/code2nguyen/web-components/commit/6c1de80))
- **gantt:** Keep the initial scroll for the render after hydration ([f288de1](https://github.com/code2nguyen/web-components/commit/f288de1))
- **pagination:** Keep keyboard focus when Next or Previous disables itself ([7d9c9ca](https://github.com/code2nguyen/web-components/commit/7d9c9ca))
- **gantt:** Match the server's empty frame while hydrating ([e35b99e](https://github.com/code2nguyen/web-components/commit/e35b99e))
- **kanban:** Readable over-limit count in both themes ([4e5eaba](https://github.com/code2nguyen/web-components/commit/4e5eaba))
- **components:** Import isServer from lit so the bundle keeps it external ([4ea7ea9](https://github.com/code2nguyen/web-components/commit/4ea7ea9))

### Docs site & examples

- **ui:** Give the week-planner Dated week today header a dark-mode colour ([c4e8d9d](https://github.com/code2nguyen/web-components/commit/c4e8d9d))
- **ui:** Pair the log-viewer border and icon-button danger fallback for dark mode ([f8f2015](https://github.com/code2nguyen/web-components/commit/f8f2015))
- **ui:** Address review findings on the light-dark() gallery pairs ([6ad6019](https://github.com/code2nguyen/web-components/commit/6ad6019))
- **gallery:** Give variant colours explicit light-dark() pairs ([135a3f0](https://github.com/code2nguyen/web-components/commit/135a3f0))
- **gallery:** Theme tinted examples so they read in dark mode ([9364ff5](https://github.com/code2nguyen/web-components/commit/9364ff5))
- **gallery:** Keep the autocomplete issue-jump card dark in both themes ([8f8d84c](https://github.com/code2nguyen/web-components/commit/8f8d84c))
- **ui:** Use the color-outline-variant token in the google-map gallery ([29cc319](https://github.com/code2nguyen/web-components/commit/29cc319))

## [1.0.0](https://github.com/code2nguyen/web-components/releases/tag/v1.0.0) — 2026-10-04

### Breaking changes

- **components:** Export element subpaths without the .js extension ([5d06804](https://github.com/code2nguyen/web-components/commit/5d06804))
- **components:** Publish @c2n/components as the only component package ([9490c75](https://github.com/code2nguyen/web-components/commit/9490c75))

  `@c2n/<name>` packages are no longer published. Import `@c2n/components/<name>` instead.

- **steps, chart, avatar:** No host writes on first render ([ff2b634](https://github.com/code2nguyen/web-components/commit/ff2b634))

  - c2-step: [status=x] → :state(x); [collapsed], [last], [grouped], [has-children], [entering], [settling] → the :state() of the same name; [marker=x] → :state(marker-x). status and collapsed no longer reflect (authors may still set them), and the host no longer gets an inline --level style. c2-steps hears status changes from an internal event instead of observing the reflected attribute.
  - Charts: [data-chart-ready] → :state(ready); [data-chart-engine=x] → :state(engine-x). c2-chart-tooltip no longer sets its own hidden attribute (it did so from its constructor): :not(:state(open)).
  - c2-avatar inside c2-avatar-group: [data-c2-avatar-group-hidden] → :state(group-hidden).

  Tests gain a toHaveState matcher.
  - c2-list.padding-top-0 / .padding-bottom-0 → c2-list:state(padding-top-0) / :state(padding-bottom-0)
  - c2-list-item[joined-before] / [joined-after] (as set by c2-list) → :state(joined-before) / :state(joined-after)
  - c2-tab[selected] → c2-tab:state(selected); c2-tabs assigns tabs and the selected panel to its slots itself (manual slot assignment), so no slot attribute is written; authored slot attributes still work, and a server-rendered strip falls back to writing slot as before
  - c2-timeline-item[last] / [split] → :state(last) / :state(split)
  - c2-menu[has-trigger] → :state(has-trigger); a submenu no longer gains placement="right-start" and rows no longer gain reserve-indicator

- **text-field:** Expose state as custom states instead of host classes ([6a0de84](https://github.com/code2nguyen/web-components/commit/6a0de84))

  c2-text-field no longer adds focus-within, error, read-only and disabled classes to its own host, which made a server-rendered host differ from the hydrated one and could clobber an app's classes. Style c2-text-field:state(focus-within), :state(error), :state(read-only) and :state(disabled) instead. color-select, the one internal consumer, now uses :focus-within.

- **table:** Name cell slots by display line and report rendered rows ([7a4ff4d](https://github.com/code2nguyen/web-components/commit/7a4ff4d))

  cell-slot children are named cell:{line}:{field}, where line is the cell's display line (after sort, filter and grouping, page offset included), instead of cell:{rowKey}:{field}. Render them from range-change: detail.rows (also renderedRange.rows) lists each rendered data row as { line, key, row }. After a sort, filter or page change the same line holds another row and range-change fires again, so re-render from it. A child whose line is outside the rendered window is left unassigned, so a framework only renders the window.

  The React trading dashboard and the Next.js observability tables now render their slot children from range-change.

### Features

- **working-indicator:** Add c2-working-indicator ([4d3d1d8](https://github.com/code2nguyen/web-components/commit/4d3d1d8))
- **table:** Row-activate for keyboard and pointer, grid named from the host ([4e81bc8](https://github.com/code2nguyen/web-components/commit/4e81bc8))
- **table:** Ship useRenderedRows for React and Vue ([63ee3aa](https://github.com/code2nguyen/web-components/commit/63ee3aa))
- **core:** Raw-html helper for many-instance markup; check app CSS variables in CI ([2f0e3e9](https://github.com/code2nguyen/web-components/commit/2f0e3e9))
- **table:** Row parts, cell wrapping, rendered-range event and keys for cell controls ([0a88c2b](https://github.com/code2nguyen/web-components/commit/0a88c2b))
- **command:** Cap the whole palette with --c2-command--max-height ([7b4eec9](https://github.com/code2nguyen/web-components/commit/7b4eec9))
- **theme:** Let a component shorthand variable work under base.css ([b9ff328](https://github.com/code2nguyen/web-components/commit/b9ff328))
- **dashboard:** Named panel sizes stored with the layout ([3ba3c1c](https://github.com/code2nguyen/web-components/commit/3ba3c1c))
- **kanban:** Render cards from items through renderItem ([b1d1707](https://github.com/code2nguyen/web-components/commit/b1d1707))
- **kanban:** Add c2-kanban board ([6f72719](https://github.com/code2nguyen/web-components/commit/6f72719))
- **log-lens:** Adopt the new c2n components across every view ([99d8d9f](https://github.com/code2nguyen/web-components/commit/99d8d9f))
- **gantt:** Add @c2n/gantt, a read-only Gantt chart ([77eaf2d](https://github.com/code2nguyen/web-components/commit/77eaf2d))
- **google-map:** Add @c2n/google-map with map, marker, route and street view ([d4da6a8](https://github.com/code2nguyen/web-components/commit/d4da6a8))
- Add Log Lens, an OpenTelemetry log analyzer example in Next.js ([b0edf73](https://github.com/code2nguyen/web-components/commit/b0edf73))

### Fixes

- **code-viewer, page-editor:** A failed grammar warm-up no longer unloads the grammar ([81b4469](https://github.com/code2nguyen/web-components/commit/81b4469))
- **code-viewer, page-editor:** Compile a grammar before shiki times its first line ([f88ebe1](https://github.com/code2nguyen/web-components/commit/f88ebe1))
- **code-viewer, page-editor:** Fall back to the ES2018 regex target without the v flag ([34ef6f3](https://github.com/code2nguyen/web-components/commit/34ef6f3))
- **code-viewer, page-editor:** Pin shiki's regex target so WebKit highlights code ([5bfd084](https://github.com/code2nguyen/web-components/commit/5bfd084))
- **components:** Element-only subpaths and accurate README imports ([f1c3ce4](https://github.com/code2nguyen/web-components/commit/f1c3ce4))
- **components:** Per-module subpaths, docs and READMEs on @c2n/components ([f2234bd](https://github.com/code2nguyen/web-components/commit/f2234bd))
- **gantt:** Measure on the next frame to avoid a ResizeObserver loop ([dc87f3a](https://github.com/code2nguyen/web-components/commit/dc87f3a))
- **page-editor:** Warn when a code grammar fails to load ([2076b20](https://github.com/code2nguyen/web-components/commit/2076b20))
- **working-indicator:** Keep the label when space runs out ([987e7d1](https://github.com/code2nguyen/web-components/commit/987e7d1))
- **theme:** Define shadow-sm and reject overrides naming an unknown token ([96854f3](https://github.com/code2nguyen/web-components/commit/96854f3))
- **button:** Name the inner button from the host aria-label ([414af07](https://github.com/code2nguyen/web-components/commit/414af07))
- **overlay, hover-card:** Reposition an open popup when its offset variables change ([d83d3ef](https://github.com/code2nguyen/web-components/commit/d83d3ef))
- **chart:** Wire grid width, axis-line colour and sparkline tones; document mark variables only where drawn ([b1af6e1](https://github.com/code2nguyen/web-components/commit/b1af6e1))
- **reorder-list:** Kebab-case drag-start-threshold and auto-scroll-disabled ([31cbe93](https://github.com/code2nguyen/web-components/commit/31cbe93))
- **kanban:** Keep the dragged card under the pointer ([7809686](https://github.com/code2nguyen/web-components/commit/7809686))
- **google-map:** Fixes found against the live Maps API ([46de2cb](https://github.com/code2nguyen/web-components/commit/46de2cb))

### Docs site & examples

- **ui:** Radio's import, icon and font notes, and grouped tags in the studio ([864fb39](https://github.com/code2nguyen/web-components/commit/864fb39))
- **ui:** Icon class names in the studio, and theme/install wording cubic flagged ([7a26711](https://github.com/code2nguyen/web-components/commit/7a26711))
- **ui:** Import every element a usage card shows, and keep the studio's import map small ([1deef67](https://github.com/code2nguyen/web-components/commit/1deef67))
- **ui:** Point llms.txt chart pages at their own chart entry ([1809a21](https://github.com/code2nguyen/web-components/commit/1809a21))
- **examples:** Import table and step types from their component entries ([c48b97c](https://github.com/code2nguyen/web-components/commit/c48b97c))
- **examples:** Name Log Lens pattern-table cell slots by display line ([f92ee48](https://github.com/code2nguyen/web-components/commit/f92ee48))

## [0.0.24](https://github.com/code2nguyen/web-components/releases/tag/v0.0.24) — 2026-10-03

### Features

- **theme:** Add color-on-fill for text on a saturated fill ([d015383](https://github.com/code2nguyen/web-components/commit/d015383))
- **theme:** Add dark-block colour roles that stay dark in both themes ([b6295ad](https://github.com/code2nguyen/web-components/commit/b6295ad))

### Fixes

- **week-planner:** Hydrate with the server's clock ([388ec4f](https://github.com/code2nguyen/web-components/commit/388ec4f))
- **flow:** Regenerate the React and Vue declarations for actions-placement ([534f4ca](https://github.com/code2nguyen/web-components/commit/534f4ca))

### Docs site & examples

- **ui:** Gallery text on coloured fills takes color-on-fill ([95c76f0](https://github.com/code2nguyen/web-components/commit/95c76f0))
- **ui:** Dark gallery cards take their colours from the dark-block tokens ([b37d26e](https://github.com/code2nguyen/web-components/commit/b37d26e))

## [0.0.23](https://github.com/code2nguyen/web-components/releases/tag/v0.0.23) — 2026-10-03

### Features

- **flow:** Add an actions toolbar over the canvas, placeable on any edge ([bbf0111](https://github.com/code2nguyen/web-components/commit/bbf0111))
- **flow:** Arrowheads, edge labels and a variable to hide the status marker ([da4bb53](https://github.com/code2nguyen/web-components/commit/da4bb53))

### Fixes

- **theme:** Theme the code editor's syntax palette, the danger badge and the attachment status ([7057036](https://github.com/code2nguyen/web-components/commit/7057036))
- **otp-input:** Shrink inside flex and grid parents too ([fece866](https://github.com/code2nguyen/web-components/commit/fece866))
- **avatar:** Auto-color backgrounds keep white initials readable ([4c5ac36](https://github.com/code2nguyen/web-components/commit/4c5ac36))
- **code-editor:** Let --c2-code-editor__active-line--background win over CodeMirror ([0bcf2c3](https://github.com/code2nguyen/web-components/commit/0bcf2c3))
- **steps:** Hydrate a server-rendered step as the leaf the server drew ([facba45](https://github.com/code2nguyen/web-components/commit/facba45))
- **theme:** Deepen the primary badge's text so it reads on its container ([8bdd18a](https://github.com/code2nguyen/web-components/commit/8bdd18a))
- **otp-input:** Shrink the cells instead of overflowing a narrow column ([7f7e8c5](https://github.com/code2nguyen/web-components/commit/7f7e8c5))
- **theme:** Map the remaining neutral component colours to theme tokens ([bf0f962](https://github.com/code2nguyen/web-components/commit/bf0f962))
- **qr-code:** Expose the placeholder border as --c2-qr-code__placeholder--border ([d690092](https://github.com/code2nguyen/web-components/commit/d690092))
- **theme:** Map the accordion's frame colour to the outline token ([53bd233](https://github.com/code2nguyen/web-components/commit/53bd233))
- **theme:** Theme select's pressed trigger and its landing preview follow the theme ([4f5b8e7](https://github.com/code2nguyen/web-components/commit/4f5b8e7))
- **questionnaire:** Expose the indicator, shortcut and other-field colours so the theme reaches them ([5765b41](https://github.com/code2nguyen/web-components/commit/5765b41))
- **theme:** Draw the avatar group's separation ring in the surface colour ([64f5f3a](https://github.com/code2nguyen/web-components/commit/64f5f3a))
- **flow:** Record the actions slot in the slot styling audit ([7b1e849](https://github.com/code2nguyen/web-components/commit/7b1e849))
- **notepad:** Tighten the controls row and keep it below the perforation ([4ad238c](https://github.com/code2nguyen/web-components/commit/4ad238c))
- **notepad:** Put the actions slot left of the Paper and Tear off buttons, on their row ([90973f8](https://github.com/code2nguyen/web-components/commit/90973f8))

### Docs site & examples

- **ui:** Every gallery card passes the audit in both themes ([f3c68e2](https://github.com/code2nguyen/web-components/commit/f3c68e2))
- **ui:** Primary text reads on the site's primary container ([1898b70](https://github.com/code2nguyen/web-components/commit/1898b70))
- **ui:** Gallery cards pass the contrast audit in both themes ([ff9ca10](https://github.com/code2nguyen/web-components/commit/ff9ca10))
- **ui:** Readable muted text and the dark chart palette on the docs site ([673f88c](https://github.com/code2nguyen/web-components/commit/673f88c))
- **ui:** Theme the copy button and details previews ([982c74f](https://github.com/code2nguyen/web-components/commit/982c74f))
- **ui:** Fit the questionnaire preview in its card ([12148ec](https://github.com/code2nguyen/web-components/commit/12148ec))
- **ui:** Give the avatar preview room and theme its rings ([3bfb28d](https://github.com/code2nguyen/web-components/commit/3bfb28d))
- **ui:** Keep the split panel preview's divider visible ([893ee45](https://github.com/code2nguyen/web-components/commit/893ee45))
- **ui:** Theme the masonry preview and the neutral greys of the other landing previews ([e713cb8](https://github.com/code2nguyen/web-components/commit/e713cb8))
- **ui:** Theme the border beam preview card and make its beam easier to see ([68e8c8d](https://github.com/code2nguyen/web-components/commit/68e8c8d))

## [0.0.22](https://github.com/code2nguyen/web-components/releases/tag/v0.0.22) — 2026-10-03

### Features

- **notepad:** Actions slot, and controls that can show only on the note in use ([87c3390](https://github.com/code2nguyen/web-components/commit/87c3390))
- **flow:** Editable mode — add, connect, rename and delete nodes ([80190a0](https://github.com/code2nguyen/web-components/commit/80190a0))
- **week-planner:** Dated weeks, click to add and drag to reschedule ([72879d3](https://github.com/code2nguyen/web-components/commit/72879d3))
- **month-planner:** Click a day to add, drag to reschedule ([24d8d2a](https://github.com/code2nguyen/web-components/commit/24d8d2a))

### Fixes

- **notepad:** Add the actions slot to the slot styling audit ([1a383a2](https://github.com/code2nguyen/web-components/commit/1a383a2))
- **notepad:** On a touch screen, hidden controls show once the page is tapped ([4ebb9e8](https://github.com/code2nguyen/web-components/commit/4ebb9e8))

## [0.0.21](https://github.com/code2nguyen/web-components/releases/tag/v0.0.21) — 2026-10-03

### Breaking changes

- **todo-list:** Take custom backgrounds and palettes, stored by position ([76eefa9](https://github.com/code2nguyen/web-components/commit/76eefa9))

  `look.background` and `look.palette` (and `look-change`) now carry positions instead of names.

- **notepad:** Take custom ink and highlighter lists, stored by position ([5011b91](https://github.com/code2nguyen/web-components/commit/5011b91))

  values, tasks and `format-change` now carry positions instead of colour names.

- **separator:** Rename @c2n/seperator to @c2n/separator ([37674f3](https://github.com/code2nguyen/web-components/commit/37674f3))

  `@c2n/seperator` is now `@c2n/separator`, `c2-seperator` is `c2-separator`, the `Seperator` class is `Separator`, every `--c2-seperator*` variable is `--c2-separator*`, and `part="seperator"` is `part="separator"`. `@c2n/components/seperator` is now `@c2n/components/separator`. There is no deprecated alias.

### Features

- **page-editor:** Add c2-page-editor, a Notion-style editor for long text ([f1d3857](https://github.com/code2nguyen/web-components/commit/f1d3857))
- **notepad:** Name list colours `{ value, name }`, with an optional name ([bfd8efd](https://github.com/code2nguyen/web-components/commit/bfd8efd))
- **todo-list:** Draw the ring and hero progress as a circular c2-progress ([7056c63](https://github.com/code2nguyen/web-components/commit/7056c63))

### Fixes

- **masonry:** Place a newly added tile before its authored successor ([04883b3](https://github.com/code2nguyen/web-components/commit/04883b3))
- **code-editor:** Apply value and options set while the engine loads ([aa3745d](https://github.com/code2nguyen/web-components/commit/aa3745d))
- **reorder-list:** Keep the drag preview under the pointer inside a containing ancestor ([ba20843](https://github.com/code2nguyen/web-components/commit/ba20843))
- **notepad:** Size the paper menu to its content on iOS Safari ([164b69d](https://github.com/code2nguyen/web-components/commit/164b69d))

## [0.0.20](https://github.com/code2nguyen/web-components/releases/tag/v0.0.20) — 2026-10-02

### Features

- **notepad:** Add pad presets (notebook, legal pad, sticky note, index card) to the paper picker ([037de7d](https://github.com/code2nguyen/web-components/commit/037de7d))
- **todo-list:** Edit tasks, list icons, four distinct palettes, and c2-tabs/c2-progress ([8ec21c7](https://github.com/code2nguyen/web-components/commit/8ec21c7))
- **progress:** Add circular variant ([6994887](https://github.com/code2nguyen/web-components/commit/6994887))
- **comparison-bar:** Segments touch by default ([e6318aa](https://github.com/code2nguyen/web-components/commit/e6318aa))
- **comparison-bar:** Support an optional third (middle) value ([95cde3e](https://github.com/code2nguyen/web-components/commit/95cde3e))
- **notepad:** Paper colours pair a sheet with its ink, in a hover card ([a986953](https://github.com/code2nguyen/web-components/commit/a986953))
- **comparison-bar:** Add c2-comparison-bar two-segment ratio bar ([8283c07](https://github.com/code2nguyen/web-components/commit/8283c07))
- **notepad:** Add a paper picker, and a dark washi-tape toolbar under the theme ([ce5a4df](https://github.com/code2nguyen/web-components/commit/ce5a4df))
- **notepad:** Group the inks and highlighters into one toolbar button each ([d5d2e46](https://github.com/code2nguyen/web-components/commit/d5d2e46))
- **chart:** Add c2-map-chart, a choropleth and point map on vector outlines ([e84cd3d](https://github.com/code2nguyen/web-components/commit/e84cd3d))
- **notepad:** Add c2-notepad, a paper notepad with a selection toolbar, checklists and tear-off pages ([1b21b03](https://github.com/code2nguyen/web-components/commit/1b21b03))
- **butterfly-chart:** Add c2-butterfly-chart, two series back to back ([05302b3](https://github.com/code2nguyen/web-components/commit/05302b3))
- **button-group:** Add toolbar mode, roving focus and form association ([2566aeb](https://github.com/code2nguyen/web-components/commit/2566aeb))
- **chart:** Add horizontal, stacked and value-labelled bar charts ([cf1724a](https://github.com/code2nguyen/web-components/commit/cf1724a))
- **status-panel:** Add media="illustration" and media="none" ([cf20366](https://github.com/code2nguyen/web-components/commit/cf20366))
- Add a custom 404 page to the docs site ([c49430f](https://github.com/code2nguyen/web-components/commit/c49430f))
- **changelog:** Show the 10 latest releases and preview new components ([74e4a5e](https://github.com/code2nguyen/web-components/commit/74e4a5e))
- **changelog:** Generate the changelog from git history and show it on the docs site ([c63e5de](https://github.com/code2nguyen/web-components/commit/c63e5de))
- **steps:** Horizontal rail always links the steps; text placement around the marker ([22b8f4d](https://github.com/code2nguyen/web-components/commit/22b8f4d))
- **steps:** Horizontal orientation and selectable steps ([33295e2](https://github.com/code2nguyen/web-components/commit/33295e2))
- **todo-list:** Add colour palettes to c2-todo-list ([ef3c458](https://github.com/code2nguyen/web-components/commit/ef3c458))
- **reorder-list, todo-list:** Add opt-in swipe actions to c2-reorder-list and use them in c2-todo-list ([2b27d11](https://github.com/code2nguyen/web-components/commit/2b27d11))
- **flow:** Add c2-flow: pipeline flow diagram component ([f544fd6](https://github.com/code2nguyen/web-components/commit/f544fd6))
- **todo-list:** Add c2-todo-list and the @c2n/task-icons set ([71659a1](https://github.com/code2nguyen/web-components/commit/71659a1))
- **week-planner:** Add c2-week-planner: typical-week schedule with odd/even weeks ([d5ee5ae](https://github.com/code2nguyen/web-components/commit/d5ee5ae))
- **chart:** Round the pyramid's corners ([0fa6d3f](https://github.com/code2nguyen/web-components/commit/0fa6d3f))
- **bubble-chart:** Hide the size key unless size-legend is set ([e628cb4](https://github.com/code2nguyen/web-components/commit/e628cb4))
- **calendar:** Add c2-calendar: inline single-date month calendar ([4d7fd0a](https://github.com/code2nguyen/web-components/commit/4d7fd0a))
- **overlap-chart:** Name the sets in one legend by default; set-labels="around" opts in ([98419b2](https://github.com/code2nguyen/web-components/commit/98419b2))
- **chart:** Add c2-pyramid-chart ([e1fcb73](https://github.com/code2nguyen/web-components/commit/e1fcb73))
- **chart:** Highlight is the default legend action; overlap chart polish ([8f46cce](https://github.com/code2nguyen/web-components/commit/8f46cce))
- **chart:** Clicking a series in the plot highlights it, on every chart ([0365dc5](https://github.com/code2nguyen/web-components/commit/0365dc5))
- **chart:** Legend-action="highlight" on every chart; slots verified for all ([0f142f9](https://github.com/code2nguyen/web-components/commit/0f142f9))
- **overlap-chart:** Selection="set" selects the whole circle under the pointer ([8583e3e](https://github.com/code2nguyen/web-components/commit/8583e3e))
- **overlap-chart:** Configurable look for the other circles while one set is highlighted ([78ad3fb](https://github.com/code2nguyen/web-components/commit/78ad3fb))
- **overlap-chart:** Highlight and select a whole set; region/set on tooltip context ([d57a2c8](https://github.com/code2nguyen/web-components/commit/d57a2c8))
- **chart:** Add c2-bubble-chart, a scatter plot sized by a third measure ([896e7bb](https://github.com/code2nguyen/web-components/commit/896e7bb))
- **chart:** Add c2-overlap-chart, a Venn diagram of two or three sets ([d0c8c0e](https://github.com/code2nguyen/web-components/commit/d0c8c0e))
- **marker:** Add c2-marker inline text marker ([54507ee](https://github.com/code2nguyen/web-components/commit/54507ee))
- **command:** Add c2-command searchable command list ([f8c4de6](https://github.com/code2nguyen/web-components/commit/f8c4de6))
- **hover-card:** Add c2-hover-card component ([5f65330](https://github.com/code2nguyen/web-components/commit/5f65330))
- **table:** Group rows by one or more fields ([d2959b0](https://github.com/code2nguyen/web-components/commit/d2959b0))
- **context-menu:** Add c2-context-menu: right-click / long-press menus, static or per clicked spot ([69cfc0c](https://github.com/code2nguyen/web-components/commit/69cfc0c))
- **otp-input:** Add c2-otp-input one-time-code field ([1275cd7](https://github.com/code2nguyen/web-components/commit/1275cd7))
- **slider:** Add range mode with two thumbs ([819fa5d](https://github.com/code2nguyen/web-components/commit/819fa5d))

### Fixes

- **notepad:** Read the caret through composed ranges, so a fast key acts at the real caret in WebKit ([837b0cb](https://github.com/code2nguyen/web-components/commit/837b0cb))
- **notepad:** Keep the toolbar and the paper card on their anchor while the page scrolls ([9f13221](https://github.com/code2nguyen/web-components/commit/9f13221))
- **reorder-list:** Hydrate server-rendered items, and style the drop slot and drag preview ([305934f](https://github.com/code2nguyen/web-components/commit/305934f))
- **notepad:** Mark the selected colour with a ring, not a highlighted square ([2908af9](https://github.com/code2nguyen/web-components/commit/2908af9))
- **notepad:** Keep the ink colour of selected text ([8414048](https://github.com/code2nguyen/web-components/commit/8414048))
- **notepad:** Sync the caret before key handling, clear the binding, ring only on keyboard focus ([8e651fb](https://github.com/code2nguyen/web-components/commit/8e651fb))
- **status-panel:** Show slotted title and description after SSR hydration ([8982b18](https://github.com/code2nguyen/web-components/commit/8982b18))
- **chart:** Zero-based bar value axis, one tick per band, readable inside labels ([6b093e7](https://github.com/code2nguyen/web-components/commit/6b093e7))
- **steps:** A selected step only recolours its label; steps gallery two cards per row ([66b343c](https://github.com/code2nguyen/web-components/commit/66b343c))
- **chart:** Keep every bubble inside the axes; meaningful one-column-per-series example ([8ce849e](https://github.com/code2nguyen/web-components/commit/8ce849e))
- **steps:** Equal-height horizontal steps; build the docs task demo in the browser ([bcd20c2](https://github.com/code2nguyen/web-components/commit/bcd20c2))
- **chart:** Keep pyramid labels readable and clear of each other ([56355b6](https://github.com/code2nguyen/web-components/commit/56355b6))
- **bubble-chart:** Draw bubble labels in the chart text colour so they read in dark mode ([f776921](https://github.com/code2nguyen/web-components/commit/f776921))
- **chart:** Honour declared series after hydration; tidy overlap labels ([486e180](https://github.com/code2nguyen/web-components/commit/486e180))
- **mcp:** Keep gallery screenshot names independent of card order ([2350ffa](https://github.com/code2nguyen/web-components/commit/2350ffa))
- **menu:** Mark the keyboard-focused row by its highlight only; widen the context-menu usage examples ([0188407](https://github.com/code2nguyen/web-components/commit/0188407))
- **navigation-menu:** Close the open panel when its trigger is clicked again ([208ec16](https://github.com/code2nguyen/web-components/commit/208ec16))
- **table:** Record the group:{groupKey} slot in the slot styling audit ([1060ae5](https://github.com/code2nguyen/web-components/commit/1060ae5))
- **chart:** Theme scatter grid lines and fit its axes to the data ([f5d39df](https://github.com/code2nguyen/web-components/commit/f5d39df))
- **banner:** Keep the icon on the message row in a narrow banner ([2331b07](https://github.com/code2nguyen/web-components/commit/2331b07))
- **theme:** Map chat message body text to the on-surface token ([39e8d33](https://github.com/code2nguyen/web-components/commit/39e8d33))
- **date-selector:** Keep the selected fill on a hovered day ([c8fa95e](https://github.com/code2nguyen/web-components/commit/c8fa95e))

### Improvements

- Planners: heading and actions parts, slot styling audit entries ([5dacbb5](https://github.com/code2nguyen/web-components/commit/5dacbb5))
- Month planner: heading and actions header slots ([4c2868f](https://github.com/code2nguyen/web-components/commit/4c2868f))
- Week planner: heading and actions header slots ([3ed6611](https://github.com/code2nguyen/web-components/commit/3ed6611))
- Responsive planners: day strip, compact month, heading, Planning category ([4cbdd72](https://github.com/code2nguyen/web-components/commit/4cbdd72))
- **calendar, month-planner:** Rename c2-calendar to c2-month-planner ([2826c3f](https://github.com/code2nguyen/web-components/commit/2826c3f))
- **todo-list:** Give c2-todo-list a paper feel, notes, archive, swipe, reorder and task colours ([3a0bc9e](https://github.com/code2nguyen/web-components/commit/3a0bc9e))
- Start the week on the locale's first day ([b0ca38b](https://github.com/code2nguyen/web-components/commit/b0ca38b))
- Translate the calendar and week planner; week number badge on the switch ([7364743](https://github.com/code2nguyen/web-components/commit/7364743))
- Keep white text on custom-coloured events in dark mode ([a2a9ac1](https://github.com/code2nguyen/web-components/commit/a2a9ac1))
- Today tints inside the grid lines; week planner's odd/even is opt-in ([f72d579](https://github.com/code2nguyen/web-components/commit/f72d579))
- Record @c2n/calendar in the umbrella package's lockfile entry ([ba5bb8b](https://github.com/code2nguyen/web-components/commit/ba5bb8b))
- **stat:** Dim the c2-stat placeholder through --c2-stat__placeholder--opacity ([bb73aed](https://github.com/code2nguyen/web-components/commit/bb73aed))
- **stat:** Show -- in c2-stat while value is null or undefined ([e6c7d91](https://github.com/code2nguyen/web-components/commit/e6c7d91))
- **calendar:** Rework c2-calendar into a month planner ([ddeb8d0](https://github.com/code2nguyen/web-components/commit/ddeb8d0))
- Tint shared zones of a highlighted circle in the other set's colour ([fbe0c3a](https://github.com/code2nguyen/web-components/commit/fbe0c3a))
- Bring highlighted series forward and fix area chart band picking ([d194af6](https://github.com/code2nguyen/web-components/commit/d194af6))

### Docs site & examples

- **ui:** Render the button-group toolbar example as plain children ([02c107d](https://github.com/code2nguyen/web-components/commit/02c107d))
- **ui:** Keep table rows in the studio and add a Data tab to the inspector ([373c81d](https://github.com/code2nguyen/web-components/commit/373c81d))
- **ui:** Keep the space before the full changelog link ([a9cdb64](https://github.com/code2nguyen/web-components/commit/a9cdb64))
- **ui:** Neutral theme-aware Sign in button in the header preview ([965d04e](https://github.com/code2nguyen/web-components/commit/965d04e))
- **ui:** Show sidebar counts only in the components section ([f9eae50](https://github.com/code2nguyen/web-components/commit/f9eae50))
- **ui:** Keep the header preview's Sign in on one line ([a2ef052](https://github.com/code2nguyen/web-components/commit/a2ef052))
- **ui:** Put the drawer close button on the overview row ([f2937f8](https://github.com/code2nguyen/web-components/commit/f2937f8))
- **ui:** Keep the search palette to one scrollbar ([212470c](https://github.com/code2nguyen/web-components/commit/212470c))
- **ui:** Build the ⌘K search palette on c2-command ([0f9e889](https://github.com/code2nguyen/web-components/commit/0f9e889))
- **ui:** Theme the neutral colours in docs examples for dark mode ([4164e9a](https://github.com/code2nguyen/web-components/commit/4164e9a))
- **ui:** Tighten menu separators and add icons to the menu examples ([fdd2bb3](https://github.com/code2nguyen/web-components/commit/fdd2bb3))
- **ui:** Fit the accordion landing preview inside its canvas ([40f377a](https://github.com/code2nguyen/web-components/commit/40f377a))
- **ui:** Declutter the gauge chart landing preview ([c3020ac](https://github.com/code2nguyen/web-components/commit/c3020ac))
- **ui:** Theme the steps preview and usage panel for dark mode ([c1c507f](https://github.com/code2nguyen/web-components/commit/c1c507f))
- **ui:** Add reorder-list preview to the landing gallery ([8ce0b0e](https://github.com/code2nguyen/web-components/commit/8ce0b0e))

## [0.0.19](https://github.com/code2nguyen/web-components/releases/tag/v0.0.19) — 2026-09-29

### Features

- **mcp, skill:** Know about @c2n/components ([8bc883e](https://github.com/code2nguyen/web-components/commit/8bc883e))
- **mcp:** Gallery looks for agents: index, search, themed CSS, screenshots ([660a575](https://github.com/code2nguyen/web-components/commit/660a575))
- **components:** Add @c2n/components, every component in one install ([8eaeeb6](https://github.com/code2nguyen/web-components/commit/8eaeeb6))
- **skill:** GitHub Copilot support, proxy-safe MCP startup, dashboard composition ([db7e699](https://github.com/code2nguyen/web-components/commit/db7e699))
- **table:** String row keys, getRowKey and row-based selection helpers ([ed68c34](https://github.com/code2nguyen/web-components/commit/ed68c34))
- **table:** Sticky summary row keyed by column id ([9b608ea](https://github.com/code2nguyen/web-components/commit/9b608ea))

### Fixes

- **gallery, chart:** Readable gallery cards in dark mode, category x ticks ([b95a708](https://github.com/code2nguyen/web-components/commit/b95a708))
- **core:** Keep reflected defaults off the host ([284e7bd](https://github.com/code2nguyen/web-components/commit/284e7bd))
- **framework-types:** Make every generated vue.d.ts compile ([b664fb4](https://github.com/code2nguyen/web-components/commit/b664fb4))
- **table:** Apply the selected row colour to its cells ([c84b829](https://github.com/code2nguyen/web-components/commit/c84b829))
- **table:** Clicking the selected row again clears the selection ([c1cbe45](https://github.com/code2nguyen/web-components/commit/c1cbe45))
- **masonry:** Stop writing tabindex on connect, which broke SSR hydration ([1f99f81](https://github.com/code2nguyen/web-components/commit/1f99f81))

### Docs site & examples

- **ui:** Gallery audit, automatic checks on every card in both themes ([b700c08](https://github.com/code2nguyen/web-components/commit/b700c08))
- **ui:** Keep the release version badge visible on mobile ([996e419](https://github.com/code2nguyen/web-components/commit/996e419))

## [0.0.18](https://github.com/code2nguyen/web-components/releases/tag/v0.0.18) — 2026-09-29

### Features

- **chat-message-list:** Theme the log's scrollbar ([6fb2e4b](https://github.com/code2nguyen/web-components/commit/6fb2e4b))
- **carousel:** Mouse drag, click-to-peek and edge-zone hover controls ([0ace2b8](https://github.com/code2nguyen/web-components/commit/0ace2b8))
- **split-panel:** Hide the divider until hovered, recolour it on focus ([b833880](https://github.com/code2nguyen/web-components/commit/b833880))
- **banner:** Add position (sticky top / fixed bottom) and polish defaults ([7b7815b](https://github.com/code2nguyen/web-components/commit/7b7815b))
- **time-input:** Replace native picker with a compact themeable picker ([2737319](https://github.com/code2nguyen/web-components/commit/2737319))
- **carousel:** Add c2-carousel component ([1aebf68](https://github.com/code2nguyen/web-components/commit/1aebf68))
- **timeline:** Add c2-timeline and c2-timeline-item ([28a99fa](https://github.com/code2nguyen/web-components/commit/28a99fa))
- **split-panel:** Add c2-split-panel component ([3af43c5](https://github.com/code2nguyen/web-components/commit/3af43c5))
- **banner:** Add c2-banner component ([26fdea3](https://github.com/code2nguyen/web-components/commit/26fdea3))
- **tag-input:** Add c2-tag-input for entering lists such as email recipients ([ced1869](https://github.com/code2nguyen/web-components/commit/ced1869))
- **time-input:** Add c2-time-input component ([84d3a66](https://github.com/code2nguyen/web-components/commit/84d3a66))
- **shortcut:** Add c2-shortcut and the core shortcut helper ([feffb80](https://github.com/code2nguyen/web-components/commit/feffb80))
- **date-selector:** Disable month navigation past min/max, add relative range examples ([f3863bb](https://github.com/code2nguyen/web-components/commit/f3863bb))
- **chat-message-list:** Add c2-chat-message-list conversation log ([a67bc1f](https://github.com/code2nguyen/web-components/commit/a67bc1f))
- **symbols:** Expand the set to 157 illustrations ([9caa65a](https://github.com/code2nguyen/web-components/commit/9caa65a))
- **symbols:** Add @c2n/symbols spot illustrations ([593fac7](https://github.com/code2nguyen/web-components/commit/593fac7))

### Fixes

- **shortcut:** Accept composed keys only and click inner controls ([0f9ad88](https://github.com/code2nguyen/web-components/commit/0f9ad88))
- **carousel:** Ignore a stale scrollend while a programmatic scroll is in flight ([d9bac17](https://github.com/code2nguyen/web-components/commit/d9bac17))
- **timeline:** Show slotted content after hydration, add release notes gallery card ([2dbd7f8](https://github.com/code2nguyen/web-components/commit/2dbd7f8))
- **icon-button:** Center the button in its host when the host is stretched or sized ([b6e9645](https://github.com/code2nguyen/web-components/commit/b6e9645))
- **side-nav:** No focus ring on the first drawer link after a tap ([1977453](https://github.com/code2nguyen/web-components/commit/1977453))
- **date-input:** Calendar icon focuses the input and tolerates showPicker() throwing ([c9a3f5c](https://github.com/code2nguyen/web-components/commit/c9a3f5c))
- **date-selector:** No range strip behind a lone start date ([3b65fc3](https://github.com/code2nguyen/web-components/commit/3b65fc3))
- **table:** Keep selected row background under the pointer, show row hover, resize columns by default ([a42568c](https://github.com/code2nguyen/web-components/commit/a42568c))
- **log-viewer:** Reveal copy button per tapped entry on touch devices ([1d54b2d](https://github.com/code2nguyen/web-components/commit/1d54b2d))

### Improvements

- Tidy autocomplete example header/footer on narrow screens ([d0e8dff](https://github.com/code2nguyen/web-components/commit/d0e8dff))

### Docs site & examples

- **ui:** Keep Astro's island bootstrap out of named slots ([1fbe4fd](https://github.com/code2nguyen/web-components/commit/1fbe4fd))
- **ui:** Keep long usage-row labels from overlapping examples on mobile ([18f709e](https://github.com/code2nguyen/web-components/commit/18f709e))

## [0.0.17](https://github.com/code2nguyen/web-components/releases/tag/v0.0.17) — 2026-09-28

### Features

- Add virtual log viewer with sticky columns and log highlighting ([647f60b](https://github.com/code2nguyen/web-components/commit/647f60b))
- Add persistent masonry component ([3989120](https://github.com/code2nguyen/web-components/commit/3989120))

### Fixes

- Stabilize virtual log keyboard scrolling in CI ([9854ce5](https://github.com/code2nguyen/web-components/commit/9854ce5))
- Complete log viewer styling and wrapped token contracts ([468f0ac](https://github.com/code2nguyen/web-components/commit/468f0ac))
- Fix tabs accessibility and chart font sizing ([fe083e5](https://github.com/code2nguyen/web-components/commit/fe083e5))

### Improvements

- Make switch thumb follow track height ([faea792](https://github.com/code2nguyen/web-components/commit/faea792))
- Allow table scroll to chain to the page ([b3c5cd7](https://github.com/code2nguyen/web-components/commit/b3c5cd7))

## [0.0.16](https://github.com/code2nguyen/web-components/releases/tag/v0.0.16) — 2026-09-24

### Features

- Add diagnostic CSS styling contract audit ([e674886](https://github.com/code2nguyen/web-components/commit/e674886))

### Docs site & examples

- **nextjs:** Track JSX custom element declarations ([3605230](https://github.com/code2nguyen/web-components/commit/3605230))

## [0.0.15](https://github.com/code2nguyen/web-components/releases/tag/v0.0.15) — 2026-09-23

### Features

- Add Next.js observability example and c2n improvements ([6077abb](https://github.com/code2nguyen/web-components/commit/6077abb))

### Fixes

- **button:** Rerender after form-disabled state changes ([fd97e6d](https://github.com/code2nguyen/web-components/commit/fd97e6d))

### Docs site & examples

- **ui:** Restore mobile site navigation ([05a6ebf](https://github.com/code2nguyen/web-components/commit/05a6ebf))

## [0.0.14](https://github.com/code2nguyen/web-components/releases/tag/v0.0.14) — 2026-09-21

### Features

- **reorder-list:** Make reordering reliable and accessible ([4be70ff](https://github.com/code2nguyen/web-components/commit/4be70ff))
- Complete slot styling contracts ([678a94c](https://github.com/code2nguyen/web-components/commit/678a94c))

### Fixes

- **core:** Read a "false" boolean attribute as false, and parse JSON assigned to a property ([9cdf0cb](https://github.com/code2nguyen/web-components/commit/9cdf0cb))

### Docs site & examples

- **ui:** Render API descriptions as safe markdown ([1301984](https://github.com/code2nguyen/web-components/commit/1301984))

## [0.0.13](https://github.com/code2nguyen/web-components/releases/tag/v0.0.13) — 2026-09-18

### Fixes

- Ship custom-elements.json in every published package ([822f232](https://github.com/code2nguyen/web-components/commit/822f232))

### Docs site & examples

- **ui:** llms-full.txt from the skill, richer llms.txt, footer links ([c81f3fa](https://github.com/code2nguyen/web-components/commit/c81f3fa))

## [0.0.12](https://github.com/code2nguyen/web-components/releases/tag/v0.0.12) — 2026-09-18

### Features

- **dashboard:** Responsive layouts, enter/leave motion, and SSR-safe attributes ([e729283](https://github.com/code2nguyen/web-components/commit/e729283))

## [0.0.11](https://github.com/code2nguyen/web-components/releases/tag/v0.0.11) — 2026-09-18

### Features

- **dashboard:** Add @c2n/dashboard, a grid of resizable panes ([498233e](https://github.com/code2nguyen/web-components/commit/498233e))

### Fixes

- **dashboard:** Sync the new package with v0.0.10 ([e5d01a4](https://github.com/code2nguyen/web-components/commit/e5d01a4))
- **theme-select:** Keep the menu open while the pointer crosses into it ([94e8ba4](https://github.com/code2nguyen/web-components/commit/94e8ba4))

## [0.0.10](https://github.com/code2nguyen/web-components/releases/tag/v0.0.10) — 2026-09-18

### Features

- **steps:** Add @c2n/steps, plus border-beam, code-editor, theme-select and avatar-group ([7a897e3](https://github.com/code2nguyen/web-components/commit/7a897e3))

### Fixes

- Sync the new packages with v0.0.9, and declare composed children ([182c364](https://github.com/code2nguyen/web-components/commit/182c364))

## [0.0.9](https://github.com/code2nguyen/web-components/releases/tag/v0.0.9) — 2026-09-17

### Features

- **tree:** Add @c2n/tree and rebuild the docs sidebar on it ([a093add](https://github.com/code2nguyen/web-components/commit/a093add))
- Expand component library and examples ([38fc60e](https://github.com/code2nguyen/web-components/commit/38fc60e))
- Improve chart examples and add radar charts ([06e2b60](https://github.com/code2nguyen/web-components/commit/06e2b60))

### Fixes

- Make questionnaire options directly interactive ([4750d9c](https://github.com/code2nguyen/web-components/commit/4750d9c))
- Keep chart hover active during entry animation ([ba1bb76](https://github.com/code2nguyen/web-components/commit/ba1bb76))
- Resolve chart theme before first paint ([2ad952a](https://github.com/code2nguyen/web-components/commit/2ad952a))

## [0.0.8](https://github.com/code2nguyen/web-components/releases/tag/v0.0.8) — 2026-09-15

### Features

- Add date and number inputs ([36e70a2](https://github.com/code2nguyen/web-components/commit/36e70a2))
- Add date selector component ([cb5aca9](https://github.com/code2nguyen/web-components/commit/cb5aca9))

### Fixes

- Preserve number input width in WebKit ([de560e4](https://github.com/code2nguyen/web-components/commit/de560e4))
- Correct date selector test semantics ([f17a244](https://github.com/code2nguyen/web-components/commit/f17a244))

## [0.0.7](https://github.com/code2nguyen/web-components/releases/tag/v0.0.7) — 2026-09-15

### Breaking changes

- Framework integration for React, Vue and Angular ([3502f6d](https://github.com/code2nguyen/web-components/commit/3502f6d))

  `selection-change` no longer bubbles on `c2-list`, `c2-select`, `c2-table`, `c2-tabs` and `c2-virtual-list`, and `c2-tabs` fires `selection-change` rather than `change`.

### Features

- Refine docs shell interactions ([790bfa0](https://github.com/code2nguyen/web-components/commit/790bfa0))
- Expand chart and realtime table demos ([453ef10](https://github.com/code2nguyen/web-components/commit/453ef10))
- Improve chat components ([a0a3bfb](https://github.com/code2nguyen/web-components/commit/a0a3bfb))
- Add autocomplete component ([a72d74c](https://github.com/code2nguyen/web-components/commit/a72d74c))
- Improve data platform navigation ([31d76bc](https://github.com/code2nguyen/web-components/commit/31d76bc))
- Expand components and native form support ([a6b4ed3](https://github.com/code2nguyen/web-components/commit/a6b4ed3))
- Improve component docs and agent tooling ([f50b2ac](https://github.com/code2nguyen/web-components/commit/f50b2ac))
- Add attachment components and improve galleries ([1d4843a](https://github.com/code2nguyen/web-components/commit/1d4843a))
- **virtual-list:** Add the virtualized list with built-in search ([977a0b3](https://github.com/code2nguyen/web-components/commit/977a0b3))
- **pagination:** Add the pagination component and wire it into the table ([336cfe2](https://github.com/code2nguyen/web-components/commit/336cfe2))
- **sheet:** Add the edge-anchored sheet component ([a67a13a](https://github.com/code2nguyen/web-components/commit/a67a13a))
- **skeleton:** Add the skeleton placeholder component ([7123837](https://github.com/code2nguyen/web-components/commit/7123837))
- **progress:** Add the linear progress component ([0120a74](https://github.com/code2nguyen/web-components/commit/0120a74))
- **kbd:** Add the kbd component ([a8c11d9](https://github.com/code2nguyen/web-components/commit/a8c11d9))
- Add virtualized table component ([fa0df0b](https://github.com/code2nguyen/web-components/commit/fa0df0b))

### Fixes

- Publish regenerated framework metadata ([f1b9394](https://github.com/code2nguyen/web-components/commit/f1b9394))
- Resume releases from historical tags ([01a7970](https://github.com/code2nguyen/web-components/commit/01a7970))
- Resolve release before version lifecycle ([6059c47](https://github.com/code2nguyen/web-components/commit/6059c47))
- Make npm releases resumable ([c95b86f](https://github.com/code2nguyen/web-components/commit/c95b86f))
- Keep framework types on workspace version ([9a10c49](https://github.com/code2nguyen/web-components/commit/9a10c49))
- **tabs:** Move c2-tab's slot attribute out of the constructor ([c0711ce](https://github.com/code2nguyen/web-components/commit/c0711ce))
- **list-item:** Stop squashing non-icon content in the icon slots ([b8e5d71](https://github.com/code2nguyen/web-components/commit/b8e5d71))

### Docs site & examples

- **ui:** Split the chart docs, rebuild the sidebar, and dogfood c2n in the docs site ([e3636e2](https://github.com/code2nguyen/web-components/commit/e3636e2))
- **examples:** Add data-platform-html example app and component polish ([f670d12](https://github.com/code2nguyen/web-components/commit/f670d12))
- **examples:** Add example apps section with a Vue 3 inbox ([a5dc4d6](https://github.com/code2nguyen/web-components/commit/a5dc4d6))

## [0.0.6](https://github.com/code2nguyen/web-components/releases/tag/v0.0.6) — 2026-09-10

### Docs site & examples

- **ui:** Keep the sidebar scroll offset across navigations ([124f2e0](https://github.com/code2nguyen/web-components/commit/124f2e0))

## [0.0.5](https://github.com/code2nguyen/web-components/releases/tag/v0.0.5) — 2026-09-10

### Features

- **copy-button:** New @c2n/copy-button component ([9aa425f](https://github.com/code2nguyen/web-components/commit/9aa425f))
- Docs app restructure, design tokens, MCP server, skill plugin and studio inspector redesign ([1ce7584](https://github.com/code2nguyen/web-components/commit/1ce7584))

### Fixes

- **copy-button:** Stop the abandoned button flipping back to the copy icon ([2081bdb](https://github.com/code2nguyen/web-components/commit/2081bdb))

## [0.0.4](https://github.com/code2nguyen/web-components/releases/tag/v0.0.4) — 2022-11-04

_Maintenance release._

## [0.0.3](https://github.com/code2nguyen/web-components/releases/tag/v0.0.3) — 2022-11-03

_Maintenance release._

## [0.0.2](https://github.com/code2nguyen/web-components/releases/tag/v0.0.2) — 2022-09-22

### Fixes

- **checkbox:** Checked state does not reactive on vuejs binding ([a8cfa44](https://github.com/code2nguyen/web-components/commit/a8cfa44))

## [0.0.1](https://github.com/code2nguyen/web-components/releases/tag/v0.0.1) — 2022-09-22

_Maintenance release._
