import type { ReactNode } from "react";
import { preconnect } from "react-dom";
import { ShellFooter } from "@/components/layouts/ShellFooter";
import { ActionBar, ShellNav } from "@/components/layouts/ShellNav";
import { CustomerAuthProvider } from "@/service";
import "./site.css";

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
      <div className="site-shell flex min-h-screen flex-col">
        <ShellNav />
        {children}
        <ShellFooter />
        <ActionBar />
      </div>
    </CustomerAuthProvider>
  );
}
