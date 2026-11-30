#!/usr/bin/env node
/**
 * Three things that go wrong while the console is being translated, none of which
 * lint, the unit tests or a production build can see:
 *
 *   1. a Vietnamese string left hardcoded in a component that has already been
 *      converted — it renders, it is correct in Vietnamese, and it silently
 *      ignores the locale the user picked.
 *   2. a key that exists in one catalogue and not another — next-intl falls back
 *      to the key name, so the screen shows `admin.payments.confirm` to a customer
 *      instead of a button label.
 *   3. a translated string about money or a destructive action that nobody who
 *      reads the language has checked. This one cannot be detected, only listed,
 *      which is the whole point of listing it.
 *   4. one Vietnamese term rendered two different ways across screens -- "Hoàn
 *      tiền" as 返金 on one and 払い戻し on the next. Each reads fine alone; a
 *      staff member reading both concludes they are different operations.
 *
 *   node ./scripts/check-i18n.mjs
 *
 * Exit 0 when clean, 1 when anything blocking is found, so CI can gate on it.
 *
 * WHAT CHECK 1 CANNOT SEE: it keys off Vietnamese diacritics, so unaccented
 * strings -- "Xoa", "Ban", "OK" -- pass straight through, and no automatic rule
 * separates them from English. Every screen still has to be read by eye once; this
 * only stops the ones already done from regressing.
 *
 * To allow a deliberate exception, put `i18n-check: allow <reason>` in a comment on
 * the same line. Write the reason -- a bare marker with no explanation is how a
 * check turns into noise everyone silences.
 */

import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

// Flipped on in the last slice, once every screen has been converted. Until then a
// leak is reported but does not fail: most of the console is still hardcoded by
// design, and a gate that always fails is a gate nobody reads.
const ENFORCE_LEAKS = true;

const SCOPE = [
  "src/components/pages/admin",
  "src/components/blocks/admin",
  "src/components/layouts/AdminAuthGate",
  "src/components/layouts/AdminShell",
  "src/app/(admin)",
];

const CATALOGUES = ["vi", "ja", "en"];

const VIETNAMESE =
  /[àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđÀÁẢÃẠĂẰẮẲẴẶÂẦẤẨẪẬÈÉẺẼẸÊỀẾỂỄỆÌÍỈĨỊÒÓỎÕỌÔỒỐỔỖỘƠỜỚỞỠỢÙÚỦŨỤƯỪỨỬỮỰỲÝỶỸỴĐ]/;

/** Keys whose translation moves money or destroys something, so a wrong word costs. */
const SENSITIVE = /tiền|hoàn|hủy|huỷ|xóa|xoá|không đến|thanh toán|refund|delete|cancel|payment|money/i;

function walk(directory, files = []) {
  let entries;
  try {
    entries = readdirSync(directory);
  } catch {
    return files;
  }
  for (const entry of entries) {
    const path = join(directory, entry);
    if (statSync(path).isDirectory()) walk(path, files);
    // Scan render components and production helpers. Fixture catalogues live in
    // data.ts and tests; excluding only those keeps utility-generated labels
    // (for example message day headings) inside the regression gate.
    else if (/\.tsx?$/.test(path) && !/\.test\.tsx?$/.test(path) && !/[\\/]data\.ts$/.test(path)) files.push(path);
  }
  return files;
}

