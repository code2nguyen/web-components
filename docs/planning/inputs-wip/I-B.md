# Inputs, group B: choosing

Pages: checkbox, checkbox-group, radio, switch, chip, select, tree-select, autocomplete, cascader, facet-list, choice-matrix, rate, scorecard, view-options, theme-select, tag-input, emoji-picker. Gallery and Docs example of each. Read-only: nothing in the repository was changed.

**Verdict: Not ready, all seventeen pages.** The components are calm, and most behave well once open. The pages show them shut, without a label, in the middle of an empty card: 169 cards, where 69 are enough. Three components also have a fault that a user meets at once: a rating that must be filled in shows five red stars, a select in View options is blank, and a field with an error text throws in the browser.

- Mock: `/tmp/claude-0/s/433393904989/scratchpad/look/I-B-mock.png` (select: light, dark, the other lists open, phone). Made in the live page with the real components. Source, with every value: `i-B/mock.js`.
- The two looks of the switch: `/tmp/claude-0/s/433393904989/scratchpad/look/I-B-switch.png`
- Other pictures and scripts: `/tmp/claude-0/s/433393904989/scratchpad/look/i-B/` (`s/` for the states).

## What a person sees today

1. **A box of 16px in a card of 354px.** Checkbox has 29 cards, none with a label. Thirteen are an icon alone: heart, star, bell, moon, lock. Nothing says what a press does.
2. **Select is 28 times the same closed field.** "France" stands in ten cards. The list, which is the component, is seen nowhere without a press. The same holds for tree-select, autocomplete, cascader, view-options and theme-select: 63 of the 169 cards are a closed trigger.
3. **No label, no error, no hint.** Not one card of the seventeen galleries shows a field that is wrong, except one invalid address in the Docs of tag-input.
4. **A colour or a hidden mark makes a card**: Neutral, Rose, Pill, Soft accent, No arrow, No chevron, No empty stars, No search icon, No clear button.
5. **The pages are not told apart.** Radio has a card "Rating" with one star lit out of five, which is wrong for a rating; checkbox-group has "Filter chips row", which is not chips; autocomplete has "Run a command", which is `c2-command`.
6. **Famous people and real companies**: Ada Lovelace, Grace Hopper, Linus Torvalds in the select's search, "Hooli", "Northwind", "Globex". Dollars, medicines, regions of a cloud.
7. **Text before the first card** on every page but rate and scorecard, up to nine lines on a phone. A French card on seven pages.
8. **On a phone** a scorecard is cut in the middle of a column, and each row of a facet list carries "Only" and a dash.

## Which job belongs to which

Write one line of it in the first paragraph of each Docs page, with a link to the neighbour.

**A list that opens**

| Component    | The job                                                                                                            | Not                                           |
| ------------ | ------------------------------------------------------------------------------------------------------------------ | --------------------------------------------- |
| select       | One of 5 to 15 known options, or a few. The person knows roughly what is in the list. `searchable` from about 15   | typing something new                          |
| autocomplete | Find one record among hundreds by typing: a customer, a product. It may come from a server and may be created      | a short list                                  |
| tree-select  | One place, or several, in levels that are opened: a category, a shelf. What counts is the place                    | a path read as a whole                        |
| cascader     | A path, level by level, side by side: country, region, town. Each answer decides the next. What counts is the path | several answers, more than 3 levels           |
| tag-input    | Words the person makes up, or a pasted list: tags, addresses. Nothing to choose from                               | records that exist (autocomplete, `multiple`) |

**In view from the start**

| Component      | The job                                                                                    | Not                        |
| -------------- | ------------------------------------------------------------------------------------------ | -------------------------- |
| checkbox       | One yes or no that is sent with the form: terms, gift wrap. Or the choice of rows          | what works at once         |
| checkbox-group | Several of 2 to 7, one answer                                                              | one of several             |
| switch         | On or off, and it works at once. No Save button near it                                    | a form with a Send button  |
| radio          | One of 2 to 5, all worth reading before choosing                                           | more than about 6 (select) |
| chip           | A filter over results in view, or a small thing that can be taken away: a person, a filter | a form question            |
| facet-list     | The values of one property with their counts, beside results. Include, and exclude         | a form                     |

**A judgement**

| Component     | The job                                                                                             | Not                     |
| ------------- | --------------------------------------------------------------------------------------------------- | ----------------------- |
| rate          | One opinion, in stars                                                                               | several questions       |
| choice-matrix | Several rows that take the same answers: who may do what, how far do you agree. Nothing is added up | a result                |
| scorecard     | A matrix that is added up: points, weights, a must, a verdict                                       | opinions without points |

