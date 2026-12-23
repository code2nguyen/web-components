# @c2n/skill

Build application UI with the `c2-*` elements from `@c2n/*`. The `c2n-components` skill teaches the agent the UI workflow; the matching MCP server supplies machine-readable API contracts, framework bindings, composition rules, examples, framework-specific block links, and theme tokens. The package supports Claude Code, Codex, Google Antigravity and GitHub Copilot (VS Code).

## Install both skills with the skills CLI

Use the [skills CLI](https://skills.sh/docs/cli) for `c2n-components` (building and theming UI) and `c2n-upgrade` (migrating an app to a newer c2n release). Run this from your project root and select your agent if prompted.

```bash
npx skills add code2nguyen/web-components --skill c2n-components --skill c2n-upgrade
```

This installs only the skills. For live component APIs, configure `@c2n/mcp` separately. Skip this command if you use the Claude Code plugin or the `@c2n/skill` installer.

## Claude Code plugin

Inside Claude Code, install both skills and the MCP server with two commands:

```text
/plugin marketplace add code2nguyen/web-components
/plugin install c2n@c2n
```

Install `@c2n/components` in the application, restart Claude Code, and ask it to build a screen with the `c2n-components` skill. The plugin supplies agent guidance and component facts; the application still needs the component package. Its edit hook checks c2n markup in projects that declare c2n components.

## Install in a project

Install the package, then let its project-scoped installer copy both skills and merge the MCP server without replacing unrelated configuration:

```bash
npm i -D @c2n/skill
npx @c2n/skill install
```

With pnpm, Yarn or Bun, add it with that package manager instead (`pnpm add -D @c2n/skill`, `yarn add -D @c2n/skill`, `bun add -d @c2n/skill`) and run it with `pnpm exec c2n-skill install`, `yarn c2n-skill install` or `bun run c2n-skill install`: `npm install` in those projects writes a second lockfile. The `npx -y @c2n/mcp` commands the installer writes into agent configurations work with any of them, because `npx` ships with Node.js and downloads into npm's own cache. Under Yarn Plug'n'Play there is no `node_modules`: `--mcp local` needs `nodeLinker: node-modules` in `.yarnrc.yml`, while the skills read an installed `custom-elements.json` manifest with `yarn node`, from the package that depends on `@c2n/components`.

Always name the scoped package (`npx @c2n/skill install`): `c2n-skill` is only its command, and `npx c2n-skill` run where `@c2n/skill` is not installed (a production install, a fresh checkout) would download whatever package holds that unscoped name.

To re-run it after every install (any `@c2n/skill` released after 1.0.35), as a `postinstall` script that does nothing when `@c2n/skill` is absent (`npm ci --omit=dev`, `pnpm install --prod`) and fails when the installer itself fails:

```json
{
  "scripts": {
    "postinstall": "node -e \"import('@c2n/skill/install').then((c2n) => c2n.run(['install']), (error) => { if (error.code !== 'ERR_MODULE_NOT_FOUND') throw error; console.warn('c2n: @c2n/skill with ./install not installed, skipped') })\""
  }
}
```

Pass it the options the first install used, such as `c2n.run(['install', '--agent', 'claude'])`: without them it installs for every agent.

The installer leaves alone what an earlier install already wrote: the skill folders while the package ships the same files (a hash of them is kept in each folder's `.c2n-skill`), and a configuration file or rules block that says the same once formatting is ignored. An app that formats them with Prettier's default settings (on commit, say) does not see them modified after each install; a setting that rewraps prose, such as `proseWrap: "always"`, still makes the rules block differ. A file an earlier install copied (from the first release after 1.0.35 on) and the new release no longer ships is removed; files you add to a skill folder stay.

The default installs all supported agents. Select one or disable MCP configuration when needed:

```bash
npx @c2n/skill install --agent claude
npx @c2n/skill install --agent codex
npx @c2n/skill install --agent antigravity
npx @c2n/skill install --agent copilot
npx @c2n/skill install --agent codex,antigravity --no-mcp
```

Generated project files:

| Agent       | Skills                                           | MCP configuration         |
| ----------- | ------------------------------------------------ | ------------------------- |
| Claude      | `.claude/skills/c2n-components/`, `c2n-upgrade/` | `.mcp.json`               |
| Codex       | `.agents/skills/c2n-components/`, `c2n-upgrade/` | `.codex/config.toml`      |
| Antigravity | `.agents/skills/c2n-components/`, `c2n-upgrade/` | `.agents/mcp_config.json` |
| Copilot     | `.github/skills/c2n-components/`, `c2n-upgrade/` | `.vscode/mcp.json`        |

Two skills are installed: `c2n-components` builds and themes UI with the `c2-*` elements, and `c2n-upgrade` moves the app to a newer c2n version.

The installer also merges a short c2n rules block into the instructions file each agent reads in every session — `CLAUDE.md` (Claude), `AGENTS.md` (Codex), `.github/copilot-instructions.md` (Copilot). That block is what makes the agent use `c2-*` elements instead of native `<button>`, `<input>`, `<select>`, `<dialog>`… when a request does not mention c2n: the skill and the MCP server only help once the agent decides to use them. It holds only the rules that must apply even when the skill is not loaded (use `c2-*` elements, follow the skill, take the API from `get_component`, check the result, reproduce a c2n bug before working around it); the rest stays in the skill. The check line fits the agent reading the file: `CLAUDE.md` names the validate hook when it is installed; otherwise, and in `AGENTS.md` and `copilot-instructions.md`, the block asks for `validate_markup` before finishing. Only the text between the `c2n:start`/`c2n:end` markers is managed; re-running the installer replaces it and leaves the rest of the file alone. When `CLAUDE.md` imports `AGENTS.md` (an `@AGENTS.md` outside code and comments) or is a link to it, one block in `AGENTS.md` serves both agents: it names every c2n skill folder there is, asks for the check before finishing, and names the MCP tools with their fallbacks. A block an earlier install left in `CLAUDE.md` is removed, so Claude Code does not read the rules twice.

The MCP configurations start the server with `npx -y @c2n/mcp@<version>`. Behind a proxy that download can fail silently when the agent starts it; install `@c2n/mcp` as a dev dependency and the installer points every configuration at `node_modules/@c2n/mcp` instead (`--mcp auto`, the default, or force it with `--mcp local`).

Codex and Antigravity intentionally share the portable `.agents/skills/` copy. Re-running the installer updates c2n-owned files and preserves other MCP server entries.

Restart the selected agent after installation so it discovers both additions. The skill gives the agent c2n-specific workflow and theming guidance; the MCP server supplies the current component APIs, examples, presets and generated code. They work independently, but installing both gives the best result.

## Use with an agent

With the rules block installed, ordinary requests ("build the settings form") should already use c2n. You can still ask for it explicitly, for example:

```text
Use the c2n skill and MCP server to build this settings form. Check each component API before writing markup, load @c2n/theme once, and create application variants for repeated styles.
```

To upgrade c2n, ask for it ("upgrade c2n to the latest version"), or invoke `c2n-upgrade` by name. The agent records a baseline (versions, the components the app uses, its `c2n-workaround` and `c2n-ignore` comments, the `validate` findings, build and tests), reads what changed with `npx -y @c2n/mcp@<new> changes --from <old>` (breaking changes with their migration notes, fixes, features), upgrades every `@c2n/*` package and re-runs this installer, migrates the breaking changes, validates again, removes each workaround the new version makes unnecessary once its replacement is proven, and ends with a ranked list of improvements the new version makes possible.

You can also invoke the installed `c2n-components` skill by name in clients that support explicit skill invocation. The agent should consult MCP first and inspect the installed package manifest when MCP is unavailable.

## Plugin layout

The package root contains the portable Agent Plugins `plugin.json`, `mcp.json` and `skills/` layout used by Codex-compatible plugin hosts. Claude compatibility remains under `.claude-plugin/plugin.json` and `.mcp.json`.

The MCP server starts through the exact matching `@c2n/mcp` release. For an MCP-only setup, run `npx -y @c2n/mcp` from any stdio MCP client.

See the [AI tools guide](https://code2nguyen.github.io/web-components/guides/ai-tools) for installation, verification, manual configuration and troubleshooting in each supported agent.

For Claude Code the installer also adds a `PostToolUse` hook to `.claude/settings.json`: after each `Write`, `Edit` or `MultiEdit` of a markup, script or stylesheet file (HTML, JSX/TSX, Vue, Svelte, Astro, MDX, JS/TS, CSS/SCSS/Less), `c2n-mcp validate --hook` checks that file and hands the findings (native controls to replace, unknown tags, attributes, slots or variables) back to the agent, which fixes them in the same turn. Other files are not checked, and other hooks in the settings file are kept. Skip the installer hook with `--no-hook`. The Claude plugin includes its own hook; it runs only for applications declaring c2n components and yields to the project hook when both are installed. Run the same check in CI with `npx -y @c2n/mcp validate src --strict`, which fails on warnings (such as a native control) as well as errors.

## What the skill does

1. Detects the project (framework, installed `@c2n/*` packages, existing theme bridge and variants).
2. Gets facts from the MCP tools (`get_component`, `get_examples`, `get_theme`), falling back to a compact component catalog for discovery and the installed `custom-elements.json` files for exact APIs.
3. Themes once with `@c2n/theme`, uses the tags directly, and turns every repeated pattern into a CSS-class variant, a wrapper component, a Lit subclass or a composed component.

`SKILL.md` is a short index: the workflow, the rules specific to c2n and which reference to read when. `references/` holds the workflow, theming, design, variant, framework and reporting guides and recipes for dashboards, forms, data tables, connecting an API or a file, and admin panels, also served by the MCP tool `get_workflow_guide`. `component-catalog.md` is a generated discovery index, not an API reference; installed component manifests provide version-correct API facts when MCP is unavailable.

## Development

`pnpm run build:tools` at the repository root regenerates the compact catalog and synchronizes every plugin manifest and `@c2n/mcp` pin from `package.json`. `pnpm --dir packages/tools/skill test` verifies idempotent installation in temporary projects.