function findLeaks() {
  const leaks = [];
  for (const directory of SCOPE) {
    for (const path of walk(directory)) {
      const lines = readFileSync(path, "utf8").split(/\r?\n/);
      // A `{/* ... */}` comment can span lines, and its middle lines look like prose.
      let inJsxComment = false;
      let inBlockComment = false;
      lines.forEach((line, index) => {
        const trimmed = line.trim();
        if (inBlockComment) {
          if (line.includes("*/")) inBlockComment = false;
          return;
        }
        if (trimmed.startsWith("/*")) {
          if (!line.includes("*/")) inBlockComment = true;
          return;
        }
        if (inJsxComment) {
          if (line.includes("*/}")) inJsxComment = false;
          return;
        }
        if (trimmed.startsWith("{/*")) {
          if (!line.includes("*/}")) inJsxComment = true;
          return;
        }
        if (trimmed.startsWith("//") || trimmed.startsWith("*")) return;
        if (line.includes("i18n-check: allow")) return;
        if (!VIETNAMESE.test(line)) return;
        // Only text that can reach a screen: a quoted literal, or JSX text between tags.
        const quoted = line.match(/"[^"]*"|'[^']*'|`[^`]*`/g) ?? [];
        const jsxText = line.match(/>[^<>{}]+</g) ?? [];
        // JSX copy is often placed on its own line between the opening and
        // closing tags. It has no `>`/`<` on that line, so the old scanner
        // silently missed exactly the most readable style of markup.
        const plainJsxText = /^[^<>{};=]*$/.test(trimmed) && VIETNAMESE.test(trimmed) ? [trimmed] : [];
        const hits = [...quoted, ...jsxText, ...plainJsxText].filter((value) => VIETNAMESE.test(value));
        if (hits.length) leaks.push({ file: relative(process.cwd(), path), line: index + 1, hits });
      });
    }
  }
  return leaks;
}

function flatten(value, prefix = "", out = new Map()) {
  for (const [key, entry] of Object.entries(value)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (entry && typeof entry === "object" && !Array.isArray(entry)) flatten(entry, path, out);
    else out.set(path, String(entry));
  }
  return out;
}

function readCatalogue(locale) {
  return flatten(JSON.parse(readFileSync(join("messages", `${locale}.json`), "utf8")));
}

const failures = [];
const notes = [];

// -- 1. leaks --------------------------------------------------------------------
const leaks = findLeaks();
if (leaks.length) {
  const files = new Set(leaks.map((leak) => leak.file));
  const message = `${leaks.length} hardcoded Vietnamese line(s) in ${files.size} file(s) still to convert`;
  if (ENFORCE_LEAKS) failures.push(message);
  else notes.push(message);
}

// -- 2. key parity ---------------------------------------------------------------
const base = readCatalogue("vi");
for (const locale of CATALOGUES.filter((entry) => entry !== "vi")) {
  const other = readCatalogue(locale);
  const missing = [...base.keys()].filter((key) => !other.has(key));
  const extra = [...other.keys()].filter((key) => !base.has(key));
  if (missing.length) failures.push(`${locale}.json is missing ${missing.length} key(s): ${missing.slice(0, 5).join(", ")}${missing.length > 5 ? "…" : ""}`);
  if (extra.length) failures.push(`${locale}.json has ${extra.length} key(s) vi.json does not: ${extra.slice(0, 5).join(", ")}${extra.length > 5 ? "…" : ""}`);
  // A key present but left equal to the Vietnamese source is an untranslated row.
  const untouched = [...other.entries()].filter(([key, value]) => base.get(key) === value && VIETNAMESE.test(value));
  if (untouched.length) notes.push(`${locale}.json has ${untouched.length} key(s) still holding the Vietnamese text`);
}

// -- 3. sensitive keys -----------------------------------------------------------
const sensitive = [...base.entries()].filter(([key, value]) => SENSITIVE.test(key) || SENSITIVE.test(value));
if (sensitive.length) {
  notes.push(`${sensitive.length} key(s) about money or a destructive action — have a native reader check these translations first:`);
  for (const [key] of sensitive.slice(0, 40)) notes.push(`    ${key}`);
  if (sensitive.length > 40) notes.push(`    …and ${sensitive.length - 40} more`);
}

// -- 4. glossary consistency ------------------------------------------------------
/**
 * The markdown table is the source, not a copy of it. A constant here would drift
 * from the document the moment someone edited one and not the other, and the
 * document is the artefact a Japanese reader is asked to review.
 */
