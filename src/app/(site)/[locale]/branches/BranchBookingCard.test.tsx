import { renderSite } from "@/components/site/test-utils";
import { describe, expect, it } from "vitest";

import type { SiteBranch, SiteSalon } from "@/components/site/data";
import { BranchBookingCard } from "./BranchBookingCard";

const branch: SiteBranch = {
  id: "branch-tenjin", name: "天神店", address: "天神2丁目3-10 天神パインクレスト 901号",
  timezone: "Asia/Tokyo", phone: "050-6872-5942", accessNote: "駅から徒歩3分", imageUrl: null,
};
const salon: SiteSalon = {
  hours: { open: "10:00", close: "20:00", lastBooking: "19:00" },
  amenities: ["WIFI", "REFRESHMENTS"], payments: ["CASH", "PAYPAY"],
};

describe("BranchBookingCard", () => {
  it("shows real branch facts with booking, telephone and external map links", () => {
    const markup = renderSite(<BranchBookingCard branch={branch} salon={salon} />);
    expect(markup).toContain('href="/vi/booking/services?branchId=branch-tenjin"');
    expect(markup).toContain("Đặt lịch ở chi nhánh này");
    expect(markup).toContain("天神店");
    expect(markup).toContain(branch.address);
    expect(markup).toContain('lang="ja"');
    expect(markup).toContain('href="tel:05068725942"');
    expect(markup).toContain("https://www.google.com/maps/search/?api=1&amp;query=");
    expect(markup).toContain('target="_blank"');
    expect(markup).toContain("10:00–20:00");
    expect(markup).toContain("19:00");
    expect(markup).toContain("Wi-Fi · Đồ uống");
    expect(markup).toContain("Tiền mặt · PayPay");
    expect(markup).not.toContain("Asia/Tokyo");
    expect(markup).not.toContain("<img");
  });

  it("keeps the address and booking link when salon facts are unavailable", () => {
    const markup = renderSite(<BranchBookingCard branch={branch} salon={null} />);
    expect(markup).toContain(branch.address);
    expect(markup).toContain("/booking/services?branchId=branch-tenjin");
    expect(markup).not.toContain("Giờ mở cửa");
    expect(markup).not.toContain("Tiện ích");
    expect(markup).not.toContain("Thanh toán");
  });

  it("shows a real photo when available and puts facts before it in reading order", () => {
    const markup = renderSite(<BranchBookingCard branch={{ ...branch, imageUrl: "/branch.webp" }} salon={salon} />);
    expect(markup).toContain('alt="Chi nhánh 天神店"');
    expect(markup.indexOf("Giờ mở cửa")).toBeLessThan(markup.indexOf("<img"));
  });

  it("renders the facts in Japanese with code labels, salon hours and /ja links", () => {
    const VIETNAMESE = /[ăâđêôơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/i;
    const markup = renderSite(<BranchBookingCard branch={{ ...branch, imageUrl: "/branch.webp" }} salon={salon} />, { locale: "ja" });
    expect(markup).toContain('href="/ja/booking/services?branchId=branch-tenjin"');
    expect(markup).toContain("この店舗で予約する");
    expect(markup).toContain("地図を見る");
    expect(markup).toContain("（新しいタブで開きます）");
    expect(markup).toContain("営業時間");
    expect(markup).toContain("10:00〜20:00");
    expect(markup).toContain("最終受付");
    expect(markup).toContain("設備・サービス");
    expect(markup).toContain("Wi-Fi · ドリンクサービス");
    expect(markup).toContain("お支払い方法");
    expect(markup).toContain("現金 · PayPay");
    expect(markup).toContain('alt="天神店の店舗写真"');
    expect(markup).not.toContain('lang="ja"');
    expect(markup).not.toMatch(VIETNAMESE);
    expect(markup).not.toMatch(/undefined|NaN|WIFI|CASH|href="\/vi/);
  });

  it("announces loading while keeping the branch contacts available", () => {
    const markup = renderSite(<BranchBookingCard branch={branch} />);
    expect(markup).toContain('aria-busy="true"');
    expect(markup).toContain('role="status"');
    expect(markup).toContain(branch.address);
  });
});
