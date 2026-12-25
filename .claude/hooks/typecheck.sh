#!/bin/bash
# Stop hook: typechecks when a TypeScript file changed since the last run.
# Exit 2 returns the errors to Claude. A second stop in the same chain is always allowed.
root="$(cd "$(dirname "$0")/../.." && pwd -P)" || exit 0
cd "$root" || exit 0

active="$(node -e '
  try {
    const input = JSON.parse(require("node:fs").readFileSync(0, "utf8"));
    process.stdout.write(input.stop_hook_active ? "yes" : "no");
  } catch { process.stdout.write("yes"); }
' 2>/dev/null)"
[ "$active" = "no" ] || exit 0
[ -x node_modules/.bin/tsc ] && [ -x node_modules/.bin/wxt ] || exit 0

list_sources() {
  find . \( -path ./node_modules -o -path ./.output -o -path ./.wxt -o -path ./.git \) -prune \
    -o -type f \( -name '*.ts' -o -name '*.tsx' -o -name tsconfig.json \) "$@" -print | sort
}

cache="node_modules/.cache/ledgerpath"
stamp="$cache/typecheck.stamp"
mkdir -p "$cache" || exit 0

# The stamp holds the file list, so deletions count as changes too.
if [ -f "$stamp" ] && [ -z "$(list_sources -newer "$stamp")" ] &&
  [ "$(list_sources)" = "$(cat "$stamp")" ]; then
  exit 0
fi

# Written before the run so an edit made while tsc is working is caught next time.
list_sources > "$stamp"

if output="$(node_modules/.bin/wxt prepare 2>&1 && node_modules/.bin/tsc --noEmit 2>&1)"; then
  exit 0
fi

{
  echo "Typecheck failed. Fix these errors, or say why they are outside this task."
  printf '%s\n' "$output" | grep -iE 'error' | head -30
} >&2
exit 2
