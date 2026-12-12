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
