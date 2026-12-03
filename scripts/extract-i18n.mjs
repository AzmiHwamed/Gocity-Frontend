// Collects the app's static UI strings into src/i18n/translate.json.
// Run after changing UI text:  npm run i18n:extract
// The list is the set of keys the app pre-translates (in one go) when a language is picked.
// Text that is not in it is still translated, on first display, and cached.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const srcDir = join(root, 'src');
const out = join(srcDir, 'i18n', 'translate.json');

const files = [];
const walk = (dir) => {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) walk(path);
    else if (/\.(tsx|ts)$/.test(entry.name) && !entry.name.endsWith('.d.ts')) files.push(path);
  }
};
walk(srcDir);

const strings = new Set();
const LETTER = /\p{L}/u;
const CODE_LIKE = /[;=$\\]|&&|\|\||=>|\b(?:const|return|function|import|className|undefined|null)\b|^\s*[.,:)\]]/;
const add = (raw) => {
  const text = raw.replace(/\s+/g, ' ').trim();
  if (text.length < 2 || text.length > 300 || !LETTER.test(text) || CODE_LIKE.test(text)) return;
  if (/^[a-z0-9_.\-/]+$/.test(text)) return; // identifiers, paths, css classes
  if (/^https?:|@|\.(css|png|jpe?g|svg|json)$/i.test(text)) return;
  // Code picked up between JSX braces: calls, conditions, spreads, operators.
  if (/\b(?:catch|satisfies|typeof|keyof|if|else)\b|![a-z(]|\w\(|\?\.|\.\.\.|\*|\(\w+[:?,]|,$|^\((?!optional|you)/.test(text)) return;

  strings.add(text);
};

for (const file of files) {
  const source = readFileSync(file, 'utf8');
  const isTsx = file.endsWith('.tsx');
  if (isTsx) {
    // JSX text: >Some text<   or   >Some text{   or   }some text<
    for (const m of source.matchAll(/[>}]([^<>{}`]+)(?=[<{])/g)) add(m[1]);
    // Translatable attributes
    for (const m of source.matchAll(/\b(?:placeholder|title|aria-label|alt|label)=(?:"([^"]+)"|\{'([^']+)'\})/g)) add(m[1] ?? m[2]);
  }
  // Sentence-like string literals: messages, button states, fallbacks ('Saving…', 'Could not save.')
  for (const m of source.matchAll(/'([A-Z][^'\\\n]{1,200})'/g)) {
    const s = m[1];
    if (/[a-z]/.test(s) && (/\s/.test(s) || /^[A-Z][a-z]+$/.test(s))) add(s);
  }
}

const sorted = [...strings].sort((a, b) => a.localeCompare(b));
writeFileSync(out, JSON.stringify(sorted, null, 2) + '\n');
console.log(`translate.json: ${sorted.length} strings from ${files.length} files`);
