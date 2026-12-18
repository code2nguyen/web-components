# @c2n/ui

The Astro documentation application for c2n components. It publishes component docs, galleries, API manifests, icon sets and long-form guides.

## Development

From the repository root:

```bash
pnpm run ui       # build packages, then start Astro
pnpm run ui:dev   # start Astro using existing package builds
pnpm run ui:build # build packages and the static site
```

## Performance benchmark

After building the static site, run `pnpm --dir apps/ui run benchmark` from the repository root. The benchmark serves `dist/` locally with gzip, uses a fresh Chromium context per route, disables the cache and applies 40 ms network latency and 10 Mbps download. The mobile profile is 390 × 844 with 4× CPU throttling. Desktop is 1440 × 900 with unthrottled CPU. Its JSON lines report requests, compressed and decoded JavaScript, HTML and CSS size, font and total transfer, FCP, LCP, long-task blocking time and load timings for the homepage, Button docs, Button gallery and component directory.

`pnpm --dir apps/ui run benchmark --check` enforces initial-load JavaScript requests and transfer, decoded HTML and CSS, and font transfer budgets for both profiles. The Chromium diagnostics job runs this check on pull requests. The budgets use counts and bytes rather than CI timing, which varies by runner. `--navigation` additionally compares warm Button Docs → Gallery navigation with and without intent prefetching, using a fresh context for each scenario and the static host's 600-second cache lifetime. `test/performance.spec.ts` exercises progressive, automatically upgraded previews, responsive navigation, prefetching, the search shortcut and the studio's first opening.

## AI tooling documentation

The public setup guide for `@c2n/skill` and `@c2n/mcp` is `src/content/guides/ai-tools.mdx`. Guide files are discovered automatically by the `guides` content collection and appear in the Guides sidebar and search palette according to their frontmatter `order`.

Keep user-facing installation and usage instructions in that guide. Keep package-specific CLI and development details in `packages/tools/skill/README.md` and `packages/tools/mcp/README.md`.
