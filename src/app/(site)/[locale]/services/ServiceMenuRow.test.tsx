import { renderSite } from "@/components/site/test-utils";
import { describe, expect, it } from "vitest";

import type { SiteService } from "@/components/site/data";
import { ServiceMenuRow } from "./ServiceMenuRow";

const VIETNAMESE = /[ăâđêôơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/i;

const service: SiteService = {
  id: "service-1", branchId: "branch-1", name: "マグネットネイル",
  price: 7980, durationMinutes: 90, warrantyDays: 7,
  highlights: ["パーツ4個無料", "カラー変更可能"],
  imageUrl: "/service.webp", sale: { price: 6980, endsAt: null },
};

describe("ServiceMenuRow", () => {
  it("shows all Japanese highlights, duration, warranty and sale with a named booking link", () => {
    const markup = renderSite(<ServiceMenuRow service={service} />);
    expect(markup).toContain('lang="ja"');
    for (const highlight of service.highlights) expect(markup).toContain(highlight);
    expect(markup).toContain("90 phút");
    expect(markup).toContain("bảo hành 7 ngày");
    expect(markup).toContain("¥6.980");
    expect(markup).toContain("¥7.980");
    expect(markup).toContain('href="/vi/booking?branchId=branch-1&amp;serviceId=service-1"');
    expect(markup).toContain('aria-label="Đặt lịch マグネットネイル"');
    expect(markup).toContain('alt="Ảnh dịch vụ マグネットネイル"');
  });

  it("loads the photo lazily by default and eagerly for the first row, the LCP (review R2-1)", () => {
    expect(renderSite(<ServiceMenuRow service={service} />)).toContain('loading="lazy"');
    const first = renderSite(<ServiceMenuRow service={service} eager />);
    expect(first).toContain('loading="eager"');
    expect(first).not.toContain('loading="lazy"');
  });

  it("renders the row in Japanese with /ja links and no Vietnamese", () => {
    const markup = renderSite(<ServiceMenuRow service={service} />, { locale: "ja" });
    expect(markup).toContain("90分");
    expect(markup).toContain("7日間保証");
    expect(markup).toContain("¥6,980");
    expect(markup).toContain(">予約する<");
    expect(markup).toContain('aria-label="マグネットネイルを予約する"');
    expect(markup).toContain('alt="メニュー「マグネットネイル」の写真"');
    expect(markup).toContain('href="/ja/booking?branchId=branch-1&amp;serviceId=service-1"');
    expect(markup).not.toMatch(VIETNAMESE);
    expect(markup).not.toMatch(/undefined|NaN/);
  });

  it("keeps booking available without a photo, highlights or warranty", () => {
    const markup = renderSite(<ServiceMenuRow service={{ ...service, imageUrl: null, highlights: [], warrantyDays: 0, sale: null }} />);
    expect(markup).not.toContain("<img");
    expect(markup).not.toContain("bảo hành");
    expect(markup).not.toContain("<ul");
    expect(markup).toContain("Đặt lịch");
    expect(markup).toContain("¥7.980");
  });
});
