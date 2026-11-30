import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Contract checks on the site stylesheet and the site layout: the parts other
 * developers build on (critique.md section 5) and that a render test cannot
 * see, because they are CSS or next/font wiring.
 */
const root = process.cwd();
const css = readFileSync(join(root, "src/app/(site)/[locale]/site.css"), "utf8").replace(/\r\n/g, "\n");
const layout = readFileSync(join(root, "src/app/(site)/[locale]/layout.tsx"), "utf8");

/** The declarations of the first rule whose selector list matches exactly. */
const rule = (selector: string, from = 0): string => {
  const at = css.indexOf(`${selector} {`, from);
  if (at < 0) throw new Error(`no rule for ${selector}`);
  return css.slice(at, css.indexOf("}", at));
};

describe("critique items 7 and 8: home screens", () => {
  it("centres a home screen's content from 1024 px, with 96 px above and below", () => {
    const at = css.indexOf("@media (min-width: 1024px) {\n    .site-shell .site-section[data-h] {");
    expect(at).toBeGreaterThan(0);
    const screen = rule(".site-shell .site-section[data-h]", at);
    expect(screen).toMatch(/min-height: calc\(var\(--h\) \* 100svh\)/);
    expect(screen).toMatch(/display: flex/);
    expect(screen).toMatch(/flex-direction: column/);
    expect(screen).toMatch(/justify-content: center/);
    expect(screen).toMatch(/--site-padt: 96px/);
    expect(screen).toMatch(/--site-padb: 96px/);
  });

  it("gives a phone section without hm its content height on the 96 / 48 paddings", () => {
    const phone = rule(".site-shell");
    expect(phone).toMatch(/--site-padt: 96px/);
    expect(phone).toMatch(/--site-padb: 48px/);
    // Only an explicit hm forces phone screens; nothing else sets a phone min-height.
    expect(css).toMatch(/@media \(max-width: 639\.98px\) \{\n {4}\.site-shell \.site-section\[data-hm\] \{\n {6}min-height: calc\(var\(--hm\) \* 100lvh\);/);
    const phoneOnly = css.slice(css.indexOf("@media (max-width: 639.98px) {\n    .site-shell .site-section[data-hm]"));
    expect(phoneOnly.slice(0, phoneOnly.indexOf("@media (min-width: 640px)"))).not.toContain("[data-h]");
  });
});

describe("critique item 28: photos in the dark theme", () => {
  it("dims the white-ground photos a little and frames them in the dark theme only", () => {
    expect(rule(".site-shell .site-photo-img:where(.dark *)")).toMatch(/filter: brightness\(0\.88\) contrast\(1\.04\)/);
    const frame = rule(".site-shell .site-photo:where(.dark *)");
    expect(frame).toMatch(/outline: 1px solid var\(--site-rule\)/);
    expect(frame).toMatch(/outline-offset: -1px/);
  });

  it("returns a linked photo to full brightness on hover, over the 600 ms image transition", () => {
    expect(rule(".site-shell .site-photo-img")).toMatch(/filter var\(--m-image\)/);
    const hover = css.slice(css.indexOf("@media (hover: hover) and (pointer: fine) {"));
    expect(hover).toMatch(/\.site-photo-link:hover \.site-photo-img,\n\s+\.site-shell \.site-card:hover \.site-photo-img \{\n\s+filter: none;/);
  });
});

describe("critique item 18: inner page head", () => {
  it("has 64 px above the h1 from 1024", () => {
    const at = css.indexOf("@media (min-width: 1024px) {\n    .site-shell .site-pagehead {");
    expect(at).toBeGreaterThan(0);
    expect(rule(".site-shell .site-pagehead", at)).toMatch(/padding-top: 64px/);
  });
});

describe("critique item 14: the footer close", () => {
  it("is a full-bleed --surface-secondary band, centred, 96 px padding (128 px from 1024)", () => {
    const band = rule(".site-shell .site-close");
    expect(band).toMatch(/background: var\(--surface-secondary\)/);
    expect(band).toMatch(/padding: 96px 0/);
    expect(band).toMatch(/text-align: center/);
    const desk = css.indexOf("@media (min-width: 1024px) {\n    .site-shell .site-close {");
    expect(desk).toBeGreaterThan(0);
    expect(rule(".site-shell .site-close", desk)).toMatch(/padding: 128px 0/);
  });

  it("drops the name moment and the one-screen footer height", () => {
    expect(css).not.toContain(".site-close-moment");
    expect(css).not.toMatch(/\.site-closing\[data-close\] \{\n\s+min-height: 100svh/);
  });

  it("offers a 56 px button size", () => {
    expect(rule(".site-shell .site-btn--lg")).toMatch(/min-height: 56px/);
  });
});

describe("critique item 11: section heading scale and head row", () => {
  const sizes = (block: string) => {
    const at = css.indexOf(block);
    expect(at).toBeGreaterThanOrEqual(0);
    return rule(".site-shell .site-head .t-h2", at);
  };

  it("sets section h2s at 28/34, 32/38, 40/46 and 44/50 from phone to 1280", () => {
    expect(rule(".site-shell .site-head .t-h2")).toMatch(/font-size: 28px;\n\s+line-height: 34px/);
    expect(sizes("@media (min-width: 640px) {\n    .site-shell .site-head .t-h2")).toMatch(/font-size: 32px;\n\s+line-height: 38px/);
    expect(sizes("@media (min-width: 1024px) {\n    .site-shell .site-head {")).toMatch(/font-size: 40px;\n\s+line-height: 46px/);
    expect(sizes("@media (min-width: 1280px) {\n    .site-shell .site-head .t-h2")).toMatch(/font-size: 44px;\n\s+line-height: 50px/);
  });

  it("sets a Japanese section h2 in the JP serif at 36/50 from 1280", () => {
    const at = css.indexOf("@media (min-width: 1280px) {\n    .site-shell .site-head .t-h2 {");
    expect(at).toBeGreaterThan(0);
    expect(rule(".site-shell .site-head .t-h2:lang(ja)", at)).toMatch(/font-size: 36px;\n\s+line-height: 50px/);
  });

  it("puts the lead under the h2 (max 48ch) and the link at the right on the h2's baseline", () => {
    expect(rule(".site-shell .site-head-lead")).toMatch(/max-width: 48ch/);
    const desk = css.indexOf("@media (min-width: 1024px) {\n    .site-shell .site-head {");
    expect(rule(".site-shell .site-head", desk)).toMatch(/align-items: baseline/);
    expect(rule(".site-shell .site-head-lead", desk)).toMatch(/margin-top: 24px/);
    expect(rule(".site-shell .site-head-action", desk)).toMatch(/justify-self: end/);
  });

  it("keeps card and row titles at 18/26 at every width", () => {
    expect(rule(".site-shell .t-name")).toMatch(/font-size: 18px;\n\s+line-height: 26px/);
    expect(css).not.toMatch(/\.t-name \{\n\s+font-size: 20px/);
  });
});

describe("critique item 2: Noto Serif JP for Japanese headings and accents", () => {
  it("loads Noto Serif JP 500 and 600 with next/font, swap, no preload, as --site-font-jp-serif on the shell", () => {
    expect(layout).toMatch(/import \{ Noto_Serif_JP \} from "next\/font\/google";/);
    expect(layout).toMatch(/weight: \["500", "600"\]/);
    expect(layout).toMatch(/display: "swap"/);
    expect(layout).toMatch(/preload: false/);
    expect(layout).toMatch(/variable: "--site-font-jp-serif"/);
    expect(layout).not.toMatch(/subsets:/);
    expect(layout).toMatch(/className=\{`site-shell \$\{jpSerif\.variable\}/);
  });

  it("defines the JP serif stack with system Minchos after the web font", () => {
    expect(rule(".site-shell")).toMatch(/--site-face-jp-serif: var\(--site-font-jp-serif\), "Hiragino Mincho ProN", "Yu Mincho"/);
  });

  it("sets Japanese h1 and h2 upright in the JP serif at 600, and the accent class at 500", () => {
    const headings = rule(".site-shell :where(.t-h1, .t-h2):lang(ja)");
    expect(headings).toMatch(/font-family: var\(--site-face-jp-serif\)/);
    expect(headings).toMatch(/font-style: normal/);
    expect(headings).toMatch(/font-weight: 600/);
    const accent = rule(".site-shell .t-jp-serif");
    expect(accent).toMatch(/font-family: var\(--site-face-jp-serif\)/);
    expect(accent).toMatch(/font-weight: 500/);
    expect(accent).toMatch(/font-style: normal/);
  });

  it("leaves Japanese data inside a Vietnamese heading in the text face (the /services and /branches headings)", () => {
    expect(css).not.toContain(":where(.t-h1, .t-h2) :lang(ja)");
  });

  it("lets a <ph> phrase span inherit its heading's face, after the Japanese sans rule (reviewer R)", () => {
    const ph = rule(".site-shell .site-ph");
    expect(ph).toMatch(/font-family: inherit/);
    expect(ph).toMatch(/letter-spacing: inherit/);
    expect(css.indexOf(".site-shell .site-ph {")).toBeGreaterThan(css.indexOf(".site-shell :lang(ja) {"));
  });

  it("orders the JP serif rules after the Japanese sans rule so they win", () => {
    const sans = css.indexOf(".site-shell :lang(ja) {");
    expect(sans).toBeGreaterThan(0);
    expect(css.indexOf(".site-shell :where(.t-h1, .t-h2):lang(ja)")).toBeGreaterThan(sans);
    expect(css.indexOf(".site-shell .t-jp-serif {")).toBeGreaterThan(sans);
  });
});

describe("site-i18n plan section 8: the Japanese page", () => {
  it("applies kinsoku and anywhere-wrapping on a ja shell only", () => {
    const shell = rule(".site-shell:lang(ja)");
    expect(shell).toMatch(/line-break: strict/);
    expect(shell).toMatch(/overflow-wrap: anywhere/);
  });

  it("breaks ja headings and leads by phrase, balanced, and sets paragraphs and service names pretty", () => {
    const headings = rule(".site-shell:lang(ja) :where(.t-h1, .t-h2, .t-lead)");
    expect(headings).toMatch(/word-break: auto-phrase/);
    expect(headings).toMatch(/text-wrap: balance/);
    // .t-name: long API service names must not leave one character on their last line at 375.
    expect(rule(".site-shell:lang(ja) :where(.t-body, .t-small, .t-name)")).toMatch(/text-wrap: pretty/);
  });

  it("sets the ja rhythm: body 1.8, h1 and h2 1.45", () => {
    expect(rule(".site-shell:lang(ja) .t-body")).toMatch(/line-height: 1\.8;/);
    expect(css).toMatch(/\.site-shell:lang\(ja\) \.t-h1,\n {2}\.site-shell:lang\(ja\) \.t-h2 \{\n {4}line-height: 1\.45;/);
  });

  it("keeps YABAI and the step digits in Playfair italic on a ja page, after the Japanese sans rule", () => {
    const display = rule(".site-shell:lang(ja) :where(.t-moment, .t-step)");
    expect(display).toMatch(/font-family: var\(--site-face-display\)/);
    expect(display).toMatch(/font-style: italic/);
    expect(css.indexOf(".site-shell:lang(ja) :where(.t-moment, .t-step)")).toBeGreaterThan(css.indexOf(".site-shell :lang(ja) {"));
  });

  it("keeps a <ph> phrase whole", () => {
    expect(rule(".site-shell .site-ph")).toMatch(/display: inline-block/);
  });

  it("scopes every new ja page rule to the ja shell, never to Japanese data on a vi page", () => {
    const block = css.slice(css.indexOf("The Japanese page (site-i18n plan section 8)"), css.indexOf(".site-shell .site-ph {"));
    const selectors = [...block.matchAll(/^ {2}(\.site-shell[^{\n]*)[{,]$/gm)].map((match) => match[1].trim());
    expect(selectors.length).toBeGreaterThan(5);
    for (const selector of selectors) expect(selector.startsWith(".site-shell:lang(ja)"), selector).toBe(true);
  });
});
