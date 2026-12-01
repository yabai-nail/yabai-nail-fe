import { Inter, Playfair_Display } from "next/font/google";

// Shared by the two root layouts, (admin)/layout.tsx and (site)/[locale]/layout.tsx.
// Moved verbatim from the old src/app/layout.tsx (site-i18n plan section 2.4, plan A).

export const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin", "vietnamese"],
  display: "swap",
});

export const playfairDisplay = Playfair_Display({
  variable: "--font-playfair-display",
  subsets: ["latin", "vietnamese"],
  style: ["normal", "italic"],
  display: "swap",
});
