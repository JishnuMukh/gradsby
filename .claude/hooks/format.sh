#!/bin/bash
# PostToolUse hook: formats the one file that was just edited. Always exits 0.
root="$(cd "$(dirname "$0")/../.." && pwd -P)" || exit 0
biome="$root/node_modules/.bin/biome"
[ -x "$biome" ] || exit 0

# Prints the path relative to the project, or nothing when the file is not ours to format.
relative="$(node -e '
  const fs = require("node:fs");
  const path = require("node:path");
  try {
    const { tool_input: input } = JSON.parse(fs.readFileSync(0, "utf8"));
    const file = fs.realpathSync(path.resolve(process.argv[1], input.file_path));
    const relative = path.relative(process.argv[1], file);
    const outside = relative.startsWith("..") || path.isAbsolute(relative);
    const generated = /^(node_modules|\.output|\.wxt)\//.test(relative);
    if (!outside && !generated && /\.(tsx?|jsx?|mjs|cjs|jsonc?|css)$/.test(relative)) {
      process.stdout.write(relative);
    }
  } catch {}
' "$root" 2>/dev/null)"
[ -n "$relative" ] || exit 0

cd "$root" || exit 0
"$biome" format --write --no-errors-on-unmatched "./$relative" >/dev/null 2>&1
exit 0
