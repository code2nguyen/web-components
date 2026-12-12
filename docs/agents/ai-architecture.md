# How c2n reaches coding agents

Start with the change you want to make. Paths below are relative to the repository root. Read the local guidance for each area you touch.

| Change                                        | Start here                                              | Also check                                                           |
| --------------------------------------------- | ------------------------------------------------------- | -------------------------------------------------------------------- |
| Component API or example                      | `packages/components/AGENTS.md` and `apps/ui/AGENTS.md` | Manifests, API pages, gallery examples, MCP lookup and skill catalog |
| Agent search, validation or upgrade data      | `packages/tools/mcp/AGENTS.md`                          | Registry inputs, smoke tests and agent-facing tool descriptions      |
| Skill instructions, packaging or installation | `packages/tools/skill/AGENTS.md`                        | Installer, plugin metadata, documentation checklist below            |
| Documentation site or text endpoints          | `apps/ui/AGENTS.md`                                     | Source collections, skill imports and rendered output                |

## Follow the data

1. **Component facts.** Lit source and JSDoc under `packages/components` produce per-package `custom-elements.json` manifests. The API pages and framework tooling consume the manifests. The public `@c2n/components` package in `packages/umbrella` ships a merged manifest. For an application's exact API, check its installed version.
2. **Registry.** `packages/tools/mcp/scripts/build-registry.ts` combines manifests with docs MDX, gallery examples, presets, previews, theme tokens, changelog data and hand-written skill references. The generated registry powers the `@c2n/mcp` stdio server. If a tool reports a stale example, trace it back to the MDX and rebuild the registry.
3. **Skills.** Edit the workflows under `packages/tools/skill/skills`. The `c2n-components` skill covers UI and theming. The `c2n-upgrade` skill handles migrations. The project directories `.agents/skills` and `.claude/skills` link to the same public skills and also expose contributor workflows. Keep one source per skill.
4. **Generated outputs.** `packages/tools/skill/scripts/build-skill.ts` derives the discovery catalog from the registry and synchronizes plugin manifests and MCP configuration. The registry reads hand-written references and excludes the generated catalog to avoid a cycle. Check both tools' `turbo.json` inputs when adding a source. Regenerate outputs through the build.

## Choose an installation route

- **Skills CLI.** The GitHub source provides both public skills. Select them explicitly to avoid installing contributor workflows. The CLI leaves MCP setup to the user. Preview discovery with `npx skills add code2nguyen/web-components --list`. CLI discovery, a successful install and a public skills.sh listing are separate observations. Verify a listing on the site before claiming it is live.
- **Package installer.** `packages/tools/skill/bin/install.js` copies the packaged skills and merges project configuration for the selected agent. Check the package README for local versus on-demand MCP setup and agent-specific hooks.
- **Claude Code plugin.** `.claude-plugin/marketplace.json` points to the plugin in `packages/tools/skill`. The plugin supplies skills and MCP. The application still installs `@c2n/components` separately.
- **MCP alone.** Clients can run `@c2n/mcp` over stdio without installing the skills.

## Review documentation together

- Compare `README.md`, `packages/tools/skill/README.md` and `apps/ui/src/content/guides/ai-tools.mdx`. Keep the skills-only example separate from setup that configures MCP.
- Review `apps/ui/src/pages/llms.txt.ts` for install commands, tool names and documentation links. This endpoint combines hand-written guidance with a generated map.
- Review `apps/ui/src/pages/llms-full.txt.ts` when skill content changes. It imports the UI skill, references and catalog directly. Check imports and section links when adding or renaming a reference. It does not include the upgrade skill.
- Run `pnpm run check:ai-docs` for the default CLI example across the four installation sources. It derives the expected flags from the public skill directories. The existing `pnpm run check:agent-docs` also runs this check. Review alternative commands and prose manually.

## Verify the affected outputs

- For guide edits run `pnpm run check:docs-mdx`. Build the site with `pnpm run ui:build` and inspect the affected guide and text endpoints.
- For registry or skill changes run `pnpm run build` then `pnpm run build:tools`. The tools build orders MCP before the skill. Review generated diffs, then run `pnpm run mcp:smoke` and `pnpm run check:reachability`. For installer changes run `pnpm --filter @c2n/skill test`.
- For component discoverability use `pnpm run mcp:readiness` and review updated scores. Follow `docs/agents/release-and-changelog.md` for shared versioning and publishing. Follow the root PR checklist before opening a PR.
