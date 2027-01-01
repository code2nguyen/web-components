# Inputs, group A: text fields and their frame

Pages: text-field, textarea, label, form-field, fieldset, native-select, password-field, new-password-field, secret-field, otp-input, totp-code, mask-input, search-field, recent-search-field, promo-code-field, inline-edit, input-matrix. Gallery and Docs example of each. Nothing in the repository was changed.

**Verdict: Not ready, all seventeen pages.** The components are calm, consistent and mostly behave well. The pages hide it: one small field without a label in the middle of an empty card, repeated as Pill, Filled, Underline and "No icon". 161 cards today, 81 proposed. Three flaws of the components touch every application, mostly on a phone (last section).

- Mock: `/tmp/claude-0/s/433393904989/scratchpad/look/I-A-mock.png` (text-field; light, dark, phone), made on the live page with the real components. Every value is in `i-A/mock.js`. On the phone it draws the text at 16px, which the component does not do yet (first High defect).
- Pictures and scripts: `/tmp/claude-0/s/433393904989/scratchpad/look/i-A/`. Today's pages side by side: `i-A/now/`.

## What a person sees today

1. **Fields without a label.** 27 of the 28 cards of text-field, 15 of the 16 of native-select, and every card of password, new password, mask, otp and search. "Your email" as a placeholder is gone with the first letter. This breaks the brief's own rule, and people copy it.
2. **Emptiness.** A field of 160 to 220px in a card of 540px. Slotted content stands alone in a card of 1,100px on eight pages.
3. **Look after look.** Pill eight times, Filled five, Compact seven, Underline three; "No eye", "No pencil", "No chevron", "No icons", "No buttons", "No error icon" on ten pages; violet on four.
4. **The same field on three pages.** An email stands fifteen times on text-field, label and form-field, often word for word.
5. **Nothing is ever used.** No search finds anything, no promo code is refused, no form is sent, no code is wrong then right. What is good (the password generator, the recent searches, the tick after a copy) is behind a press that no card mentions.
6. **Content that does not fit.** "Forgot password?" over an email. "Shipping address" over "Mentions and replies". "Choose at least one delivery day" under notifications. GitHub, Google and Stripe on totp-code, Ada Lovelace on most pages, 11/14/2026 and dollars.
7. **Red at rest.** Six of fourteen totp cards were red in the picture: each code turns red for its last five seconds, so fourteen of them blink in turn.
8. **Text first.** Thirteen pages open with a paragraph of variables: on a phone, mask-input starts its first card after 370px of it.

## Which job belongs to which page

### text-field, form-field, label, fieldset

| Page       | The job, in one sentence                                                           | Its cards show                                      | Never on this page                  |
| ---------- | ---------------------------------------------------------------------------------- | --------------------------------------------------- | ----------------------------------- |
| text-field | The box for one line of text, and what stands inside it                            | prefix, suffix, clear, count, read only, size       | sending a form, side labels, groups |
| form-field | One control and its words: label, hint, error, warning                             | when a message appears and goes, around any control | what is inside the box              |
| label      | The words of a control that has no form field around it: a settings row, a toolbar | pressing the text works the control                 | hints, errors                       |
| fieldset   | Several controls with one name, one error, one switch-off                          | an address, a set of days                           | a single field                      |

One line for all four Docs pages: "In a form, put the field in a form field. Use a label alone in a toolbar or a settings row." Today text-field's Docs send people to `c2-label`, where the hint and the error are not joined: change that sentence. The whole form (sending, summary of errors) is `c2-form`, group E.

### The three that hide text

| Page               | Who knows the text               | The job                                              | The eye                          |
| ------------------ | -------------------------------- | ---------------------------------------------------- | -------------------------------- |
| password-field     | The person already knows it      | Sign in, or confirm who you are                      | to check what was typed          |
| new-password-field | The person invents it now        | Sign up, or change it: rules, strength, a suggestion | same                             |
| secret-field       | The system made it; nobody types | Show, copy and replace a key                         | to read it; copy is the main act |

### The two codes

otp-input: **you type** the code that was sent. totp-code: **we show** the code that changes every 30 seconds.

### The two searches

search-field: **results follow the typing**, in a list or a table already on the page. recent-search-field: **people come back and search again**, in a shop or a help centre. Escape, the clear button, the key hint and loading belong to search-field only.

### And their neighbours

