import { AdminSalesReports } from "@/components/pages/admin/AdminSalesReports";

export default async function AdminSalesReportsPage({
  searchParams,
}: Readonly<{
  searchParams: Promise<{ status?: string | string[] }>;
}>) {
  const { status } = await searchParams;
  const initialStatus = typeof status === "string" ? status : Array.isArray(status) ? status[0] : undefined;
  return <AdminSalesReports key={initialStatus ?? ""} initialStatus={initialStatus} />;
}
