import type { Metadata } from "next";
import { Suspense } from "react";

import { ServicesLoading, ServicesView } from "./services-view";

export const metadata: Metadata = {
  title: "Bảng giá dịch vụ — YABAI Nail Studio",
  description: "Giá và thời gian của từng dịch vụ tại YABAI. Chọn chi nhánh và dịch vụ để đặt lịch.",
};

export default function ServicesRoute() {
  return <Suspense fallback={<ServicesLoading />}><ServicesView /></Suspense>;
}
