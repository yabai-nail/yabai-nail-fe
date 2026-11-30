import Link from "next/link";
import { BrandMark } from "@/components/brand/BrandMark";
import { BranchFacts, ButtonLink, Skeleton, SiteWrap } from "@/components/site";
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
  /** Row 1, the booking close. Left out on /booking/*. */
  readonly showClose: boolean;
  readonly closeTitle: string;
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
 * Draw the customer footer (design.md section 7.1): row 1 is the booking
 * close with the name moment `YABAI` across the wrap; row 2 is the
 * directory (brand, pages, branches, legal pages) and the legal row.
 */
export const _ShellFooter = ({ props }: ShellFooterProps) => {
  const branches = props.branches;
  return (
    <footer className="closing site-closing" data-close={props.showClose ? "" : undefined}>
      {props.showClose ? (
        <div className="close-word site-close">
          <SiteWrap className="site-close-wrap">
            <div className="site-close-head">
              <div>
                <h2 className="t-h2">{props.closeTitle}</h2>
                <p className="t-lead site-close-line">{props.closeLine}</p>
              </div>
              <ButtonLink href={props.bookingHref} block className="site-close-book">
                {props.bookingLabel}
              </ButtonLink>
            </div>
            <div className="site-close-moment">
              <span aria-hidden="true" className="t-moment">
                {props.brand}
              </span>
            </div>
          </SiteWrap>
        </div>
      ) : null}

      <div className="site-directory">
        <SiteWrap>
          <div className="site-dir-grid" data-branches={branches.status === "hidden" ? undefined : ""}>
            <div className="site-dir-brand">
              <Link href="/" aria-label={`${props.brand} — Trang chủ`} className="site-header-logo">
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
            </nav>

            <p className="t-small site-legal">{props.copyright}</p>
          </div>
        </SiteWrap>
      </div>
    </footer>
  );
};

export const meta = { world: "pure", domain: "shell" } as const;
