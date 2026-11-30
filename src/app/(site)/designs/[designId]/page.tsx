import type { Metadata } from "next";

import { DesignDetailView } from "./design-detail-view";

export const metadata: Metadata = {
  title: "Mẫu nail — YABAI Nail Studio",
  description: "Xem ảnh mẫu nail, giá tham khảo và dịch vụ phù hợp tại YABAI.",
};

export default async function DesignDetailRoute(props: { params: Promise<{ designId: string }> }) {
  const { designId } = await props.params;
  return <DesignDetailView designId={designId} />;
}
