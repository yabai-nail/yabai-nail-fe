import { describe, expect, it } from "vitest";
import { generateMetadata } from "./page";

const metadataFor = (locale: string) => generateMetadata({ params: Promise.resolve({ locale }) } as never);

describe("services metadata", () => {
  it("keeps the vi title and description and points each locale at its own URL", async () => {
    const vi = await metadataFor("vi");
    expect(vi.title).toEqual({ absolute: "Bảng giá dịch vụ — YABAI Nail Studio" });
    expect(vi.description).toBe("Giá và thời gian của từng dịch vụ tại YABAI. Chọn chi nhánh và dịch vụ để đặt lịch.");
    expect(vi.alternates).toEqual({
      canonical: "/vi/services",
      languages: { ja: "/ja/services", vi: "/vi/services", "x-default": "/services" },
    });
    expect(vi.openGraph).toMatchObject({ locale: "vi_VN", url: "/vi/services" });
  });

  it("titles the ja page in Japanese", async () => {
    const ja = await metadataFor("ja");
    expect(ja.title).toEqual({ absolute: "メニュー・料金｜YABAI Nail Studio" });
    expect(ja.description).toBe("YABAIの各メニューの料金と所要時間をご案内します。店舗とメニューを選んでご予約ください。");
    expect(ja.alternates?.canonical).toBe("/ja/services");
    expect(ja.openGraph).toMatchObject({ locale: "ja_JP", url: "/ja/services" });
  });

  it("returns nothing for a value that is not a site locale", async () => {
    expect(await metadataFor("xx")).toEqual({});
  });
});
