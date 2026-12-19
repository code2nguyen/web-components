# AI-native component library

Product roadmap · Revised 2026-12-19

## Objective

Build excellent, accessible, framework-independent web components that developers and AI agents can use to create applications. Existing component APIs, standard browser behavior, readable documentation and reusable UI compositions make the library suitable for AI-native application development.

The primary product is `@c2n/components`. The library's development-time tools, `@c2n/mcp` and `@c2n/skill`, help coding agents discover components and build correct applications. Application developers select their own runtime model, agent SDK, tool orchestration and state management.

## Architectural boundary

```mermaid
flowchart TD
    Coding["Coding agent"] --> Knowledge["@c2n/mcp + @c2n/skill"]
    Knowledge --> Manifests["Component manifests and documentation"]
    Manifests --> Components["@c2n/components"]
    Model["Vercel AI SDK or other agent SDK"] --> App["Application-owned tools and state"]
    Browser["Browser agent / WebMCP"] --> App
    App --> Components
    App --> Backend["Application services and authorization"]
    Components --> Blocks["Reusable UI blocks and examples"]
```

| Area                           | c2n responsibility                                                                                                                                          |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Component behavior             | Accessible naming, keyboard interaction, standard events, public properties and methods, native form association and validation.                            |
| Coding-agent knowledge         | Accurate manifests, component Markdown, MCP search and validation, examples and framework guidance.                                                         |
| UI for agent applications      | Ordinary components and reusable blocks for chat, tool activity, human approval and artifacts.                                                              |
| Runtime agents                 | Reference integrations under `apps/examples/*`, using the application's chosen SDK and public component APIs.                                               |
| Model, tools and authorization | Application and SDK responsibilities, including domain state, orchestration, persistence, approval, validation of tool arguments and backend authorization. |

Keep production component behavior independent of model providers, AI SDKs, browser tool transports and custom agent runtimes. Reference apps can use Vercel AI SDK, standard WebMCP or other libraries. Use the same component APIs a developer uses in an ordinary application.

The experimental `@c2n/agent-core`, `@c2n/agent-protocol` and `@c2n/webmcp` packages developed in Phases 0–6 are retired before publication. Their symbol descriptors, runtime subpaths, gallery actions and dedicated runtime test infrastructure are removed. A separate `@c2n/agent-ui` package and general-purpose agent loop are dropped from the roadmap. The existing [runtime research and revised implementation plan](RUNTIME-AGENT-INTEGRATION.md) records the findings and cleanup.

## Implementation roadmap

Continue phase numbering from the earlier prototype.

| Phase | Deliverable                                                                                                                                                          | Effort      |
| ----- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------- |
| 7     | Consolidate the architecture, remove experimental runtime packages and migrate the booking example to app-owned tools.                                               | Medium      |
| 8     | Improve agent-readable component documentation, public API quality, accessibility and framework interoperability.                                                    | Medium–high |
| 9     | Compose reusable blocks and reference applications for agent chat, execution, approval and artifacts. Integrate Vercel AI SDK or other SDKs inside those examples.   | Medium      |
| 10    | Evaluate coding-agent and app-integration outcomes. Fix demonstrated component gaps and publish the improved component library through the existing release process. | Medium      |

### Phase 7 — Consolidate the architecture