function readGlossary() {
  const rows = [];
  const text = readFileSync(join("docs", "specs", "i18n-glossary.md"), "utf8");
  for (const line of text.split(/\r?\n/)) {
    const cells = line.split("|").map((cell) => cell.trim());
    // A data row is `| vi | ja | en | note |`: six pieces once the empty ends count.
    if (cells.length < 5 || !cells[1] || cells[1] === "VI" || cells[1].startsWith("---")) continue;
    if (!VIETNAMESE.test(cells[1])) continue;
    rows.push({ vi: cells[1], ja: cells[2], en: cells[3] });
  }
  return rows;
}

const glossary = readGlossary();
const drift = [];
for (const [key, viValue] of base.entries()) {
  const lowerVi = viValue.toLowerCase();
  const matched = glossary.filter((term) => lowerVi.includes(term.vi.toLowerCase()));
  // Longest match wins. "Lưu trữ" contains "Lưu", so without this every アーカイブ is
  // reported against the row for 保存 and the real signal drowns in it.
  const terms = matched.filter((term) =>
    !matched.some((other) => other !== term && other.vi.toLowerCase().includes(term.vi.toLowerCase()))
  );
  for (const term of terms) {
    for (const [locale, expected] of [["ja", term.ja], ["en", term.en]]) {
      const translated = readCatalogue(locale).get(key);
      if (translated === undefined) continue;
      if (!translated.toLowerCase().includes(expected.toLowerCase())) {
        drift.push(`${key} (${locale}): vi says "${term.vi}", glossary says "${expected}", catalogue says "${translated}"`);
      }
    }
  }
}
if (!glossary.length) failures.push("glossary table parsed as empty — docs/specs/i18n-glossary.md has changed shape");
if (drift.length) {
  notes.push(`${drift.length} translation(s) do not use the glossary term — substring matching, so expect false alarms on rephrasing:`);
  for (const entry of drift.slice(0, 20)) notes.push(`    ${entry}`);
  if (drift.length > 20) notes.push(`    …and ${drift.length - 20} more`);
}

// -- 5. stray scripts -------------------------------------------------------------
/**
 * Vietnamese, Japanese and English between them use Latin, kana, kanji and CJK
 * punctuation. A Cyrillic, Greek, Hangul, Thai, Devanagari or Arabic character in a
 * value is a machine-translation slip, not a choice -- one landed in a Japanese
 * dashboard label as `総費用（материалほか）` and reads as plausible until someone who
 * knows the language looks. This one fails rather than warns: there is no case where
 * it is correct.
 */
const STRAY_SCRIPT = /[Ѐ-ӿͰ-Ͽ가-힯฀-๿ऀ-ॿ؀-ۿ]/;
for (const locale of CATALOGUES) {
  for (const [key, value] of readCatalogue(locale)) {
    if (STRAY_SCRIPT.test(value)) {
      failures.push(`${locale}.json ${key} contains a character from a script none of these languages use: ${JSON.stringify(value)}`);
    }
  }
}

/**
 * A key the code asks for and the catalogue does not hold renders as its own path:
 * the settings tab spelled out `admin.settings.tabs.language` in the console for a
 * whole afternoon, because the tab list reads `tabs.<id>` while the catalogue filed
 * the word under `language.tab`. Key parity across the three files cannot see this --
 * all three were equally wrong. Only literal keys are checked; a key built from a
 * variable is beyond a static reader, so keep those ids in a list a human can eyeball.
 */
