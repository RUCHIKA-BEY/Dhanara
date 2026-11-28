/**
 * Localization checks. Run with:  npm run check:i18n
 *
 *  1. Every locale file has exactly the same keys as en.json.
 *  2. Placeholders such as {name} match between languages.
 *  3. Every literal key used in the code, t("some.key"), exists.
 *  4. Every dynamic key prefix, t(`some.prefix.${x}`), has entries.
 *  5. No translation was left identical to English by accident (report only).
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const root = new URL("..", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
const localeDir = join(root, "src/localization/locales");
const LOCALES = ["en", "hi", "kn", "ta", "te"];
// Values that are legitimately the same in every language.
const SAME_EVERYWHERE = new Set(["brand.name", "landing.footer.rights"]);

function flatten(node, prefix = "", out = {}) {
  for (const [key, value] of Object.entries(node)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (typeof value === "string") out[path] = value;
    else flatten(value, path, out);
  }
  return out;
}

const dictionaries = Object.fromEntries(
  LOCALES.map((locale) => [
    locale,
    flatten(JSON.parse(readFileSync(join(localeDir, `${locale}.json`), "utf8"))),
  ]),
);
const english = dictionaries.en;
const placeholders = (text) => (text.match(/\{\w+\}/g) ?? []).sort().join(",");
const problems = [];

for (const locale of LOCALES.slice(1)) {
  const dictionary = dictionaries[locale];
  for (const key of Object.keys(english)) {
    if (!(key in dictionary)) problems.push(`[${locale}] missing key: ${key}`);
    else if (placeholders(dictionary[key]) !== placeholders(english[key])) {
      problems.push(`[${locale}] placeholders differ: ${key}`);
    }
  }
  for (const key of Object.keys(dictionary)) {
    if (!(key in english)) problems.push(`[${locale}] unknown key: ${key}`);
  }
  const untranslated = Object.keys(english).filter(
    (key) => dictionary[key] === english[key] && !SAME_EVERYWHERE.has(key) && /[A-Za-z]{4}/.test(english[key]),
  );
  if (untranslated.length) {
    console.log(`[${locale}] ${untranslated.length} value(s) identical to English, e.g. ${untranslated.slice(0, 3).join(", ")}`);
  }
}

function sourceFiles(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === "tests" ? [] : sourceFiles(path);
    return /\.(ts|tsx)$/.test(name) ? [path] : [];
  });
}

const keys = Object.keys(english);
for (const file of sourceFiles(join(root, "src"))) {
  const code = readFileSync(file, "utf8");
  const short = file.slice(root.length);
  for (const [, key] of code.matchAll(/\bt\(\s*"([\w.]+)"/g)) {
    if (!(key in english)) problems.push(`${short}: unknown key "${key}"`);
  }
  for (const [, prefix] of code.matchAll(/\bt\(\s*`([\w.]+\.)\$\{/g)) {
    if (!keys.some((key) => key.startsWith(prefix))) {
      problems.push(`${short}: no keys under "${prefix}"`);
    }
  }
}

if (problems.length) {
  console.error(problems.join("\n"));
  console.error(`\n${problems.length} localization problem(s).`);
  process.exit(1);
}
console.log(`Localization OK: ${keys.length} keys in ${LOCALES.length} languages.`);
