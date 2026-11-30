import { readFileSync } from "node:fs";
import { join } from "node:path";
import { isValidElement, type ReactElement, type ReactNode } from "react";
import { renderSite } from "./test-utils";
import { describe, expect, it, vi } from "vitest";

import {
  AddressText,
  BranchFacts,
  BranchSwitcher,
  ButtonLink,
  DataText,
  EmptyState,
  ErrorState,
  NameList,
  PageHead,
  Photo,
  PriceTag,
  RuledRows,
  SITE_RICH_TAGS,
  SectionHead,
  ServiceName,
  SiteButton,
  SiteSection,
  Skeleton,
  TextLink,
  isOptimizableImage,
} from "./index";
import { createSiteTranslator } from "@/i18n/site/translator";
import type { SiteBranch } from "./data/model";

const API = "https://apiyabai.tedo.vn/api/v1";

const HAKATA: SiteBranch = {
  id: "bee49259",
  name: "博多店",
  address: "福岡県福岡市博多区博多駅南1-10-18-4F",
  timezone: "Asia/Tokyo",
  phone: "050-6872-5942",
  accessNote: "博多駅から徒歩3分",
  imageUrl: null,
};

/** Walks a rendered element tree (function components expanded) and collects matches. */
function collect(node: ReactNode, match: (element: ReactElement<Record<string, unknown>>) => boolean) {
  const found: ReactElement<Record<string, unknown>>[] = [];
  const visit = (current: ReactNode) => {
    if (Array.isArray(current)) return current.forEach(visit);
    if (!isValidElement<Record<string, unknown>>(current)) return;
    if (match(current)) found.push(current);
    if (typeof current.type === "function") {
      visit((current.type as (props: unknown) => ReactNode)(current.props));
    }
    visit(current.props.children as ReactNode);
  };
  visit(node);
  return found;
}

