import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

/** Writes the license of every package that ships in the extension to `public/licenses.txt`. */
const TARGET = 'public/licenses.txt';

interface Manifest {
  name: string;
  version: string;
  license?: string;
  dependencies?: Record<string, string>;
}

function readManifest(file: string): Manifest {
  return JSON.parse(readFileSync(file, 'utf8'));
}

const found = new Map<string, string>();
const queue = Object.keys(readManifest('package.json').dependencies ?? {});
for (let name = queue.shift(); name; name = queue.shift()) {
  // Type packages are erased at build time and never ship.
  if (found.has(name) || name.startsWith('@types/')) continue;
  const folder = path.join('node_modules', name);
  if (!existsSync(folder)) continue;
  const manifest = readManifest(path.join(folder, 'package.json'));
  const file = readdirSync(folder).find((entry) => /^licen[cs]e/i.test(entry));
  const text = file ? readFileSync(path.join(folder, file), 'utf8').trim() : '';
  if (!text) console.warn(`${name} ships no license file. Listed as ${manifest.license}.`);
  found.set(name, `${name} ${manifest.version}\n${manifest.license}\n\n${text}`);
  queue.push(...Object.keys(manifest.dependencies ?? {}));
}

const rule = `\n\n${'-'.repeat(72)}\n\n`;
const intro = 'LedgerPath for Degree Works includes these open source packages.';
const sections = [...found].sort(([a], [b]) => a.localeCompare(b)).map(([, section]) => section);
writeFileSync(TARGET, `${[intro, ...sections].join(rule)}\n`);
console.log(`${found.size} licenses written to ${TARGET}`);
