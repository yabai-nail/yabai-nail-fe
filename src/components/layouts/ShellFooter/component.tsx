import type { ReactNode } from "react";
import { Link } from "@/i18n/site/navigation";
import { BrandMark } from "@/components/brand/BrandMark";
import { BranchFacts, ButtonLink, LanguageSwitcher, Skeleton, SiteWrap } from "@/components/site";
import type { SiteBranch } from "@/components/site/data";

export type ShellFooterLink = {
  readonly id: string;
  readonly href: string;
  readonly label: string;
};

/** The branches column: skeletons while loading; left out when empty or failed. */
export type ShellFooterBranches =
  | { readonly status: "loading" }
  | { readonly status: "ready"; readonly branches: ReadonlyArray<SiteBranch> }
  | { readonly status: "hidden" };

export type ShellFooterData = {
  readonly brand: string;
  /** The logo link's name, e.g. "YABAI — Trang chủ". */
  readonly homeLabel: string;
  /** Row 1, the booking close. Left out on /booking/*. */
  readonly showClose: boolean;
  /** A rich message: the ja value marks its phrases with `<ph>` (plan section 8). */
  readonly closeTitle: ReactNode;
  readonly closeLine: string;
  readonly bookingHref: string;
  readonly bookingLabel: string;
  readonly description: string;
  readonly pagesLabel: string;
  readonly pages: ReadonlyArray<ShellFooterLink>;
  readonly branchesLabel: string;
  readonly branches: ShellFooterBranches;
  readonly infoLabel: string;
  readonly info: ReadonlyArray<ShellFooterLink>;
  readonly copyright: string;
};

export type ShellFooterProps = {
  readonly props: ShellFooterData;
};

const FooterLinks = ({ links }: { readonly links: ReadonlyArray<ShellFooterLink> }) => (
  <ul className="site-foot-links">
    {links.map((link) => (
      <li key={link.id}>
        <Link href={link.href} className="site-navword site-footword">
          <span className="site-navword-text">{link.label}</span>
        </Link>
      </li>
    ))}
  </ul>
);

/**
 * Draw the customer footer (design.md section 7.1, critique item 14): row 1
 * is the booking close, a centred band with the heading, one line and the
 * button (the logo stays the only wordmark); row 2 is the directory (brand,
 * pages, branches, legal pages) and the legal row. Content height.
 */
export const _ShellFooter = ({ props }: ShellFooterProps) => {
  const branches = props.branches;
  return (
    <footer className="closing site-closing" data-close={props.showClose ? "" : undefined}>
      {props.showClose ? (
        // A centred band on --surface-secondary. Under 640 the action bar is the
        // call to action, so the close shows no button of its own (critique item 14).
        <div className="site-close">
          <SiteWrap className="site-close-wrap">
            <h2 className="t-h1 site-close-title">{props.closeTitle}</h2>
            <p className="t-lead site-close-line">{props.closeLine}</p>
            <ButtonLink href={props.bookingHref} className="site-btn--lg site-close-book max-sm:hidden">
              {props.bookingLabel}
            </ButtonLink>
          </SiteWrap>
        </div>
      ) : null}

      <div className="site-directory">
        <SiteWrap>
          <div className="site-dir-grid" data-branches={branches.status === "hidden" ? undefined : ""}>
            <div className="site-dir-brand">
              <Link href="/" aria-label={props.homeLabel} className="site-header-logo">
                <BrandMark className="h-14" />
              </Link>
              <p className="t-body site-dir-line">{props.description}</p>
            </div>

            <nav aria-label={props.pagesLabel} className="site-dir-pages">
              <p className="t-label site-dir-label">{props.pagesLabel}</p>
              <FooterLinks links={props.pages} />
            </nav>

            {branches.status === "hidden" ? null : (
              <div className="site-dir-branches" aria-busy={branches.status === "loading" ? true : undefined}>
                <p className="t-label site-dir-label">{props.branchesLabel}</p>
                <div className="site-dir-branch-list">
                  {branches.status === "loading" ? (
                    <>
                      <Skeleton shape="lines" lines={3} className="t-body" />
                      <Skeleton shape="lines" lines={3} className="t-body" />
                    </>
                  ) : (
                    branches.branches.map((branch) => <BranchFacts key={branch.id} branch={branch} variant="compact" />)
                  )}
                </div>
              </div>
            )}

            <nav aria-label={props.infoLabel} className="site-dir-info">
              <p className="t-label site-dir-label">{props.infoLabel}</p>
              <FooterLinks links={props.info} />
              {/* Both languages, after the legal links, at every width. */}
              <LanguageSwitcher variant="footer" />
            </nav>

            <p className="t-small site-legal">{props.copyright}</p>
          </div>
        </SiteWrap>
      </div>
    </footer>
  );
};

export const meta = { world: "pure", domain: "shell" } as const;
