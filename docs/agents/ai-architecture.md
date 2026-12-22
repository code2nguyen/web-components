# How c2n reaches coding agents

Start with the change you want to make. Paths below are relative to the repository root. Read the local guidance for each area you touch.

| Change                                        | Start here                                                                 | Also check                                                                                                 |
| --------------------------------------------- | -------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Component API or example                      | `packages/components/AGENTS.md` and `apps/ui/AGENTS.md`                    | Manifests, API pages, gallery examples, MCP lookup and skill catalog                                       |
| AI-native application examples                | `apps/examples/AGENTS.md` and `apps/examples/agent-booking-html/README.md` | `docs/planning/AGENT-NATIVE-APPLICATION-FRAMEWORK.md`, public component APIs and example integration tests |
| Agent search, validation or upgrade data      | `packages/tools/mcp/AGENTS.md`                                             | Registry inputs, smoke tests and agent-facing tool descriptions                                            |
| Skill instructions, packaging or installation | `packages/tools/skill/AGENTS.md`                                           | Installer, plugin metadata, documentation checklist below                                                  |
| Documentation site or text endpoints          | `apps/ui/AGENTS.md`                                                        | Source collections, skill imports and rendered output                                                      |

Runtime model SDKs, domain tools and WebMCP registration are application concerns. Demonstrate them in example apps using ordinary component properties, methods, events and native forms. Keep the published component packages focused on UI behavior and the development tools focused on coding-agent knowledge.

## Follow the data

1. **Component facts.** Lit source and JSDoc under `packages/components` produce per-package `custom-elements.json` manifests. The API pages and framework tooling consume the manifests. The public `@c2n/components` package in `packages/umbrella` ships a merged manifest. For an application's exact API, check its installed version.
2. **Registry.** `packages/tools/mcp/scripts/build-registry.ts` combines manifests with docs MDX, gallery examples, presets, previews, theme tokens, changelog data and hand-written skill references. The generated registry powers the `@c2n/mcp` stdio server. The same generator writes the complete component Markdown references, using authored MDX and the unabridged registry API. MCP exposes them as versioned resources and the site serves them at each component and icon page’s `llms.txt` URL. If a tool reports a stale example, trace it back to the MDX and rebuild the registry.
3. **Skills.** Edit the workflows under `packages/tools/skill/skills`. The `c2n-components` skill covers UI and theming. The `c2n-upgrade` skill handles migrations. The project directories `.agents/skills` and `.claude/skills` link to the same public skills and also expose contributor workflows. Keep one source per skill.
4. **Generated outputs.** `packages/tools/skill/scripts/build-skill.ts` derives the discovery catalog from the registry and synchronizes plugin manifests and MCP configuration. The registry reads hand-written references and excludes the generated catalog to avoid a cycle. Check both tools' `turbo.json` inputs when adding a source. Regenerate outputs through the build.

## Diagnose a missing or stale result

- **Missing from search or the docs map.** Start with the package status and the page in the components or icons collection. The registry skips work in progress. Inspect the description and at least three real search intents. Placeholder intents are discarded. Check the umbrella export for a component and tag resolution for every element. Run `pnpm run build:registry` then `pnpm run check:reachability`. The latter checks shared inputs. Verify the rendered text separately.
- **Different API in a consumer app.** Check the server version, installed package version and working directory. `packages/tools/mcp/src/installed.ts` resolves packages from `C2N_PROJECT_ROOT` or the current directory. Both `.codex/config.toml` and `.mcp.json` start the source server against `lab/apps`. Reproduce with the affected application's root. A fresh checkout needs dependencies and the generated registry. The Codex startup hook skips setup when both exist, so rebuild after input changes and restart the server.
- **Machine-readable API.** `get_api_contract` resolves a single tag. `packages/tools/mcp/src/contract.ts` defines the MCP output schema and projects the installed manifest or bundled registry into pages of public members. Optional framework fragments come from `src/bindings.ts` and use the exact member names on each page. Keep attribute bindings aligned with `publicProperties` and test both sources.
- **Validation disagrees with a lookup.** Trace `get_component` in `packages/tools/mcp/src/server.ts`. For a known component the JSON response includes registry fields and installed version metadata. Text rendering in `packages/tools/mcp/src/render.ts` uses installed manifest details when available. `validate_markup` uses `withInstalledApi`. Compare the installed manifest before changing component docs. A newer installed component can have API information without bundled examples.
- **Missing workflow guide.** A new hand-written reference needs explicit registration. Compare `GuideTopic` in `packages/tools/mcp/src/registry-types.ts`, `GUIDES` in the registry builder, and `GUIDE_TOPICS` in the server. Check the raw import and section entry in `apps/ui/src/pages/llms-full.txt.ts` and exercise the topic in `packages/tools/mcp/scripts/smoke.ts`. The generated catalog belongs in the text endpoint only, outside the workflow topics.

