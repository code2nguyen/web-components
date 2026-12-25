# UI design criteria

Read this before designing or changing anything a person sees: a component, a block, a gallery card, an example app or a docs page. Not loaded automatically: the root `AGENTS.md` names it.

c2n is a design system. People judge it by its examples, and copy them into their products. So working is not enough: every block and component must be beautiful, modern, very clean and pleasant to use, in every state. When a screen works but looks average, it is not finished.

## 1. Start from what people already know

People bring their habits from the apps they use every day ([Jakob's law](https://lawsofux.com/jakobs-law/), [consistency and standards](https://www.nngroup.com/articles/consistency-and-standards/)). Before drawing anything:

1. **Look at the best.** Find how three to five well-known products handle the same job: for a chat, iMessage, WhatsApp, Slack. Look at their help pages and their design documentation, and at the library's own gallery and blocks for the same job.
2. **Write down the convention**, state by state: what is on screen at rest, just after the action, while it is pending, when it succeeds and when it fails, and where each piece of information sits.
3. **Follow it.** Depart from it only for a reason you can say in one sentence, and say it in the spec and in the pull request.

If a person has to ask how it works, the design is wrong, not the person.

**Example.** The Chat block kept a message in the text field until the service had accepted it, and showed failures in a bar above the field. Every chat app adds the message to the conversation at once and shows its state under it: Sending, Sent, Read, or Not sent with Try again. Following that removed most of the code, and with it the bug that lost messages.

## 2. Design every state

Draw each one before writing code, and look at each one after: empty, first use, one item, many items, long text, loading, pending, success, failure, disabled, hover, keyboard focus, and what is left after an undo or a removal.

- **Feedback is immediate and sits next to what it is about**: under the message, beside the field, on the row. Not in a bar elsewhere on the screen.
- **Nothing a person made is lost.** A failure keeps their work in place, says what happened in plain words, and offers the next step.
- **Nothing jumps.** A change of state does not move what the person is reading or about to press.

## 3. Make it beautiful

- **Remove first.** Each word, line, border, icon and label must earn its place. Say a thing once: no name above every bubble, no time under every row, no title that repeats the page's.
- **One clear focus.** One primary action per view. Secondary actions are quiet text or icon buttons. A row of equally loud buttons is a mistake.
- **Group by space, not by boxes.** Related things sit close, unrelated things apart, on a steady 4px rhythm. Avoid a card in a card and a border where space is enough.
- **Few sizes, few weights.** Two or three text sizes in one block. Hierarchy comes from size, weight and muted colour together, used sparingly.
- **Calm colour.** Neutral surfaces, one accent for what matters, red only for a real problem and never as the only sign of it. Colours come from the theme tokens.
- **Precise alignment.** Edges line up, icons sit on the text's optical centre, radii of nested shapes fit each other, numbers and times use one format.
- **Small, useful motion.** 150 to 250ms, to show where something came from or went. None under reduced motion.
- **Real content.** Believable names, sentences and numbers of realistic length, no lorem ipsum and no "Item 1".
- **Light and dark are both first class**, and so is a 360px phone: same quality, nothing squeezed, cut off or overflowing. On touch, text in a field is at least 16px, or iOS zooms the page when it takes the focus.

Beauty never costs access: text contrast of at least 4.5:1, a visible focus ring, targets of at least 24px, a name for every control.

## 4. Look at it, then have it reviewed

1. Take screenshots at twice the pixel density of each state, in light, in dark and at phone width. Show a state as a person meets it: focus rings belong in the picture of the focused state only.
2. Look at each picture and ask: would this pass in the product of a company known for its design? What can still be removed? What looks accidental? Fix it and look again.
3. Have the `ui-designer` subagent (`.claude/agents/ui-designer.md`; Codex: follow that file as a checklist) review the screenshots. Handle its findings as those of a code review.
4. Show the pictures to the person who asked for the work before merging a new or changed look.
