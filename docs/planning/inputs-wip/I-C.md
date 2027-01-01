# Inputs, group C: numbers and colour

Pages: number-input, quantity-picker, money-input, unit-input, slider, range-slider, angle-slider, wheel-picker, keypad, fx-converter, tier-editor, color-area, color-select, color-slider. Gallery and Docs example of each. Read-only: nothing in the repository was changed.

**Verdict: Not ready, all fourteen pages.** Most controls are calm and well made, and they look right as soon as they stand under a label. The pages show them without one: a bare line, a bare "4", a red square of 16px in a card of 1,112px. 91 cards, 62 are enough, and nearly all 62 are new. The three colour controls and a few details on a phone need the owner's decision before their pages can look finished.

- Mock: `/tmp/claude-0/s/433393904989/scratchpad/look/I-C-mock.png` (slider; light, dark, phone). Made in the live page with the real components. Every value is in `i-C/mock.js`; `i-C/compose.py` puts the pictures together.
- Pictures and scripts: `/tmp/claude-0/s/433393904989/scratchpad/look/i-C/`. Used live: typing, wrong values, a change of unit, a rate that runs out, keyboard focus, the mouse wheel, one finger on a phone.

## What a person sees today

1. **No label.** quantity-picker, fx-converter and tier-editor bring their own; of the other eleven pages one single card has a label above its field (unit-input, "In a form field"). Slider: twelve lines; nobody can say what they set.
2. **Nothing happens.** Dragging a slider changes no picture and no number. Only the scrubber, the typed range and the stock card react.
3. **Look after look.** Thick, Flat thumb, Bar, Success, Warm gradient; Filled steppers, Pill trigger, No chevron, No step buttons; Bare keys, Accent. A green slider called "Success" has no meaning.
4. **The same card again.** number-input shows "4" three times, unit-input shows a dozen eggs twice and 19 cards in all, fx-converter the same 1,000.00 euros three times in the gallery and three in the Docs.
5. **A page for colour with one card.** color-select is a square of 16px in the middle of 1,112px. The picker behind it, the best part, is never seen.
6. **Cards that do not work.** tier-editor: "Preview drawn by the app" shows the built-in preview (the script sets `renderPreview` before the page has hydrated), and the switch "Graduated / Volume" has nothing chosen. keypad: "Slotted content" has a Face ID button that never appears.
7. **Dollars, feet and a.m.** The site speaks euro, metric and 24 hours.
8. **Text and code first.** "Presets" and a list of variables on every page; about 45 lines of script on slider.

## Which job belongs to which page

| Page            | The job, in one sentence                                                                  | Never on this page                             |
| --------------- | ----------------------------------------------------------------------------------------- | ---------------------------------------------- |
| number-input    | Type one plain number, or move it by one: guests, days, a size in cm                      | a price, a unit people change, several counts  |
| quantity-picker | Set several counts that belong together: guests, the lines of a basket                    | one number alone, a typed number               |
| money-input     | Type an amount of money; the currency decides the decimals                                | a weight, a percentage                         |
| unit-input      | Type a quantity whose unit people change, and the number follows: kg or g, cups or boxes  | a fixed unit (number-input with a suffix)      |
| slider          | Set one value by dragging, when seeing the result matters more than the exact number      | an exact amount, a from and a to               |
| range-slider    | Set a from and a to on one scale: a price filter, opening hours, a piece of a film        | one value                                      |
| angle-slider    | Set a direction; or one value on a round dial, where a dial is what people know (heating) | volume and other straight scales               |
| wheel-picker    | Turn short lists with a thumb on a phone: a time, a timer                                 | long lists, desktop forms                      |
| keypad          | Type digits on a screen without a keyboard: a till, a door, a code                        | a field of a normal form                       |
| fx-converter    | See what arrives when money is sent in another currency                                   | a list of rates                                |
| tier-editor     | Set a price that changes with the quantity                                                | free rows of name and value (key-value-editor) |
| color-select    | Choose any colour in a form or a list. **The one most people need**                       | a picker that is always open                   |
| color-area      | The square: shade and strength of one hue. To build a picker that stays open              | a field of a form                              |
| color-slider    | One strip: hue, opacity, warmth of a light. To build a picker, or alone                   | a plain number (slider)                        |

