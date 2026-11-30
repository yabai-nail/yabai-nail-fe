import type { Metadata } from "next";
import { inter, playfairDisplay } from "../fonts";
import { AppProviders } from "../providers";
import "../globals.css";

const DEFAULT_LOCALE = "vi";
const DEFAULT_MESSAGES: Record<string, unknown> = {};

export const metadata: Metadata = {
  title: "YABAI Nail Studio",
  description: "Chăm sóc, thiết kế móng và đặt lịch tại YABAI.", // i18n-check: allow the old root layout's metadata, moved here unchanged (site-i18n plan A)
  applicationName: "YABAI Nail Studio",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang={DEFAULT_LOCALE}
      suppressHydrationWarning
      className={`${inter.variable} ${playfairDisplay.variable} h-full antialiased`}
    >
      <body className="min-h-full">
        <AppProviders locale={DEFAULT_LOCALE} messages={DEFAULT_MESSAGES}>
          {children}
        </AppProviders>
      </body>
    </html>
  );
}
