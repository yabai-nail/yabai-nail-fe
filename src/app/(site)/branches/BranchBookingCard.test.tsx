import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import type { SiteBranch, SiteSalon } from "@/components/site/data";
import { BranchBookingCard } from "./BranchBookingCard";

const branch: SiteBranch = {
  id: "branch-tenjin", name: "天神店", address: "天神2丁目3-10 天神パインクレスト 901号",
  timezone: "Asia/Tokyo", phone: "050-6872-5942", accessNote: "駅から徒歩3分", imageUrl: null,
};
const salon: SiteSalon = {
  hours: { open: "10:00", close: "20:00", lastBooking: "19:00" },
  amenities: ["Wi-Fi", "Đồ uống"], payments: ["Tiền mặt", "PayPay"],
};

describe("BranchBookingCard", () => {
  it("shows real branch facts with booking, telephone and external map links", () => {
    const markup = renderToStaticMarkup(<BranchBookingCard branch={branch} salon={salon} />);
    expect(markup).toContain('href="/booking/services?branchId=branch-tenjin"');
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
    const markup = renderToStaticMarkup(<BranchBookingCard branch={branch} salon={null} />);
    expect(markup).toContain(branch.address);
    expect(markup).toContain("/booking/services?branchId=branch-tenjin");
    expect(markup).not.toContain("Giờ mở cửa");
    expect(markup).not.toContain("Tiện ích");
    expect(markup).not.toContain("Thanh toán");
  });

  it("shows a real photo when available and puts facts before it in reading order", () => {
    const markup = renderToStaticMarkup(<BranchBookingCard branch={{ ...branch, imageUrl: "/branch.webp" }} salon={salon} />);
    expect(markup).toContain('alt="Chi nhánh 天神店"');
    expect(markup.indexOf("Giờ mở cửa")).toBeLessThan(markup.indexOf("<img"));
  });

  it("announces loading while keeping the branch contacts available", () => {
    const markup = renderToStaticMarkup(<BranchBookingCard branch={branch} />);
    expect(markup).toContain('aria-busy="true"');
    expect(markup).toContain('role="status"');
    expect(markup).toContain(branch.address);
  });
});
