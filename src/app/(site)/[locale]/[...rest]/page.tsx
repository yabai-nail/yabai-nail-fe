import { notFound } from "next/navigation";

/** Any unknown path under /<locale>/ gets the site's 404 inside the shell. */
export default function UnknownSiteRoute(): never {
  notFound();
}
