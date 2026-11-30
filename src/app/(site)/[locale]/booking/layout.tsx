import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "Đặt lịch — YABAI Nail Studio",
};

export default function BookingLayout({ children }: { children: ReactNode }) {
  return children;
}
