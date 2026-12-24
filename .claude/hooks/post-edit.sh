#!/usr/bin/env bash
# PostToolUse hook after Write/Edit/MultiEdit (registered in .claude/settings.json).
#
# 1. Formats the written file with the repo's Oxfmt, so formatting is right as the agent goes instead of at
#    commit time (lint-staged still runs). The extensions `format:check` covers; the Oxfmt ignore patterns apply. Not .astro or
#    .scss: some of those files are not formatter-clean, and a one-line edit would reformat the whole file.
# 2. For application code checks the c2 markup with `c2n-mcp validate --hook`: an unknown tag, attribute, slot or CSS
#    variable, or a native control where a c2 element exists. Exit code 2 hands the findings back to the agent.
#    Errors only: the validator reports a whole file, and these apps carry accepted warnings (native controls the
#    `check:dogfood` ratchet governs, prose about them), so warnings would hand the agent problems unrelated to its
#    edit. `pnpm run check:app-markup` keeps all three trees at 0 errors.
# 3. For a docs page (`apps/ui/src/content/**/*.mdx`) runs `scripts/check-docs-mdx.mjs` on it: the page compiles as
#    MDX (`<GalleryGrid min=360>` does not), and a gallery page's Default card sets no `--c2-*` variable. Both
#    otherwise surface in `ui:build` or `docs:check`, minutes later.
#
# Never fails the edit for its own reasons: a missing Oxfmt, registry or file exits 0.
set -u
payload=$(cat)
root=${CLAUDE_PROJECT_DIR:-$(pwd)}
file=$(printf '%s' "$payload" | node -e "let d='';process.stdin.on('data',c=>d+=c).on('end',()=>{try{process.stdout.write(JSON.parse(d).tool_input?.file_path??'')}catch{}})")
[ -n "$file" ] && [ -f "$file" ] || exit 0
case "$file" in "$root"/*) ;; *) exit 0 ;; esac
rel=${file#"$root"/}
cd "$root" || exit 0

case "$rel" in
  node_modules/* | */node_modules/* | */dist/*) exit 0 ;;
esac

case "$rel" in
  *.cjs | *.html | *.js | *.json | *.md | *.ts | *.tsx | *.vue)
    [ -L "$rel" ] || [ ! -x node_modules/.bin/oxfmt ] || node_modules/.bin/oxfmt --write --no-error-on-unmatched-pattern "$rel" >/dev/null 2>&1
    ;;
esac

# Both checks run before the hook answers, so the agent gets every finding in one round.
findings=0
case "$rel" in
  apps/ui/src/content/*.mdx)
    if [ -d apps/ui/node_modules/@mdx-js/mdx ]; then
      problems=$(node scripts/check-docs-mdx.mjs "$rel" 2>&1 >/dev/null)
      # 2 is "problems for the agent"; anything else is the check itself failing, not the edit.
      if [ $? -eq 2 ]; then
        printf '%s\n' "$problems" >&2
        findings=1
      fi
    fi
    ;;
esac

case "$rel" in
  apps/examples/* | apps/reference/* | lab/apps/* | apps/ui/src/*)
    if [ -f packages/tools/mcp/data/registry.json ]; then
      # The project root is lab/apps, the workspace package that declares @c2n/components: the repo root does not.
      printf '%s' "$payload" | C2N_PROJECT_ROOT=lab/apps node packages/tools/mcp/src/cli.ts validate --hook --errors-only
      # 2 is "findings for the agent"; anything else is the validator failing (an old Node, a stale registry), not the edit.
      [ $? -eq 2 ] && findings=1
    fi
    ;;
esac
[ "$findings" -eq 1 ] && exit 2
exit 0