## Choose an installation route

- **Skills CLI.** The GitHub source provides both public skills. Select them explicitly to avoid installing contributor workflows. The CLI leaves MCP setup to the user. Preview discovery with `npx skills add code2nguyen/web-components --list`. CLI discovery, a successful install and a public skills.sh listing are separate observations. Verify a listing on the site before claiming it is live.
- **Package installer.** `packages/tools/skill/bin/install.js` copies the packaged skills and merges project configuration for the selected agent. Check the package README for local versus on-demand MCP setup and agent-specific hooks.
- **Claude Code plugin.** `.claude-plugin/marketplace.json` points to the plugin in `packages/tools/skill`. The plugin supplies skills and MCP. The application still installs `@c2n/components` separately.
- **MCP alone.** Clients can run `@c2n/mcp` over stdio without installing the skills.

## Know which change goes live

| Destination                           | What updates it                                                                                                                                                                                                                                    |
| ------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GitHub skills                         | The ref selected by the skills CLI. Confirm the repository default branch for an unpinned install and verify the external listing independently.                                                                                                   |
| Documentation and both text endpoints | PRs target `develop`. The Pages workflow in `.github/workflows/deploy.yml` runs on a push to `main`. Check its deployment before reporting a live change.                                                                                          |
| npm and the public MCP Registry       | The manual `.github/workflows/release.yml` publishes packages and then attempts to register the server version from `packages/tools/mcp/server.json`. This public listing is separate from the local component data generated by `build:registry`. |

## Review documentation together

- Compare `README.md`, `packages/tools/skill/README.md` and `apps/ui/src/content/guides/ai-tools.mdx`. Keep the skills-only example separate from setup that configures MCP.
- Review `apps/ui/src/pages/llms.txt.ts` for install commands, tool names and documentation links. This endpoint combines hand-written guidance with a generated map.
- Review `apps/ui/src/pages/llms-full.txt.ts` when skill content changes. It imports the UI skill, references and catalog directly. Check imports and section links when adding or renaming a reference. It does not include the upgrade skill.
- Run `pnpm run check:ai-docs` for the CLI example on four documentation pages. On `README.md`, `packages/tools/skill/README.md` and `apps/ui/src/content/guides/ai-tools.mdx` it matches the default command as one exact line: the skills sorted by name, the command not wrapped. On `apps/ui/src/pages/llms.txt.ts` it checks only the non-interactive form, `-a <agent> -y`, for agents running it without a terminal, as a substring of the endpoint's source. It derives the expected flags from the public skill directories. The existing `pnpm run check:agent-docs` also runs this check. Review alternative commands and prose manually.

## Verify the affected outputs

- For guide edits run `pnpm run check:docs-mdx`. For component Markdown changes run the docs site’s `component-markdown.spec.ts` Playwright suite and the MCP reachability and smoke checks. Build the site with `pnpm run ui:build` and inspect the affected guide and text endpoints.
- For registry or skill changes run `pnpm run build` then `pnpm run build:tools`. The tools build orders MCP before the skill. Review generated diffs, then run `pnpm run mcp:smoke` and `pnpm run check:reachability`. For installer changes run `pnpm --filter @c2n/skill test`.
- For component discoverability use `pnpm run mcp:readiness` and review updated scores. For changes to validation or lab apps, run `node lab/scripts/readiness.mjs --check` after building the registry to check the generated sections of lab reports. Follow `docs/agents/release-and-changelog.md` for shared versioning and publishing. Follow the root PR checklist before opening a PR.
