import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Contract checks on the site stylesheet and the site layout: the parts other
 * developers build on (critique.md section 5) and that a render test cannot
 * see, because they are CSS or next/font wiring.
 */
const root = process.cwd();
const css = readFileSync(join(root, "src/app/(site)/site.css"), "utf8").replace(/\r\n/g, "\n");
const layout = readFileSync(join(root, "src/app/(site)/layout.tsx"), "utf8");

/** The declarations of the first rule whose selector list matches exactly. */
const rule = (selector: string, from = 0): string => {
  const at = css.indexOf(`${selector} {`, from);
  if (at < 0) throw new Error(`no rule for ${selector}`);
  return css.slice(at, css.indexOf("}", at));
};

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
    const headings = rule(".site-shell :where(.t-h1, .t-h2):lang(ja),\n  .site-shell :where(.t-h1, .t-h2) :lang(ja)");
    expect(headings).toMatch(/font-family: var\(--site-face-jp-serif\)/);
    expect(headings).toMatch(/font-style: normal/);
    expect(headings).toMatch(/font-weight: 600/);
    const accent = rule(".site-shell .t-jp-serif");
    expect(accent).toMatch(/font-family: var\(--site-face-jp-serif\)/);
    expect(accent).toMatch(/font-weight: 500/);
    expect(accent).toMatch(/font-style: normal/);
  });

  it("orders the JP serif rules after the Japanese sans rule so they win", () => {
    const sans = css.indexOf(".site-shell :lang(ja) {");
    expect(sans).toBeGreaterThan(0);
    expect(css.indexOf(".site-shell :where(.t-h1, .t-h2):lang(ja)")).toBeGreaterThan(sans);
    expect(css.indexOf(".site-shell .t-jp-serif {")).toBeGreaterThan(sans);
  });
});
