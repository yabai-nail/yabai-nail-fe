import type { Metadata } from "next";
import { Suspense } from "react";

import { DesignsLoading, DesignsView } from "./designs-view";

export const metadata: Metadata = {
  title: "Mẫu nail — YABAI Nail Studio",
  description: "Mẫu nail tại YABAI kèm giá tham khảo. Chọn mẫu bạn thích rồi đặt lịch.",
};

export default function DesignsRoute() {
  return <Suspense fallback={<DesignsLoading />}><DesignsView /></Suspense>;
}