**Status:** Implemented in the workspace on 2026-12-19. See the [migration verification](RUNTIME-AGENT-INTEGRATION.md#phase-7-verification). Phase 8 is the next product work.

- Remove runtime packages, unpublished core exports, component-specific agent descriptors, runtime-only gallery cards and dedicated bridge tests.
- Remove the agent-specific dependencies and tasks from pnpm, Turborepo, CI and package publication. Retain the consolidated Node test and browser cache infrastructure.
- Retain the booking example with explicit, app-owned tools and a human confirmation dialog. Use the public component APIs and the browser's native registration API.
- Preserve component improvements that independently address normal UI, form, accessibility or framework behavior.
- Update the public guide, coding-agent skills, component roadmap and package guidance to establish the boundary.

### Phase 8 — Improve the component library

**Progress (2026-12-19):** The per-component Markdown milestone is implemented. All 268 component and icon documentation pages now have a complete versioned reference, reachable from the documentation map and MCP and copyable on the site. See [Phase 8 documentation verification](RUNTIME-AGENT-INTEGRATION.md#phase-8-documentation-verification). Command search is implemented with opt-in fuzzy ranking and custom scoring through the component API. See [Phase 8 command search verification](RUNTIME-AGENT-INTEGRATION.md#phase-8-command-search-verification). Tooltip coordination is implemented with document-scoped hover timing and configurable opt-out, including icon-button shadow roots. See [Phase 8 tooltip verification](RUNTIME-AGENT-INTEGRATION.md#phase-8-tooltip-verification). Select keyboard interaction is implemented with closed typeahead and reliable focus on user activation, including WebKit. See [Phase 8 select verification](RUNTIME-AGENT-INTEGRATION.md#phase-8-select-verification). All prioritized Phase 8 milestones are complete; broader interoperability and readiness review continue with normal component development. Phase 9 is the next product milestone.

- Deliver per-component Markdown and copyable examples from existing manifests and documentation. Ensure each component remains reachable through MCP and the text documentation.
- Improve descriptions, intent-based search, examples, typing and documented interaction contracts. Use the existing readiness checks to find actual coding-agent difficulties.
- Review accessible names, keyboard and focus behavior, standard form semantics, custom-element events, controlled state and server rendering. Exercise existing component methods through normal consumer entrypoints.
- Prioritize component work from the [component roadmap](COMPONENT-ROADMAP.md), including command search, tooltip coordination and select keyboard interaction.
- Use the existing component Playwright suites and framework example test infrastructure to reproduce integration problems and verify general fixes.

### Phase 9 — Reference blocks and applications

Start with ordinary component compositions. The library already includes chat input, messages, message lists, streaming text, Markdown, citation, steps and confirmation controls.

| Block                      | Existing building blocks                                               |
| -------------------------- | ---------------------------------------------------------------------- |
| Agent chat                 | Chat input, message list, messages, Markdown, streaming text, citation |
| Tool execution             | Details, badge, spinner, code viewer                                   |
| Human approval             | Card, buttons, confirm dialog or modal                                 |
| Activity and task progress | Steps, progress, timeline                                              |
| Artifact preview           | Markdown, code viewer, tabs                                            |

Introduce a new general-purpose component only when implementation evidence reveals a missing reusable interaction. Follow the [component foundation](../agents/component-foundation.md) and make it available through the normal `@c2n/components` package.

Create a reference agent chat application using Vercel AI SDK or another appropriate SDK. Keep request/response transport, streamed messages, tool conversion, model calls and approval decisions in the example. Use deterministic test fixtures for automated workflows. Measure component integration effort and document the public API used by each block.

**Progress (2026-12-19):** The first reference composition, Agent workspace, combines all five interactions into a copyable block with a live local preview and seven framework source targets. The Release Assistant example uses Vercel AI SDK 7 inside its own workspace to stream model responses, run domain tools, collect human approval and handle cancellation. The UI accepts application state and callbacks, so the same composition can be wired to other SDKs. See [Phase 9 reference workspace verification](RUNTIME-AGENT-INTEGRATION.md#phase-9-reference-workspace-verification). Evaluate further blocks and SDK examples when they demonstrate a reusable interaction or new interoperability evidence.

### Phase 10 — Evaluate and improve

- Evaluate whether coding agents can find components, generate valid markup and complete representative applications with the documented public APIs.
- Compare integration effort across frameworks and agent SDKs through representative examples.
- Check responsive rendering, accessibility, SSR, theme consistency, native form values, streaming text, human approval and cancellation in the examples.
- Fix observed component or documentation gaps and update readiness scores.
- Publish through the existing component release workflow after normal verification.

**Progress (2026-12-19):** Phase 10 evaluation exercised full component readiness, MCP discovery and validation, real SDK and WebMCP examples, and the exported block with a separate application-controlled service across the framework fixtures. The findings improved keyboard focus recovery, themed contrast, agent-driven native form validation and form discovery (headline readiness 98.4 to 98.7). See [Phase 10 evaluation](RUNTIME-AGENT-INTEGRATION.md#phase-10-evaluation-2026-12-19) for results, evidence and remaining evaluation work. The release remains a separate milestone.

## Success criteria

- Applications can select their own model SDK and integrate c2n using the same semantic APIs available to any consumer.
- Component packages have no runtime AI SDK dependency or agent-specific integration contract.
- Reference apps demonstrate domain tools and agent-facing UI using c2n properties, methods, events and composable blocks.
- Coding-agent documentation remains current, machine-readable and discoverable.
- Component and example tests use the existing Node, Playwright and Turborepo infrastructure.

## Research references

The earlier exploration included [Bits UI agents](https://bits-ui.com/docs/agents/overview), [Vercel UI SDK](https://ui-sdk.dev/), [Vercel AI SDK agents](https://ai-sdk.dev/docs/agents/building-agents), [AI SDK MCP and WebMCP transport](https://ai-sdk.dev/docs/ai-sdk-core/mcp-tools) and the [WebMCP community report](https://webmachinelearning.github.io/webmcp/). Use these sources when building examples and studying component interaction patterns.
