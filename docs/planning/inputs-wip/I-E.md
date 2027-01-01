# Inputs, group E: composed forms, editors and capture

Pages: form, form-builder, json-form, questionnaire, filter-builder, query-input, key-value-editor, import-mapper, record-merge, document-checklist, rich-text-editor, mention-field, mention-textarea, shortcut, shortcut-sheet, upload, image-uploader, camera-capture, barcode-scanner, signature-pad. Gallery and Docs example of each. Nothing in the repository was changed.

**Verdict: Not ready, all twenty pages.** The components are strong: they answer at once, keep what a person made, and say what is wrong beside the field. The pages hide it. 187 cards, most of them one small empty thing in a large box, where 104 tell more. Four component defects are seen by everybody (High, below).

- Mock: `/tmp/claude-0/s/433393904989/scratchpad/look/I-E-mock.png` (form; light, dark, phone), made in the live page with the real components. Source with every value: `i-E/mock.js`.
- Pictures and scripts: `/tmp/claude-0/s/433393904989/scratchpad/look/i-E/`

## What a person sees today

1. **The form page has no form.** Its Default is one email field, a pale blue "Remove" glued under it and "Add another": a repeating list. No card shows ten inputs together, a save or a field at rest with an error.
2. **The states are hidden behind a press.** Upload shows nine empty boxes and no file. The two mention pages show eight empty fields and no list. In a still picture 14 of the 16 camera cards and 12 of the 14 scanner cards are black boxes: they film only while they are on the screen.
3. **Blue everywhere.** Document checklist has four full blue buttons in one card, one per row. The questionnaire alone has black ones, then violet and orange.
4. **Two or three frames in each other**: form builder, import mapper, document checklist, JSON form (group, table, card).
5. **Another world.** Superpowers and ice-cream, W-9 forms, trading (ACOSS, Treasury, "In OMS"), Ada Lovelace nine times, and real names: Salesforce, HubSpot, Brio, Northwind, Contoso, Blue Bottle, Stripe, Sentry, Marie Curie. The scanned code 4006381333931 belongs, as far as I know, to a real pen.
6. **Buttons that do nothing**: Publish, Discard, Save view, Post in #bugs, Import .env, Upload a file, Type the code, Read a picture, Choose a file, Customize shortcuts.
7. **Text first**: query input has nine lines of variables (430px of a phone) before its first field.
8. **On a phone the builders break**: a sheet opens over the form builder page while people only scroll, filter values are cut to nothing, the second record of a merge is outside the picture.

## Which job belongs to which page

| Page               | The job, in one sentence                                                               | Never on this page                           |
| ------------------ | -------------------------------------------------------------------------------------- | -------------------------------------------- |
| form               | **You write the fields.** It checks them, shows the errors, saves                      | questions one by one, a schema               |
| json-form          | **A schema writes the fields.** For settings and documents whose shape is data         | hand-made layouts, a booking page            |
| form-builder       | **Your user writes the form**, and json-form shows it to those who answer              | the answering                                |
| questionnaire      | **Ask, one question at a time, with choices.** A survey, or one question inside a chat | typing name and address                      |
| filter-builder     | **Choose filters with the mouse**, for everybody: field, operator, value               | typed syntax                                 |
| query-input        | **Type filters, `key:value`**, for people who search all day: logs, orders             | groups of AND and OR                         |
| mention-field      | One line that is sent with Enter: a quick task, a command                              | comments, paragraphs                         |
| mention-textarea   | Several lines: a comment, a reply, a saved answer                                      | quick add                                    |
| rich-text-editor   | The same with bold, lists and links                                                    | plain comments                               |
| upload             | **Any file**, as a list with name, size and state                                      | grids of pictures                            |
| image-uploader     | **Pictures that are shown later**: thumbnails, order, cover                            | PDF, ID papers                               |
| camera-capture     | **Take the picture now**, with a frame that helps: receipt, card, face                 | choosing from a folder (only as the way out) |
| document-checklist | **Named papers somebody waits for**, each with its state and date                      | free uploads                                 |
| barcode-scanner    | Read a code; no photo is kept                                                          | photos                                       |
| record-merge       | Two records of the same thing become one                                               | choosing an option (choice matrix)           |
| import-mapper      | The columns of a file meet the fields of the app                                       | the file picker itself (upload)              |
| key-value-editor   | Free pairs of a name and a value: variables, headers                                   | rows with more than two columns (form list)  |

Each page says this in its first sentence and links its neighbour. First sentences to replace: form "Fields that belong together: checked, saved, and the errors shown where they are."; json-form "A form drawn from a JSON Schema."; questionnaire "Questions one at a time, with answers to choose."; query-input "Filters people type, as `key:value`." (drop "as in Datadog, GitHub and Sentry"); document checklist without "KYC"; camera without "Each photo is a Blob".

