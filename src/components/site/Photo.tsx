import Image from "next/image";
import { Link } from "@/i18n/site/navigation";
import type { Href, PhotoRatio } from "./types";

const DEFAULT_API = "http://localhost:4000/api/v1";

const isLocalHost = (hostname: string) =>
  hostname === "localhost" ||
  hostname.endsWith(".localhost") ||
  hostname.endsWith(".local") ||
  hostname === "0.0.0.0" ||
  hostname === "[::1]" ||
  /^127\./.test(hostname) ||
  /^10\./.test(hostname) ||
  /^192\.168\./.test(hostname) ||
  /^172\.(1[6-9]|2\d|3[01])\./.test(hostname);

/**
 * True when `src` is under `${API origin}${API path}/media/` with no query and
 * the API host is not local: exactly what `next.config.ts` lets the image
 * optimiser fetch. Next 16 refuses to optimise local IPs, so a localhost API
 * renders its photos unoptimised. `apiBase` defaults to NEXT_PUBLIC_API_URL.
 */
export function isOptimizableImage(src: string, apiBase: string = process.env.NEXT_PUBLIC_API_URL ?? DEFAULT_API): boolean {
  let api: URL;
  let image: URL;
  try {
    api = new URL(apiBase);
    image = new URL(src);
  } catch {
    return false;
  }
  if (isLocalHost(api.hostname)) return false;
  const mediaPath = `${api.pathname.replace(/\/$/, "")}/media/`;
  return image.origin === api.origin && image.pathname.startsWith(mediaPath) && image.search === "";
}

/**
 * The only way to render a photograph (design.md section 5.2): next/image
 * `fill` inside a square-cornered ratio frame on --surface-secondary. With
 * `href` it becomes a linked photograph that zooms 1.03 inside its frame.
 * `frame="parent"` fills a parent that sets the size (the hero strip).
 */
export function Photo({
  src,
  alt,
  ratio,
  sizes,
  href,
  linkLabel,
  eager,
  frame = "ratio",
  className,
}: {
  src: string;
  alt: string;
  ratio: PhotoRatio;
  sizes: string;
  href?: Href;
  linkLabel?: string;
  eager?: boolean;
  frame?: "ratio" | "parent";
  className?: string;
}) {
  const picture = (
    <span
      className={["site-photo", href ? null : className].filter(Boolean).join(" ")}
      data-ratio={frame === "ratio" ? ratio : undefined}
      data-frame={frame}
    >
      <Image
        src={src}
        alt={alt}
        fill
        sizes={sizes}
        unoptimized={!isOptimizableImage(src)}
        loading={eager ? "eager" : "lazy"}
        fetchPriority={eager ? "high" : undefined}
        decoding="async"
        className="site-photo-img"
      />
    </span>
  );

  if (!href) return picture;

  return (
    <Link
      href={href}
      aria-label={linkLabel}
      data-frame={frame}
      className={["site-photo-link", className].filter(Boolean).join(" ")}
    >
      {picture}
    </Link>
  );
}
