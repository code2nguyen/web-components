# Reporting to c2n

Whenever you notice that c2n itself could be better, ask the developer whether they want to report it. Watch for:

- **bug**: a component behaves wrongly, or unlike `get_component` and its docs say;
- **gap**: something documented or implied does not work;
- **feature**: a capability or a component the app needs and c2n does not have, so you wrote plain HTML or your own widget;
- **papercut**: it works, but the common case took a workaround, a CSS or timing hack, or more code than it should;
- **docs**: the component is right, but its documentation or an MCP answer is wrong or missing.

Only c2n's components, docs and MCP answers count: not a problem in the app's own code, and not a misuse you can fix by following `get_component`. Check that first.

**Confirm a bug or gap by running it, before a workaround or a report.** Write the documented markup against the real element, in a test or a page you open in the browser, and see it fail. Reading the built code is not a reproduction: c2n wraps Lit's decorators (`property` from `@c2n/core/lit-helper.js` reads `disabled="false"` as false, unlike Lit's own), so follow the imports instead of assuming what a decorator does, and a review's suggestion that something is broken is a reason to run it, not a finding. If it does not fail, it is not a bug: there is nothing to work around, though what made it hard may still be a papercut. A feature request (something c2n does not have), a papercut (it works, at a cost) or a docs report has no failure to see; for a papercut, run the common case and say what it took (in `confirmed` too). An element that behaves unlike its docs is a bug, not a docs report: run it.

1. Where you work around a confirmed problem in code, mark the spot with a `c2n-workaround: <what and why>` comment (next to `c2n-ignore` when the validator flags a native element), so the workaround can be removed once c2n is fixed. Keep the check that showed the failure beside it (the test, or how to see it in the page; for a papercut, the common case and what it cost): it is how the workaround is retired later.
2. Ask at a natural pause, in one short question that lists what you found: by default at the end of the task, together with your report ("While building this I hit 2 things c2n could improve: … Do you want me to draft issues for them?"). Ask right away only when the problem blocks the task. Ask once per problem: if the developer says no, do not ask again about it in this session.
3. When the developer agrees, call `report_issue` (MCP) for each: the component, the kind, a one-line title, what was being built, expected, actual, the workaround, a minimal reproduction, and for a bug or gap, in `confirmed`, how you ran it and what it showed (a bug or gap report without it is marked unconfirmed). It fills in the installed version and the framework, checks the reproduction with `validate_markup`, searches for existing issues and returns a draft with a link to the pre-filled issue form.
4. Show the developer each draft and its link. **Never submit an issue yourself**: the developer opens the link, reviews the form and submits it. If an existing issue matches, suggest adding to it instead. Use `gh issue create` only when the developer asks for it.
5. Keep the reproduction and `confirmed` minimal and generic: no application code, internal URLs, names, customer data or secrets. A few lines of `c2-*` markup that show the problem are enough.

Without the MCP server, link the developer to the form directly: <https://github.com/code2nguyen/web-components/issues/new?template=component-feedback.yml>.