| Page          | The job                                                                 | Not here                                                     |
| ------------- | ----------------------------------------------------------------------- | ------------------------------------------------------------ |
| mask-input    | A reference with a fixed shape: IBAN, booking code, organisation number | card (card-input), phone, date, code by SMS                  |
| native-select | A short list, mostly for phones: the phone's own wheel                  | search, pictures, several choices (select, group B)          |
| inline-edit   | One text changed where it is read                                       | a whole record (description-list)                            |
| input-matrix  | The same question for every row and column                              | tables of data, one choice per row (choice-matrix)           |
| textarea      | Several lines                                                           | bold and lists (rich-text-editor), @names (mention-textarea) |

## The conventions compared with

- **Label above, hint, field, message that says what to do.** [UK Parliament](https://designsystem.parliament.uk/forms/text-input/), [NHS](https://service-manual.nhs.uk/design-system/components/text-input)
- **A code field folds behind a link; the saving shows in the sum at once.** [Baymard, Apply buttons](https://baymard.com/blog/checkout-usability-apply-buttons), [Baymard, payment](https://baymard.com/learn/payment-ux)
- **The rules of a password are on the screen before typing, never in the placeholder, and are ticked off.** [Nielsen Norman](https://www.nngroup.com/articles/password-creation/)
- **A live key is shown once; replacing it is the way back.** [Stripe](https://docs.stripe.com/keys)
- **Code by message: groups of three, paste works, the digits stay when the code is wrong, "Send again" waits 30 seconds.** [Visa](https://design.visa.com/patterns/one-time-passcode/), [Code input patterns](https://www.saasframe.io/patterns/code-input), [Twilio](https://www.twilio.com/en-us/blog/developers/best-practices/best-practices-for-otp-input-forms-in-ios)
- **Edit in place: a tinted background shows that a text can be edited.** [Atlassian](https://atlassian.design/components/inline-edit), [PatternFly](https://patternfly.org/components/inline-edit/design-guidelines)
- **From my own knowledge, not looked up**: recent searches under an empty box with a clock (Google, Amazon), a free address checked while typing (GitHub, Shopify), the large code and ring of authenticator apps, settings rows with the switch on the right (iOS).

Search results gave me summaries of these pages; I did not open each one in full.

## Rules for the group

1. **Every field has a visible label.** Only a search in a header or a toolbar goes without, with a name for screen readers. A placeholder is an example of the answer ("you@example.com"), never the label.
2. **The field fills its card**: `width: 100%`, 16px from the sides, so the label starts under the title of the card. One third for one or two fields, a half for a small form, the whole row for a picture beside a form. The card starts at its top: no field floats in the middle, and cards side by side have the same number of fields.
3. **One sentence under a field.** The hint says why or where; the error replaces it in the same place and says what to do. "Enter an email address, like mira@example.com", not "Invalid". Red only in one card a page; the error goes as soon as it is corrected.
4. **Each page has one card in use**: type and something real answers (a list gets shorter, a sum changes, a code is accepted). The `<output>` says what to try, then what happened: "Try WELCOME10, FREESHIP or SUMMER."
5. **States are seen once in the gallery**, in "Read only and disabled" on text-field. The other pages show theirs in the Docs example, in a row "States".
6. **Looks belong to text-field.** One card with a large field. Filled, pill and underlined become one sentence in the Docs of text-field, with the code. "No eye", "No chevron" and the rest: one sentence in each Docs page.
7. **A phone number, a card, a date, a sum and a quantity are never in a text field**: link to the component that does it.
8. **Secrets look invented**: `acme_live_...4242`; passwords as in "boats-and-bread". The code `482913` is accepted everywhere, any other is refused.

## Page by page

W = whole row, H = half, T = third. No heading, no intro, no "Slots", no "Language" on any page. Code that a card needs stands under the grid. Every field is in a `c2-form-field` unless said otherwise. "Out" is an `<output>`.

### text-field: 28 cards -> 7 (the mock)

| #   | Card                   | Width   | Shows                                                                                                                                                                                                                                                                                                            |
| --- | ---------------------- | ------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Default                | T       | "Email", placeholder "you@example.com", hint "We send the receipt here." No variable                                                                                                                                                                                                                             |
| 2   | A mistake              | T       | was "Error". The same field with "mira@" and "Enter an email address, like mira@example.com." Correct it and the red goes                                                                                                                                                                                        |
| 3   | Checked while typing   | T       | was "Success", "URL prefix". "Shop address": `harbour-cups`, grey ".example.com" at the end, green tick, "This address is free." Typing "acme": "This address is taken." The border stays grey, the tick says it                                                                                                 |
| 4   | Prefix and suffix      | T       | was "Currency", "URL prefix". "Website": grey "https://" and `quay-house.example.com`. "Order number": grey "A-" and 1042, "At the top of your receipt." Gap of 2px                                                                                                                                              |
| 5   | Clear and count        | T       | was "Clearable", "Character counter". "Product name" Moss cup, with the clear button. "Title for search" Moss cup, 400 ml, for coffee; "Shown in search results." and 28 / 60                                                                                                                                    |
| 6   | Read only and disabled | T       | was two cards. "Booking number" QH-0612, grey and readable. "Country" Norway, faded, "Fixed once the booking is paid."                                                                                                                                                                                           |
| 7   | Newsletter             | W, bare | was "Large". Left half `image-harbour.svg`, right "Letters from the quay", "Four a year, with new photos and the free weekends.", a field of 48px and a blue "Sign up". Afterwards: "Thank you. Look for a letter at mira@example.com." On a phone the picture is 170px high and the button as wide as the field |

- **Drop:** Soft filled, Underline, Pill, Brand ring, Sharp, all five sizes but one, Large with helper (looks); Search, Password (their own pages; the eye did nothing); Labelled (a date typed by hand); Always clearable, No clear button, Help icon, Custom icons.
- **Docs example,** two columns, fields as wide as the column: "Empty and filled", "Sizes" (28, 36, 48px, each with a use: Filter, Name, Email), "States" (error, read only, disabled), "Prefix and suffix", "Clear and count", "Help without a form field".

### textarea: 4 cards -> 4

| #   | Card         | Width | Shows                                                                                                                                                                                                    |
| --- | ------------ | ----- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Default      | H     | "Message", three lines, placeholder "What should we know about your order?", hint "We answer within a day."                                                                                              |
| 2   | With a limit | H     | "Note on the parcel", "Leave it with the neighbour at number 14." Count of 80, which turns amber in the last 10%                                                                                         |
| 3   | A review     | H     | was "Soft". Moss cup with its picture, five stars (`c2-rate`), "What do you think of it?", four lines, "Post". Too short: "Write at least 20 characters." Out: "Thank you, Mira. Your review is posted." |
| 4   | Fixed height | H     | The house rules of Quay House, read only, five lines and a cut sixth, `resize="none"`, with a checkbox "I have read the house rules"                                                                     |

- **Drop:** Notebook (a colour; monospace text on yellow), Slotted content.
- **Docs example,** two columns: "Empty and filled", "Count", "A mistake", "States", "Fixed height".

### label: 12 cards -> 4

| #   | Card         | Width   | Shows                                                                                                                                                                                                                         |
| --- | ------------ | ------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Default      | T       | "Name" over a field, 6px apart. 14px, weight 500: today the label of Default takes the weight and the size of the page                                                                                                        |
| 2   | In a toolbar | T       | was "Inline field". "Rows" beside a select of 72px (10, 25, 50), "Sort by" beside "Newest". One line, 32px high                                                                                                               |
| 3   | Required     | T       | was four cards. "Name" with the asterisk, "Phone" with "(required)" in grey: the two ways, one under the other                                                                                                                |
| 4   | Settings     | W, bare | was "Checkbox row". Three rows from edge to edge: "New orders", "Low stock", "Weekly summary", the text at the left (the label) and the switch at the right. Out: "Press the words, not the switch.", then "Low stock is on." |

- **Drop:** Medium, Eyebrow, Muted, Large, Serif (a heading is not a label), Bold red, Subtle.
- **Docs example:** "Above", "Beside", "Required", "Disabled". Drop "Typography".

### form-field: 7 cards -> 6

| #   | Card               | Width | Shows                                                                                                                                                                                                                                       |
| --- | ------------------ | ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Default            | T     | "Name", hint "As on your door bell." Another field than text-field's                                                                                                                                                                        |
| 2   | Optional           | T     | was "Quiet label". "Floor" with "Optional" in grey, "For the driver." Normal letters                                                                                                                                                        |
| 3   | A warning          | T     | New. "House number" 14B and the amber "We do not know this number. Check it, or go on." The form can still be sent                                                                                                                          |
| 4   | Press Send         | H     | was "Error". Name, Email, Message and a blue "Send", inside `c2-form`. All empty: a press shows the three messages, the first field takes the focus, each message goes when its field is right. Out: "Press Send with empty fields."        |
| 5   | Any control        | H     | New. The same frame around four controls: a select "Country", a code input, a checkbox "I agree to the house rules", a switch "Send me news". Same height as 4                                                                              |
| 6   | Labels at the side | W     | was "Side label". Settings of the shop, 160px for the labels: Shop name Acme, Email hello@example.com "Shown on every receipt.", Language English, About (three lines). Then "Save" at the right, under the fields. Labels above on a phone |

- **Drop:** No status or required marker, Rich label and error, Slotted content ("Forgot password?" goes to password-field).
- **Docs example,** two columns: "Hint", "Error", "Warning", "Optional", "With a count", "At the side".

### fieldset: 8 cards -> 4

The fieldset draws its own border: in a card that is a box in a box. On every card `--c2-fieldset--border: none; --c2-fieldset--padding: 0`, except Default, which needs the shared rule (see "What must be shared").

| #   | Card                  | Width   | Shows                                                                                                                                                                     |
| --- | --------------------- | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Default               | H, bare | "Delivery address": "Where we send the cups." Street and number; Postcode (120px) and City on one line                                                                    |
| 2   | A group mistake       | H, bare | was "Inline options", "No error icon", "Rich error". "Delivery days", required, "Choose at least one day.": Monday to Friday, Saturday, Sunday. One tick removes the red  |
| 3   | Same as above         | H, bare | was "Legend action" (Docs). "Invoice address" with "Same as delivery" at the end of the line, which fills the three fields. Out: "The invoice goes to 14 Harbour Street." |
| 4   | Switched off together | H, bare | New. A switch "Gift wrapping, €3.00". Under it the group "Card in the parcel" (From, To, Message), faded as one until the switch is on                                    |

- **Drop:** Bare, Section card, Accent rule (looks), Slotted content.
- **Docs example,** two columns: "An address", "Choices", "A mistake", "An action", "Disabled". A group of choices alone is a checkbox group: say so with a link.

### native-select: 16 cards -> 5

| #   | Card               | Width   | Shows                                                                                                                                                                     |
| --- | ------------------ | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Default            | T       | "Country": Norway; Denmark, Germany, Netherlands, Sweden                                                                                                                  |
| 2   | Groups             | T       | was "Option groups". "Pick up at": Norway (Bergen, Oslo), Denmark (Aarhus, Copenhagen), "Closed" with Odense off                                                          |
| 3   | Nothing chosen     | T       | was "Placeholder", "Error". "Size": "Choose a size"; a press on "Add to basket" says "Choose a size first."                                                               |
| 4   | Over a list        | H, bare | was "Compact", "Underline". "4 cups" left, "Sort by" and a compact select right; under it four cups with picture and price, which change their order: Newest, Price, Name |
| 5   | Depends on another | H       | was "Options loaded later". "Country", then "City", off and "Loading" for 600ms, then filled                                                                              |

- **Drop:** Soft filled, Pill, Prefix icon, Custom chevron, No chevron, Options as JSON (a line in the Docs), Disabled (Docs), French.
- **Docs example,** two columns: "One of a few", "Groups", "Nothing chosen", "States". First sentence: "Opens the phone's own wheel. For search or pictures, use Select."

### password-field: 6 cards -> 4

| #   | Card              | Width | Shows                                                                                                                                                                                                                          |
| --- | ----------------- | ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | Default           | H     | "Password", empty, with the eye and "Forgot it?" at the end of the label line                                                                                                                                                  |
| 2   | Wrong password    | H     | "This password is not right. Try again, or ask for a new one." The dots stay in the field                                                                                                                                      |
| 3   | Sign in           | H     | "Welcome back", Email mira@example.com, Password, a blue "Sign in" as wide as the fields. The button runs for 800ms, the field is disabled meanwhile. Any password but `boats-and-bread` is wrong. Out: "Try boats-and-bread." |
| 4   | Confirm it is you | H     | New. "Delete the shop photos?", "24 photos go for good. Type your password to go on.", the field, "Keep them" outlined and a red "Delete", off while the field is empty                                                        |

- **Drop:** No eye, Pill, Compact, Filled, Custom icons and slotted content.
- **Docs example,** two columns: "Hidden and shown", "A mistake", "Disabled", "Caps Lock" (a sentence and a picture: it cannot be seen at rest).

### new-password-field: 11 cards -> 5

| #   | Card        | Width | Shows                                                                                                                                                                                         |
| --- | ----------- | ----- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Default     | H     | "New password" with `meter`, 9 letters typed: Fair                                                                                                                                            |
| 2   | Rules       | H     | was "Sign-up checklist". Three rules, one still open: a tick, a tick and a ring. All four are ticked today, so nobody sees what a rule does                                                   |
| 3   | Suggest one | H     | was "Generator". Empty field with the wand. Out: "Press the wand for a strong password." 440px of room under the field: the panel is 320px high                                               |
| 4   | Change it   | H     | New. Current password, New password (rules), "Save". Out: "Your password is changed."                                                                                                         |
| 5   | Words       | W     | was "Passphrase", "Suggest from script". The Wi-Fi of Quay House: field `boats-and-bread`, shown, an outlined "Four new words", and at the right the card for the guests that changes with it |

- **Drop:** No checklist icons or eye, Compact, Filled bold meter (violet at "Strong" says nothing), Generator actions, Branded generator, French. The ten lines over the generator go to the Docs.
- **Docs example,** two columns: "Strength", "Rules", "Suggestion", "Leaked" (`warning-text`).

### secret-field: 9 cards -> 5

| #   | Card             | Width   | Shows                                                                                                                                                                                                       |
| --- | ---------------- | ------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Default          | H       | "Secret key", `acme_live_` then dots then 4242                                                                                                                                                              |
| 2   | Shown once       | H       | An outlined "Create a key"; then the whole key with its copy button and "Copy it now. You will not see it again." Neutral box, not green                                                                    |
| 3   | Keys of the shop | W, bare | was "Compact", "Borderless row". Three rows: name and "Last used today, 09:12" left, the key without a box in the middle, "Replace" at the right: Website, Warehouse, Accounting. Phone: key under the name |
| 4   | Replace it       | H       | was "Regenerable". "Signing secret" and the button, which asks first: "Replace this key? The old one stops working now." Out says when                                                                      |
| 5   | Guest Wi-Fi      | H       | New, no developer needed. Network "Quay House" (always shown), Password `boats-and-bread` hidden                                                                                                            |

- **Drop:** Recovery code, No copy button, No buttons (a fingerprint is no secret), Slotted content.
- **Docs example,** two columns: "Hidden", "Shown", "Shown once", "Can be replaced".

### otp-input: 5 cards -> 5

| #   | Card             | Width | Shows                                                                                                                                                                                                                       |
| --- | ---------------- | ----- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Default          | H     | "Code", six boxes, "Sent to mira@example.com."                                                                                                                                                                              |
| 2   | Groups           | H     | was "Grouped". 482 then a dash, three empty boxes                                                                                                                                                                           |
| 3   | Wrong code       | H     | New. 482 914 in red, "This code is not right. Two tries left." The digits stay                                                                                                                                              |
| 4   | Door code        | H     | was "Large PIN", "Pill". "Door of Quay House", four hidden digits in boxes of 48 by 56px, two typed                                                                                                                         |
| 5   | Two-step sign-in | W     | New. "Look at your phone", "We sent a code to the number ending in 42.", six boxes, "Send again in 0:28", then a link. The last digit starts the check: "Checking", then a tick and "You are signed in." Out: "Try 482913." |

- **Drop:** Pill (dots of 1px that look like dirt), Slotted content.
- **Docs example,** two columns: "Six digits", "Groups", "Letters and digits", "Hidden", "States". Error and help are two rows, not side by side.

### totp-code: 14 cards -> 5

| #   | Card               | Width   | Shows                                                                                                                                                                                                                                                                                          |
| --- | ------------------ | ------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Default            | H       | "Acme, mira@example.com", code, ring, copy                                                                                                                                                                                                                                                     |
| 2   | Hidden until asked | H       | was "Masked until shown". Accounts of Quay House                                                                                                                                                                                                                                               |
| 3   | Accounts           | H, bare | was "Account list", "Authenticator". Three rows from edge to edge, as in the phone apps: name and e-mail in grey, the code in 24px below, the ring at the right; a press copies. Acme, Quay House, Harbour Library (8 digits, 60 seconds). Different periods, so they do not turn red together |
| 4   | Your turn          | H       | New. Left "Your app shows" with a code, right "The shop asks" with an otp-input. Typing the code is accepted. It tells the two pages apart in one look. Same height as 3                                                                                                                       |
| 5   | Cannot be read     | W       | was "Unreadable secret". "Code unavailable", "Scan the square again.", outlined "Scan again" which repairs it                                                                                                                                                                                  |

- **Drop:** SHA-256, Early warning, Thick ring, No copy button or countdown, With help, Secret set as a property (code in the Docs), French, Slotted content, every real company.
- **Docs example,** two columns: "Shown", "Hidden", "Eight digits", "Cannot be read".

### mask-input: 9 cards -> 5

| #   | Card         | Width | Shows                                                                                                                                |
| --- | ------------ | ----- | ------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | Default      | T     | "Booking code", mask for `QH-0612`, "In the e-mail from Quay House."                                                                 |
| 2   | IBAN         | T     | was "Monospace IBAN". NO93 8601 1117 947, in the font of the page, "For your refund." Out: "Paste it with or without spaces."        |
| 3   | Not complete | T     | was "Validation error". NO93 8601 and "15 characters. Seven are missing." with the count that follows                                |
| 4   | Gift card    | H     | New. "Code on the card" XXXX-XXXX-XXXX, upper case by itself; complete: "€25.00 on this card." beside a picture of a card (`.paper`) |
| 5   | Company      | H     | was "Tax ID with prefix". "Company" and "Organisation number" with "NO" before and 999 999 999                                       |

- **Drop:** Verification code (otp-input; its dots stand too high), Card expiry pill (twice; card-input), Filled postcode, Compact filter (a date), Custom icons.
- **Docs example,** two columns: "Digits", "Letters and digits", "Prefix", "States". Labels above: "ZIP code", "EIN" and "IBAN" are placeholders today.

### search-field: 8 cards -> 5

| #   | Card           | Width   | Shows                                                                                                                                                  |
| --- | -------------- | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | Default        | H, bare | The field over five orders, `A-1042` to `A-1038`. Typing shortens the list and marks the letters found. Out: "5 orders", "1 of 5 orders"               |
| 2   | Nothing found  | H, bare | "bowl" typed: "No order with bowl." and an outlined "Show all". Same height as 1                                                                       |
| 3   | In a header    | W, bare | was "Command bar". Acme, three links, the field with its key hint, a basket. `shortcut="/"`. Out: "Press / to start." The hint is not drawn on a phone |
| 4   | While it looks | H       | was a row of the Docs. "moss" with the small spinner for 900ms after each pause, then "3 cups"                                                         |
| 5   | Beside filters | H       | was "Fills the toolbar". The field takes the room, "Filters" outlined, 2 as a count, opens a list of two checkboxes                                    |

- **Drop:** Pill, Underlined, Toolbar (blue box), No icons, Custom icons (the funnel did nothing).
- **Docs example,** two columns: "Empty and filled", "Shortcut", "Loading", "Disabled".

### recent-search-field: 4 cards -> 3

| #   | Card                | Width   | Shows                                                                                                                                   |
| --- | ------------------- | ------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Default             | H       | "Search the shop", moss cup, linen cushion, side table. 220px of room for the list. Out: "Press the field."                             |
| 2   | Remembers by itself | H       | New. `history-key`. Out: "Search for something, then press the field again.", then "moss cup is remembered on this device." Same height |
| 3   | In the shop         | W, bare | was "Pill". Header of Acme with the field in the middle, 480px wide, over six cups with pictures; a recent search filters them          |

- **Drop:** Compact list, Recent search icon.
- **Docs example:** "From a list", "Remembered here". If the list can be shown in place one day (see the defects), it is the first card.

### promo-code-field: 4 cards -> 5

| #   | Card          | Width | Shows                                                                                                                                                                                                                                                                  |
| --- | ------------- | ----- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Default       | H     | Field and "Apply", placeholder "Promo code"                                                                                                                                                                                                                            |
| 2   | Refused       | H     | SUMMER, "This code ended on 31 May." The code stays                                                                                                                                                                                                                    |
| 3   | In the basket | W     | New. Two columns. Left the cups with pictures: Clay €18.00, Moss €20.00. Right the sum: Cups €38.00, Delivery €4.90, the code field, and after WELCOME10 a line "WELCOME10 −€3.80" and Total €39.10 in 16px (€42.90 before). Out: "Try WELCOME10, FREESHIP or SUMMER." |
| 4   | Behind a link | H     | was "Collapsed". "Total €42.90" with the link under it                                                                                                                                                                                                                 |
| 5   | Two codes     | H     | was "Savings in green". WELCOME10 "−€3.80" and FREESHIP "Free delivery", `max="2"`. The field is gone at two: say so in the hint                                                                                                                                       |

- Order: 1, 2, 3 with `wide=true`, 4, 5.
- **Drop:** Pill.
- **Docs example,** two columns: "Ask for a code", "Applied", "Refused", "Behind a link". The blue "Connect a fake server" goes: it is louder than the component. The example is connected from the start.

### inline-edit: 9 cards -> 5

| #   | Card                 | Width   | Shows                                                                                                                                              |
| --- | -------------------- | ------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Default              | H       | "Product name" in grey, "Moss cup" under it, pencil always shown. Out: "Press the name.", then "The name is Moss mug."                             |
| 2   | Title of a page      | H       | was "Page title". "Spring shoot" in 24px, under it "4 people, Fri 12 June" in grey                                                                 |
| 3   | In a table           | W, bare | was "Table cell". Five cups: picture, name, price, stock; name and price are edited, the price with a right edge. Enter goes back to the text      |
| 4   | With Save and Cancel | H       | was "Save and cancel". E-mail of Mira Olsen, seen open at rest (`editing`), with the tick and the cross. An empty text is refused                  |
| 5   | A note, a status     | H       | was "Badge preview" and a row of the Docs. Order `A-1040`: Status as a badge that becomes a select (To pack, Sent, Delivered), Note over two lines |

- **Drop:** Visible pencil (is Default), No pencil, Custom icons, Control icons. The gallery shows six plain words today: "Apollo" three times.
- **Docs example,** two columns: "Text", "Several lines", "Select", "Save and Cancel", "Empty" ("Add a note"), "States".

### input-matrix: 7 cards -> 4

| #   | Card            | Width   | Shows                                                                                                                                                                  |
| --- | --------------- | ------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Default         | W, bare | "Cups to send": rows Clay 12, 6, 24; Moss 10, 4, 12; Sea 8, 4, 12; Corn 6, 2, 8; columns Shop, Market, Website. Row totals 42, 26, 24, 16; columns 36, 16, 56; all 108 |
| 2   | Hours           | W, bare | was "Timesheet in hours". Maya, Jordan, Tom; Monday to Friday; `duration`. Names instead of groups with one row                                                        |
| 3   | Delivery prices | W, bare | was "SLA targets". Norway, Denmark, Rest of Europe; Price, Days, Carrier (select). No date column                                                                      |
| 4   | Too many        | W, bare | was "Out of range". Seats of three classes, at most 8: one cell says 12. Out: "Glazing, Friday: 8 seats at most." The component only reddens the cell                  |

- Cells of 88px for numbers, so a matrix is as wide as its content and its totals are beside it: `max-width` on the element, in the left of the card.
- **Drop:** Quantités, Borderless cells, Accent totals.
- **Docs example,** full width: "Numbers", "Different types", "One row off". "Disabled" repeats the whole table: out.

## What must be shared

1. **`MdxCodeBlock.astro`, a card of fields.** One modifier, for example `fields=true`: content at the top, 20px above, 16px at the sides, children at full width. Without it each of about 50 cards repeats the same CSS. The name of the option is the implementer's.
2. **`MdxCodeBlock.astro`, `$frameless`:** add `fieldset` with 16px of padding, so that Default stays plain markup.
3. **One runtime, `FieldExamplesRuntime.astro`,** for the whole group: show an error at rest and remove it when the field is right; free and taken; the accepted code 482913; the three promo codes and the sum; the list that filters. It replaces `NewPasswordFieldExamplesRuntime`, `NativeSelectExamplesRuntime` and `TotpCodeExamplesRuntime`.
4. **Any example that sends a form is in `c2-form`**, until the third High defect is decided.

## Defects of the components

**High**

- **On an iPhone the page zooms at every field.** The text of every field is 14px on touch too (measured at 390px: text field, textarea, native select, password, mask, search, promo code, inline edit, input matrix, and the hidden input of otp-input). Safari zooms in below 16px and does not zoom back. `docs/agents/ui-design.md`, section 3, asks for 16px. One rule for all: on a coarse pointer `font-size: max(16px, ...)`, in `packages/tools/sass`, used by each `*.scss`. I measured the sizes; I had no iPhone to see the zoom.
- **Inline edit on touch: nothing says that a text can be edited.** The pencil shows on hover and keyboard focus only (opacity 0 on a touch screen, measured). "mira@example.com" is a plain word on a phone. `inline-edit.scss`, `.edit-icon`. Show it where `hover: none`.
- **Form field in a plain form: two messages, one over the other.** A press on the submit button shows our "Fill in this field." and, on top of it, the browser's bubble "Please fill out this field." (`i-A/t1-form1-light.png`). Only `c2-form` stops the bubble. `form-field.ts`, `handleInvalid`: once it shows its own message, `preventDefault()` and give the focus to the first wrong field.

**Medium**

- **Small targets.** The clear button of text-field and search-field is 16 by 16px, the cross of an applied promo code 18 by 18px; the rule is 24. `c2-text-field-clear` already has 24.
- **The browser's error in the console:** an otp-input inside a form field that starts with `error-text` throws "Failed to execute 'setValidity'... parameter 3 is not of type 'HTMLElement'" twice. `otp-input.ts`, `syncFormState`, runs before the first render, without an anchor. The message still shows.
- **Input matrix.** Headers are centred over numbers that stand at the right; "Total" stands at the right of its cell under names at the left; the totals end 9px to the right of the digits above. The grey of the total disappears in the hovered row. A wrong cell is red and says nothing. Select and date cells are the browser's own, the date in American order. On a phone the last column, usually the total, is 18 to 78px outside without a sign. `input-matrix.scss`, `_matrix.scss`.
- **Promo code: the button jumps.** While the code is checked the spinner comes beside "Apply": the button grows from 73 to 99px and the field shrinks by as much. Put the spinner in place of the word. "Apply" is also as blue as the "Pay" of the page; the convention is a quiet button. "Add a promo code" is bold black text with no sign that it can be pressed. `promo-code-field.ts`, `renderField`.
- **Secret field, narrow: showing the key makes it grow** from one line to two and pushes the page down by 20px. Keep one line that scrolls, or the height of two from the start. The eye stays on a grey square as long as the key is shown, the strongest mark of the row; on totp-code that is always.
- **Two sizes of focus.** A text field gets a blue line of 1px; the boxes of otp-input and the cells of input-matrix a line three times as thick. A field in error has no sign of focus but the caret: `error` wins over `focus-within` in `text-field.scss`.
- **Password fields are 38px high, all others 36.** Side by side in a form they do not line up. `password-field.scss`, `padding: 6px` around a button of 24px.
- **Form field, count near its limit, in dark:** brown `#b45309` on black, 3.96:1, and the smallest text of the page. Its warning follows the theme, the count is left out (`theme-generator/overrides.ts`, line 1377). The count of text-field and textarea themselves never turns amber: two behaviours for one thing.
- **Nothing shows a panel in place.** The generator and the list of recent searches exist only after a press; no attribute opens them on the page. A documentation, and a phone screen for search, need it.
- **Textarea does not grow with its text.** Inline edit does (`field-sizing: content` with a fallback). People know it from every chat and comment box.
- **Checkbox in a fieldset stands 7px to the right of the legend** and of the text fields around it. Group B has the checkbox: one decision for both.

**Low**

- Mask input: the open places are underscores that run into one line ("NO93 861_ ____"), so nobody can count them; they stay after the field is left.
- Mask input with large text: a hyphen and dots for the open places stand higher than the digits.
- Recent search: one entry cannot be removed, only all.
- Search field: the key hint "/" shows on a phone, which has no such key.
- Password generator in dark: the chosen half (Password) is darker than its track, so it looks pressed in. The panel is wider than a field of 320px and sticks out at the left.
- Inline edit with Save and Cancel: the two buttons take room from the text, so a note of one line becomes two.
- Text field inside a bold label: the placeholder and the text become medium too, since the weight is inherited (Docs of text-field, "With label").

## What is good and must stay

The calm one-pixel field and its even grey; the error of the form field with its icon, which replaces the hint without a jump; hover, focus and disabled the same everywhere; typing, pasting and groups in otp-input; the password generator, one of the best panels of the library; the list of recent searches, and its filter while typing; the green tick after a copy; the arrow keys in the matrix; dark as good as light.

## What I did not see

An iPhone or an Android phone (only a phone-sized Chromium), so neither the zoom, nor the phone's own wheel of native-select, nor the code offered from a message. Firefox and Safari. Autofill and password managers (a yellow field, an icon over the eye). The Caps Lock warning. A screen reader. Right-to-left. The Docs pages in dark. No card of the sixteen other pages is drawn yet, only described: have each one looked at when it is built.
