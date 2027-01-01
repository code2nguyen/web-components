# Inputs, group D: dates, times and contact details

Pages: date-input, date-fields, date-selector, date-strip, date-time-picker, month-picker, time-input, time-range-picker, time-slot-picker, quick-time-menu, duration-input, recurrence-editor, cron-editor, address-field, phone-input, card-input. Gallery and Docs example of each. Read-only: nothing in the repository was changed.

**Verdict: Not ready, all sixteen pages.** The components are calm, and most behave well. The pages show bare fields without a label, in grey, in violet and without their icon: 113 cards, where 70 are enough. Two components have a flaw that everybody meets: the time panel opens with the chosen time two rows too high and nearly invisible, and the calendar stays on the old month when the app sets a date.

- Mock: `/tmp/claude-0/s/433393904989/scratchpad/look/I-D-mock.png` (date-selector; light, dark, phone). Made in the live page with the real component, its clock set to Tuesday 8 June 2027. Source, with every value: `i-D/mock.js`.
- Pictures and scripts: `/tmp/claude-0/s/433393904989/scratchpad/look/i-D/` (`t/` holds the states in use; `tl.png` and `tp.png` are a trial of twelve cards of this report, on a desktop and on a dark phone).

## What a person sees today

1. **A field that asks for nothing.** "09/15/2026" in a box of 220px, in the middle of a card of 1,112px. No visible label on any card of date-input, date-time-picker, time-input, duration-input and phone-input, nor on most of card-input.
2. **The same field again and again.** Soft, Pill, Compact, Accent, Boxed, Warm, Indigo, Violet; "No calendar button", "No clock button", "No chevron or search icon", "No icons or check", "Bare toolbar". More than 40 of the 113 cards change only the look.
3. **Nothing opens.** Six pages are about a panel, and their cards show a closed button: "Pick a time", "Snooze", "Due", "Last 1 hour".
4. **The past.** September, October and November 2026 everywhere. A delivery day, a webinar and "Next: Mon, Nov 16, 2026" are over.
5. **"Prices per day" has no prices** on a desktop, and "Closed days" leaves the Sundays open until the month changes: the runtime sets the renderer before the page has taken over what the server drew ("Hydration value mismatch" in the console). On a phone the prices appear, and the calendar is cut at the right edge.
6. **Wrong or real content.** "24-hour clock." under "09:30 AM"; "10 Downing Street", "Avenida Paulista", "111 Wellington St"; a Brazilian, a Canadian and an American address; dollars.
7. **Text first.** Every page opens with "Presets" and its variables: 13 lines on phone-input on a phone, before the first field. Five French cards.
8. **Box in a box.** Every calendar and month picker has a border and a shadow in the border of the card; "Footer actions", "Optional schedule", "Checkout" and "Reminder card" draw one more.

## Which job belongs to which page

| Page                                   | The job, in one sentence                                                                  | Never on this page                                   |
| -------------------------------------- | ----------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| date-input                             | One date in a form, in one line: a delivery, a due date                                   | a date known by heart, a period in one field         |
| date-fields                            | A date people know by heart: birth, passport. Typed, no calendar                          | a day that depends on the weekday or on what is free |
| date-selector                          | The calendar itself, open in the page: a stay, a day by its price, several days, a report | one date in a long form                              |
| date-strip                             | A day of this week or the next, on one line, over what that day holds                     | a day months ahead, a range                          |
| date-time-picker                       | One moment: a day and a time in one field                                                 | a time among free ones                               |
| month-picker                           | A month, a quarter or a year: a report, a bill                                            | the expiry of a card (card-input)                    |
| time-input                             | One time of the day, any time: opening hours, an alarm                                    | times somebody else has to be free for               |
| time-range-picker                      | The window of a dashboard: "Last 24 hours", with refresh                                  | opening hours, a booking                             |
| time-slot-picker                       | One of the times that are free: a visit, a course                                         | any time of the day                                  |
| quick-time-menu                        | "Later" in two presses: remind, snooze                                                    | a booking                                            |
| duration-input                         | How long: 1h 30m                                                                          | when                                                 |
| recurrence-editor                      | How something in a calendar repeats, with an end: a market, an invoice. Saves an RRULE    | servers, minutes                                     |
| cron-editor                            | When a server runs a job: minutes, a time. No end. Saves a cron expression                | meetings                                             |
| address-field, phone-input, card-input | Their name                                                                                | each other, except in one form                       |