## The conventions compared with

- **Switch or checkbox**: a switch acts at once, without Save; otherwise a checkbox. [Nielsen Norman](https://www.nngroup.com/articles/toggle-switch-guidelines/), [Primer](https://primer-docs-preview.github.com/product/components/toggle-switch/guidelines)
- **How many options**: under 7, radio or checkboxes; under 12, a select; more, with search. [Elastic](https://eui.elastic.co/docs/components/forms/selection/overview/). Select for 2 to 12. [SAP Fiori](https://www.sap.com/design-system/fiori-design-web/v1-154/ui-elements/select/usage). Search from 8. [Helsinki](https://hds.hel.fi/components/dropdown)
- **Tree select or cascader**: the first is for the place, the second for the whole path. [Semi Design](https://cdn.jsdelivr.net/npm/@douyinfe/semi-ui@2.99.2/content/input/cascader/index-en-US.md), [Ant Design](https://ant.design/components/cascader)
- **Chips**: a filter chip is chosen or not, an input chip is something entered and can be removed. [Android](https://developer.android.com/develop/ui/compose/components/chip)
- **Filters of a shop**: a count beside each value, several per group, ten and then "Show more", what is applied also above the results. [Baymard](https://baymard.com/blog/ecommerce-filter-ui), [applied filters](https://baymard.com/blog/how-to-design-applied-filters), [Shopify](https://shopify.dev/docs/storefronts/themes/navigation-search/filtering/storefront-filtering/storefront-filtering-ux)
- **Grids of questions**: at most about 5 by 5; on a phone, one question after the other. [US Census](https://www.census.gov/library/working-papers/2017/adrm/rsm2017-14.html), [study](https://journals.sagepub.com/doi/abs/10.1177/0894439318773733)
- **What shows a state needs 3:1**: [WCAG 1.4.11](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast)
- **From my own knowledge, not looked up**: the tick of the chosen option (macOS, iOS, Radix), status in the row (Notion, Linear), the Display panel (Linear), the emoji picker (Slack), addresses (Gmail), stars of a product (Amazon).

Search results gave me summaries of these pages; I did not open each one in full.

## Rules for the group

1. **One card per page shows the list open**, the first one. The card keeps the height of the list (344px) so nothing covers the next card. It opens when the card is on screen and closes when it leaves; see "Shared". Only one per page: the browser closes the first when a second one opens.
2. **Every field stands in `c2-form-field`** with a label, 320px wide at most. The width of a field is never an example.
3. **One card "In a form"** on the pages of fields: filled, wrong with its sentence, disabled with its reason. No card for one state alone.
4. **A small control stands in its surroundings**: a status in the row of an order, a heart on a product, a sort field over its list. What it changes is in the same card, and it changes.
5. **What is chosen**: one of several has a tick, several have boxes; the text keeps its colour. Blue text on a tint only in Default, where the component is shown as it is.
6. **A question, not a category**, above radio, checkboxes and stars: "Where can we leave the parcel?", not "Options".
7. **Chosen at rest**: radio, select and matrix start with an answer, rate starts empty, except where the card shows an error.
8. **Sums and counts are true**: the prices add up, the counts of the filters are those of the six cups: 250 ml Corn and Chalk, 300 ml Clay and Sea, 400 ml Moss and Plum; €20 for Moss and Plum, €18 for the rest; Chalk is sold out.

## Page by page

W = whole row, H = half, T = third. No heading, no intro, no "Slots", no "Language" on any page. Code that a card needs stands under the grid. "Out" is an `<output>`. Order in the table is order on the page.

### select: 28 cards -> 7 (the mock)

| #   | Card          | Width   | Shows                                                                                                                                                                                                                                 |
| --- | ------------- | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Default       | H       | Open. "Delivery": Standard "Two to four days" €4.90 (chosen), Express "Tomorrow before 12:00" €9.90, Parcel box "Open day and night" €3.90, Collect in the shop "From 16:00 today", Free. No variables. `label` keeps the field short |
| 2   | In a form     | H       | New. Country "Norway"; Delivery empty, "Choose how to send the order."; Pick-up day disabled, "Only when you collect in the shop." Choosing a delivery clears the error; Collect enables the day                                      |
| 3   | In a list     | H, bare | was "Status dots", "Status with stages". Orders A-1042 to A-1038, each with a select without a border: a dot and To pack, Sent, Delivered, Returned. Out: "Click a status to change it.", then "A-1041 is sent."                      |
| 4   | Sort by       | H, bare | was "Check indicator", "Compact". A bar "5 cups" and a select of 32px; five cups with picture and stock. Fewest in stock, Most in stock, Name: the rows move                                                                          |
| 5   | Search        | T       | was "Searchable", "Option groups". "Ship to", 27 countries, Nearby and Europe; "Search 27 countries"; nothing found: "We do not ship there yet."                                                                                      |
| 6   | Several       | T       | was "Checkbox multiple", "Label picker with actions". "Show this cup in": boxes, Clear and a blue Done that work                                                                                                                      |
| 7   | With pictures | T       | New. "Colour": picture, name and price in the field and in the list, 52px high                                                                                                                                                        |

- Two grids: 1 to 4 with two columns, 5 to 7 with three.
- **Drop:** Soft filled, Pill, Underline, Brand outline, Large, No arrow, Flat rows, Chevrons (looks); Icon only trigger (theme-select); Prefix icon, Short labels (Docs); both typeahead cards (a sentence in the Docs, it is there already); Server search (autocomplete); Custom empty state (is in 5); Loading state, En français.
- **Docs example,** 15 rows today. Six, in two columns: "One", "Several", "Search", "Create", "Read only and disabled", "An option that is off".

### tree-select: 4 -> 4

| #   | Card         | Width | Shows                                                                                                                                                                                 |
| --- | ------------ | ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Default      | H     | Open. "Category" of the Moss cup: Tableware (Cups: Espresso cups, Coffee cups, Tea cups; Plates; Jugs), Textiles (closed), Lamps. "Coffee cups" chosen                                |
| 2   | Several      | H     | was "Tag chips". "Sell in": `checkbox-selection`, `clearable`, `max-chips="2"`: Norway, Hamburg, "+1". The list: Nordics (Norway, Denmark, Sweden), Germany (Hamburg, Berlin), France |
| 3   | Where is it? | H     | was "Searchable, leaf only" of the Docs. "Shelf": Hall A, Rack 3, Shelf B4. `show-path`, `leaf-only`, `searchable`: "Hall A / Rack 3 / B4"                                            |
| 4   | In a form    | H     | "Folder" wrong, "Choose a folder for the invoice."; "Team" disabled, filled                                                                                                           |

- **Drop:** Soft filled, Bare trigger (looks).
- **Docs example,** two columns: "One", "With its path", "Boxes", "Search", "Read only and disabled".

### autocomplete: 11 -> 4

| #   | Card          | Width | Shows                                                                                                                                                                                                          |
| --- | ------------- | ----- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Default       | H     | "Customer", "Name or town". Eight customers with initials and town. A click shows the last three (`recent-items`). Out: "Type be.", then "Mira Olsen, Bergen."                                                 |
| 2   | From a server | H     | was "Search a remote catalog". "Product": six cups with picture, price, stock; 600 ms with the spinner; Chalk `disabled`, "Sold out". Nothing found: "No cup called x." `show-empty`. Out: "Type cup, then x." |
| 3   | Several       | H     | was "Pick several records", "Avatar chips". "Who comes to the photo shoot?": Jordan Reyes and Lin Aoki with photos, "Add a person"                                                                             |
| 4   | Add a new one | H     | was "Create a missing record". "Supplier": four, and "Add Nordlys Clay"; Out: "Nordlys Clay is added."                                                                                                         |

- The open list cannot be shown without the focus (see the defects), so this page has no open card: the Out lines carry it. If the defect is fixed, 1 opens with "be" typed.
- **Drop:** Run a command (`c2-command`), No clear button, Custom icons, French; "Custom row renderer" goes to the Docs as code.
- **Docs example,** full width: "One", "Several", "From a server", "Wrong", "Disabled".

### cascader: 7 -> 3

| #   | Card      | Width | Shows                                                                                                                                                                                                      |
| --- | --------- | ----- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Default   | W     | Open. "Ship from": Norway (Vestland, Trøndelag, Oslo), Denmark, Germany; Vestland (Bergen, Voss, Florø). Norway / Vestland / Bergen chosen. The field at the left, 320px wide, the panel of 450px under it |
| 2   | Any level | H     | was "Choose any level". "Who answers?": Acme, Workshop, Glaze. `change-on-select`: "Workshop" alone is an answer                                                                                           |
| 3   | In a form | H     | "Category" wrong, "Choose down to the last level."; a second one read only, filled                                                                                                                         |

- **Drop:** Hover explorer (a line in the Docs: a finger cannot do it), No chevrons or check, Custom icons, Empty state, En français.
- **Docs example,** two columns: "A path", "Any level", "Opens on hover", "Disabled".

### tag-input: 5 -> 4

| #   | Card          | Width | Shows                                                                                                                                         |
| --- | ------------- | ----- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Default       | H     | "Tags" of the Moss cup: Handmade, Gift. Hint "Press Enter after each one."                                                                    |
| 2   | Addresses     | H     | was "Emails" of the Docs. "Send a copy to": mira@example.com, jonas@example.com, and "amara@" in red, "amara@ is not an address." `validator` |
| 3   | At most three | H     | "Words for the search", `max="3"`, three filled, hint "3 of 3". A fourth is refused, and the hint says so                                     |
| 4   | Paste a list  | H     | New. "Order numbers", empty. An outlined "Paste five numbers" puts in "A-1042, A-1041; A-1040 ...": five tags at once, `split-pattern`        |

- **Drop:** Pills, Soft filled, Compact (looks), Custom icons.
- **Docs example,** two columns: "Words", "Addresses", "At most three", "Read only and disabled".

### checkbox: 29 -> 5

| #   | Card        | Width   | Shows                                                                                                                                          |
| --- | ----------- | ------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Default     | T       | "Keep me signed in", "For 30 days on this device."                                                                                             |
| 2   | Required    | T       | "I have read the house rules of Quay House", wrong: "Please read and accept the rules." Ticking clears it                                      |
| 3   | Favourite   | T       | was thirteen icon cards. The picture of the Moss cup, a heart at its corner, 32px; Out: "Saved."                                               |
| 4   | Choose rows | H, bare | New. A head row with a mixed box and "2 of 5 chosen", five orders. All, none and some work                                                     |
| 5   | Extras      | H       | was "Trailing" of the Docs. Gift wrap €4.00 (ticked), A card with your words €2.00. Under a line: Moss cup €20.00, Total €24.00, which follows |

- **Drop:** the six box styles, Notification toggle, the three hover cards, the other marks and icons. One sentence with one code block in the Docs for `checkmark` and `uncheckmark`.
- **Docs example,** two columns: "Label", "With a second line", "Mixed", "Disabled", "Your own mark".

### checkbox-group: 9 -> 4

| #   | Card         | Width | Shows                                                                                                                                                          |
| --- | ------------ | ----- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Default      | H     | "Tell me when", "You can choose several.": My order is sent (ticked), It is delivered (ticked), A sold-out cup is back                                         |
| 2   | At least one | H     | "What is wrong with it?": Broken, Wrong colour, Too small, I changed my mind. `required`, error "Choose at least one."                                         |
| 3   | Up to two    | H     | was "Limit reached", "Modifier group". "Two samples with your order": five glazes with a small picture; two ticked, three off; "2 of 2" in grey, not in orange |
| 4   | As cards     | H     | was "Add-ons with prices". A stay at Quay House: Breakfast "Until 11:00" €12, Two bikes "All day" €15, Late check-out "Until 14:00" €30. One chosen            |

- **Drop:** Monochrome, Filter chips row, Settings list, Custom icons, Mixed and unchecked marks.
- **Docs example,** two columns: "Group", "Side by side", "Up to two", "Disabled".

### radio: 12 -> 4

| #   | Card     | Width | Shows                                                                                                                                                                                                                                |
| --- | -------- | ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | Default  | H     | "Where can we leave the parcel?": At the door, With a neighbour (chosen), In the parcel box. 320px                                                                                                                                   |
| 2   | Required | H     | "How will you pay?": Card "At once", Bank transfer "We send it when it has arrived", In the shop. None chosen, error "Choose how to pay."                                                                                            |
| 3   | As cards | W     | was "Cards". Quay House, three side by side: Flexible €140 a night "Free to cancel until the day before" (chosen), Saver €119 "No refund", Week €105 "From seven nights". One below the other on a phone. Out: "Three nights: €420." |
| 4   | Size     | W     | was "Segmented". Picture of the cup, name, price, "Size": 250 ml, 300 ml, 400 ml as outlined boxes without a dot, one with a dark border; 250 ml off, "Sold out". Price and picture follow                                           |

- **Drop:** Outlined accent, Large, Success, Compact list, Square (a radio that looks like a checkbox teaches the wrong thing), Check mark, Icon indicator, Rating (rate), Check list (list).
- **Docs example,** 9 rows today. Five: "Group", "Side by side", "With a second line", "Disabled", "As cards".

### switch: 8 -> 4

| #   | Card          | Width   | Shows                                                                                                                                                         |
| --- | ------------- | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Default       | H       | "New orders", "A message for each one." On                                                                                                                    |
| 2   | Opening hours | H, bare | New. Monday to Sunday, 44px a row: day, hours, switch. On: "10:00 to 18:00"; off: "Closed" in grey. Sunday off                                                |
| 3   | Opens more    | H       | New. "Holiday mode" off at rest; on, a date and a sentence for the customers appear under it                                                                  |
| 4   | Saving        | H       | New. "Shop is open". A press moves it at once, "Saving" under it for 800 ms, then "Saved". The second press fails: it goes back, "Could not save. Try again." |

- **Drop:** Large, Small, Outlined, Success, Square (looks), Icons and Label first (Docs).
- **Docs example,** two columns: "Label", "With a second line", "Label first", "Icons", "Disabled".

### chip: 8 -> 4

| #   | Card              | Width   | Shows                                                                                                                                                       |
| --- | ----------------- | ------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Default           | H       | Over the six cups, small pictures in two rows: 250 ml, 300 ml (chosen), 400 ml, In stock. The pictures follow. Out: "2 of 6 cups."                          |
| 2   | One of four       | H, bare | was "Solid choice". Orders: All, To pack, Sent, Returned over five rows. Exactly one                                                                        |
| 3   | People            | H       | "Who looks after Quay House?": Jordan Reyes and Lin Aoki with photos, Tom Becker with initials, each with a cross. Out: "Tom Becker is removed." and "Undo" |
| 4   | A filter in parts | H       | was "Sentence filters". Status, is, To pack; Placed, after, 1 June. A press on a part opens its list (`c2-menu`), the cross removes                         |

- **Drop:** Square tag, Soft tones, Selected and remove icons, Filter bar (chip-group has the bar).
- Repair the cut "g" first: on this page it would be in every card.
- **Docs example,** two columns: "Plain", "Can be chosen", "Can be removed", "In parts", "Disabled".

### facet-list: 5 -> 4

| #   | Card         | Width   | Shows                                                                                                                                                                                                        |
| --- | ------------ | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | In a shop    | W, bare | New, first. Left 240px: Size (250 ml 2, 300 ml 2, 400 ml 2) and Price (€18 4, €20 2); right the six cups, and above them "6 cups", the filters in use as chips and "Clear". On a phone the lists stand above |
| 2   | Default      | T       | "Status" of 31 orders: To pack 4, On the way 6, Delivered 17, Returned 3, Cancelled 1. "To pack" chosen                                                                                                      |
| 3   | Long list    | T       | "Town", `searchable`, `max-items="5"`, "Show all 12"                                                                                                                                                         |
| 4   | Without some | T       | New. Status: one left out, in red with a line through it; `actions` "Only" and "Exclude". Out: "Point at a row for Only and Exclude." (`on-hover`)                                                           |

- 1 needs `wide=true` and may stand last when the grid demands that Default is first.
- **Drop:** Compact, Soft accent, No chevron; "error", "warn", "eu-west-1".
- **Docs example,** two columns: "Several facets", "Search in a long one", "Sorted by name". One of each, not two.

### choice-matrix: 9 -> 4

| #   | Card               | Width   | Shows                                                                                                                                                                                                          |
| --- | ------------------ | ------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Default            | H, bare | "Tell me about": New order, Return, Sold out, New review; Email, Phone, Text message. Text message off for reviews                                                                                             |
| 2   | Who may do what    | H, bare | was "Compact". Owner, Editor, Guest; See orders, Change orders, Refund, See sales. `toggles="columns"`                                                                                                         |
| 3   | How was your stay? | W, bare | was "Scale". Quay House: The house was clean, It was quiet, The key was easy to find, We would come again; five answers from "Not at all" to "Very much". `required`; an outlined "Send" marks what is missing |
| 4   | A note on a row    | W, bare | was both "Under a row" cards. A return with three things: Good, Damaged, Missing. "Damaged" opens a field "What is broken?"                                                                                    |

- Full width of the card, columns of equal width, so the table does not float. 3 on a phone: see the defects.
- **Drop:** Soft accent, Medication reconciliation (a medical example for the most careful readers, and record-merge has the job), Plan picker, French.
- **Docs example,** one column: "Boxes", "One answer a row", "Groups". The last with four rows, not seven.

### rate: 10 -> 5

| #   | Card           | Width   | Shows                                                                                                                                       |
| --- | -------------- | ------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Default        | T       | "How do you like the Moss cup?", empty. 24px                                                                                                |
| 2   | Average        | T       | was "Readonly score". Picture, "Moss cup", 4.5 stars, "4.5 from 120 reviews". `readonly`, `allow-half`                                      |
| 3   | Your colours   | T       | was "Rose". Hearts are not possible (one shape), so clay red stars, one card                                                                |
| 4   | Write a review | H       | New. Stars, a word for each ("Good"), a text area, blue "Send". Without stars it says "Choose 1 to 5 stars." Wait for the first High defect |
| 5   | Three opinions | H, bare | New. Quay House: Clean, Quiet, The harbour; a row each, `clearable`. Out: "Press the same star again to take it back."                      |

- **Drop:** Half star, Small, Large, Ten point, No empty stars, En français.
- **Docs example,** two columns: "Stars", "Halves", "Read only", "Disabled".

### scorecard: 6 -> 4

| #   | Card                 | Width   | Shows                                                                                                                                                          |
| --- | -------------------- | ------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Default              | W, bare | "First talk with a potter": Work (Throwing x2, Glazing), Team (Works with others, a must). All answered: 8 of 8, 3 of 4, 4 of 4, total 15 of 16, 94%, "Invite" |
| 2   | A must that failed   | H, bare | was "Support QA". "Before a parcel leaves": Right cup (a must) no, Wrapped, Card inside, Label straight. 3 of 4, "Failed: Right cup"                           |
| 3   | With a note          | H, bare | was "Inspection checklist". The check of Quay House after a stay: four rows, one with "One chair is loose. Jordan repairs it on Friday."                       |
| 4   | Words for each level | W, bare | was "Grading rubric". A glaze: Colour, Surface, Edge; three levels with a short sentence, not four                                                             |

- **Drop:** Accent summary, French.
- **Docs example,** full width: "Interview", "Yes or no". "Disabled" takes 420px to say nothing: out.

### view-options: 7 -> 3

| #   | Card                         | Width   | Shows                                                                                                                                                                   |
| --- | ---------------------------- | ------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Default                      | W, bare | Open. A bar "Orders" with the button at its right, the list under it; the panel lies over the right half. Group by Status, sort by Placed, hide Total: the list does it |
| 2   | Saved views                  | H, bare | The same bar with "To pack today", "Modified" after a change, Save as. Two views: one of the shop that is locked, one of your own                                       |
| 3   | One sort, and a row of yours | H, bare | was "Compact", "Extra row". `max-sorts="1"`, a slotted "Small rows" switch that works                                                                                   |

- **Drop:** No icons, Soft panel, Vues (French).
- **Docs example,** two columns: "Everything", "One sort", "Saved views", "Your own button" (outlined, one button; today a blue one touches a second one).

### theme-select: 6 -> 3

| #   | Card          | Width   | Shows                                                                                                                                                                                                                                             |
| --- | ------------- | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | In a page     | H, bare | New. A small page of Quay House (head with name and the button, a picture, two lines), 220px. `target` is that page, which turns light or dark. Its colours are its own `light-dark()`: the theme of the site does not change inside a part of it |
| 2   | With its name | H, bare | was "Outlined". A settings row "Appearance" with `show-label` and a border; under it "Language English" for the surroundings                                                                                                                      |
| 3   | Light or dark | H       | was "Compact toggle". Two modes, one press, no menu                                                                                                                                                                                               |

- Out for 1: "Point at the button for the list, or press it for the next one."
- **Drop:** Pill, Solid, Custom icons.
- **Docs example:** "Three modes", "Two modes", "With its name", "Disabled": 1 to 3 words, no dashes.

### emoji-picker: 5 -> 3

| #   | Card         | Width   | Shows                                                                                                                                                                             |
| --- | ------------ | ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | In a message | W, bare | New. A conversation of two lines on Quay House, a field with a smiley button; the picker in `c2-overlay` over it. It puts the emoji where the cursor is. Out: "Press the smiley." |
| 2   | Default      | H, bare | The picker fills the card, no frame of its own, 400px high, cut in the middle of a row                                                                                            |
| 3   | Last used    | H, bare | was "Soft accent". `recents`, a skin tone, same height                                                                                                                            |

- **Drop:** Compact, No search icon, Floating.
- **Docs example,** two columns, 360px high: "Everything", "Last used". Today three pickers, 1,430px.

## The switch when it is off: two looks, for the owner

Picture: `I-B-switch.png`, light and dark, on, off and disabled.

|                  | A. Today                                                                             | B. A track of 3:1                                                                                                        |
| ---------------- | ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------ |
| Track off, light | `#e4e4e7`, 1.27:1 on white                                                           | `#8e8e98`, 3.24:1                                                                                                        |
| Track off, dark  | `#27272a`, 1.34:1 on `#09090b`                                                       | `#686872`, 3.61:1                                                                                                        |
| For              | The quietest. On is the only thing that speaks. The look of iOS and of most web kits | Seen at once in sunlight and by weak eyes. Meets WCAG 1.4.11. Disabled is clearly paler than off, in A they nearly match |
| Against          | Below the 3:1 of WCAG. In dark the track nearly goes                                 | Louder: in a list of ten settings the grey ones also ask for attention                                                   |

It is one variable, `--c2-switch__track--color`, and its hover. I do not decide.

## What must be shared

1. **One script, `data-example-open`** (a small runtime of its own; C and D have the same need for calendars and colour panels). When the card is at least 80% on screen and nobody works elsewhere on the page, it sets `open = true`; when the card leaves, `open = false`, or the list lies over the header of the site (seen: the list is in the top layer). It does this once: a list the reader closed stays closed. It never moves the focus; view-options takes the focus when opened from code, so the script gives it back.
2. **The card of an open list**: content at the top, `min-height` 344px. One class in `MdxCodeBlock.astro`, `open=true` in the fence.
3. **`c2-form-field` of 320px**, centred, in cards of fields: one rule in `MdxCodeBlock.astro`.
4. **`$frameless`**: add `emoji-picker` (`--c2-emoji-picker--border`, one variable). `c2-choice-matrix` and `c2-scorecard` in a bare card: full width, 16px at the sides.
5. **One data file** for cups, customers, orders and places, used by the runtimes of select, autocomplete, tree-select, cascader, facet-list and view-options.

## Defects of the components

**High**

- **Rate, required and empty: five full red stars.** The error state looks like the best rating there is, in red, above "Choose 1 to 5 stars." (seen, `s/t2-errors.png`). `rate.scss`, `:host(:state(error)) .star--empty` gives all empty stars `#dc2626`. Keep them grey and give them a red outline, or leave the sentence alone to say it.
- **View options on a page rendered on the server: a blank field.** "Sub-grouping" is empty in the first card of the gallery; in "Compact" "Grouping" itself is empty. It should say "No sub-grouping". `view-options.ts`, line 75: the option's value starts with the character U+0000, which HTML turns into U+FFFD when the page is read, so the select never finds its option. With fields given as children, which are drawn in the browser, it is right. Use a plain word as value.
- **Form field with `error-text` around a select, cascader, autocomplete or rate: an error in the console.** When the field is added in the browser, `setValidity` is called before the control is drawn: "parameter 3 is not of type HTMLElement", thrown inside the field's `connectedCallback` (measured: two errors each; rate also "Cannot read properties of undefined"). Tree-select, tag-input, text field, radio and checkbox are fine. `select.ts` line 933: `this.button` may be null; `tree-select.ts` already writes `this.button ?? undefined`.
- **Text of 14px in every field on a phone.** The search of select and tree-select, autocomplete, tag-input, emoji-picker (facet-list: 12px), and text field too (measured at 390px with touch). Under 16px iOS enlarges the page when the field takes the focus. I measured the size; I did not see the zoom. It is one decision for all inputs.

**Medium**

- **`open` in the markup does nothing** in select, tree-select and cascader: the attribute is taken away again on the first draw (measured). `open = true` afterwards works. `view-options` and `theme-select`: the second has no `open` at all.
- **Autocomplete: silence when nothing matches.** Typing "xyz" closes the list; a person does not know whether it searched. `show-empty` is off by default, unlike select, which answers. And `open = true` with "ber" in the field says "No suggestions found." while two match.
- **Cascader on a phone: the third column is cut** in the middle of its word, with no sign that the panel scrolls sideways (`s/t5-b-light-390.png`). Show one column at a time with a way back below 480px.
- **Cascader: fixed at 220px**, where select and tree-select fill their cell; "Norway / Vestland / Ber..." is cut in a field that has room. And three blue rows say one choice: only the last should be strong.
- **Chosen rows in dark are a strong navy** in select, tree-select and cascader; with boxes in tree-select four chosen rows are a blue wall, said twice. Same finding as in list and tree.
- **Select: the chosen option has no tick, and several have no boxes.** Two chosen rows side by side melt into one blue block. Every app that wants it writes 25 lines of CSS. Worth a built-in tick, and boxes with `multiple`.
- **Autocomplete is 40px high with corners of 10px**; select, tree-select and cascader are 36px and 6px. Side by side in a form they do not match.
- **Tree select, several: "2 selected", and nothing chosen in view.** The branches of the chosen rows stay closed when it opens; with one value they open.
- **Tag input: an empty second line.** With two or three tags the cursor takes a line of its own, 26px of nothing, and no placeholder says what it is for. `input--min-width: 80px`. Let it shrink, or show it when the field has the focus.
- **Tag input: "Gift" and "gift" both stay.** Only the same spelling counts as a duplicate.
- **Chip and tag input: the lower part of g, p and y is cut** ("Packing", "gift", "Assignee" in View options). `chip.scss` line 69 and `tag-input.scss` line 197, `line-height: 1` with `overflow: hidden`. Known for the chip; it also marks autocomplete and view-options.
- **Scorecard: a verdict before the end.** "Hire" in green with two of three answered, and the unanswered one is the critical one. Show the verdict when all, or at least all critical, rows have an answer; until then "1 to go".
- **Scorecard and choice matrix on a phone:** the table scrolls sideways inside the card, the score is cut and nothing says so (451px in 324px). The first column stays, which is good. Below about 480px: one question after the other, answers under it.
- **Facet list on touch: "Only" and a dash on every row,** beside each count (`s/t7-fa-p.png`). On touch a long list becomes three columns of controls. A "..." per row, or the actions only for a chosen row. The dash as the sign of "exclude" is understood by nobody the first time.
- **Theme select: the first press can do nothing.** From "System" on a light computer the next mode is "Light": only the icon changes. On a phone there is no list at all, so a person presses without knowing what comes.

**Low**

- Remove crosses: 18px in tag input, 20px in tree select; 24px is the least. A click on a short tag hits the cross (it happened to me).
- Radio group with an error: the rings stay grey, the checkbox turns red.
- Emoji picker: the browser's own thick blue cross in the search field.
- Checkbox, radio, in a group: the box stands 7px right of its label above, so the left edges do not line up.
- View options: "Ordering" stands alone over "Add sort"; four buttons for a saved view break onto two lines.
- Select: a status chip inside the chosen row loses its shape, its tint is that of the row.
- Autocomplete: the matching letters are not marked; tree-select marks them.

## What must not be lost

Typing a letter on a closed select; the search that ignores accents; the clear focus ring on rate, tree-select and checkbox in both themes; the label of a checkbox that is part of its target, 32px high; the third box that goes off at the limit of two; the first column of a matrix that stays; the word "Failed" with the name of the criterion; tree-select's "4 matches"; the emoji picker that says what it did not find; the error sentence with its icon right under the field, the same on all; the list that turns upwards when there is no room.

## Verdict per page

| Page           | Verdict   | Main reason                                                                    |
| -------------- | --------- | ------------------------------------------------------------------------------ |
| select         | Not ready | the list is never seen; "France" ten times                                     |
| tree-select    | Not ready | four closed fields; the tree is not seen                                       |
| autocomplete   | Not ready | eleven empty fields that do not say what to type; silence when nothing matches |
| cascader       | Not ready | no column in view; cut on a phone                                              |
| tag-input      | Not ready | four looks; no wrong address in the gallery                                    |
| checkbox       | Not ready | 29 boxes without a label                                                       |
| checkbox-group | Not ready | the best of the group: three cards can stay, with new words                    |
| radio          | Not ready | a star rating with one star; a square radio                                    |
| switch         | Not ready | always on, alone; the off state is never seen                                  |
| chip           | Not ready | filters that filter nothing                                                    |
| facet-list     | Not ready | no results beside it                                                           |
| choice-matrix  | Not ready | 180px tables in cards of 540px                                                 |
| rate           | Not ready | ten rows of stars without a product; five red stars                            |
| scorecard      | Not ready | the verdict comes too early; half the width empty                              |
| view-options   | Not ready | seven buttons; a blank field in the panel                                      |
| theme-select   | Not ready | an icon that changes nothing                                                   |
| emoji-picker   | Not ready | five times the same picker, never in a message                                 |

## What I did not see

- A real iPhone or Android phone: the keyboard over a list, the zoom at 14px, a real finger.
- Firefox and Safari: Chromium only.
- A screen reader.
- The new cards as built: only select is mocked. The runtimes of the other cards are described, not tried. In the mock the script of "Shared" 1 is not there: the list was opened once.
- Saved views with Save, Rename and Delete pressed; the emoji picker used only with the mouse; hover of every component in dark.
