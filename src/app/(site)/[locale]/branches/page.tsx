import type { Metadata } from "next";

import { BranchesView } from "./branches-view";

export const metadata: Metadata = {
  title: "Chi nhánh — YABAI Nail Studio",
  description: "Địa chỉ, giờ mở cửa và cách đặt lịch tại từng chi nhánh YABAI ở Fukuoka.",
};

export default function BranchesRoute() {
  return <BranchesView />;
}
