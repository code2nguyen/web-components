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

## 4. Work with the designer

The `ui-designer` subagent (`.claude/agents/ui-designer.md`, `.codex/agents/ui-designer.toml`) takes part in every task that changes what a person sees: a component, a block, a gallery card, an example or reference app, a lab app, a docs page, and a bug fix that moves or recolours something. It works at two moments:

1. **The design, before the code.** For anything new and for any change of layout, flow or states: draw the main states as a quick mock (step 2 of the `new-component` skill has the script; for the rest a plain HTML page is enough), take screenshots, and have the designer review them with the convention you wrote down. Moving a box in a mock takes minutes; after eight framework versions and their tests it takes a day. A change of one colour, size or gap skips this.
2. **The result, before the pull request.** Take screenshots at twice the pixel density of each state, in light, in dark and at phone width. Show a state as a person meets it: focus rings belong in the picture of the focused state only. Look at each picture yourself first: would this pass in the product of a company known for its design? What can still be removed? What looks accidental? Fix it, then have the designer review the pictures.

Give the designer the task and the pictures, not your opinion of them. Fix every "must fix", take new pictures and ask again, until the verdict is **ready**. Handle the polish points as the findings of a code review: do them, or say why not, and tell the designer which ones you declined when you ask again.

Write the verdict in the pull request with the commit it holds for: the head of the branch once the `fixup!` commits are squashed, since a squash gives new hashes and leaves the files as reviewed. A later change of the look, a conflict resolution included, needs a new one; after another squash or rebase, `git diff <old> <new>` shows whether the look changed.

Then show the pictures to the person who asked for the work, before merging a new or changed look. The designer's verdict does not replace theirs.

A change to code that a person cannot see the effect of needs no design review: say so in the pull request.
