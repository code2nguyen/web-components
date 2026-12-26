---
name: create-blocks
description: Design, implement or extend a reusable block for this repository’s c2n Blocks gallery. Use for requests such as “create a block for the chat component”, a block spec or a new framework export. For integrating an existing block into a consumer app use c2n-components.
---

# Create c2n blocks

A block is an editable section of an application built from existing c2n components. A single gallery demo, an interaction recipe and a new library component have different scopes. Use this workflow for a block, including when a user starts with the name of a component.

Read the root guidance, `docs/agents/ui-design.md` (the quality bar: familiar, beautiful, very clean), `apps/ui/AGENTS.md` and `apps/examples/AGENTS.md`. Start from `apps/ui/src/blocks/notification-settings/` and its page under `apps/ui/src/pages/blocks/notification-settings/`. Check current source before adopting an example. The framework matrix and priorities live in `docs/planning/BLOCKS-AND-INTERACTIONS.md`.

## 1. Define the job and acceptance criteria

For an open request, share a short working spec before building. Use existing context, repository evidence and sensible defaults. Ask only about missing choices that materially affect the result. If the user asks for a spec or design only, stay at that stage. For implementation requests, proceed through verification unless a consequential decision is blocked.

- Name the user, destination, job, slug, category, primary action and success condition. Describe what belongs to the host app, such as persistence, routing, authorization or streaming.
- List the inputs, defaults, emitted values and async callbacks. Describe applicable initial, empty, editing, pending, success, failure, retry and cancellation states. Write testable outcomes including focus, keyboard use and what survives a failed action.
- Look at how three to five well-known products do the same job and write down the convention state by state. Follow it, or say in the spec why not.
- Separate project choices from demo controls. Identify the small set of safe defaults that **Customize** may export. Keep draft data, simulated failures, tokens and real user content out of the source and prompt.

**Example request — create a chat block.** A useful first scope is one conversation with sample messages and a composer. Check the installed APIs for `c2-chat-message-list`, `c2-chat-message` and `c2-chat-input`. Do what chat apps do: a sent message joins the conversation at once, its state (Sending, Sent, Read, Not sent with Try again and Discard) sits under it, and the field is free for the next one. Say how a retry avoids duplicates, and where focus and scroll go when a message is sent and when a reply arrives. Include a local demo callback and leave delivery to the host. A support inbox, file uploads and model streaming are independent scope decisions. Adapt these choices to the request.

## 2. Design and choose an implementation

1. Check component availability, slots, properties, events, accessible names, theme tokens and relevant gallery examples with c2n MCP or built manifests. Map each UI action to a real API. Use the site wrappers for docs controls and public `@c2n/components/<name>` imports in copied files.
2. Sketch the content hierarchy and important state transitions for a narrow phone and desktop. Mock the main states, have the `ui-designer` subagent review the pictures (`docs/agents/ui-design.md`, section 4) and show them to the user before writing the eight framework versions. Keep the preview full-width and free of redundant cards. Use the existing workspace for Preview, Source, optional Customize, the framework selector and AI Prompt. Preserve the 36px toolbar and 32px inner segments.
3. Pick one interactive preview and a common behavior contract. Share data definitions, pure transformations and scoped styles where useful. Give each framework its own reactive view, event bindings and teardown. A consumer must receive complete local source without an npm block package, docs-only helpers or runtime calls to the docs site.
4. Plan the files, relative imports, usage, dependencies and rendering boundary per target before authoring templates. Decide how to cancel pending work, isolate instances and restore keyboard focus without moving focus away from someone who already left the block.

## 3. Implement and expose the files

- Add the block metadata to `apps/ui/src/blocks/catalog.ts` with real component IDs and search terms. Add its preview to the Blocks index and implement its detail page and framework JSON route. Use `BlockWorkspace.astro` and `connectBlock` in `apps/ui/src/blocks/workspace.ts`. Check the generated index, search, sidebar, component backlinks and text endpoints. Extend shared code when a new block reveals a hardcoded assumption.
- Keep block code under `apps/ui/src/blocks/<slug>/`. Follow the existing model, targets, source, export and page modules. Use `sourceFile` from `apps/ui/src/blocks/source.ts` for every required file. Include a unique safe relative filename, short tab label, language, full content and base SHA-256. Keep CSS in a separate file. Ensure copied paths match imports. Return setup, tested fixture and parent usage separately. Customization must transform a fresh copy of the base files and leave unrelated files alone.
- Use the repository’s target list. HTML can use a vanilla ES module. Use React state and JSX bindings, Vue refs and template bindings, Angular signals and property/event bindings, Svelte 5 runes and event properties, and Lit reactive properties and template listeners. Avoid wrapping a shared imperative DOM controller in a framework lifecycle hook. For Astro render a server-side component and hydrate the interactive island with `client:load` when needed. Pass serializable props and connect callbacks on the client.
- Use a visible file tab per required file in **Source**. Each code viewer owns the filename, highlighting and copy action. Keep global Copy code out of the toolbar. Changing frameworks preserves the live draft and compatible defaults. Changing tabs never resets the preview. Keep preview simulations local and explain unusual controls with accessible help.
- Use plain language in feedback. For transient confirmations follow the gallery’s three-second delay, fade and reduced-motion behavior. Keep actionable errors visible through edits and retries until resolved. Never let a stale timer or async response replace newer state.

## 4. Write the AI Prompt text

This button copies a short plain-language prompt for the recipient’s coding assistant. It must work without the skill installed. Include the block purpose, selected framework, link to that target’s JSON record, optional non-sensitive defaults and the instruction to use the c2n-components skill if available. Never paste code, file bodies or the user's live data into the prompt.

Ask the assistant to use its first reply to group the missing questions, skip answered items, offer editable examples, and wait for answers before writing code. Then have it adapt the referenced files, preserve the project’s conventions, connect real data and verify the outcome. If it cannot retrieve the reference, ask for the files from Source. Keep a manual copy fallback when clipboard access fails.

Choose questions by domain. For chat, ask about the destination and title, participants, message fields, supported message types, send and retry behavior, and whether replies arrive as complete messages or a stream. For notification settings, ask about labels, booleans versus single or multiple choices, available values, defaults and storage. These are instructions for the **receiving** assistant, separate from the contributor’s initial spec.

## 5. Verify the actual handoff

- Extend `apps/ui/test/blocks.spec.ts` or add a sibling Playwright suite. Cover the spec’s main action, recovery, keyboard focus, reduced motion, narrow and wide layouts, both themes, preview state, settings, framework switching, all file tabs and actual clipboard contents. Check the AI prompt, source URL, absence of code and private state, load retry and clipboard denial. Look at screenshots of every state in light, dark and at phone width, then have the `ui-designer` subagent review them until it says **ready** (`docs/agents/ui-design.md`, section 4).
- Extend `apps/ui/scripts/test-blocks.mjs` for the new block. It started with Notification settings and its fixture entry points and actions are block-specific. Build and exercise **each new block’s own emitted files** in isolated projects. Verify type checks, CSS application, two instances where relevant, SSR and hydration, React in Next.js and Svelte in SvelteKit. A passing test for another block is insufficient.
- Run the relevant lint and format checks, `pnpm run check:app-markup`, `pnpm run ui:build`, `pnpm run check:inert`, `pnpm --dir apps/ui run test:blocks` and the page tests with `pnpm --dir apps/ui exec playwright test` followed by the suite path. Check generated framework records and per-file hashes against both Source and the consumer fixtures.
- Report the page link, assumptions, files and frameworks delivered, where to connect the app service, verified behavior and any unverified limitations. Keep contributor workflow changes separate from the public installation skill.
