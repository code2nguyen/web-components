# Northline Studio booking demo

A complete, front-end-only booking flow built with c2n web components. Visitors choose a session and an available time, enter contact details, see validation, and reach a personalized confirmation. The page supports light and dark themes and narrow screens.

## Run

From the repository root, after `pnpm install`:

```bash
pnpm --dir apps/examples/agent-booking-html run dev
```

The production build is `pnpm --dir apps/examples/agent-booking-html run build`. The `base` path in `vite.config.ts` matches the docs site's `/web-components/demo/agent-booking-html/` deployment path.

Add `?theme=dark` to preview dark mode. Add `?seed=2026-12-11` to make the sample availability deterministic for screenshots and recording; without it, the app generates the next eight weekdays in the Paris time zone.

## Source

- `index.html` — the complete semantic page and three booking states.
- `src/main.ts` — upcoming appointment slots, state transitions, form validation, summary, reset, and theme switch.
- `src/style.css` — the responsive visual design and c2n token overrides.
- `app.config.json` — docs-site gallery metadata.
- `vite.config.ts` — standalone build path.

The page imports the published `@c2n/components/<name>` entries and `theme.css` once. Controls come from `c2-radio-group`, `c2-time-slot-picker`, `c2-steps`, `c2-form`, `c2-form-field`, `c2-text-field`, `c2-textarea`, and `c2-button`. The booking is a demo: it keeps state in the browser and does not create a server reservation or send email.

The recording script and publishable assets are in [`showcase/booking-demo`](../../../showcase/booking-demo/README.md).

## Application-owned agent tools

Select **Enable agent tools** to opt in to four booking-specific operations. The tool definitions and registration live in `src/main.ts` alongside the ordinary booking handlers.

- `booking_get` reads session options, availability and the current step.
- `booking_select_session` selects an available appointment and advances to details.
- `booking_set_contact` fills the native form through component properties.
- `booking_confirm` checks the form, requests explicit human approval and submits through the existing form component.

While enabled, `window.bookingTools` exposes the app's tool definitions for a client-side SDK adapter or direct testing. Compatible browsers register the same tools with their native WebMCP API. Disabling access unregisters them and cancels pending approval. Use synthetic contact details. See the [AI-native applications guide](https://code2nguyen.github.io/web-components/guides/runtime-agents/).

Run the booking journey in Chromium, Firefox and WebKit:

```bash
pnpm --dir apps/examples/agent-booking-html run test:browser
```

With a compatible installed Chrome, exercise the native browser tools:

```bash
C2N_WEBMCP_TEST=1 pnpm --dir apps/examples/agent-booking-html run test:browser --project=chrome-webmcp
```

The test recovers from an unavailable slot, checks native form state, denies and then approves submission, and verifies tool cleanup.
