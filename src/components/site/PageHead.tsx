import type { ReactNode } from "react";
import { SiteWrap } from "./Section";

/**
 * Inner-page head: an optional 14 px notice line, an optional .t-label
 * eyebrow (the booking step line, the legal brand line), the h1, the lead,
 * then the controls (BranchSwitcher, filter chips). Paddings: --site-padt
 * minus 24 above, 48 below. It renders its own wrap; place it in <main>.
 */
export function PageHead({
  title,
  lead,
  notice,
  eyebrow,
  children,
}: {
  title: ReactNode;
  lead?: ReactNode;
  notice?: ReactNode;
  eyebrow?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="site-pagehead">
      <SiteWrap>
        {notice ? <p className="t-small site-pagehead-notice">{notice}</p> : null}
        {eyebrow ? <p className="t-label site-pagehead-eyebrow">{eyebrow}</p> : null}
        <h1 className="t-h1">{title}</h1>
        {lead ? <div className="t-lead site-pagehead-lead measure">{lead}</div> : null}
        {children ? <div className="site-pagehead-controls">{children}</div> : null}
      </SiteWrap>
    </div>
  );
}