One line in each Docs page says it, with a link to the neighbour: "For a date people know by heart, see Date fields." The three to keep apart most: **date-input opens, date-selector is open, date-strip is one week**; **time-input is any time, time-slot-picker a free time, time-range-picker a window on data**; **recurrence-editor is for people, cron-editor for machines**.

The descriptions under the titles need the same words: "Form-associated single-date input with native picker, constraints, helper text and error states" becomes "One date in a form, typed or picked from a calendar."

## Dates that stay true

Attributes on the element; the code a reader copies keeps its plain dates.

| Mode                                     | Moves the dates                                                                         | For                                                                                                               |
| ---------------------------------------- | --------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `data-example-ahead="2027-06"` (new)     | by weeks of the month, to this month, or to the next when the chosen days would be over | every choice in a calendar: a stay, a delivery, several days, marked days. The range stays whole inside one month |
| `data-example-behind="2027-05"` (new)    | the same, to the last month that is over                                                | reports and comparisons                                                                                           |
| `data-example-today` (exists)            | by whole weeks, to this week; for a strip, by days to today                             | date-strip, slots, recurrence, cron, reminders                                                                    |
| `data-min-days`, `data-max-days` (exist) | count from today                                                                        | every `min` and `max`                                                                                             |
| none: a fixed date                       | never                                                                                   | birth, a passport that was issued, a founding day, opening hours, durations                                       |

- What is chosen is never in this week, or a weekend shows a delivery of last Thursday. A result under the field is computed from the value, never written by hand.
- Prices and closed days follow the weekday (Friday and Saturday €160, other nights €140), so they hold in any month.
- Slots are written without an offset and without `time-zone` ("2027-06-10T10:00"): 10:00 is then 10:00 in every country and on both sides of the clock change. Tried, it works. One row of the Docs shows a zone, in UTC.
- "Last 24 hours" and "In an hour" count by themselves.

## The conventions compared with