## The conventions compared with

- **Errors of a form**: a summary on top whose entries link to their field, and the same words beside each field. [GOV.UK](https://design-system.service.gov.uk/components/error-summary), [NHS](https://service-manual.nhs.uk/design-system/components/error-summary)
- **Filters**: chips in a row, the operator changes to fit the number of values, groups of AND and OR behind "Advanced filter". [Linear](https://linear.app/docs/filters), [changelog](https://linear.app/changelog/2026-02-13-advanced-filters-and-share-issues-in-private-teams)
- **Merge**: side by side, one property per row, the primary record chosen from the start. [HubSpot](https://knowledge.hubspot.com/records/merge-records)
- **Import**: suggested matches the person reviews, unmatched columns visible, required fields checked before. [Salesforce](https://trailhead.salesforce.com/es/content/learn/modules/data-import/configure-map-and-submit-your-import), [Dromo](https://dromo.io/blog/data-mapping-best-practices-csv-imports)
- **Upload**: a button beside dragging, a card per file, retry in the place of the progress. [Visa design system](https://design.visa.com/patterns/file-upload/usage/)
- **Camera refused**: another way in, an upload. [Stripe](https://support.stripe.com/questions/uploading-photo-of-government-issued-id-faq)
- **Text in a field on iOS**: below 16px Safari zooms the page. [CSS-Tricks](https://css-tricks.com/?p=339455), [GitLab](https://gitlab.com/gitlab-org/gitlab/-/merge_requests/220666)
- **From my own knowledge, not looked up**: one question at a time with letters A, B, C (Typeform), a comment with @ (GitHub, Slack), the `?` dialog of shortcuts (Gmail, GitHub), photos of a listing with a cover (Airbnb), signing (DocuSign), a builder with types left, page centre, settings right (Google Forms, Tally).

I read summaries of these pages in the search results, not each page in full.

## Rules for the group

1. **A form is 400px wide in half a card, never 234px.** One column; two only for what is read together (arrival and departure, postcode and city). Actions at the right end, the blue one last.
2. **A card starts where the story is good**: with two files in the list, with an answer chosen, with an error shown. Empty is one card.
3. **An error names its field**: "Enter your name.", not "Fill in this field."
4. **Every job ends.** Send, Publish, Merge and Import say what happened in the `<output>` ("Merged. Mira Olsen has one record."), with "Undo" or "Start again" where something went away. On load nothing takes the focus and nothing opens.
5. **A builder, a mapper and a merge table are `bare=true`**, a whole row, with their own frame off.
6. **One blue button per card.** Upload, Replace, View and Use all are outlined or text.
7. **A camera never asks at rest and is never an empty black box**: a drawn scene runs while its card is in view, plays once, then stands still with "Again". Only Default uses the real camera, after a press.
8. **What only opens by typing is announced** in the placeholder and the `<output>`: "Type @ to see the team.", and a card beside it shows the finished text.

## Page by page

W = whole row, H = half, T = third. No heading, no intro, no "Slots", no "Language" on any page; what they said goes to the Docs. Code that a card needs stands under the grid. "Out" is an `<output>`.

### form: 9 cards -> 6 (the mock)

| #   | Card            | Width | Shows                                                                                                                                                                                                                                                                                                                                            |
| --- | --------------- | ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | Default         | H     | New. Name, Email ("We answer within a day."), Message (9 rows), blue "Send". Out: "Sent. Thank you, Mira." Needs the shared width (below)                                                                                                                                                                                                        |
| 2   | With errors     | H     | was "Error summary heading", "Server errors". The summary and two fields in error at rest, with words of the app through `setErrors`; an order number that is right. Typing clears each one                                                                                                                                                      |
| 3   | Book a stay     | W     | New, **all inputs together**: two dates, number, select, two checkboxes with a second line, text, email, phone, two radios, a note. At the right the harbour, "Quay House", 3 nights at €140 = €420, breakfast €36, total €456 and "Book for €456". Ticking the bikes adds €48. Dates move with the page (`data-example-today`, as the planners) |
| 4   | Order lines     | W     | was "Repeating contacts", "Compact rows", "Rows from data". `c2-form-list`: product, quantity, €18.00 and €20.00, sum, a quiet cross; 2, 1 and 3 cups, total €116.00; outlined "Add a line". The sums follow                                                                                                                                     |
| 5   | Unsaved changes | H     | New. Shop name, reply address, a switch; "Shop name changed", Discard, Save. Save turns for a second, then "Saved at 10:42". Shows `dirty-change` and `waitUntil`                                                                                                                                                                                |
| 6   | Locked          | H     | New. `<fieldset disabled>`: the address of A-1038, and one line that says why                                                                                                                                                                                                                                                                    |

- **Drop:** No plus icon, Empty state and own footer (Docs), French.
- **Docs example,** two columns, each 400px: "Errors" (press Save), "Several people" (rows), "Two columns", "Optional marked". No Ada.

### form-builder: 10 -> 6

One form everywhere: "Your stay" of Quay House: How was your stay? (Great, Fine, Poor), What went wrong?, Would you come back?, Your name, Email.

| #   | Card                 | Width          | Shows                                                                                                                                                                                                                 |
| --- | -------------------- | -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Default              | W, bare, 560px | The form. Plain. The right column is empty until a field is chosen: defect, below                                                                                                                                     |
| 2   | Shown for one answer | W, bare, 560px | "What went wrong?" chosen, its settings open: Only if, How was your stay?, is, Poor                                                                                                                                   |
| 3   | Problems to fix      | W, bare, 560px | was with "Title and actions". A missing label and a double option, and an outlined "Discard", blue "Publish" in `actions`: Publish goes to the first problem; when both are right, Out: "Published. Three questions." |
| 4   | Start empty          | H, bare, 520px | was "Empty form", "Phone". The narrow builder: "Add your first field", and the "Add a field" bar                                                                                                                      |
| 5   | Preview              | H, bare, 520px | What the guest sees; "Poor" makes the next question appear                                                                                                                                                            |
| 6   | Your own field       | W, bare, 560px | was "Added field type". "Satisfaction" with a real row of 1 to 10, not an empty line                                                                                                                                  |

- **Runtime:** `selectField()` only when the builder is wider than 760px. Today it opens a sheet over the page on a phone as soon as the card hydrates.
- **Drop:** Flat look (without frame it is Default), Own empty state (Docs).
- **Docs example,** one column: "Empty", "With a form".

### json-form: 12 -> 7

| #    | Card                        | Width   | Shows                                                                                                                                                                                                                                                                |
| ---- | --------------------------- | ------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1    | Default                     | H       | Name, email, "Send me news". Plain                                                                                                                                                                                                                                   |
| 2    | Steps                       | H       | was "Stepper". Account, Plan, Confirm; plans "Studio, Shop, Warehouse"                                                                                                                                                                                               |
| 3    | From a schema               | W, bare | New, **the card that says what it is**: left a code viewer with 14 lines of schema (a parcel: weight, size, fragile, ship on), right the form it makes. Out: the value as JSON, one line                                                                             |
| 4    | Two columns                 | W       | replaces "Trade" and "LF". A label of a parcel, `c2-json-form-compact`, four columns: To (Jonas Reyes), Order A-1041, Weight 1.2 kg, Carrier (Post, Courier), Pick-up time 14:30, Status (To pack, Packed, Sent), Insured. Same grid, spans and breakpoints as Trade |
| 5    | Table                       | W, bare | was "Table", "Chart". Orders of three days: Day, Placed, Packed: Mon 14 and 9, Tue 21 and 15, Wed 17 and 16. Out: "52 placed, 40 packed."                                                                                                                            |
| 6, 7 | Only when needed; Read only | H, H    | was `"Headings`. Breakfast: Vegan opens "Which menu?" (Lentil curry, Mushroom risotto). Beside it the same answers, `readonly`                                                                                                                                       |

- **The title `"Headings` is broken on the site**: a quote in the label is printed and the rest is cut at the comma.
- **Drop:** Side labels, Compact (now 4), Settings tabs, Collapsible sections (Docs, "Layouts"), Repeatable list (Table does it), and the words "Broker", "desk", "Filled".
- **The link.** `components/json-form.mdx:162` points at `json-form/gallery#broker-chatroom`; it dies with the heading. The Broker Chatroom block does **not** use json-form (nothing under `src/blocks` imports it) and no block links here, so the block needs nothing. Write instead: "See [Two columns](/web-components/components/json-form/gallery/) for a compact form." Line 185 (`#editable-arrays`) becomes the same link with "Table".
- **Two tests read this gallery file by card name**: `json-form/test/responsive-grid.spec.ts` ("Trade", "LF") and `rows.spec.ts` ("Table", "Chart"), with their values. Move the four examples into the test folder in the same commit.
- **Docs example,** two columns: "From the schema", "Grid and a rule", "Parcel, compact" (was "Compact trade"), "Read only" (Carrier: Post; Reference empty), "Your own markup".

### questionnaire: 11 -> 5

| #   | Card           | Width | Shows                                                                                                                                                                                                    |
| --- | -------------- | ----- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Default        | H     | After a stay, 1 of 3: "What did you come for?" The harbour, A quiet week, Work, and "Something else". Then "What was good?" (several, skippable), "Would you come back?"                                 |
| 2   | Choose several | H     | was "Pick several". Question 2 of 3, two boxes ticked, Previous, Skip, Next. Same height as 1                                                                                                            |
| 3   | Inside a chat  | W     | was "Agent question", "Answered". A message "I can send A-1041 today.", a question already answered ("Which carrier?" Post), then the next one `inline`: "When should it leave?" Today, Tomorrow, Monday |
| 4   | With pictures  | H     | was "Choose a superpower". `questionItemRender`: three cups with picture 56 by 42px and price. No emoji                                                                                                  |
| 5   | Finished       | H     | was "Adventure confirmed". The `summary`: "Thank you, Mira." with the three answers in rows, outlined "Change my answers" (`reset()`)                                                                    |

- **Drop:** sundae, French, Slotted content, Skip and submit controls, Empty state (Docs).
- **Docs example,** two columns: "One answer", "Several answers", "Error" (Next pressed), "Inline", "Disabled".

### filter-builder: 9 -> 5

| #   | Card           | Width         | Shows                                                                                                                                                                                                           |
| --- | -------------- | ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Default        | W             | Orders: Status is To pack; Total is more than €50; "+ Filter", Clear                                                                                                                                            |
| 2   | Filter a list  | W, bare       | New, **it filters**: the bar over five orders (A-1042 to A-1038: number, customer, status, total). Out: "2 of 5 orders." Save view is outlined and adds a tab "To pack"                                         |
| 3   | A rule         | W             | was "Nested groups", "Automation rule". "All of: Status is Paid, and any of: Country is Norway, Total is more than €100". One nested group, no "not" in red. Then: two outlined rows "Tell Priya", "Add a card" |
| 4   | Nothing chosen | H             | The single "+ Filter" and "All 31 orders"                                                                                                                                                                       |
| 5   | On a phone     | H, 360px wide | was "Narrow" in the Docs: "Filters 2", and the sheet it opens                                                                                                                                                   |

- **Drop:** Square chips, Soft, Dense, Outlined groups, No drag handle, Slotted content.
- **Docs example,** one column: "Applied", "Groups", "Disabled".

### query-input: 7 -> 6

| #    | Card                 | Width   | Shows                                                                                                                          |
| ---- | -------------------- | ------- | ------------------------------------------------------------------------------------------------------------------------------ |
| 1    | Default              | W       | `service:web -status:>=500 env:prod`, placeholder "Filter, for example env:prod"                                               |
| 2    | Search the log       | W, bare | was "Log explorer". The field over a log viewer of 8 lines; Enter filters. Out: "3 of 8 lines. Press a chip to switch it off." |
| 3    | Suggestions          | H       | Orders: `status:`, `customer:`, `total:`. Empty, 200px of room under it. Out: "Click, then choose a field."                    |
| 4    | Unknown key          | H       | `status:paid colour:clay`, the second in red, and the sentence under it: "No field is called colour."                          |
| 5, 6 | Free words; Disabled | H, H    | `"side table" OR lamp`; `env:prod` that cannot be changed while a report runs                                                  |

- **Drop:** Blue chips, Toolbar filter, No icons, Custom icons, En français. `data/component-presets.ts` has "Log explorer" and "Blue chips" for the studio: they may stay.
- **Docs example,** two columns, 440px fields so that nothing is cut: "Chips and text", "Suggestions", "Unknown key", "Disabled".

### key-value-editor: 10 -> 6

All H. 1 **Default**: API_URL, LOG_LEVEL, CURRENCY. 2 **Secrets**: DATABASE_URL, PAYMENT_KEY masked, NODE_ENV open. 3 **Paste a file**: an empty row and the hint "Paste a .env file here", an outlined "Paste an example" that does it; Out: "Three variables added." 4 **With errors**: API_URL twice, `api-key` not allowed (was "En français"). 5 **Headers** (was "HTTP headers"): Accept, Authorization. 6 **Read only** (was "Settings view"): `mode="view"`, rows to the edge, bare.

- **Drop:** Compact, Borderless fields, Accent add button, Custom icons, Empty state (Docs).
- **Docs example,** two columns, full width: "Edit", "Masked", "Errors", "View", "Keys are fixed", "Disabled".

### import-mapper: 15 -> 7

| #   | Card                                        | Width          | Shows                                                                                                                                                                                                                              |
| --- | ------------------------------------------- | -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Default                                     | W, bare        | Customers.csv: Full name, E-mail address, Phone, Signed up, Notes. Mira Olsen, Jonas Reyes, Amara Lind. Notes not imported                                                                                                         |
| 2   | A field is missing                          | W, bare        | was "Required field missing". Products: Product, Cost, In stock; Price is not matched. Two matched, one missing, not three red                                                                                                     |
| 3   | Check the rows                              | W, bare        | was "Preview with errors", "Actions in the toolbar", "Rows with errors only". Five orders, two errors (no customer, a total "twelve"). Back and blue "Import 3 rows". Out: "3 orders imported, 2 left out." A switch "Only errors" |
| 4   | 240 rows                                    | W, bare        | was "Data source". Six a page, totals with € through `renderCell`                                                                                                                                                                  |
| 5-7 | No file yet, Reading the file, Not readable | T, bare, 160px | "Choose a file" (outlined, loads the example), "Reading customers.csv", "The file could not be read." with an outlined "Try again" that works                                                                                      |

- **Drop:** No icons or arrows, Compact and borderless, Brand colours, Renderers, French, Slotted content.
- **Docs example,** one column: "Match", "Check".

### record-merge: 6 -> 4

All W, bare, the table as wide as the card. 1 **Default**: Mira Olsen twice (Shop, Newsletter): name, email, phone, city; the phone comes from the second. 2 **Merge** (new): the same with "Use all", an outlined "Not the same person" and blue "Merge". Out: "Merged. 7 orders in one record." and "Undo". 3 **Three records**: Quay House, Quay house, QUAY HOUSE from three booking lists, names invented; without result. 4 **Groups and locked** (was "Grouped fields", "Formatted values"): Contact, then Orders; First order on 2 March, Spent €412, €96 formatted; "Customer number" locked with "From the older record".

- **Drop:** Accent result, French.
- **Docs example,** one column: "With the result", "Without", "Disabled". **Phone: wait for the High defect.**

### document-checklist: 10 -> 6

One story: to sell at the harbour market (ID, Insurance, Photo of the stand, Bank letter). All H, bare. 1 **Default**: 0 of 3. 2 **Every state** (was "Every status"): Approved until 3 March 2031, In review, Needed, overdue, Rejected "The scan is blurry", Expired, optional. 3 **Uploading** (was "Uploads in progress"): one file of 2.1 MB uploaded, one at 64%. 4 **Send for review** (was "Header and action zone"): the blue button, off until all is there. 5 **Look at a document** (was "Row actions"): outlined "View" opens the preview. 6 **Nothing to send** (was "Nothing requested").

- **Dates** count from today (`data-example-today`), or the whole page turns red.
- **Drop:** No status icon, Compact, French (cut at 390px), Read-only evidence (Docs).
- **Docs example,** two columns: "Start", "Several files", "Read only", "Disabled".

### rich-text-editor: 14 -> 5

Editors fill the width of their card; text of three to five lines. 1 **Default** H: a note about the moss cup, with a bold word, a list of two and a link. 2 **Reply** H (was "Composer"): toolbar below, Send; the message appears over it. 3 **Email with fields** W (was "Merge fields", "Field menu", "Chip renderer"): Subject, then "Hi First name, your order Order number leaves today."; outlined "Insert a field"; pressing First name edits "there if empty"; Out: "Mira reads: Hi Mira, your order A-1042 leaves today." 4 **Select to format** H (was "Inline edit"): Out: "Select a word." 5 **With a limit** H (was "Focus ring"): 486 / 500. No "Your colours": the yellow notebook is the notepad's.

- **Drop:** Notebook, Bare toolbar, Soft, Pill fields, Token look, En français, Slotted content.
- **Docs example,** two columns: "Comment", "Few formats", "Read only", "Disabled", "Error".

### mention-field: 3 -> 3, mention-textarea: 5 -> 4

The list opens only by typing, so each card says so. People: the staff with initials (Maya Lind, Jordan Reyes, Lin Aoki, Tom Becker).

| Page     | Card                 | Width   | Shows                                                                                                                                                         |
| -------- | -------------------- | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| field    | Default              | H       | Label "Ask somebody", "Type @ for a name"                                                                                                                     |
| field    | Quick add            | H, bare | was "Mentions and tags". Three tasks ("Glaze the plum cups @lin #kiln"), then the field; Enter adds the row. Out: "Type a task, @ for a person, # for a tag." |
| field    | Commands             | W       | `/refund`, `/note`, `/close` on A-1042. Out: "Refund of €20.00 is ready."                                                                                     |
| textarea | Default              | H       | Label "Comment"                                                                                                                                               |
| textarea | Comment              | H       | was "Mentions and tags". A comment of Jordan over it, the field filled "@maya can you look at the #glaze?", outlined Cancel, blue Comment                     |
| textarea | Saved replies        | H       | `/` writes a whole sentence; Out: "Type / and choose Refund sent."                                                                                            |
| textarea | People from a server | H       | With photos, and "Looking" for half a second                                                                                                                  |

- **Drop:** Themed list. **Docs examples:** keep the rows, 400px wide in two columns, add "Error" and "Disabled".

### shortcut: 6 -> 4, shortcut-sheet: 8 -> 4

Keys written as people see them: `c2-kbd` with "Alt" and "7", not "alt + 7".

- **shortcut**, all H, bare, rows from edge to edge: 1 **Default**: one switch "Focus mode" and its key (plain). 2 **An order** (was "Focus a field", "Alternative keys"): A-1042 with Search Alt /, Mark as packed Alt P or Alt Shift P, Print Alt L; Out: "Press Alt and P.", then "A-1042 is packed." Each row is a button too, for a phone. 3 **Two keys** (was "Key sequence"): Alt G then Alt O, C or H changes the page shown. 4 **Only here** (was "Scoped to a region"): a list and a note, the same key pins the one with the focus. Drop Paused (Docs).
- **shortcut-sheet**: 1 **Default** H, full width, three groups. 2 **In a dialog** H (was "Dialog from bindings"): a grey page with an outlined "Keyboard shortcuts" and "or press Alt and ."; the footer link goes, it leads nowhere. 3 **Or and then** H (was "Sequences and alternatives"). 4 **Beside the work** H (was "Compact help panel"): the film with its keys. Drop Custom rows, Empty state, French, Slotted content.
- **Docs examples:** shortcut keeps its rows at full width; the sheet "Dialog", "Inline".

### upload: 9 -> 6

| #   | Card            | Width   | Shows                                                                                                                                                            |
| --- | --------------- | ------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Default         | H       | "Invoice", one PDF. Empty                                                                                                                                        |
| 2   | With files      | H       | was "Project bundle". Label "Photos and papers"; `price-list.pdf` 1.2 MB uploaded, `moss-cup.jpg` at 64% with its picture, `opening-hours.pdf` failed with retry |
| 3   | Not accepted    | H       | New. "notes.exe is not an accepted file type.", "harbour.tif is larger than 10 MB."                                                                              |
| 4   | Paste a picture | H       | was "Paste or drop". Out: "Press the box, then Ctrl V."                                                                                                          |
| 5   | A small button  | H       | was "Compact button". In a message: text, two files, an outlined "Attach"                                                                                        |
| 6   | Import          | H, bare | was "Custom compact button". A toolbar "Customers, 48" with an outlined "Import"; Out: "customers.csv, 48 rows."                                                 |

- **Hints in words**: "PDF or Word, up to 10 MB" in the `hint` slot; the built-in ".pdf,.doc,.docx" and "image/*" is for machines.
- **Drop:** Image collection (image uploader), No icon, French, Empty state ("up to 1 MB" under "up to 10 MB").
- **Docs example,** two columns: "One file", "Several", "Button", "Error", "Disabled".

### image-uploader: 9 -> 5

The five pictures of Quay House and the cups, not the coloured mountains. 1 **Default** H: empty. 2 **States** H (was "Upload states"): done, 64%, failed. 3 **Photos of the house** W (was "Listing photos", "Numbered"): six photos on one row of 160px, "Cover" on the first, drag; Out: "The living room is now the cover." 4 **One picture** H (was "Round avatar"): "Logo of the shop", square, Replace. 5 **Many** H (was "Dense"): cups, 9 of 12.

- **Drop:** No remove button, Custom add tile, Numbered, French, Round avatar (editable avatar has it).
- **Docs example,** two columns: "Several", "One", "Disabled".

### camera-capture: 16 -> 6

| #   | Card              | Width | Shows                                                                                                                                                                                                                                         |
| --- | ----------------- | ----- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Default           | H     | The start screen; the real camera after a press. Plain                                                                                                                                                                                        |
| 2   | A receipt         | H     | was "Document", "Receipt auto-capture". The drawn receipt of A-1042 on a table (€36.00), the frame turns green, the photo is taken, "Retake" and "Use photo"; **then it stands still.** With 1 this makes the first row good without a camera |
| 3   | Front, back, face | W     | was "Identity check". Left the camera with a guest card of Quay House for Mira Olsen, not a bank card; right, after the third, the three photos with "Retake". Outlined "Again"                                                               |
| 4   | Face              | T     | was "Selfie"                                                                                                                                                                                                                                  |
| 5   | Access refused    | T     | was "Access denied", "Own error screen", "Actions". The sentence, "Try again", and an outlined "Choose a photo" that opens the file dialog and shows the picture                                                                              |
| 6   | Your own frame    | T     | was "Corner marks", "Rounded", "Own idle screen"                                                                                                                                                                                              |

- **Runtime:** stop pressing "Use photo" for the reader; play once. Without `captureStream`, or with reduced motion, show the last frame.
- **Drop:** No icons or marks, Own summary, Own quality rules (Docs), Bank card, French.
- **Docs example,** two columns of 400px: "Your camera", "Card", "Three shots", "Refused".

### barcode-scanner: 14 -> 5

1 **Default** H, plain. 2 **A cup** H (was "Product barcode"): a price tag with the same code as on the barcode page; when it is read, `done` shows the picture of the clay cup, "Clay cup, €18.00", "24 in stock" and "Scan again": better than thirteen digits on black. 3 **Count the shelf** W, bare (was "Inventory count"): left the belt, right the list that grows: Clay 3, Moss 2, Plum 1. Out: "6 cups counted." 4 **Check in** H (was "Ticket check-in"): "Welcome, Mira. Quay House, 2 guests." 5 **Without a camera** H (was "Actions", "Access denied", "Own error screen"): "Type the code" opens a field that works.

- **Drop:** No screen icon, Brand window, Corner marks, Data Matrix, Own decoder (Docs), Custom icons, French.
- **Docs example,** two columns: "Your camera", "One code", "Many codes".

### signature-pad: 4 -> 4

1 **Default** H: label "Sign for the parcel". 2 **Agree and sign** H (new): three lines of the house rules, name, pad, outlined "Clear", blue "Sign". Out: "Signed by Mira Olsen at 10:42." 3 **Signed** H, `readonly`, on `.paper`: the receipt of A-1040 with a drawn signature and the date. 4 **Not signed** H: `required`, in error. Draw two believable signatures: the zigzag of today is a seismograph.

- **Drop:** Fountain pen, Line only (its line has round ends), Marker.
- **Docs example,** two columns: "Empty", "Read only", "Error", "Disabled".

## What must be shared

1. **`MdxCodeBlock.astro`, width of a form.** In a card, `c2-form`, `c2-json-form`, `c2-upload`, `c2-rich-text-editor`, the mention fields and `c2-key-value-editor` are `width: 100%; max-width: 400px` (rich text and key-value: none), so that a plain Default is good. Today they shrink to 234px because the card centres them.
2. **`$frameless`**: add form-builder, import-mapper, document-checklist. Record merge and JSON form's table fill a bare card.
3. **Runtimes**: `FormListExamplesRuntime` becomes `FormExamplesRuntime` (send, save, errors, sums); `UploadExamplesRuntime` seeds real files with real sizes ("8 bytes" today) and real pictures; the camera and scanner runtimes play once; `QuestionnaireExamplesRuntime` loses its emoji. All lose their French.
4. `data-example-today` on dates in fields and checklists.

## Defects of the components

**High**

- **Form: an error of the server can be lost.** `errors='{"email":"Already a member."}'` shows on the field on one load and not on the next: missing in 3 of 10 loads of the same page (light picture of today; twice in my runs, at 1440 and 390px). The summary always appears, without the field's message, and the field looks right. Server-rendered page. `form.ts`, `applyServerErrors` runs while `c2-form-field` is not hydrated yet; probable, not traced.
- **Filter builder: "+ Filter" cannot be read under the pointer.** It turns full blue with grey text, 1.1:1, in hover and while its list is open. `filter-builder.scss`, lines 157 to 170, sets the background of the button, not its hover. Same for "Clear", read in the code.
- **Filter builder, phone: the value is invisible.** "Assignee is ×", "Estimate > ×", "Status is ...": what is filtered is the one thing that is cut. In groups (390px) no nested value can be read, and each nested group needs a line for its ×. Let a chip wrap, or cut the field first.
- **Record merge, phone: there is nothing to compare.** At 390px the table is 479px wide in 324px: the second record and the result are outside, with no sign, and the result breaks into single letters, so rows are 78, 116 and 135px high. `record-merge.scss`, line 23, `overflow-wrap: anywhere`. Stack each field: its name, then the values under each other.
- **Document checklist: a file is "Uploaded" at 18%.** The badge, the tick and "1 of 3 provided" count it at once, and `required` is satisfied (read in the code), so a form can be sent before the file is there. `document-checklist.ts`, line 205: any file that is not in error counts.
- **Text fields on a phone are 14px** (13px in the key-value editor): iOS zooms the page at each press. Measured at 390px with a touch screen in form, rich text, query input, mention, questionnaire, JSON form, form builder. For all five groups.

**Medium**

- **Upload, `variant="compact"`: its icon is blue on blue**, so the button has a hole at its left. `upload.scss`, `.upload-icon` keeps the action colour inside the button.
- **Form: the summary does not say which field.** "Fill in this field." as a link, three times in a long form. Put the label before it ("Name: fill in this field"), `form.ts`, line 771.
- **Questionnaire: its own black buttons and dots** beside the theme's blue, and its own rounder buttons; after a click the whole answer gets the keyboard ring (`:focus-within`, `questionnaire.scss`, line 122). "Save" at the end, then a summary with no way back.
- **Form builder: an empty white column** of 240px until a field is chosen. "Choose a field to change it." is missing. `selectField()` opens a sheet on a narrow screen without a press.
- **Query input: long text is cut without a sign** ("timed ou", "connection rese"), and on a phone an empty second line stays under two chips. Escape empties the whole query, with no way back (documented; a second Escape by habit deletes the work).
- **Document checklist: a full blue button per row**, and no variable for it. Native look should be outlined.
- **JSON form**: frame around frame for a table, "+ Add row" with a typed plus, the menu of a row centred, a slider without its value, "Next" at the left in step one and at the right in step two.
- **Filter builder: letters with a tail are cut** ("In progress", "Ana Ng"), also in query input; a chip has `line-height: 1`. In the value list the counts do not line up at the right, 120 touches the edge. A "not" group is framed in red: nothing is wrong.
- **Signature pad: a saved signature does not scale.** Made at 360px, it leaves the box at 322px (Docs on a phone).
- **Barcode scanner: the picture goes when a code is read**, black with digits; people cannot see what was read.
- **Camera: the hint lies on the lower edge of the frame**, over the total of the receipt; the summary puts "Retake" far from its photo.
- **Import mapper: the preview is cut on a phone** without a sign; a date breaks into three lines.
- **Mention field and textarea: no way to show the list at rest**, for a page, a test or a guide.

**Low**

- Record merge: "Empty" in the result looks like a value; nothing warns when a full value is dropped for an empty one. Upload and checklist say "application/pdf · 234 kB": "PDF, 234 kB". Image uploader: 48px of air between the tiles and the hint; "Replace" off the centre of a round picture; in "Dense" the add tile is larger than the photos. Rich text: B, I, U, S in a serif font beside thin icons. Shortcut sheet: "Ctrl+K" in one key, "Alt+G then Alt+I". Form list: "Add another" dashed, all else is solid. Phone input (group D): +47 22 12 34 56 is written "221 23 456", and 07700 900123 gets the flag of Jersey. Key-value editor on a phone: long names are cut to "STRIPE_SECRE".

## What must not be lost

The error beside the field and the focus on the first one; the rows of a form list that keep their values when they move; undo and redo in the builder, and the new field whose label is ready to be typed; letters A, B, C in the questionnaire; chips that can be switched off in the query input; the .env that splits into rows; auto-matching that says it guessed; the exact words of a wrong cell; retry that keeps the file; drag with a clear line, and the keyboard for it, in the photos; the link box of the editor that stays at the word; the camera that says "Hold still" and takes the photo by itself; the filter sheet of the phone, calm and readable.

## Verdict per page

| Page                            | Verdict   | Main reason                                                                         |
| ------------------------------- | --------- | ----------------------------------------------------------------------------------- |
| form                            | Not ready | no form on it; lost server error                                                    |
| form-builder                    | Not ready | a frame in a frame; a sheet opens by itself on a phone. Best component of the group |
| json-form                       | Not ready | trading; a broken title                                                             |
| questionnaire                   | Not ready | violet and orange; black buttons                                                    |
| filter-builder                  | Not ready | unreadable button; values lost on a phone                                           |
| query-input                     | Not ready | filters nothing; nine lines of variables first                                      |
| key-value-editor                | Not ready | ten looks of two rows. Close to ready                                               |
| import-mapper                   | Not ready | 15 cards, real companies. Close to ready on a desktop                               |
| record-merge                    | Not ready | real companies; unusable on a phone                                                 |
| document-checklist              | Not ready | rows of blue; "Uploaded" too early                                                  |
| rich-text-editor                | Not ready | 320px boxes with one sentence                                                       |
| mention-field, mention-textarea | Not ready | eight empty fields                                                                  |
| shortcut, shortcut-sheet        | Not ready | a switch and a key in an empty card; the dialog itself is good                      |
| upload                          | Not ready | no file anywhere; a hole in the button                                              |
| image-uploader                  | Not ready | coloured mountains. Good states                                                     |
| camera-capture, barcode-scanner | Not ready | black boxes                                                                         |
| signature-pad                   | Not ready | looks only; no signing                                                              |

## Limits

Tried: mouse and keyboard in all of them in Chromium; typing, wrong values, sending; files that succeed, fail and are refused; dragging a photo; drawn scenes for camera and scanner; the phone at 390px, record merge also at 360px. Not seen: Firefox and Safari, a real phone or camera, a real screen reader, right to left, dragging inside the form builder and the rule groups, pasting a picture, the light of the camera, dark on a phone except in the mock, the open lists in dark except the filter builder's. Only form was built as a mock; the other layouts are worked out on paper and must be looked at once made. In the mock the sums do not follow, the buttons do nothing, the "sliders" and "code" buttons are copies, and "With errors" was brought to rest by a script.
