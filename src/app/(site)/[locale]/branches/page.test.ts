import { describe, expect, it } from "vitest";
import { generateMetadata } from "./page";

const metadataFor = (locale: string) => generateMetadata({ params: Promise.resolve({ locale }) } as never);

describe("branches metadata", () => {
  it("keeps the vi title and description", async () => {
    const vi = await metadataFor("vi");
    expect(vi.title).toEqual({ absolute: "Chi nhánh — YABAI Nail Studio" });
    expect(vi.description).toBe("Địa chỉ, giờ mở cửa và cách đặt lịch tại từng chi nhánh YABAI ở Fukuoka.");
    expect(vi.alternates?.canonical).toBe("/vi/branches");
  });

  it("titles the ja page in Japanese with the language pair", async () => {
    const ja = await metadataFor("ja");
    expect(ja.title).toEqual({ absolute: "店舗｜YABAI Nail Studio" });
    expect(ja.description).toBe("福岡にあるYABAI各店舗の住所、営業時間、ご予約方法をご案内します。");
    expect(ja.alternates).toEqual({
      canonical: "/ja/branches",
      languages: { ja: "/ja/branches", vi: "/vi/branches", "x-default": "/branches" },
    });
  });

  it("returns nothing for a value that is not a site locale", async () => {
    expect(await metadataFor("xx")).toEqual({});
  });
});
