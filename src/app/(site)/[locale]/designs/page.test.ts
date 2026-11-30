import { describe, expect, it } from "vitest";
import { generateMetadata as detailMetadata } from "./[designId]/page";
import { generateMetadata as galleryMetadata } from "./page";

const galleryFor = (locale: string) => galleryMetadata({ params: Promise.resolve({ locale }) } as never);
const detailFor = (locale: string, designId: string) =>
  detailMetadata({ params: Promise.resolve({ locale, designId }) } as never);

describe("designs metadata", () => {
  it("keeps the vi gallery title and gives ja its own", async () => {
    const vi = await galleryFor("vi");
    expect(vi.title).toEqual({ absolute: "Mẫu nail — YABAI Nail Studio" });
    expect(vi.description).toBe("Mẫu nail tại YABAI kèm giá tham khảo. Chọn mẫu bạn thích rồi đặt lịch.");
    expect(vi.alternates?.canonical).toBe("/vi/designs");
    const ja = await galleryFor("ja");
    expect(ja.title).toEqual({ absolute: "ネイルデザイン｜YABAI Nail Studio" });
    expect(ja.alternates).toEqual({
      canonical: "/ja/designs",
      languages: { ja: "/ja/designs", vi: "/vi/designs", "x-default": "/designs" },
    });
  });

  it("keeps the vi detail title and description and canonicalises the design URL per locale", async () => {
    const vi = await detailFor("vi", "design-1");
    expect(vi.title).toEqual({ absolute: "Mẫu nail — YABAI Nail Studio" });
    expect(vi.description).toBe("Xem ảnh mẫu nail, giá tham khảo và dịch vụ phù hợp tại YABAI.");
    expect(vi.alternates?.canonical).toBe("/vi/designs/design-1");
    const ja = await detailFor("ja", "a b");
    expect(ja.title).toEqual({ absolute: "ネイルデザイン｜YABAI Nail Studio" });
    expect(ja.description).toBe("YABAIのネイルデザインの写真と参考価格、このデザインのメニューをご覧いただけます。");
    expect(ja.alternates?.canonical).toBe("/ja/designs/a%20b");
  });

  it("returns nothing for a value that is not a site locale", async () => {
    expect(await galleryFor("xx")).toEqual({});
    expect(await detailFor("xx", "design-1")).toEqual({});
  });
});
