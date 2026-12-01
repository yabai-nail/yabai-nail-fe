import { Link } from "@/i18n/site/navigation";
import { DataText } from "./DataText";
import type { SiteBranch } from "./data/model";
import type { Href } from "./types";

/**
 * A group of links to the existing ?branchId= parameter, one per branch; the
 * current one has aria-current="true" on brand-soft. Returns null for 0 or 1
 * branch. `hrefFor` is a function, so render it from client code.
 */
export function BranchSwitcher({
  branches,
  currentId,
  hrefFor,
  label,
}: {
  branches: ReadonlyArray<Pick<SiteBranch, "id" | "name">>;
  currentId: string | null;
  hrefFor: (branchId: string) => Href;
  label: string;
}) {
  if (branches.length <= 1) return null;
  return (
    <div role="group" aria-label={label} className="site-switch">
      <span aria-hidden="true" className="t-label site-switch-label">
        {label}
      </span>
      {branches.map((branch) => (
        <Link
          key={branch.id}
          href={hrefFor(branch.id)}
          aria-current={branch.id === currentId ? "true" : undefined}
          className="site-chip"
        >
          <DataText text={branch.name} />
        </Link>
      ))}
    </div>
  );
}
