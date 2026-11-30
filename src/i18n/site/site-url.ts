/**
 * The site's absolute origin, for metadataBase, canonical and hreflang URLs,
 * Open Graph and the sitemap (plan section 2.5, owner default Q-1):
 * NEXT_PUBLIC_SITE_URL, else Vercel's production host, else localhost.
 */
export function siteOrigin(env: Readonly<Record<string, string | undefined>> = process.env): URL {
  const candidates = [
    env.NEXT_PUBLIC_SITE_URL,
    env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${env.VERCEL_PROJECT_PRODUCTION_URL}` : undefined,
  ];
  for (const candidate of candidates) {
    if (!candidate?.trim()) continue;
    try {
      return new URL(new URL(candidate.trim()).origin);
    } catch {
      // An unreadable value falls through to the next source.
    }
  }
  return new URL("http://localhost:3000");
}
