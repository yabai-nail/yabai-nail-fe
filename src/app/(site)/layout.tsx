import type { ReactNode } from "react";
import { Noto_Serif_JP } from "next/font/google";
import { preconnect } from "react-dom";
import { ShellFooter } from "@/components/layouts/ShellFooter";
import { ActionBar, ShellNav } from "@/components/layouts/ShellNav";
import { CustomerAuthProvider } from "@/service";
import "./site.css";

// The Japanese display voice (critique item 2): Noto Serif JP 500 and 600 for
// Japanese headings, kickers and the tategaki. No subsets and no preload: the
// Google CSS slices the font by unicode-range, so a page fetches only the
// glyph slices it uses. Scoped to the site through --site-font-jp-serif.
const jpSerif = Noto_Serif_JP({
  weight: ["500", "600"],
  display: "swap",
  preload: false,
  variable: "--site-font-jp-serif",
});

const apiOrigin = (() => {
  try {
    return new URL(process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api/v1").origin;
  } catch {
    return null;
  }
})();

export default function SiteLayout({ children }: Readonly<{ children: ReactNode }>) {
  // Every photo and the first data request come from the API origin (design.md A-12).
  if (apiOrigin) preconnect(apiOrigin, { crossOrigin: "anonymous" });

  // Customer sessions are scoped to the public site only. Mounting the
  // provider here rather than in the root providers keeps the admin console
  // from booting a customer refresh it will never use.
  return (
    <CustomerAuthProvider>
      <div className={`site-shell ${jpSerif.variable} flex min-h-screen flex-col`}>
        <ShellNav />
        {children}
        <ShellFooter />
        <ActionBar />
      </div>
    </CustomerAuthProvider>
  );
}
