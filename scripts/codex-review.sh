#!/usr/bin/env bash
# Codex as review partner (founder 2026-12-24): read-only review of the current change before push.
#   bash scripts/codex-review.sh "what changed and what to check"
# Reviews the uncommitted diff plus the last commit unless told otherwise. Never writes files.
set -euo pipefail
ask="${1:-Review the uncommitted diff and the last commit.}"
exec codex exec -m gpt-6.3-astra -s read-only "You are the review partner for this repo. Follow AGENTS.md. Task: ${ask}
Use git diff / git show to see the change. Report only real issues: bugs, security, broken AGENTS.md rules,
missing tests. One line each with file:line. Say 'No real issues' if none." < /dev/null