- **A date known by heart** is typed in three fields, without a calendar; a calendar is never the only way. [GOV.UK date input](https://design-system.service.gov.uk/components/date-input), [GOV.UK dates](https://design-system.service.gov.uk/patterns/dates)
- **A stay**: people come to the calendar to learn what is free; when it does not say so, they give up. [Baymard](https://baymard.com/research-articles/tours-and-experiences-launch)
- **Booking a time**: one card, three columns: what, which day, which time. [Cal.com, teardown](https://www.saasframe.io/blog/cal-com-scheduling-ux-teardown). Calendly has the same three, with the time zone under the calendar.
- **A dashboard's window**: relative ranges in a list that filters, From and To beside it, zoom out, and a refresh that fits ranges ending now. [Grafana](https://grafana.com/docs/grafana/latest/dashboards/use-dashboards/)
- **Card**: spaces while typing, a mistyped number told at once, "MM / YY" as on the card. [Baymard, number](https://baymard.com/blog/credit-card-field-auto-format-spaces), [Baymard, expiry](https://baymard.com/blog/how-to-format-expiration-date-fields)
- **From my own knowledge, not looked up**: the range that follows the pointer (Airbnb, Booking), snooze rows with their time at the right (Gmail, Slack), "Ends: never, on, after" (Google Calendar), suggestions under the first address line (Shopify), the country button in the phone field (Stripe).

Search results gave me summaries of these pages; I did not open each one in full.

## Rules for the group

1. **Every field is in a `c2-form-field`** with a visible label of 1 to 3 words and `validate-on="blur"`; without it a wrong card stays red with no word under it. 320px wide, 400px for a card, the whole column for an address.
2. **A calendar stands in the card without a border, a radius or a shadow**, in its middle, `bare=true`. What was chosen is in one line under it.
3. **The result in words** under everything that is picked: "Friday 25 June to Friday 2 July, 7 nights."
4. **Dates as above**; no written date format in a hint ("DD/MM/YYYY"): a native field follows the browser of the visitor, not the page.
5. **One clock per card.** Without a native field: `lang="en-GB"` on the element, so weeks start on Monday and times are 15:30. With one: the runtime sets `lang` to the visitor's own English, so the field and the sentence agree.
6. **The error is seen at rest in one card per page**, on a believable mistake (31 April, a closed hour), and goes when it is corrected. Disabled and read only are rows of the Docs.
7. **Where a panel cannot be open in the page, the card says what to press**; where it can (`inline`, date-selector, month-picker), one card shows it open.
8. Fictional numbers only: +44 7700 900123; card 4242 4242 4242 4242; streets "Quay Street" and "Harbour Lane".

## Page by page

W = whole row, H = half, T = third. No heading, no intro, no "Slots", no "Language". Code that a card needs stands under the grid. "Out" is an `<output>`. Every Docs example: full width, two columns unless said.

### date-selector: 12 cards -> 6 (the mock)

| #   | Card                   | Width   | Shows                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| --- | ---------------------- | ------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Default                | W, bare | Two months, a week from Friday to Friday over the end of the month, days before today grey. Out: "Friday 25 June to Friday 2 July, 7 nights.", "Choose the day you leave." after the first press                                                                                                                                                                                                                                                                                         |
| 2   | Price per night        | W, bare | was "Prices per day". Three columns: the harbour (`image-harbour.svg`, edge to edge), one month with a price under each free day (days of 48px, corners 10px), and Quay House: Arrive "Mon 14 June, from 15:00", Leave "Thu 17 June, by 11:00", "3 nights at €140", €420, blue "Book these dates". Taken days grey. A stay over a taken night: "22 June is taken. Choose other dates.", button off. Booked: the button becomes "Booked" with a tick. Phone: picture of 148px, month, sum |
| 3   | One day                | H, bare | was "Single date", "Closed days". A delivery, from tomorrow, no weekends. Under it "**Thursday 17 June**, 09:00 to 18:00"                                                                                                                                                                                                                                                                                                                                                                |
| 4   | Several days           | H, bare | was "Multiple dates". "**5 days** in the workshop" and an outlined "Clear". No two chosen days touch                                                                                                                                                                                                                                                                                                                                                                                     |
| 5   | Days with something on | H, bare | was "Marked dates". Six dots; under the month the list of the day: 10:00 Glazing for beginners "6 of 8", 14:00 Kiln opening "Everyone". A day without a dot: "Nothing on this day."                                                                                                                                                                                                                                                                                                      |
| 6   | Compare two weeks      | H, bare | was "Previous period", "Compare to toggle", "Custom comparison". The third week of last month, the week before as a thin orange line; the same line before "10 to 16 May"; the select with Week before, Last year, No comparison                                                                                                                                                                                                                                                         |

- **Drop:** Compact indigo (white range in dark), Warm single month (a yellow sheet in dark), Période précédente.
- **Docs example,** rows: "Range", "One day", "Several days", "Limits", "Disabled". `months="1"` in all but the first: 1,571px today, half of it after that.

### date-input: 8 cards -> 5

| #   | Card            | Width | Shows                                                                                                   |
| --- | --------------- | ----- | ------------------------------------------------------------------------------------------------------- |
| 1   | Default         | T     | "Arrive", hint "From 15:00."                                                                            |
| 2   | With a calendar | T     | was "Calendar". "Delivery day", `picker="calendar"`, hint "Press the calendar."                         |
| 3   | Quick choices   | T     | was "Presets". "Remind me on", in the calendar "Tomorrow" and "In a week", outlined                     |
| 4   | From and to     | H     | New. "Arrive" and "Leave" side by side; a later arrival moves the leaving day with it. Out: "3 nights." |
| 5   | Too early       | H     | New. "Delivery day" on yesterday: "Choose a day from tomorrow on." Goes when corrected                  |

- **Drop:** Soft, No calendar button, Brand calendar, In French, Custom icons.
- **Docs example:** "Empty", "Filled", "With a calendar", "Error", "Read only", "Disabled". The three rows of limits stay under their heading.

### date-fields: 15 cards -> 4

| #   | Card            | Width | Shows                                                                                                                                                      |
| --- | --------------- | ----- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Default         | H     | was "In a form field". "Date of birth", hint "For example, 27 3 1990", day first                                                                           |
| 2   | Not a real date | H     | 31 4 1990: "Date must be a real date", only Day red                                                                                                        |
| 3   | A guest         | H     | New. The form of Quay House: Name "Mira Olsen", Date of birth, "Passport valid until" with the end of the stay as `min`, an outlined "Save". Out: "Saved." |
| 4   | Year first      | H     | "Passport issued", `order="ymd"`, 2019 6 14, hint "As printed on page 2."                                                                                  |

- **Drop:** Compact, Boxed (the look of a public body), Accent, Labels beside the fields, Slotted help, Bounds (in 3), Error text, Read-only and disabled, Value, French.
- **Docs example:** "Empty", "Filled", "Missing month", "Year first", "Read only", "Disabled".

### date-strip: 6 cards -> 4

| #   | Card                  | Width   | Shows                                                                                                                                                                                              |
| --- | --------------------- | ------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Default               | H       | The seven days from today, as wide as the card. Out: "Thursday 17 June."                                                                                                                           |
| 2   | Delivery day          | H       | was "Closed days". Today and Sunday closed, one day full. Out: "Between 09:00 and 18:00, free."                                                                                                    |
| 3   | The day at Quay House | W, bare | New. Strip left, the list of the day right, a line between (phone: one above the other). Dots on the busy days: 11:00 Mira Olsen leaves, 11:30 Cleaning "Sofia Iversen", 15:00 Jonas Reyes arrives |
| 4   | Two weeks             | W, bare | was in the Docs. `days="14"`: a whole row; on a phone it scrolls and cuts the eighth day                                                                                                           |

- **Order:** 1 and 2 side by side, then 3 and 4.
- **Drop:** No paging buttons, Outlined, Pills, Soft accent.
- **Docs example:** "A week", "Dots", "Closed days", "Disabled", each as wide as its column: today they are 300px in 540px.

### date-time-picker: 6 cards -> 4

| #   | Card             | Width | Shows                                                                                                        |
| --- | ---------------- | ----- | ------------------------------------------------------------------------------------------------------------ |
| 1   | Default          | H     | "Collect the order", hint "Your parcel waits for seven days."                                                |
| 2   | Time zones       | H     | "Call with the printer", Berlin, New York, Singapore. Out: "16:00 in Berlin is 10:00 in New York.", computed |
| 3   | On the half hour | H     | New. "Visit", `step="1800"`, from tomorrow                                                                   |
| 4   | In the past      | H     | New. "Publish on", yesterday: "Choose a time in the future."                                                 |

- **Drop:** Soft, Compact, No calendar button, Custom icons.
- **Docs example:** "Empty", "Filled", "Time zone", "Error", "Read only", "Disabled".

### month-picker: 9 cards -> 5

| #   | Card           | Width   | Shows                                                                                                                                                 |
| --- | -------------- | ------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Default        | T, bare | This month, later ones off. Out: "1 to 30 June 2027."                                                                                                 |
| 2   | Quarters       | T, bare | This quarter. Out: "1 April to 30 June 2027."                                                                                                         |
| 3   | Years          | T, bare | was "Fiscal years". Twelve years up to now. Out: "All of 2027."                                                                                       |
| 4   | A report       | H, bare | was "Report period bar". `stepper`; under it Orders 186, Revenue €6,118, Returns 4, which change with the month. No comparison: that is date-selector |
| 5   | Financial year | H, bare | was "Half-years", "Fiscal quarter stepper". `fiscal-start="4"`, half-years. Out: "April to September 2026, the first half of 2027."                   |

- No frame of its own, as date-selector.
- **Drop:** Squared, Floating, Soft accent.
- **Docs example:** "Month", "Quarter", "Half-year", "Year", "With arrows", "Disabled".

### time-input: 4 cards -> 5

| #   | Card              | Width | Shows                                                                                                                                                                                                                                                               |
| --- | ----------------- | ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Default           | T     | "Arrival", 15:30, hint "From 15:00."                                                                                                                                                                                                                                |
| 2   | Every 15 minutes  | T     | New. "Visit", 09:00 to 17:00, `step="900"`                                                                                                                                                                                                                          |
| 3   | When it is closed | T     | New. "Collect at", 23:15: "The shop closes at 18:00."                                                                                                                                                                                                               |
| 4   | Opening hours     | H     | New. Monday to Friday 09:00 to 18:00, Saturday 10:00 to 16:00: name, two fields of 128px with "to" between; Sunday "Closed", with a switch. Out: "Open 51 hours a week.", computed. Phone: the day over its two fields (on one line it runs out of the card, tried) |
| 5   | Quiet hours       | H     | New. A switch "No messages at night", 22:00 to 07:00. Out: "9 hours."                                                                                                                                                                                               |

- **Drop:** Soft, No clock button, Custom icons and slotted content.
- **Docs example:** "Empty", "Filled", "With seconds", "Error", "Read only", "Disabled".
- **Wait for the first High defect**: every press on the clock shows it.

### time-range-picker: 6 cards -> 5

| #   | Card                 | Width   | Shows                                                                                                                                                                     |
| --- | -------------------- | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Over a chart         | W, bare | New, "Dashboard toolbar". A toolbar: "Visits" left, the picker with `nav` right; under it a line chart of 240px that follows the range. Phone: the picker under the title |
| 2   | Default              | H       | Out: the two ends in words                                                                                                                                                |
| 3   | Live                 | H       | `refresh-intervals`, 10 s. Out: "Updated at 10:31:20.", counting                                                                                                          |
| 4   | Your own ranges      | H       | New. `presets`: This month, Last month, This year                                                                                                                         |
| 5   | A moment in the past | H       | was "UTC incident window". "The shop was slow", last Tuesday 10:04 to 11:00, UTC. Out: "56 minutes."                                                                      |

- Default stays first in the file, 1 follows with `wide=true`.
- **Drop:** Pill, Violet accent, Bare toolbar.
- **Docs example:** "Last hour", "Earlier and later", "Two dates", "Refresh", "Error", "Disabled".

### time-slot-picker: 6 cards -> 5

| #   | Card             | Width   | Shows                                                                                                                                                                                                                              |
| --- | ---------------- | ------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Default          | H       | Three days with free times, the first chosen. Out: "Thursday 17 June, 10:00."                                                                                                                                                      |
| 2   | A full day       | H       | was "Fully booked day". "No times on ...", "Next available: ..."                                                                                                                                                                   |
| 3   | Book a visit     | W, bare | New. Three columns: Maya Lind (photo), "Workshop visit", 30 minutes, Harbour Lane 4; the strip and the times with `show-end`; "**Thursday 17 June, 10:00 to 10:30**" and a blue "Book". Booked: a tick, the sentence, and "Change" |
| 4   | Closed for a day | H       | was "Closed day". With the label "Closed for the kiln"                                                                                                                                                                             |
| 5   | Loads as you go  | H       | New, `loading` of the Docs. The next week takes 700ms                                                                                                                                                                              |

- **Drop:** Pills, Soft accent, Compact list.
- **Docs example:** "Times", "With their end", "A zone" (UTC), "Loading".

### quick-time-menu: 6 cards -> 4

| #   | Card             | Width   | Shows                                                                                                                                                      |
| --- | ---------------- | ------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Default          | H       | "Pick a time". Out: "Press it.", then the time in full                                                                                                     |
| 2   | Remind me        | H, bare | was "Reminder card". `inline`, open, no second frame: In 20 minutes, In an hour, This evening, Tomorrow, Next Monday                                       |
| 3   | Snooze a message | W, bare | New. Three messages of the inbox, each with a clock as its button (`trigger` slot). The row goes. Out: "Mira Olsen comes back tomorrow, 09:00." and "Undo" |
| 4   | A task           | W, bare | was "Compact". Four tasks with their due time at the right, one "Pick a time", one set, with its cross                                                     |

- **Drop:** Pill, No icons or check, Slotted content.
- **Docs example:** "Closed", "Chosen", "Open in the page", "Your own rows", "Disabled".

### duration-input: 5 cards -> 4

| #   | Card          | Width   | Shows                                                                                                                                                                 |
| --- | ------------- | ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Default       | T       | "Time spent", hint "1h 30m, 90m or 1:30"                                                                                                                              |
| 2   | Working days  | T       | was "Estimate with hint". "Estimate", 1d 4h, hint "A day is 8 hours."                                                                                                 |
| 3   | Too long      | T       | New. "Break", 2h: "At most one hour."                                                                                                                                 |
| 4   | A day at work | W, bare | was "Time log pill". Four rows with a field of 128px: Pack the orders 1h 30m, Glaze the moss cups 3h, Photos 45m, Answer messages 2h 15m; Total 7h 30m, which follows |

- **Drop:** Stopwatch clock (a row of the Docs), Custom icons.
- **Docs example:** "Empty", "Short", "In words", "As a clock", "Error", "Read only", "Disabled".

### recurrence-editor: 7 cards -> 4

| #   | Card                  | Width   | Shows                                                                                                                                                                                                             |
| --- | --------------------- | ------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Default               | H       | Every week, three next dates                                                                                                                                                                                      |
| 2   | Every two weeks       | H       | was "Team sync every two weeks". The market, Tuesday and Thursday, 12 times                                                                                                                                       |
| 3   | Last day of the month | H       | was "Repeating invoice". Ends on a date a year ahead                                                                                                                                                              |
| 4   | An event              | H, bare | was "Calendar event", "Footer actions". "Kiln opening": a row "Repeats", "Every week on Tuesday" and "Change"; the editor under it with "Cancel" and a blue "Save", both work, and the row takes the new sentence |

- `width: 100%` on the element, `preview-count="3"`: three fit one line in half a card, and "occurrences" stays beside its number.
- **Drop:** Occurrence renderer ("+11d": code in the Docs), En français.
- **Docs example:** "Weekly", "Monthly", "Does not repeat", "Disabled".

### cron-editor: 4 cards -> 3

| #   | Card              | Width   | Shows                                                                                                                                                                                                                                                                                                             |
| --- | ----------------- | ------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Default           | H       | Every weekday at 09:30. Out, in code: `30 9 * * 1-5`                                                                                                                                                                                                                                                              |
| 2   | Every few minutes | H       | was "Health check every few minutes". Stock, every 15 minutes. Out: `*/15 * * * *`                                                                                                                                                                                                                                |
| 3   | Jobs              | W, bare | was "Nightly job", "Optional schedule with footer actions". Left, three jobs with their sentence: Back up the shop "Every day at 02:00", Send the report "Every month on day 1 at 08:00", Clean the images "Off"; right, the editor of the chosen one with "Cancel" and a blue "Save". Phone: one above the other |

- **Docs example:** "Every weekday", "Every 15 minutes", "Every quarter", "Disabled".

### address-field: 5 cards -> 4

| #   | Card            | Width   | Shows                                                                                                                                                                                                               |
| --- | --------------- | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Default         | H       | Empty, in Germany                                                                                                                                                                                                   |
| 2   | Suggestions     | H       | New: the best of the component, on no card today. A `provider` in the runtime, no network. Out: "Type Quay." then the whole address                                                                                 |
| 3   | On the parcel   | W, bare | was "Brazil", "France only". Left the field, filled, with Norway, Germany, United Kingdom, Japan; right the label as it is printed (`formatAddress`, on white `.paper`), which follows each letter and each country |
| 4   | What is missing | W       | was "Checkout". Name, address, an outlined "Save". The postcode is wrong at rest, and its message shows; "Save" shows the others                                                                                    |

- **Order:** 1 and 2 side by side, 3, 4 with its form 640px wide.
- **Drop:** Compact.
- **Docs example:** "Empty", "Filled", "One country", "Disabled". Invented streets.

### phone-input: 8 cards -> 4

| #   | Card                 | Width | Shows                                                                                                            |
| --- | -------------------- | ----- | ---------------------------------------------------------------------------------------------------------------- |
| 1   | Default              | H     | "Phone", United Kingdom, hint "Press the flag to change the country."                                            |
| 2   | Your countries first | H     | New. `preferred-countries="NO;DK;DE"`                                                                            |
| 3   | Too short            | H     | New. 7700 9001: "Enter a whole number for the United Kingdom." as `error-text`, until the Medium defect is fixed |
| 4   | For the driver       | H     | was "Sign-up". Name, phone, a checkbox "Send me a text message before you come", outlined "Save"                 |

- **Drop:** Pill, Compact, Filled, No chevron or search icon, Custom icons, En français. The country list cannot be open in the page.
- **Docs example:** "Empty", "Filled", "One country", "Without the flag", "Error", "Read only", "Disabled".

### card-input: 6 cards -> 4 (7 in the source today)

| #   | Card           | Width | Shows                                                                                                                                                                                        |
| --- | -------------- | ----- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Default        | H     | "Card", hint "Try 4242 4242 4242 4242."                                                                                                                                                      |
| 2   | Declined       | H     | New. `error-text="Your bank said no. Try another card."`; the field cannot be filled by the page, so an error of the number is not seen at rest                                              |
| 3   | Pay            | H     | New. `A-1042`: Oak side table €129.00, Linen cushion €34.50, Candle, fig €21.00, Total €184.50; the card; blue "Pay €184.50". Wrong: the message, nothing is lost. Right: 700ms, then "Paid" |
| 4   | Cards you take | H     | was "Brand artwork", "Monochrome marks". Visa and Mastercard only, both marks at the right of the label; the other fades once the number is known                                            |

- **Drop:** Large, Underlined, Soft accent, Padlock icon.
- **Docs example:** "Empty", "Two brands", "Error", "Disabled".

## What must be shared

1. **`data/example-dates.ts`**: the two new modes, and the names it moves: `value`, `from`, `to`, `marked`, `markers`, `disabledDates`, `slots`, every date in a text and not only the first. It already waits for `updateComplete`; the runtimes of date-selector, recurrence-editor and the others must do the same before they set `renderDay`, `isDateDisabled` or `provider`. That is what hides the prices today.
2. **One `FormExamplesRuntime`** for the sentence under a field: dates with `Intl`, nights, hours, the error that comes and goes, the button that answers. The designers of the other families need it too.
3. **`MdxCodeBlock.astro`, bare cards**: `date-selector` and `month-picker` lose border, radius and shadow and stand in the middle with 8px above and below; a last row with text left and a button right (`.bar` in `mock.js`, 52px) is the `role="toolbar"` that is there already.
4. Nothing else: each card's layout is in its own `<style>`.

## Defects of the components

**High**

- **Time input: the panel opens in the wrong place.** With 09:30 chosen, "09" and "30" are on the first of five rows, faded to almost nothing, and 11:32 is in the middle. Measured: `scrollTop` 308, where 252 is the middle. `time-input.ts`, `centerSelected()`, reads `offsetTop`, which counts from the popover, over the 56px of the large time. `position: relative` on `.column` in `time-input.scss` mends it (tried in the page: 252). Also inside date-time-picker, quick-time-menu and cron-editor.
- **Date selector: a date set by the app is not shown.** `value = '2027-03-04'` after the first drawing: the calendar stays on September 2026. A form that loads its record, a "This weekend" button or "Reset to last month" chooses days nobody sees. `date-selector.ts`, `willUpdate()` sets `visibleMonth` once, in `defaultsCaptured`. Date strip already turns to its page. The moving examples need it too.
- **Every field of the family: text of 14px on a phone**, so an iPhone enlarges the page when one is pressed (measured at 390px with touch on eleven pages; the zoom itself was not seen on a phone). One rule in `packages/tools/sass`, `@media (pointer: coarse) { font-size: max(16px, ...) }`, for all inputs: for the owner to decide once, with the other families.

**Medium**

- Date selector: no range under the pointer between the first and the second press, as every travel site draws it. `renderDayCell`, `range = !!this.to`.
- Date selector: names follow `locale` or the page, never the nearest `lang`, as all its neighbours do (`effectiveLocale`). A calendar in `lang="fr"` says "February 2027".
- Date selector: a month of six weeks is 40px taller (314 to 354px): what stands under it jumps with the arrow.
- Date selector: a price on the range in dark has 4.2:1 (`day-content--color` on `range--background`); the mock sets a lighter one.
- Three calendars that differ: date-time-picker draws its own, with days of 30px, thin arrows, and its seven columns at the left of a wider panel (50px empty at the right with a zone); time-range-picker leaves a third of its left half empty. The time zone is the browser's own select.
- Native fields follow the browser, the text beside them the page: cron-editor says "02:00 AM" in the field and "Every day at 2:00" under it.
- Form field: a phone number that is too short says "Use the requested format."; the phone input's own "Please enter a valid phone number for Norway." is lost. `form-field.ts`, `patternMismatch`.
- Recurrence and cron, phone: Sunday stands alone on a second line, for 8px (260px of days in 252px). `weekdays--gap: 6px`: 4px would fit at 390px.
- Recurrence: "occurrences" falls under its number although there is room beside it, because the editor is as wide as its next dates.
- Address field: with a `provider`, the first line has other corners (8px, the others 6px) and its text starts 2px further left.
- Time range picker: From and To show `now-1h` in a code font to everybody; on a phone it opens with the focus in the search, so the keyboard covers the list.
- Phone input: the list opens with the chosen country on its last row; "nor" puts Norfolk Island first and Norway last, and Enter takes the first.
- Card input under about 350px: the date and the code go to the right end of a second row, with an empty left half.

**Low**

- Quick time menu: on a Friday "Tomorrow" and "This weekend" are the same moment, twice.
- Date selector: two chosen days that touch become one blob in `multiple`; in dark the dot of a chosen day is white, its number dark; the arrows are text characters, heavier than all other icons.
- Time slot picker: a closed day that is shown is pale blue, as if it were loading.
- Time input and date-time-picker: "Now" is grey and "Done" blue, both plain text: one is taken for a label.
- `date-input`: the calendar covers the hint while it is open.

## What is good and must stay

- The three date fields: the message names the part that is wrong, and only that one is red.
- Duration input says "= 1 hour, 30 minutes" while people type "90m", and turns red only when the field is left.
- The sentence and the next dates of the recurrence and cron editors.
- Time slot picker never ends in nothing: "Next available: Thursday, November 5".
- Each country has its own address, and its own word for the postcode.
- The card field: brand, spaces, the move to the next part.

## Not seen

- Firefox and Safari, where the native date and time fields and their panels look different; a real phone with its own date panel and keyboard.
- The native panel of date-input (drawn by the browser, not in the picture).
- Screen readers; 360px (the pictures are at 390px); the components under load or with a provider that fails.
- The pictures of phone-input and card-input are older than their source: "Padlock icon" and "Monochrome marks" were read, not looked at.
