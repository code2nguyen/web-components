# What c2n can learn from Aceternity UI

Research snapshot, 2026-12-17. For priorities and delivery, see the [roadmap](COMPONENT-ROADMAP.md#blocks-and-interactions) and [implementation plan](BLOCKS-AND-INTERACTIONS.md).

**Start by making a working interaction as easy to reuse as a visual style.** A developer who likes the time scrubber in the slider gallery should be able to copy it, press Next and land on the first event. Today the copied controls look right, but Next does nothing until the developer supplies the event handler. That is a more consequential gap than another animated background.

## What stands out in Aceternity

Aceternity serves developers assembling landing pages with React, Tailwind and Motion. Its strongest idea for c2n is the way it lets people choose **how much UI to reuse**.

| What the reader needs  | How Aceternity presents it                                                                                                                                                                                        | Opportunity for c2n                                                                                                                                                                                               |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| An effect              | [Components](https://ui.aceternity.com/components) groups cards, backgrounds, scrolling, text and pointer effects by what people see.                                                                             | Let someone searching for “show a feature as I scroll” find a working example even if they have never heard of a table of contents.                                                                               |
| One interaction        | [Interactions](https://ui.aceternity.com/interactions) isolates a single gesture or state change. [Voice Orb](https://ui.aceternity.com/interactions/voice-orb) describes live controls, code and prompt handoff. | Offer replay and a choice of outcomes on selected demos. Copy the behavior together with the customized appearance.                                                                                               |
| A section              | [Free feature sections](https://ui.aceternity.com/components/feature-sections-free) and [bento grids](https://ui.aceternity.com/blocks/bento-grids) show several arrangements for the same communication goal.    | Curate small working blocks that fit inside an existing app, such as a release walkthrough or document review.                                                                                                    |
| A whole page           | [Pages](https://ui.aceternity.com/pages) shows the section in context. [Illustrations](https://ui.aceternity.com/blocks/illustrations) gives the product itself visual prominence.                                | Link a block back to a real example app and show which part of the app to extract. Start with [Wayline](../../apps/examples/wayline-marketing-astro/), which already composes a hero, frames, beams and marquees. |
| A way into the project | The [home page](https://ui.aceternity.com/) and [CLI guide](https://ui.aceternity.com/docs/cli) connect browsing to installing source through the shadcn ecosystem.                                               | Keep c2n's versioned custom elements. Export only the registering imports, markup, scoped styles and application code needed to connect them.                                                                     |

This fills a gap between the [gallery studio](../../apps/ui/src/components/MdxCodeBlock.astro), where people already customize and save a look, and the [examples directory](../../apps/examples/), where they can study a complete application. The action plan already lists [104 compositions for the collections](COMPONENT-ACTION-PLAN.md#blocks-and-interactions). A small pilot can test the format before migrating anything.

## What I measured

I examined the public catalog and selected component, interaction, block and page documentation. I used the public descriptions and prop tables for paid examples. I did not inspect paid source or benchmark Aceternity's rendering or accessibility.

The c2n baseline was checkout `84e98cfda`, local registry and umbrella build 1.0.38. The local `origin/develop` reference was 49 commits ahead at `5c00295d8`. I checked the relevant registry changes there too. They add composition metadata while the gallery example still carries HTML and CSS without a script field. Counts and tests below refer only to the local build.

- **2,256 gallery examples** across 263 gallery MDX files. **892** examples include multiple distinct c2 tags. This includes normal parent and child pairs, so it overestimates the number of reusable sections.
- **141 examples across 55 component entries** contain a `data-…-example` marker. These are candidates for reviewing application code. The marker alone does not establish a defect. **86 gallery files** have a separate JS or TS `CodeBlock` fence.
- No individual gallery example in this registry paired table of contents with code viewer, chat input with audio visualizer, carousel with modal, or steps with image compare. These are gaps in the gallery sample, not claims about every example app.

To reproduce the first two counts, flatten `components[*].examples` in the built MCP registry, filter to `kind === 'gallery'`, count `tags.length > 1` and match `/data-[\w-]+-example\b/` against `html`. Group the matches by component ID. For the separate code count, scan gallery MDX files for opening fences tagged `ts tag=CodeBlock` or `js tag=CodeBlock`.

### Two browser experiments

I used temporary Playwright pages with the local umbrella components, reduced motion enabled and no application server. Chromium 153, Firefox 151 and WebKit 26.5 gave the same results. Firefox used the locally available browser build. WebKit used its matching cached Playwright driver. These were focused interaction checks, not a full compatibility or visual audit.

| Experiment                                                                                                             | Action                                                                       | Observed result in all three engines                 |
| ---------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- | ---------------------------------------------------- |
| [Time scrubber](../../apps/ui/src/content/gallery/slider.mdx), registry HTML and CSS with slider and button registered | Press Next event                                                             | Value stayed at 0. Output stayed at `0:00 / 10:00`.  |
| Same markup plus [the gallery runtime](../../apps/ui/src/components/SliderExamplesRuntime.astro)                       | Press Next event                                                             | Value became 45. Output changed to `0:45 / 10:00`.   |
| Three sections alongside sticky navigation and code                                                                    | Start at Read, scroll through Filter to Count, then activate Read with Enter | The rendered line highlight moved **1 → 2 → 3 → 1**. |

The first result is consistent with the [example schema](../../packages/tools/mcp/src/registry-types.ts) and [registry builder](../../packages/tools/mcp/scripts/build-registry.ts). The `get_examples` result for `slider`, slug `markers--time-scrubber`, supplies markup and styling. The page separately explains wiring. Even the explanatory snippet omits the output refresh used by the live runtime. Maintaining two versions of the same example invites drift.

## Recommended sequence

### 1. Make “Copy working example” the first improvement

**Pilot with the scrubber.** Extract one small, reviewed setup function that takes the example root and returns cleanup. Use that same source for the live demo, the copied code and the MCP response. Include the exact public imports and apply the user's studio overrides. Isolate selectors per instance and stop timers when the example is removed. Keep the existing shorter markup option.

- Show **HTML + CSS** or **Includes JavaScript** before copying. Keep the lightweight index short. Return setup code on request for a selected example. Plain examples need no additional payload.
- Associate the source explicitly with a stable gallery slug. A nearby code fence may serve several cards, as it does on the slider page. Avoid copying Astro hydration, page observers, demo-only selectors or unrelated examples into an app.
- Give the same example an optional **Copy for agent** action with the intended behavior, component imports, selected tokens and a concrete check. A useful instruction is “Keep marker navigation keyboard accessible. Next must move the clock from 0:00 to 0:45.” Let the agent adapt the wiring to its framework.
- Verify the exported result in a blank consumer page. Test two independent instances, Next and Previous, Play and pause, speed, keyboard input and cleanup. The browser test must use the exported source without the docs runtime.

This also gives the [composition grammar proposal](COMPOSITION-GRAMMAR.md#roles-and-ensembles-wiring-between-siblings) a real case. Roles can explain which control drives which view. The runnable example proves the connection.

### 2. Publish three blocks that teach a useful interaction

**A. Scroll through a code change.** [Sticky Scroll Reveal](https://ui.aceternity.com/components/sticky-scroll-reveal) pairs prose with a pinned visual. For c2n, a release note could highlight the exact line a migration changes. The [existing navigation](../../packages/components/table-of-contents/src/table-of-contents.ts) already handles offsets, the last short section and link navigation. The [code viewer](../../packages/components/code-viewer/src/code-viewer.ts) accepts line ranges.

Here is the essential wiring from the experiment. The article has the ID `guide` and headings with IDs `read`, `filter` and `count`. A `c2-sticky` in the adjacent column contains `c2-table-of-contents for="guide"` and a three-line `c2-code-viewer`. Run after the markup and registration.

```js
import '@c2n/components/sticky'
import '@c2n/components/table-of-contents'
import '@c2n/components/code-viewer'

const toc = document.querySelector('c2-table-of-contents')
const code = document.querySelector('c2-code-viewer')
const lines = { read: '1', filter: '2', count: '3' }
const sync = () => {
  code.highlightLines = lines[toc.activeId] ?? ''
}
toc.addEventListener('active-change', sync)
sync()
```

Listen directly because the event does not bubble. On narrow screens, keep each explanation readable beside its relevant excerpt in document order. For a reusable block, scope both queries to its root and detach the listener on removal. This covers the code walkthrough in the action plan (#565) without waiting for `c2-scrolly` (#236). Revisit that proposal for continuous progress or pinned horizontal sequences.

**B. Review a generated result.** Combine [Image Generation Loader](https://ui.aceternity.com/components/image-generation-loader), [Multi Step Loader](https://ui.aceternity.com/components/multi-step-loader) and [Compare](https://ui.aceternity.com/components/compare) into one task. A reviewer generates a redacted document, watches real stages in [steps](../../apps/ui/src/content/gallery/steps.mdx), then moves the [comparison divider](../../packages/components/image-compare/src/image-compare.ts) to inspect the result. Keep the original visible on failure. Retry only the failed step. Provide separate original and result views for people who cannot use an overlay. A gallery fixture should let readers select success, failure and retry without a network call.

**C. Dictate, review and send a reply.** [Voice Orb](https://ui.aceternity.com/interactions/voice-orb) signals listening through a change in shape. [Paper Plane Send](https://ui.aceternity.com/interactions/paper-plane-send) ends with a receipt and a route back to editing. Put the existing [audio visualizer](../../packages/components/audio-visualizer/src/audio-visualizer.ts) beside a labelled action in the [chat input](../../packages/components/chat-input/src/chat-input.ts) toolbar. Simulate levels in the demo. Let the user edit the transcript before sending. Cancel `submit-message` to preserve the draft while waiting, clear only the submitted draft on success, and keep edits on failure. Test denied microphone access and keyboard-only completion. A dedicated voice-orb package would duplicate the current visualizer.

Each block should have a stable URL, visible source, a reset or replay control, a narrow layout, light and dark examples, and a reduced-motion path. Link it from both participating components and index it by task. Check whether a developer can find it by task description and use it in a blank project without opening the example app.

### 3. Add a rich value preview to the slider if two use cases need it

[Preview Slider](https://ui.aceternity.com/interactions/preview-slider) uses an image to explain the value under the thumb. In c2n, a route replay could show a stop and time. An export-quality slider could show an image crop and estimated file size. Both need content at the moving thumb. Static track markers serve a different purpose.

The [slider](../../packages/components/slider/src/slider.ts) has `show-value`, a text formatter, marker rendering and a `value` part. The [video player](../../packages/components/video-player/src/video-player.ts) already handles video thumbnails. Leave that media logic there.

The prototype could add this property-only renderer.

```ts
renderValue?: (context: { value: number; formatted: string; thumb: 'single' | 'start' | 'end' }) => unknown
```

Keep the current string fallback and the accessible text from `formatValue` and marker labels. Let the application supply the illustration and equivalent wording. Keep the bubble noninteractive. Test keyboard focus, touch drag, vertical tracks, RTL, nearby range thumbs, viewport edges and a missing image. Start with the actual selected value. Hovering over an unselected position must never change form data. If a separate output beside the slider works equally well in both pilots, skip the API change.

## Other ideas and where they belong

| Aceternity reference                                                                                                                                                                                                                    | Recommended c2n treatment                                                                                                                                                                                                                                                   |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Glowing Effect](https://ui.aceternity.com/components/glowing-effect), [Card Spotlight](https://ui.aceternity.com/components/card-spotlight), [3D Card](https://ui.aceternity.com/components/3d-card-effect)                            | Extend the existing card plan (#173, #637). Try a quiet center with an edge highlight that responds as the pointer approaches adjacent cards. Use one optional tracker for the group. Preserve normal focus rings and a static surface on touch or reduced motion.          |
| [Lens](https://ui.aceternity.com/components/lens), [Grid Zoom Image](https://ui.aceternity.com/interactions/grid-zoom-image)                                                                                                            | Refine the planned image magnifier (#172). A pinned inspection point is useful for product detail or a document defect. Offer explicit zoom controls and preserve click-to-load. Test coordinates with cropped and contained images.                                        |
| [Expandable Cards](https://ui.aceternity.com/components/expandable-card), [Apple Cards Carousel](https://ui.aceternity.com/components/apple-cards-carousel)                                                                             | Extend the [Peek cards demo](../../apps/ui/src/content/gallery/carousel.mdx) with a detail modal. On close restore the trigger and slide position. Preserve both when motion is disabled.                                                                                   |
| [Link Preview](https://ui.aceternity.com/components/link-preview)                                                                                                                                                                       | Show an app-supplied screenshot in a [hover card](../../apps/ui/src/content/components/hover-card.mdx). Keep the destination link independently usable on touch. Avoid an automatic third-party screenshot request.                                                         |
| [Stateful Button](https://ui.aceternity.com/components/stateful-button), [Gooey Waitlist](https://ui.aceternity.com/interactions/gooey-waitlist)                                                                                        | First demonstrate a waitlist form with `running`, inline validation, a confirmed receipt and retry. The roadmap already proposes success and error states. Check whether the app's own label and status region suffice.                                                     |
| [Timeline](https://ui.aceternity.com/components/timeline), [Tracing Beam](https://ui.aceternity.com/components/tracing-beam), [Resizable Navbar](https://ui.aceternity.com/components/resizable-navbar)                                 | Try a release history with pinned year headings, a reading rail and a compact header using [sticky](../../apps/ui/src/content/gallery/sticky.mdx) and [scroll progress](../../apps/ui/src/content/gallery/scroll-progress.mdx). Reserve arbitrary path tracing for #642.    |
| [Bento Grid](https://ui.aceternity.com/components/bento-grid), [World Map](https://ui.aceternity.com/components/world-map)                                                                                                              | Build a product feature grid in CSS. Put a working [shipping routes map](../../apps/ui/src/content/gallery/map-chart.mdx) in the largest region and a live stat alongside. Keep the dotted map treatment in the existing map plan.                                          |
| [Encrypted Text](https://ui.aceternity.com/components/encrypted-text), [Container Text Flip](https://ui.aceternity.com/components/container-text-flip), [Text Flipping Board](https://ui.aceternity.com/components/text-flipping-board) | [Text effect](../../apps/ui/src/content/gallery/text-effect.mdx) covers scramble and word rotation. Test changing word widths in translated headings. Split-flap is already planned (#377). Keep one stable accessible phrase.                                              |
| [Aurora](https://ui.aceternity.com/components/aurora-background), [Moving Border](https://ui.aceternity.com/components/moving-border)                                                                                                   | [Backdrop](../../apps/ui/src/content/gallery/backdrop.mdx) and [border beam](../../apps/ui/src/content/components/border-beam.mdx) cover these looks. A useful addition is a recipe for pausing decorative work outside the viewport with `c2-in-view`.                     |
| [Card Stack](https://ui.aceternity.com/components/card-stack), [Terminal](https://ui.aceternity.com/components/terminal)                                                                                                                | A timed testimonial stack differs from a swipe decision deck (#234). Try a carousel for testimonials. For a simulated install sequence, use code viewer or streaming text and reserve [terminal](../../apps/ui/src/content/components/terminal.mdx) for commands that work. |

**Decision after the pilot.** Ship the copy path if an exported scrubber behaves like the gallery in a fresh consumer page. Expand the blocks collection if each example can be found by task, copied independently and operated without a pointer. If the blocks reveal repeated behavior that the existing elements cannot express, consider a new primitive. Keep presentation in documented CSS variables and follow the [component foundation](../agents/component-foundation.md) for any public change.
