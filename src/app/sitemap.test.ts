import { afterEach, describe, expect, it, vi } from "vitest";

import sitemap from "./sitemap";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("sitemap.xml", () => {
  it("lists the static pages in both locales with hreflang alternates, and the legal pages once, in vi", () => {
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://yabai.example");
    const entries = sitemap();
    expect(entries.map((entry) => entry.url)).toEqual([
      "https://yabai.example/ja",
      "https://yabai.example/vi",
      "https://yabai.example/ja/services",
      "https://yabai.example/vi/services",
      "https://yabai.example/ja/designs",
      "https://yabai.example/vi/designs",
      "https://yabai.example/ja/branches",
      "https://yabai.example/vi/branches",
      "https://yabai.example/ja/booking/services",
      "https://yabai.example/vi/booking/services",
      "https://yabai.example/vi/privacy",
      "https://yabai.example/vi/account-deletion",
    ]);
    expect(entries[2].alternates).toEqual({
      languages: { ja: "https://yabai.example/ja/services", vi: "https://yabai.example/vi/services" },
    });
    expect(entries.slice(0, 10).every((entry) => entry.alternates?.languages)).toBe(true);
    expect(entries.slice(10).every((entry) => entry.alternates === undefined)).toBe(true);
  });

  it("never lists the admin console or an invented date", () => {
    const entries = sitemap();
    expect(JSON.stringify(entries)).not.toContain("/admin");
    expect(entries.every((entry) => entry.lastModified === undefined)).toBe(true);
  });
});
