#!/usr/bin/env bash
# Use Claude's established fresh-checkout setup when Codex has no installed workspace or MCP registry.
set -euo pipefail
root=$(git rev-parse --show-toplevel)
[ -d "$root/node_modules" ] && [ -f "$root/packages/tools/mcp/data/registry.json" ] && exit 0
CLAUDE_PROJECT_DIR="$root" CLAUDE_CODE_REMOTE=true "$root/.claude/hooks/session-start.sh"