Each page says it in the first line of its Docs and links to its neighbours. The three colour pages say: "To let people choose a colour, take Color select. Color area and Color slider are its two parts."

## The conventions compared with

- **Stepper**: alone for small changes, with a text field when large ones are likely. **Slider**: horizontal first, because the hand moves more easily sideways; the filled part shows the value. **Colour well**: a swatch that shows it is active, opens a picker, then shows the new colour. Apple: [steppers](https://developer.apple.com/design/human-interface-guidelines/steppers), [sliders](https://developer.apple.com/design/human-interface-guidelines/sliders), [colour wells](https://developer.apple.com/design/human-interface-guidelines/color-wells), [pickers](https://developer.apple.com/design/human-interface-guidelines/pickers)
- **A price filter**: two handles are misread by many people, and handles are hard to place. Always two text fields beside them. [Baymard, sliders](https://baymard.com/blog/slider-interfaces), [Baymard, filters](https://baymard.com/learn/ecommerce-filter-ui)
- **A number field**: `type="number"` drops letters without a word and fits only numbers people count with; GOV.UK left it for a text field with a number keyboard. [GOV.UK](https://technology.blog.gov.uk/2020/02/24/why-the-gov-uk-design-system-team-changed-the-input-type-for-numbers/)
- **Slider values**: tick marks are the values the thumb can take; the number label belongs to the thumb. [Material](https://m2.material.io/components/sliders)
- **Colour**: the square goes together with a strip for the hue, exact fields beside them, and the choice is shown at once in a swatch or on the object itself. [Spectrum, colour area](https://spectrum.adobe.com/page/color-area), [colour slider](https://spectrum.adobe.com/page/color-slider)
- **Money abroad**: what is sent, the fee, what is converted, the rate and how long it holds, what arrives; either end can be typed. [Wise](https://wise.com/help/articles/2448314/can-i-send-exact-amounts)
- **Prices by quantity**: a minimum quantity and a price per break, "add price break" under them. [Shopify](https://help.shopify.com/en/manual/b2b/catalogs/quantity-pricing)
- **From my own knowledge, not looked up**: guests (Airbnb), the bars of prices over a filter (Airbnb), light bars (Apple Home), text size (iOS), the timeline of a door camera (Nest, Ring), photo controls that start in the middle (iOS Photos), the timer wheels (iOS), a card terminal and a passcode.

Search results gave me summaries of these pages; I did not open each one in full.

## Rules for the group

1. **A label above, the value at the right end of the label's line.** A control without a text box (slider, range, dial, colour strip) always shows its value in words or numbers: "40%", "21 °C", "09:00 to 17:00". Text fields use `c2-form-field`.
2. **A drag changes something people can see**: a picture, a sentence, a number of results. If nothing changes, the control is a number field.
3. **The result is real arithmetic**: the total, the share, the number found follow the control at once.
4. **Error and limit are seen at rest**, in one third card per page: the value that is wrong, and a sentence that says what is possible ("Quay House sleeps six."). Disabled has a reason on the card ("Sold out until Friday", "Automatic heating").
5. **Width**: one field is a third. A field with a list, a picture or a result is a half. The whole row is for a picture that is edited or played.
6. **Colour belongs to the theme**, except where it is the subject (the colour pages) or the thing itself (the warm light of a lamp). No green or red slider.
7. **Formats**: `lang="en-IE"` on money, so €18.00. Metric. 24-hour clock. A real minus sign. No decimals where there are none to show.
8. **A phone gets the same card**, with the control over the full width. Buttons beside a track go under it.

## Page by page

W = whole row, H = half, T = third. No heading, no intro, no "Slots", no "Language", no code above or between the cards. "Out" is an `<output>`. The story is Acme and Quay House.

### number-input: 5 cards -> 5, four new

| #   | Card         | Width   | Shows                                                                                                                                                                                                                   |
| --- | ------------ | ------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Default      | T       | "Guests", 2, `min="1" max="6"`, hint "Six at most."                                                                                                                                                                     |
| 2   | Out of range | T       | New. "Guests", 8, red: "Quay House sleeps six." Correct it and the error goes                                                                                                                                           |
| 3   | Read only    | T       | New. "In stock", 24, `readonly`, hint "Counted on Monday."                                                                                                                                                              |
| 4   | With a unit  | H       | was "Accounting". The clay cup in two columns: Height 9.5 cm (`step="0.1"`), Width 8 cm, Weight 340 g, Holds 300 ml. Unit as `suffix`                                                                                   |
| 5   | In a list    | H, bare | was "Compact". `ul.rows`, five cups with picture and name, a field of 96 by 32px at the right: Clay 24, Sea 12, Moss 8, Plum 5; Chalk 0, disabled, "Sold out until Friday". Out: "49 cups on the shelf.", and it counts |

- **Drop:** the dollar card (money-input), French, Custom icons.
- **Docs example,** two columns, each row with a label: "Default", "Decimals", "Prefix and suffix", "Hint and error", "Without buttons", "Read only and disabled".

### quantity-picker: 7 cards -> 4

| #   | Card    | Width   | Shows                                                                                                                                                                          |
| --- | ------- | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | Default | H       | "Guests", "2 adults, 1 child", three counters with ages, `max-total="6"`. Opens over the card beside it                                                                        |
| 2   | Inline  | H       | was "Inline panel". The same three counters in place, and full: Adults 4, Children 2, Infants 0, "6 of 6, the most allowed", every + off. This is where the limit is seen      |
| 3   | Booking | H, bare | New. Picture of the harbour, "Quay House", "12 to 15 June", the field "Guests", a line, "3 nights at €140" and "€420.00", blue "Book". Out: "Booked for 2 adults and 1 child." |
| 4   | Basket  | H       | New. `inline`: Clay cup "€18.00" 2, Moss cup "€20.00" 1, Plum cup "€20.00" 0. Under it "Total €56.00", which follows each press                                                |

- **Drop:** Filled steppers (four blue buttons), Pill trigger, No chevron, No step buttons, Custom icons.
- **Docs example:** "In a panel", "Inline", "Nothing chosen yet", "Disabled". No product names in the first line (it names two).

### money-input: 7 cards -> 5

| #   | Card                | Width   | Shows                                                                                                                                                                                      |
| --- | ------------------- | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | Default             | T       | "Price", €18.00, hint "With VAT."                                                                                                                                                          |
| 2   | Choose the currency | T       | was "Payout". "Pay a supplier", €240.00, EUR, GBP or USD                                                                                                                                   |
| 3   | Too much            | T       | New. "Refund", €65.00, red: "At most €58.90, what Elif Demir paid."                                                                                                                        |
| 4   | Price list          | H, bare | was "Ledger". Five cups with picture, a field of 112px with the amount at the right: 18, 18, 20, 20, and Chalk 18.00 disabled. Out: "Change a price.", then "Moss cup now costs €21.00."   |
| 5   | Gift card           | H       | was "Checkout". A large amount, 32px, no border, in the middle: €50. Under it three outlined chips €20, €50, €100 that fill it, and a blue "Add to the basket". Less than €10: "From €10." |

- **Drop:** No chevron, Custom icons, Custom currency symbol (it shows a euro over a dollar amount).
- **Docs example,** two columns: "Default", "Empty", "Currency to choose", "Other countries" (German, French, Japanese), "Hint and error", "Read only and disabled".

### unit-input: 19 cards -> 5

| #   | Card            | Width   | Shows                                                                                                                                                                                                                                                   |
| --- | --------------- | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Default         | T       | "Cups to order", 4 boxes, "= 24 cups"; cups 1, boxes 6, cases 24. Hint "Change the unit, the number follows."                                                                                                                                           |
| 2   | Weight          | T       | was "Weight with unit steps". "Clay", 2.5 kg, "= 2,500 g"; steps of 0.1 kg and 10 g                                                                                                                                                                     |
| 3   | Not a whole box | T       | was "Error". 0.5 boxes, "= 3 cups", red: "Order whole boxes."                                                                                                                                                                                           |
| 4   | A recipe        | H       | New. "Moss glaze": Feldspar 1.2 kg, Silica 450 g, Chalk 300 g, Copper 50 g. Out: "2 kg of powder in all.", from `baseValue`                                                                                                                             |
| 5   | A delivery      | H, bare | was "Base quantity", "Read-only". Three lines of an order: Clay, ordered 48, received 2 cases, "All here"; Moss, ordered 48, received 1 case, "24 missing"; Plum, ordered 12, 2 boxes, `readonly`, "Checked by Tom Becker". The words follow the number |

- **Drop:** Compact, Accent picker, Unit on the side, Packs, Short form, Single unit, Label-only units, both chevrons, Disabled, In a form field (all are now), French, Custom icons, Prefix and suffix.
- **Docs example,** two columns: "Packs", "Weight", "One unit", "Units without a conversion", "Error", "Read only".

### slider: 12 cards -> 6 (the mock)

| #   | Card         | Width   | Shows                                                                                                                                                                                                                              |
| --- | ------------ | ------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Default      | T       | "Volume", 40% at the right, and it follows                                                                                                                                                                                         |
| 2   | Steps        | T       | was "Ticks". Text size: "The key is in the grey box beside the door." grows over five steps, 14 to 20px, in a place of 56px that does not move; a small and a large A beside the track. Ticks of 8px                               |
| 3   | Disabled     | T       | New. "Automatic heating", a switch, on; "Living room 21 °C" below it, off. Switch it off and the slider works                                                                                                                      |
| 4   | Edit a photo | H, bare | New. The harbour, 280px; Brightness +8, Contrast −6, Colour +22 on one line each, and the picture follows (`filter`). A thin mark at 0 (`markers`), no fill                                                                        |
| 5   | Vertical     | H       | Four lamps of Quay House as bars of 64 by 232px: Kitchen 80%, Table 55%, Desk 90%, Porch 25%. The warm yellow is the light                                                                                                         |
| 6   | Markers      | W, bare | was "Event markers", "Time scrubber", "Marker content". The harbour camera: a day on one track, four events, Earlier, Play, Later as quiet icons (`seekMarker`). Out: "10:35 Somebody at the door". The picture gets dark at night |

- **Drop:** Thick, Flat thumb, Bar, Always visible value, Success, Warm gradient. The script goes to the Docs, under "Markers", in ten lines.
- **Docs example,** two columns, each with its label: "Default", "The value over the thumb", "Steps", "Markers", "Vertical", "Disabled".

### range-slider: 5 cards -> 5

| #   | Card         | Width | Shows                                                                                                                                                                                                                             |
| --- | ------------ | ----- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Default      | T     | "Price", "€15 to €35" at the right, scale 0 to 50                                                                                                                                                                                 |
| 2   | Steps        | T     | New. "Open", "09:00 to 17:00", 24 hours, `ticks`. Under it: "8 hours"                                                                                                                                                             |
| 3   | Disabled     | T     | New. A checkbox "Any price", ticked; the range below it is off, and comes back when it is not ticked                                                                                                                              |
| 4   | Price filter | H     | was "Range with typed ends". 15 small bars over the track, blue inside the range: 3, 9, 11, 8, 5, 3, 2, 2, 1, 1, 1, 1, 1, 0, 0 products for each €10. €10 to €60, two money fields "From" and "To", and a blue "Show 36 products" |
| 5   | Trim a film  | H     | was "Markers in a range". The pictures of `quay-house-thumbs.jpg` in a strip, the range under them, 0:08 to 0:16 of 0:24, marks at the two chapters. Out: "8 seconds, the living room."                                           |

- **Drop:** Price range (numbers over the thumbs cover each other, see the defects), French, both code blocks (to the Docs).
- **Docs example:** "Default", "Steps", "Vertical", "Disabled", with labels.

### angle-slider: 5 cards -> 4

| #   | Card       | Width   | Shows                                                                                                                                                  |
| --- | ---------- | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | Default    | T       | "Direction of the light", 135°, label above                                                                                                            |
| 2   | Thermostat | T       | "Living room", 21.5 °C (`formatValue`, or the text in the slot), 16 to 28, arc of 260. "18.5 °C now" in grey under it                                  |
| 3   | Compass    | T       | "The terrace looks", N, E, S, W around the dial, `step="45"`, 225. Out in words: "South-west, sun from noon"                                           |
| 4   | Gradient   | W, bare | New. A banner "New in the shop: the Moss cup" on a gradient, 240px high; at its right the dial and two colour swatches. Turn it and the banner follows |

- **Drop:** Volume knob (slider has it), No value.
- **Docs example:** "Direction", "Value on an arc", "Your own text in the middle", "Disabled".

### wheel-picker: 3 cards -> 4

| #   | Card      | Width   | Shows                                                                                                                                              |
| --- | --------- | ------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Default   | H       | "Breakfast at", 07:30, hours 06 to 11, minutes by five                                                                                             |
| 2   | Timer     | H       | New. 0 h, 4 min, 30 s with `suffix`; an outlined "Start" counts down in place of the wheels, then "Your tea is ready."                             |
| 3   | One wheel | H       | New here (was in the Docs). "Collect it on": Monday to Sunday; Sunday is faded and cannot be chosen                                                |
| 4   | In a list | H, bare | New. Rows of a phone's settings: "Arrive 15:00", open, with the wheels under it; "Leave 11:00"; "Guests 3". A press opens one and closes the other |

- **Drop:** Compact and Soft accent (looks), feet and inches.
- **Docs example:** "Time", "One wheel", "Three rows".

### keypad: 5 cards -> 4

| #   | Card              | Width | Shows                                                                                                                                                                |
| --- | ----------------- | ----- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Default           | H     | "Amount", €24.50, and a blue button "Take €24.50" under the keys. Out: "Paid, €24.50."                                                                               |
| 2   | Code              | H     | was "Passcode". "Your code", four dots, round keys, a finger print in the `start` slot. Hint "Try 2468." A wrong one: red dots, "That is not the code.", empty again |
| 3   | For another field | H     | New. `display="none"`, `for`: "Parcel number", six digits in a large field, the keys below it. Out: "Shelf 4, on the left."                                          |
| 4   | Your colours      | H     | was "Accent". A till: keys with the accent of the shop, whole euros (`decimals="0"`), €20                                                                            |

- **Drop:** Bare keys, Slotted content (shows nothing).
- **Docs example,** three across, 220px wide: "Amount", "Code", "Disabled". It is 900px high today.

### fx-converter: 6 cards -> 4

| #   | Card              | Width   | Shows                                                                                                    |
| --- | ----------------- | ------- | -------------------------------------------------------------------------------------------------------- |
| 1   | Default           | H, bare | €240.00 to £206.40, "1 EUR = 0.86 GBP"                                                                   |
| 2   | With a fee        | H, bare | €240.00, fee 1.20, converted 238.80, × 0.86, £205.37                                                     |
| 3   | The rate runs out | H, bare | New here. Counts down from 30 s once the card is in view; "New rate" gives another one. Same height as 4 |
| 4   | An exact amount   | H, bare | was "Fixed recipient amount". The supplier gets exactly £500.00: 582.60 euros, with the fee              |

- **Drop:** Compact, No swap button, Bold amounts, Custom icons.
- **Docs example,** two columns: "With a fee", "Without a fee", "Above the limit", "Disabled". Today three elements share the id `fx-live`, so all three blue buttons drive the first example.

### tier-editor: 14 cards -> 6, two per row

| #   | Card              | Width | Shows                                                                                                                                                                                       |
| --- | ----------------- | ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Default           | H     | "Price per cup": 1 to 9 at 18, 10 to 49 at 16.50, from 50 at 15. `start="1" step="1"`                                                                                                       |
| 2   | Try an order      | H     | was "Volume pricing", "Preview drawn by the app". The same prices and a field "Cups", 40: "40 × 16.5 = €660.00". Change it and another row lights up                                        |
| 3   | Two ways to count | H     | was "Pricing switch". Hire of the kiln: first 10 hours at 12, to 40 at 10, above at 8; 50 hours. "Each part at its price" €500.00, "All at one price" €400.00. The switch has a chosen side |
| 4   | Fixed steps       | H     | was "Fixed bounds". Delivery by weight, to 1, 5 and 20 kg, set by the carrier; the prices 4.90, 7.90, 14.90 can be typed                                                                    |
| 5   | A wrong step      | H     | was "Gaps and overlaps flagged". One mistake, not three: to 5 kg, then to 2 kg, "Must be above 5."                                                                                          |
| 6   | For reading       | H     | was "Rate card". `mode="view"`, the prices of 1 as customers see them                                                                                                                       |

- **Drop:** Graduated usage pricing (API calls), Commission, Grading scheme (from 59 and up to 59), Restyled preview, French, Custom icons, Empty state (a line in the Docs).
- **Docs example,** two columns: "One price for all", "Each part at its price", "A mistake", "For reading".

### color-select: 1 card -> 4

| #   | Card        | Width   | Shows                                                                                                                                                                                           |
| --- | ----------- | ------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Default     | H       | "Colour of the label", the swatch, and the badge "To pack" that takes it                                                                                                                        |
| 2   | Labels      | H, bare | New. `ul.rows`: Kiln, Stock, Photos, Returns, each with a swatch of 24px, its name, and its badge in the list at the right                                                                      |
| 3   | Your shop   | H, bare | New. A small page of the shop, its header and its button in two colours chosen below it ("Header", "Button", 32px, round corners). Out: "White text on it is easy to read, 5.1 to 1.", computed |
| 4   | See-through | H, bare | New. A caption on the picture of the harbour; the colour behind it at 60%                                                                                                                       |

- The open picker cannot be shown in place (see the defects): it stands open on color-area, and this page links to it.
- **Docs example:** "Default", "Larger", "With opacity", "Opens above", each with a label.

### color-area: 1 card -> 3

| #   | Card           | Width | Shows                                                                                                                                                               |
| --- | -------------- | ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Default        | H     | `hue="215"`, a softer blue as first value (the thumb inside, not in the corner), and beside it the Sea cup on that colour with "#4d7fc4"                            |
| 2   | A whole picker | H     | New. Square, strip for the hue, swatch, hex field: the picker of color-select, always open. All four follow each other                                              |
| 3   | Easy to read   | W     | New. The square at the left; at the right a card "Cups for slow mornings" in the chosen colour, with the contrast, "4.8 to 1, easy to read" or "2.1 to 1, too pale" |

- **Docs example:** "Default", "Another hue", "Wide".

### color-slider: 1 card -> 3, one row

| #   | Card    | Width | Shows                                                                                                      |
| --- | ------- | ----- | ---------------------------------------------------------------------------------------------------------- |
| 1   | Default | T     | "Hue", 200°, and a large round swatch in that colour                                                       |
| 2   | Opacity | T     | New. The strip with a gradient in its slot, 60%; the caption on a picture gets lighter                     |
| 3   | Warmth  | T     | New. "Light in the kitchen", 2,700 to 6,500 K, a strip from amber to cold white; the room changes its tint |

- **Docs example:** "Hue", "Opacity", "Compact". The paragraph about a misspelled variable goes out.

## What must be shared

1. **`MdxCodeBlock.astro`**: add `fx-converter` to `$frameless`. Nothing else: `ul.rows`, `output` and `bare` are enough.
2. **One small class for a control without a box**, `.setting`: label left, value right in grey, control below, 4px between (`.sl` in `mock.js`). Used on slider, range-slider, angle-slider, color-area, color-slider, about twelve cards. It belongs beside `ul.rows`.
3. **One runtime, `NumbersExamplesRuntime.astro`**, for the group: the value text, the totals, the picture that follows, the colours and their contrast. It takes the place of the five of today (number-input, unit-input, slider, range-slider, tier-editor). It waits for `updateComplete` before it sets a property.
4. Nothing new to draw: the cups, the harbour, the room and the film are there.

## Defects of the components

All seen in the browser, unless it says "read".

**High**

1. **money-input in a form field gives the amount in cents.** Limit €58.90, and the error says "Enter 5890 or less." `form-field.ts:523` asks the control for `formatBound('max')`, and money-input has no such method (duration-input does). Add it: `displayAmount()` has the text already.
2. **color-select cannot be used in a form.** The button has no name for a screen reader and no way to give it one; the label of a form field does not reach it; no `name`, so nothing is sent; no `disabled`; a target of 16 by 16px. The fields in the picker have no names either. `color-select.ts`, `render()`.
3. **color-select calls HSV "HSL".** For #2563eb it shows 221, 84, 92. HSL is 221, 83, 53. Who copies it gets another colour. `renderInput()` shows `saturation` and `value`.
4. **color-slider shows nothing when it has the focus.** The input is transparent and no mark is drawn, so a person with a keyboard is lost; this is also in the picker of color-select. In a form field it has no name. `color-slider.scss`: the handle needs a ring on `:focus-visible`.
5. **A finger that scrolls the page changes the value.** angle-slider: a swipe up over the dial turned 90 to 354 and the page did not move (`touch-action: none` on the whole dial). color-slider: the same. range-slider: the page moves, and the nearer thumb jumps to the finger, 20 to 50 (`handleTrackPointerDown` acts on the press; the native range of Chromium does the same). Wait for a sideways move, or for the end of a tap.

**Medium**

- **Small on a phone, shared with group A:** text in the fields is 14px, 13px in tier-editor and 10px in the picker of color-select. Below 16px an iPhone zooms the page (known behaviour, not seen here). The + and − of number-input are 28 by 17px; 24 is the minimum.
- number-input: with the focus in it, the mouse wheel changes the number (4 to 3) and the page stands still. 1250 is never written 1,250, and a French page shows "2.5" beside "≈ 1,13 kg".
- range-slider: when the two ends are close, one number covers the other (48 and 54 read "4 54").
- slider: a marker with content is an oval, 16 by 20px (`min-width` and `min-height` only). The fill cannot start in the middle, which photo controls need. At 100% it ends half a thumb before the end.
- unit-input: the buttons stand between the number and its unit, and after the unit when there is only one. Names have no singular: "1 cases".
- quantity-picker: in a form field the button is called "2 adults", without "Guests". With `inline` the label is not shown.
- keypad: its label is never shown; `start` is ignored when there is a decimal key, without a word.
- color-select: the picker opens 5px right of the swatch; its fields have no border until the pointer is there; no way to show it in place.
- angle-slider: on an arc nothing names the ends (16 and 28).
- fx-converter: in 360px and less, "Amount converted" drops under its figure and the list loses its columns; "New rate" is a full blue button.
- tier-editor: a button group in `actions` shows no chosen side on a server-rendered page (cause not found). The price has no currency, and 16.50 is written 16.5.

**Low**

- tier-editor: figures in a code font, and "From" stands 1px higher than the two fields. color-area: a thumb in the corner hangs over the edge, and with a larger one the whole square moves to the right. color-slider: 160px wide in a wide column; with a handle of 16px it is a square with round corners. wheel-picker: no column shows its name. fx-converter: the error touches the field. Switch without text (group B): 8px of empty room at its right.

## Not seen

- A real iPhone or Android phone: touch was simulated in Chromium at 390px. Firefox and Safari. A screen reader: I read the names Chromium gives.
- High contrast, right to left, zoom at 200%.
- The mock stands still: its picture, text size and events do not follow the controls. Of the 62 cards, six are drawn; the others are described.
- Vertical sliders under a finger, and the native lists of currency and unit when open (a headless browser does not draw them).