for (const file of SCOPE.flatMap((directory) => walk(directory))) {
  const source = readFileSync(file, "utf8");
  const hooks = [...source.matchAll(/const (\w+) = useTranslations\("([^"]+)"\)/g)];
  for (const [, variable, namespace] of hooks) {
    const calls = source.matchAll(new RegExp(String.raw`\b${variable}(?:\.rich)?\("([^"{}]+)"`, "g"));
    for (const [, key] of calls) {
      const full = `${namespace}.${key}`;
      if (!base.has(full)) failures.push(`${file} asks for ${full}, which no catalogue holds`);
    }
  }
}

// == customer site (site-i18n plan section 3.4) ====================================
/**
 * A second, site-only block. It reads only messages/site/{vi,ja}/*.json and the
 * site scope, and prints after a `site:` heading, so everything above that
 * heading is exactly the admin check's output. The site has no `en`.
 */
const SITE_LOCALES = ["vi", "ja"];
const SITE_MESSAGES = join("messages", "site");
const SITE_SCOPE = [
  "src/app/(site)",
  "src/components/site",
  "src/components/layouts/ShellNav",
  "src/components/layouts/ShellFooter",
  "src/components/pages/client/HomePage",
  "src/components/overlays/auth/CustomerLoginDialog",
];

const siteFailures = [];
const siteNotes = [];

function readSiteCatalogue(locale) {
  const out = new Map();
  let files = [];
  try {
    files = readdirSync(join(SITE_MESSAGES, locale)).filter((file) => file.endsWith(".json"));
  } catch {
    siteFailures.push(`messages/site/${locale}/ is missing`);
  }
  for (const file of files) {
    const namespace = file.replace(/\.json$/, "");
    let parsed;
    try {
      parsed = JSON.parse(readFileSync(join(SITE_MESSAGES, locale, file), "utf8"));
    } catch (error) {
      siteFailures.push(`messages/site/${locale}/${file} is not valid JSON: ${error.message}`);
      continue;
    }
    out.set(`site.${namespace}`, "");
    flatten(parsed, `site.${namespace}`, out);
  }
  // Namespace entries mark a file; drop them once they hold keys of their own.
  for (const key of [...out.keys()]) if (out.get(key) === "" && [...out.keys()].some((other) => other.startsWith(`${key}.`))) out.delete(key);
  return { files: new Set(files), values: out };
}

const siteCatalogues = Object.fromEntries(SITE_LOCALES.map((locale) => [locale, readSiteCatalogue(locale)]));
const siteVi = siteCatalogues.vi.values;
const siteJa = siteCatalogues.ja.values;
const isFileMarker = (key, value) => value === "" && !key.slice("site.".length).includes(".");

// -- S1. file and key parity, no empty value ----------------------------------------
for (const [locale, other] of [["ja", "vi"], ["vi", "ja"]]) {
  for (const file of siteCatalogues[locale].files) {
    if (!siteCatalogues[other].files.has(file)) siteFailures.push(`messages/site/${locale}/${file} has no messages/site/${other}/${file}`);
  }
  const missing = [...siteCatalogues[other].values.keys()].filter((key) => !siteCatalogues[locale].values.has(key));
  if (missing.length) {
    siteFailures.push(`site ${locale} is missing ${missing.length} key(s): ${missing.slice(0, 5).join(", ")}${missing.length > 5 ? "…" : ""}`);
  }
}
for (const locale of SITE_LOCALES) {
  for (const [key, value] of siteCatalogues[locale].values) {
    if (!isFileMarker(key, value) && !value.trim()) siteFailures.push(`site ${locale} ${key} is empty`);
  }
}

// -- S2. a ja value left as the Vietnamese text -------------------------------------
// For the admin this is a note; on a customer site it is a defect a Japanese visitor sees.
for (const [key, value] of siteJa) {
  if (siteVi.get(key) === value && VIETNAMESE.test(value)) siteFailures.push(`site ja ${key} still holds the Vietnamese text: ${JSON.stringify(value)}`);
}

// -- S3. placeholder and tag parity ---------------------------------------------------
const icuArguments = (value) => new Set([...value.matchAll(/\{\s*([A-Za-z_]\w*)\s*[,}]/g)].map((match) => match[1]));
// `ph` (phrase span) is Japanese line-breaking typography, which plan section 8 allows in ja only,
// so it is left out of the parity check. Every other tag must match between vi and ja.
const icuTags = (value) => new Set([...value.matchAll(/<([A-Za-z]\w*)\s*\/?>/g)].map((match) => match[1]).filter((tag) => tag !== "ph"));
const sameSet = (a, b) => a.size === b.size && [...a].every((item) => b.has(item));
for (const [key, viValue] of siteVi) {
  const jaValue = siteJa.get(key);
  if (jaValue === undefined) continue;
  const [viArgs, jaArgs] = [icuArguments(viValue), icuArguments(jaValue)];
  if (!sameSet(viArgs, jaArgs)) siteFailures.push(`site ${key}: vi has {${[...viArgs].join(", ")}}, ja has {${[...jaArgs].join(", ")}}`);
  const [viTags, jaTags] = [icuTags(viValue), icuTags(jaValue)];
  if (!sameSet(viTags, jaTags)) siteFailures.push(`site ${key}: vi has <${[...viTags].join(", ")}>, ja has <${[...jaTags].join(", ")}>`);
}

// -- S4. stray scripts ----------------------------------------------------------------
for (const locale of SITE_LOCALES) {
  for (const [key, value] of siteCatalogues[locale].values) {
    if (STRAY_SCRIPT.test(value)) siteFailures.push(`site ${locale} ${key} contains a character from a script neither language uses: ${JSON.stringify(value)}`);
  }
}

// -- S5. literal keys the site code asks for ------------------------------------------
/**
 * The translator variable pattern (plan section 3.2 rule 7):
 *   const t = useTranslations("site.<area>[.<section>]");
 *   const t = await getSiteTranslator(locale, "site.<area>");
 * then t("key"), t.rich("key", …), t.markup("key", …) or t.raw("key"). A key built
 * from a variable is beyond a static reader: keep it over a typed list with a test.
 */
const siteHas = (path) => siteVi.has(path) || [...siteVi.keys()].some((key) => key.startsWith(`${path}.`));
for (const file of SITE_SCOPE.flatMap((directory) => walk(directory))) {
  const source = readFileSync(file, "utf8");
  const hooks = [
    ...source.matchAll(/const (\w+) = useTranslations\("([^"]+)"\)/g),
    ...source.matchAll(/const (\w+) = (?:await )?(?:getSiteTranslator|createSiteTranslator)\([^,()]+, "([^"]+)"\)/g),
  ].sort((a, b) => a.index - b.index);
  for (const [position, hook] of hooks.entries()) {
    const [, variable, namespace] = hook;
    if (!namespace.startsWith("site.")) {
      siteFailures.push(`${file} reads the namespace ${namespace}; site code reads only site.*`);
      continue;
    }
    if (!siteHas(namespace)) siteFailures.push(`${file} asks for the namespace ${namespace}, which no site catalogue holds`);
    // A file may declare `t` more than once (one per component): each declaration
    // owns the calls up to the next declaration of the same name.
    const next = hooks.slice(position + 1).find((other) => other[1] === variable);
    const scope = source.slice(hook.index, next ? next.index : source.length);
    const calls = scope.matchAll(new RegExp(String.raw`\b${variable}(?:\.rich|\.markup|\.raw)?\("([^"{}]+)"`, "g"));
    for (const [, key] of calls) {
      const full = `${namespace}.${key}`;
      if (!siteHas(full)) siteFailures.push(`${file} asks for ${full}, which no site catalogue holds`);
    }
  }
}

// -- S6. leaks in the site scope ------------------------------------------------------
/**
 * Hard-coded customer copy: a quoted literal or JSX text holding Vietnamese
 * diacritics or kana/kanji. Notes while the pages are converted (phase B);
 * the lead flips SITE_ENFORCE_LEAKS in the integration commit. Tests, fixtures,
 * test utilities and the two frozen Vietnamese legal documents are out of
 * scope, as is any line carrying `i18n-check: allow <reason>`.
 */
const SITE_ENFORCE_LEAKS = false;
const JAPANESE_TEXT = /[぀-ヿ㐀-䶿一-鿿]/;
const SITE_COPY = new RegExp(`${VIETNAMESE.source}|${JAPANESE_TEXT.source}`);
const isSiteSource = (path) =>
  /\.tsx?$/.test(path) &&
  !/\.test\.tsx?$/.test(path) &&
  !/\.test-utils\.tsx?$/.test(path) &&
  !/[\\/]test-utils\.tsx?$/.test(path) &&
  !/-fixtures\.tsx?$/.test(path) &&
  !/-document-vi\.tsx$/.test(path);

function findSiteLeaks() {
  const found = [];
  for (const path of SITE_SCOPE.flatMap((directory) => walkAll(directory)).filter(isSiteSource)) {
    const lines = readFileSync(path, "utf8").split(/\r?\n/);
    let inJsxComment = false;
    let inBlockComment = false;
    lines.forEach((line, index) => {
      const trimmed = line.trim();
      if (inBlockComment) {
        if (line.includes("*/")) inBlockComment = false;
        return;
      }
      if (trimmed.startsWith("/*")) {
        if (!line.includes("*/")) inBlockComment = true;
        return;
      }
      if (inJsxComment) {
        if (line.includes("*/}")) inJsxComment = false;
        return;
      }
      if (trimmed.startsWith("{/*")) {
        if (!line.includes("*/}")) inJsxComment = true;
        return;
      }
      if (trimmed.startsWith("//") || trimmed.startsWith("*")) return;
      if (line.includes("i18n-check: allow")) return;
      const code = line.replace(/\s\/\/.*$/, "");
      if (!SITE_COPY.test(code)) return;
      const quoted = code.match(/"[^"]*"|'[^']*'|`[^`]*`/g) ?? [];
      const jsxText = code.match(/>[^<>{}]+</g) ?? [];
      const plainJsxText = /^[^<>{};=]*$/.test(code.trim()) && SITE_COPY.test(code) ? [code.trim()] : [];
      const hits = [...quoted, ...jsxText, ...plainJsxText].filter((value) => SITE_COPY.test(value));
      if (hits.length) found.push({ file: relative(process.cwd(), path), line: index + 1 });
    });
  }
  return found;
}

/** Like walk(), without its admin data.ts exclusion: the site filter above decides. */
function walkAll(directory, files = []) {
  let entries;
  try {
    entries = readdirSync(directory);
  } catch {
    return files;
  }
  for (const entry of entries) {
    const path = join(directory, entry);
    if (statSync(path).isDirectory()) walkAll(path, files);
    else files.push(path);
  }
  return files;
}

const siteLeaks = findSiteLeaks();
if (siteLeaks.length) {
  const byFile = new Map();
  for (const leak of siteLeaks) byFile.set(leak.file, (byFile.get(leak.file) ?? 0) + 1);
  const message = `${siteLeaks.length} hardcoded Vietnamese or Japanese line(s) in ${byFile.size} site file(s) still to convert`;
  if (SITE_ENFORCE_LEAKS) {
    siteFailures.push(message);
    for (const leak of siteLeaks.slice(0, 40)) siteFailures.push(`    ${leak.file}:${leak.line}`);
  } else {
    siteNotes.push(message);
    for (const [file, count] of [...byFile].sort((a, b) => b[1] - a[1])) siteNotes.push(`    ${file} (${count})`);
  }
}

// -- S7. site glossary drift (note) ---------------------------------------------------
/** docs/specs/i18n-site-glossary.md: the `| VI | JA | Note |` tables of the site glossary. */
function readSiteGlossary() {
  const rows = [];
  let text = "";
  try {
    text = readFileSync(join("docs", "specs", "i18n-site-glossary.md"), "utf8");
  } catch {
    siteFailures.push("docs/specs/i18n-site-glossary.md is missing");
    return rows;
  }
  for (const line of text.split(/\r?\n/)) {
    const cells = line.split("|").map((cell) => cell.trim());
    if (cells.length < 5 || !cells[1] || cells[1] === "VI" || cells[1].startsWith("---")) continue;
    const vi = cells[1].replace(/`/g, "");
    if (!VIETNAMESE.test(vi) || /[{}]/.test(vi)) continue;
    const ja = cells[2].replace(/`/g, "").split(/\s+\/\s+/).map((term) => term.trim()).filter(Boolean);
    if (ja.length) rows.push({ vi, ja });
  }
  return rows;
}

const siteGlossary = readSiteGlossary();
if (!siteGlossary.length) siteFailures.push("site glossary table parsed as empty — docs/specs/i18n-site-glossary.md has changed shape");
const siteDrift = [];
for (const [key, viValue] of siteVi) {
  const jaValue = siteJa.get(key);
  if (jaValue === undefined || isFileMarker(key, viValue)) continue;
  const lowerVi = viValue.toLowerCase();
  const matched = siteGlossary.filter((term) => lowerVi.includes(term.vi.toLowerCase()));
  const terms = matched.filter((term) => !matched.some((other) => other !== term && other.vi.toLowerCase().includes(term.vi.toLowerCase())));
  for (const term of terms) {
    if (!term.ja.some((expected) => jaValue.includes(expected))) {
      siteDrift.push(`${key}: vi says "${term.vi}", glossary says "${term.ja.join(" / ")}", ja says "${jaValue}"`);
    }
  }
}
if (siteDrift.length) {
  siteNotes.push(`${siteDrift.length} ja value(s) do not use the site glossary term — substring matching, so expect false alarms on rephrasing:`);
  for (const entry of siteDrift.slice(0, 20)) siteNotes.push(`    ${entry}`);
  if (siteDrift.length > 20) siteNotes.push(`    …and ${siteDrift.length - 20} more`);
}

// -- S8. Japanese style (note) ----------------------------------------------------------
/** glossary.md section 2: full-width punctuation, 〜 for ranges, no space inside Japanese, never あなた. */
const KANA_KANJI = "\\u3040-\\u30ff\\u3400-\\u4dbf\\u4e00-\\u9fff";
const JA_STYLE = [
  [new RegExp(`[${KANA_KANJI}][?!,.]|[?!,.][${KANA_KANJI}]`), "a half-width ? ! , . next to Japanese"],
  [/~|\d\s?-\s?\d/, "~ or - used as a range (use 〜)"],
  [new RegExp(`[${KANA_KANJI}\\u3000-\\u303f\\uff01-\\uff60] +[${KANA_KANJI}\\u3000-\\u303f\\uff01-\\uff60]`), "a space between two Japanese characters"],
  [/あなた/, "あなた (drop the subject or say お客様)"],
];
const styleNotes = [];
for (const [key, value] of siteJa) {
  for (const [pattern, reason] of JA_STYLE) if (pattern.test(value)) styleNotes.push(`${key}: ${reason}: ${JSON.stringify(value)}`);
}
if (styleNotes.length) {
  siteNotes.push(`${styleNotes.length} ja style note(s):`);
  for (const entry of styleNotes.slice(0, 20)) siteNotes.push(`    ${entry}`);
  if (styleNotes.length > 20) siteNotes.push(`    …and ${styleNotes.length - 20} more`);
}

// -- report ----------------------------------------------------------------------
for (const note of notes) console.log(note.startsWith("    ") ? note : `note: ${note}`);
for (const failure of failures) console.error(`fail: ${failure}`);

console.log("\nsite:");
for (const note of siteNotes) console.log(note.startsWith("    ") ? note : `note: ${note}`);
for (const failure of siteFailures) console.error(`fail: ${failure}`);
if (!siteNotes.length && !siteFailures.length) {
  const count = [...siteVi].filter(([key, value]) => !isFileMarker(key, value)).length;
  console.log(`site catalogues clean (${count} key(s) per locale).`);
}

if (failures.length || siteFailures.length) {
  console.error(`\ni18n check failed (${failures.length + siteFailures.length}).`);
  process.exit(1);
}
console.log(`\ni18n check passed.${ENFORCE_LEAKS ? "" : " Leak enforcement is off until every screen is converted."}`);