describe("site primitives", () => {
  describe("DataText", () => {
    it("sets lang=ja on Japanese data only", () => {
      expect(renderSite(<DataText text="博多店" />)).toBe('<span lang="ja">博多店</span>');
      expect(renderSite(<DataText text="Mẫu 29" as="p" className="t-name" />)).toBe(
        '<p class="t-name">Mẫu 29</p>',
      );
    });
  });

  // Critique item 24: an address breaks after 都道府県市区町村, never inside the block number.
  describe("AddressText", () => {
    it("keeps the trailing block number whole and offers breaks after the prefecture, city and ward", () => {
      expect(renderSite(<AddressText text="福岡県福岡市博多区博多駅南1-10-18-4F" />)).toBe(
        '福岡県<wbr/>福岡市<wbr/>博多区<wbr/>博多駅南<span class="site-nowrap">1-10-18-4F</span>',
      );
      expect(renderSite(<AddressText text="天神2丁目3-10 天神パインクレスト 901号" />)).toBe(
        '天神2丁目3-10 天神パインクレスト <span class="site-nowrap">901号</span>',
      );
    });

    it("leaves an address without a block number as it is", () => {
      expect(renderSite(<AddressText text="Thảo Điền" />)).toBe("Thảo Điền");
    });

    it("is what BranchFacts prints for the address", () => {
      const markup = renderSite(<BranchFacts branch={HAKATA} variant="compact" />);
      expect(markup).toContain('<span class="site-nowrap">1-10-18-4F</span>');
    });
  });

  describe("PriceTag", () => {
    it("shows yen in the Vietnamese format", () => {
      const markup = renderSite(<PriceTag price={10_980} />);
      expect(markup).toContain("¥10.980");
      expect(markup).not.toContain("giá gốc");
    });

    it("puts a sale price first, the original struck through, with a hidden giá gốc", () => {
      const markup = renderSite(<PriceTag price={10_980} sale={{ price: 8_980, endsAt: null }} />);
      expect(markup.indexOf("¥8.980")).toBeLessThan(markup.indexOf("¥10.980"));
      expect(markup).toMatch(/<s class="site-price-was"><span class="sr-only">giá gốc <\/span>¥10\.980<\/s>/);
    });

    it("prints the prefixes and the large size", () => {
      expect(renderSite(<PriceTag price={7_980} prefix="from" />)).toContain("từ </span>");
      const large = renderSite(<PriceTag price={7_980} prefix="indicative" size="lg" />);
      expect(large).toContain("Giá tham khảo </span>");
      expect(large).toContain('data-size="lg"');
    });
  });

  describe("isOptimizableImage", () => {
    it("is true only for the API's own media route", () => {
      expect(isOptimizableImage(`${API}/media/x/public-content`, API)).toBe(true);
      expect(isOptimizableImage(`${API}/media/x/public-content`, `${API}/`)).toBe(true);
      expect(isOptimizableImage(`${API}/media/x/public-content?sig=1`, API)).toBe(false);
      expect(isOptimizableImage(`${API}/branches`, API)).toBe(false);
      expect(isOptimizableImage("https://cdn.example.test/api/v1/media/x", API)).toBe(false);
    });

    it("is false for a relative legacy URL and for a local API", () => {
      expect(isOptimizableImage("/legacy.webp", API)).toBe(false);
      expect(isOptimizableImage("http://localhost:4000/api/v1/media/x/public-content", "http://localhost:4000/api/v1")).toBe(
        false,
      );
      expect(isOptimizableImage("http://192.168.1.20/api/v1/media/x", "http://192.168.1.20/api/v1")).toBe(false);
    });
  });

  describe("Photo", () => {
    it("optimises an API photo at the slot sizes, lazily, in a ratio frame", () => {
      vi.stubEnv("NEXT_PUBLIC_API_URL", API);
      const markup = renderSite(
        <Photo src={`${API}/media/x/public-content`} alt="Mẫu nail Mẫu 29" ratio="3/4" sizes="(min-width:1024px) 282px, 50vw" />,
      );
      vi.unstubAllEnvs();
      expect(markup).toContain("/_next/image?url=");
      expect(markup).toContain('data-ratio="3/4"');
      expect(markup).toContain('alt="Mẫu nail Mẫu 29"');
      expect(markup).toContain('sizes="(min-width:1024px) 282px, 50vw"');
      expect(markup).toContain('loading="lazy"');
      expect(markup).not.toContain("<a");
    });

    it("renders a legacy relative photo unoptimised", () => {
      const markup = renderSite(<Photo src="/legacy.webp" alt="Mẫu nail Legacy" ratio="1/1" sizes="96px" />);
      expect(markup).toContain('src="/legacy.webp"');
      expect(markup).not.toContain("/_next/image");
    });

    it("links a photograph with a label and marks a first-screen frame eager", () => {
      const markup = renderSite(
        <Photo src="/legacy.webp" alt="Mẫu nail Mẫu 29" ratio="3/4" sizes="25vw" href="/designs/d1" linkLabel="Xem mẫu 29" eager frame="parent" />,
      );
      expect(markup).toContain('href="/vi/designs/d1"');
      expect(markup).toContain('aria-label="Xem mẫu 29"');
      expect(markup).toContain('fetchPriority="high"');
      expect(markup).not.toContain('loading="lazy"');
      expect(markup).toContain('data-frame="parent"');
    });
  });

  describe("BranchSwitcher", () => {
    const hrefFor = (id: string) => `/services?branchId=${id}`;

    it("renders nothing for one branch or none", () => {
      expect(BranchSwitcher({ branches: [HAKATA], currentId: HAKATA.id, hrefFor, label: "Chi nhánh" })).toBeNull();
      expect(BranchSwitcher({ branches: [], currentId: null, hrefFor, label: "Chi nhánh" })).toBeNull();
    });

    it("links every branch and marks the current one", () => {
      const markup = renderSite(
        <BranchSwitcher
          branches={[HAKATA, { id: "a407", name: "天神店" }]}
          currentId="a407"
          hrefFor={hrefFor}
          label="Chi nhánh"
        />,
      );
      expect(markup).toContain('role="group"');
      expect(markup).toContain('aria-label="Chi nhánh"');
      expect(markup).toContain('href="/vi/services?branchId=bee49259"');
      expect(markup).toContain('<a aria-current="true" class="site-chip" href="/vi/services?branchId=a407">');
      expect(markup.match(/aria-current/g)).toHaveLength(1);
      expect(markup).toContain('<span lang="ja">天神店</span>');
    });
  });

  describe("ErrorState", () => {
    it("renders a secondary Thử lại button wired to onRetry", () => {
      const onRetry = vi.fn();
      const tree = ErrorState({ title: "Không tải được bảng giá.", onRetry });
      const [button] = collect(tree, (element) => element.type === SiteButton);
      expect(button.props.onClick).toBe(onRetry);
      expect(button.props.variant).toBe("secondary");

      const markup = renderSite(tree);
      expect(markup).toContain('role="status"');
      expect(markup).toContain('<button type="button" class="site-btn site-btn--secondary">Thử lại</button>'); // ui-check: allow asserted markup; the onClick is checked above
      expect(markup).toContain("Không tải được bảng giá.");
    });
  });

  describe("states", () => {
    it("renders static, hidden skeletons", () => {
      expect(renderSite(<Skeleton shape="photo" ratio="4/3" />)).toBe(
        '<span aria-hidden="true" data-ratio="4/3" class="site-skel site-skel--photo"></span>',
      );
      const lines = renderSite(<Skeleton shape="lines" lines={3} className="t-body" />);
      expect(lines.match(/site-skel--line/g)).toHaveLength(3);
      expect(lines).toContain('aria-hidden="true"');
    });

    it("renders an empty state with at most one link", () => {
      const markup = renderSite(
        <EmptyState
          title="Chi nhánh này chưa công bố bảng giá trực tuyến."
          action={{ href: "/branches", label: "Xem chi nhánh khác" }}
        />,
      );
      expect(markup).toContain('<p class="t-name">Chi nhánh này chưa công bố bảng giá trực tuyến.</p>');
      expect(markup.match(/<a /g)).toHaveLength(1);
      expect(markup).toContain('href="/vi/branches"');
    });
  });

  describe("layout", () => {
    it("sets the home screens, the alt tone and the busy status on a section", () => {
      const markup = renderSite(
        <SiteSection id="prices" labelledBy="prices-title" tone="alt" h={1} hm={2} busy>
          <p>x</p>
        </SiteSection>,
      );
      expect(markup).toContain('<section id="prices" aria-labelledby="prices-title" aria-busy="true" data-tone="alt"');
      expect(markup).toContain("--h:1;--ht:1;--hm:2");
      expect(markup).toContain('<div class="site-wrap wrap"><p role="status" class="sr-only">Đang tải…</p><p>x</p></div>');
    });

    it("renders a head with its heading id, lead and arrow link", () => {
      const markup = renderSite(
        <SectionHead id="visit-title" title="Chi nhánh và giờ mở cửa" lead="Địa chỉ." action={{ href: "/branches", label: "Xem tất cả chi nhánh" }} />,
      );
      expect(markup).toContain('<h2 id="visit-title" class="t-h2">Chi nhánh và giờ mở cửa</h2>');
      expect(markup).toContain('href="/vi/branches"');
      expect(markup).toContain("site-link-arrow");
    });

    // Critique item 11: the lead sits under the heading in the left column; the right column holds only the link.
    it("puts the lead under the heading and the link alone in its own column", () => {
      const markup = renderSite(
        <SectionHead id="visit-title" title="Chi nhánh và giờ mở cửa" lead="Địa chỉ." action={{ href: "/branches", label: "Xem tất cả chi nhánh" }} />,
      );
      expect(markup).toMatch(
        /^<div class="site-head"><div class="site-head-main"><h2 id="visit-title" class="t-h2">Chi nhánh và giờ mở cửa<\/h2><p class="t-lead site-head-lead">Địa chỉ\.<\/p><\/div><div class="site-head-action"><a /,
      );
      const bare = renderSite(<SectionHead id="t" title="Mẫu khác" />);
      expect(bare).toBe('<div class="site-head"><div class="site-head-main"><h2 id="t" class="t-h2">Mẫu khác</h2></div></div>');
    });

    it("renders one h1 in a page head", () => {
      const markup = renderSite(<PageHead title="Mẫu nail" lead="30 mẫu." eyebrow="Bước 1 trên 2" />);
      expect(markup.match(/<h1/g)).toHaveLength(1);
      expect(markup).toContain('<p class="t-label site-pagehead-eyebrow">Bước 1 trên 2</p>');
    });
  });

  describe("44 px action targets", () => {
    it("gives the SectionHead, EmptyState and BranchFacts action links the target class", () => {
      const head = renderSite(
        <SectionHead id="h" title="Mẫu khác" action={{ href: "/designs", label: "Xem tất cả mẫu" }} />,
      );
      expect(head).toMatch(/<a class="site-link site-nowrap site-target" href="\/vi\/designs">/);
      const empty = renderSite(
        <EmptyState title="Mẫu này không còn được hiển thị." action={{ href: "/designs", label: "Xem tất cả mẫu" }} />,
      );
      expect(empty).toMatch(/<a class="site-link site-target" href="\/vi\/designs">/);
      const facts = renderSite(<BranchFacts branch={HAKATA} salon={null} variant="panel" showBookingLink />);
      expect(facts.match(/site-link site-target/g)).toHaveLength(2);
    });

    // Review R-5: the address and phone links were 19 px tall in the footer, the phone menu and the panel.
    it("gives the BranchFacts address and phone links the target class in both variants", () => {
      for (const variant of ["compact", "panel"] as const) {
        const markup = renderSite(<BranchFacts branch={HAKATA} salon={null} variant={variant} />);
        expect(markup).toMatch(/<a href="https:\/\/www\.google\.com\/maps\/search\/[^"]*" lang="ja" class="site-link site-link--ink site-target"/);
        expect(markup).toMatch(/<a href="tel:05068725942" aria-label="Gọi 050-6872-5942" class="site-link site-link--ink site-target">/);
      }
    });

    it("makes the target class at least 44 px tall without changing the text size", () => {
      const css = readFileSync(join(process.cwd(), "src/app/(site)/[locale]/site.css"), "utf8");
      const rule = css.match(/\.site-shell \.site-target \{([^}]*)\}/)?.[1] ?? "";
      expect(rule).toMatch(/display:\s*inline-flex/);
      expect(rule).toMatch(/min-height:\s*44px/);
      expect(rule).not.toMatch(/font-size/);
    });
  });

  describe("links and buttons", () => {
    it("opens an external link in a new tab and says so", () => {
      const markup = renderSite(
        <TextLink href="https://www.google.com/maps/search/?api=1&query=x" external>
          Chỉ đường
        </TextLink>,
      );
      expect(markup).toContain('target="_blank"');
      expect(markup).toContain('rel="noopener noreferrer"');
      expect(markup).toContain("(mở trong thẻ mới)");
    });

    it("renders a tel: link as a plain anchor", () => {
      expect(renderSite(<TextLink href="tel:05068725942">050-6872-5942</TextLink>)).toContain(
        'href="tel:05068725942"',
      );
    });

    it("renders the primary and secondary button looks", () => {
      expect(renderSite(<ButtonLink href="/booking/services" block>Đặt lịch</ButtonLink>)).toContain(
        'class="site-btn site-btn--primary site-btn--block"',
      );
      expect(renderSite(<SiteButton type="submit" variant="secondary">Gửi</SiteButton>)).toContain(
        '<button type="submit" class="site-btn site-btn--secondary">',
      );
    });
  });

  describe("RuledRows", () => {
    it("tags Japanese titles and links the whole row by its title", () => {
      const markup = renderSite(
        <RuledRows
          rows={[
            {
              key: "s1",
              title: "💝【人気No.1】長さ出し10本",
              href: "/booking?branchId=b&serviceId=s1",
              ariaLabel: "Đặt lịch 💝【人気No.1】長さ出し10本",
              meta: "160 phút",
              aside: <PriceTag price={7_980} />,
            },
          ]}
        />,
      );
      expect(markup).toContain('lang="ja"');
      expect(markup).toContain('class="site-row-link"');
      expect(markup).toContain('href="/vi/booking?branchId=b&amp;serviceId=s1"');
      expect(markup).toContain("¥7.980");
    });
  });

  describe("BranchFacts", () => {
    it("shows the panel facts with links and the hours once loaded", () => {
      const markup = renderSite(
        <BranchFacts
          branch={HAKATA}
          salon={{ hours: { open: "09:00", close: "23:00", lastBooking: "22:00" }, amenities: ["WIFI"], payments: [] }}
          variant="panel"
          showBookingLink
        />,
      );
      expect(markup).toContain('<h3 class="t-name site-facts-name"><span lang="ja">博多店</span></h3>');
      expect(markup).toContain("Giờ mở cửa");
      expect(markup).toContain("09:00–23:00");
      expect(markup).toContain("Nhận lịch hẹn cuối lúc");
      expect(markup).toContain('href="tel:05068725942"');
      expect(markup).toContain("https://www.google.com/maps/search/?api=1&amp;query=");
      expect(markup).toContain('href="/vi/booking/services?branchId=bee49259"');
      expect(markup).toContain("Chỉ đường");
      expect(markup).not.toMatch(/undefined|null|NaN/);
    });

    it("shows a skeleton while the hours load and omits them when unavailable", () => {
      expect(renderSite(<BranchFacts branch={HAKATA} salon={undefined} variant="panel" />)).toContain(
        "site-skel--line",
      );
      const unavailable = renderSite(<BranchFacts branch={HAKATA} salon={null} variant="panel" />);
      expect(unavailable).not.toContain("Giờ mở cửa");
      expect(unavailable).not.toContain("site-skel");
    });

    it("keeps the compact variant to name, address and phone", () => {
      const markup = renderSite(<BranchFacts branch={{ ...HAKATA, phone: null }} variant="compact" />);
      expect(markup).toContain("博多店");
      expect(markup.replace(/<[^>]+>/g, "")).toContain("福岡県福岡市博多区博多駅南1-10-18-4F");
      expect(markup).not.toContain("tel:");
      expect(markup).not.toContain("Chỉ đường");
    });
  });

  // Site-i18n P-3: the same primitives on a ja page.
  describe("in Japanese", () => {
    const ja = (ui: ReactNode) => renderSite(ui, { locale: "ja" });
    const VIETNAMESE = /[ăâđêôơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/i;

    it("prints prices with a half-width ¥, the wave dash after a from-price, 参考価格 and 通常価格", () => {
      const plain = ja(<PriceTag price={10_980} />);
      expect(plain).toContain('<span class="site-price-amount">¥10,980</span>');
      expect(plain).not.toContain("￥");
      expect(ja(<PriceTag price={7_980} prefix="from" />)).toBe(
        '<span class="t-price"><span class="site-price-amount">¥7,980</span><span class="site-price-prefix">〜</span></span>',
      );
      expect(ja(<PriceTag price={7_980} prefix="indicative" />)).toContain(
        '<span class="site-price-prefix">参考価格 </span><span class="site-price-amount">¥7,980</span>',
      );
      const sale = ja(<PriceTag price={10_980} sale={{ price: 8_980, endsAt: null }} />);
      expect(sale).toContain('<span class="sr-only">通常価格 </span>¥10,980');
      expect(sale).toContain("¥8,980");
    });

    it("keeps the vi price markup exactly as before", () => {
      expect(renderSite(<PriceTag price={7_980} prefix="from" />)).toBe(
        '<span class="t-price"><span class="site-price-prefix">từ </span><span class="site-price-amount">¥7.980</span></span>',
      );
    });

    it("says （新しいタブで開きます） on an external link, 読み込み中… while busy and 再読み込み on an error", () => {
      expect(ja(<TextLink href="https://example.com" external>地図</TextLink>)).toContain(
        '<span class="sr-only"> （新しいタブで開きます）</span>',
      );
      expect(ja(<SiteSection busy><p>x</p></SiteSection>)).toContain('<p role="status" class="sr-only">読み込み中…</p>');
      expect(ja(<ErrorState title="料金表を読み込めませんでした。" onRetry={vi.fn()} />)).toContain(">再読み込み</button>"); // ui-check: allow asserted markup
    });

    it("tags Vietnamese data lang=vi and leaves Japanese data untagged", () => {
      expect(ja(<DataText text="Giảm 10%" />)).toBe('<span lang="vi">Giảm 10%</span>');
      expect(ja(<DataText text="博多店" />)).toBe("<span>博多店</span>");
      expect(ja(<ServiceName name="Sơn gel" textClassName="x" />)).toBe('<span class="x">Sơn gel</span>');
      const row = ja(<RuledRows rows={[{ key: "r", title: "Sơn gel", meta: "60分" }]} />);
      expect(row).toContain('<span class="site-row-title" lang="vi">');
    });

    it("draws the branch facts in Japanese with the salon's own data", () => {
      const markup = ja(
        <BranchFacts
          branch={HAKATA}
          salon={{ hours: { open: "09:00", close: "23:00", lastBooking: "22:00" }, amenities: [], payments: [] }}
          variant="panel"
          showBookingLink
        />,
      );
      expect(markup).toContain('<p class="t-body">営業時間 <span class="site-nowrap">09:00〜23:00</span></p>');
      expect(markup).toContain('<p class="t-body">最終受付 <span class="site-nowrap">22:00</span></p>');
      expect(markup).toContain('aria-label="050-6872-5942に電話をかける"');
      expect(markup).toContain('aria-label="博多店で予約する"');
      expect(markup).toContain(">この店舗で予約する<");
      expect(markup).toContain('aria-label="博多店の地図を見る（新しいタブで開きます）"');
      expect(markup).toContain(">地図を見る<");
      expect(markup).toContain('href="/ja/booking/services?branchId=bee49259"');
      expect(markup).toContain('<h3 class="t-name site-facts-name"><span>博多店</span></h3>');
      expect(markup.replace(/<[^>]+>/g, "")).not.toMatch(VIETNAMESE);
    });

    it("joins names the locale's way, each keeping its own lang", () => {
      expect(renderSite(<NameList names={["博多店", "天神店"]} />)).toBe('<span lang="ja">博多店</span> và <span lang="ja">天神店</span>');
      expect(ja(<NameList names={["博多店", "天神店", "Quận 1"]} />)).toBe("<span>博多店</span>、<span>天神店</span>、<span lang=\"vi\">Quận 1</span>");
      expect(ja(<NameList names={[]} />)).toBe("");
    });

    it("renders the ph, name and strong rich tags", () => {
      const t = createSiteTranslator("ja", "site.common");
      expect(t.has("city")).toBe(true);
      const ui = (
        <p>
          {SITE_RICH_TAGS.ph("福岡の")}
          {SITE_RICH_TAGS.name("Quận 1")}
          {SITE_RICH_TAGS.strong("YABAI")}
        </p>
      );
      expect(ja(ui)).toBe('<p><span class="site-ph">福岡の</span><span lang="vi">Quận 1</span><strong>YABAI</strong></p>');
      expect(renderSite(<p>{SITE_RICH_TAGS.name("博多店")}</p>)).toBe('<p><span lang="ja">博多店</span></p>');
    });
  });
});
