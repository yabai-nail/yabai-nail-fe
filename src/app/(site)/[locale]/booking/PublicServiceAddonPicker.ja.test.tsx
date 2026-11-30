import { describe, expect, it, vi } from "vitest";

import { renderSite } from "@/components/site/test-utils";
import type { BranchServiceAddonGroup } from "@/service";

import { PublicServiceAddonPicker } from "./PublicServiceAddonPicker";

const groups: ReadonlyArray<BranchServiceAddonGroup> = [
  {
    code: "finish",
    nameVi: "Lớp phủ",
    nameJa: "トップコート",
    selectionMode: "MULTIPLE",
    required: true,
    minSelections: 1,
    maxSelections: 2,
    options: [
      { id: "gloss", serviceId: "gloss", code: "GLOSS", name: "Phủ bóng", nameJa: "ツヤ", price: 1500, durationMinutes: 20, available: true },
      { id: "matt", serviceId: "matt", code: "MATT", name: "Phủ lì", price: 900, durationMinutes: 10, available: false },
    ],
  },
  {
    code: "NAIL_REMOVAL",
    selectionMode: "SINGLE",
    required: false,
    minSelections: 0,
    maxSelections: 1,
    options: [],
  },
];

describe("PublicServiceAddonPicker in ja", () => {
  it("prefers the Japanese names and speaks Japanese", () => {
    const markup = renderSite(
      <PublicServiceAddonPicker groups={groups} selectedOptionIds={[]} onToggle={vi.fn()} />,
      { locale: "ja" },
    );
    expect(markup).toContain('aria-label="追加オプション"');
    expect(markup).toContain("時間を選ぶ前に、必須の項目をすべてお選びください。");
    expect(markup).toContain("トップコート");
    expect(markup).toContain("ツヤ");
    expect(markup).toContain("1〜2つ選択");
    // An optional multi-select group says "up to n", not "0〜n".
    const optional = renderSite(
      <PublicServiceAddonPicker
        groups={[{ ...groups[0], required: false, minSelections: 0, maxSelections: 3 }]}
        selectedOptionIds={[]}
        onToggle={vi.fn()}
      />,
      { locale: "ja" },
    );
    expect(optional).toContain("3つまで選択可");
    expect(optional).not.toContain("0〜");
    expect(markup).toContain("1つ選択");
    expect(markup).toContain("¥1,500 · 20分");
    expect(markup).toContain("現在ご利用いただけません");
    expect(markup).toContain("1つ以上お選びください。");
    // An option without a Japanese name keeps its data name, marked as Vietnamese.
    expect(markup).toContain('<span lang="vi" class="block font-medium">Phủ lì</span>');
  });

  it("labels a group without names generically, never by its code", () => {
    for (const locale of ["ja", "vi"] as const) {
      const markup = renderSite(
        <PublicServiceAddonPicker groups={groups} selectedOptionIds={[]} onToggle={vi.fn()} />,
        { locale },
      );
      expect(markup).not.toContain("NAIL_REMOVAL");
    }
    expect(
      renderSite(<PublicServiceAddonPicker groups={groups} selectedOptionIds={[]} onToggle={vi.fn()} />, { locale: "vi" }),
    ).toContain("Tùy chọn thêm");
  });
});
