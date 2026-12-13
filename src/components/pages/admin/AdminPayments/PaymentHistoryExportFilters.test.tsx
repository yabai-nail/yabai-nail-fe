// @vitest-environment jsdom
// QA: extra cases for the payment-history Excel export, beyond PaymentHistoryExport.test.tsx.
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ja from "../../../../../messages/ja.json";
import vi_ from "../../../../../messages/vi.json";

const service = vi.hoisted(() => ({
  createReportExport: vi.fn(),
  reportExportDownloadUrl: vi.fn(),
  exportStatus: vi.fn(),
  payments: vi.fn(),
  canRead: true,
  branchId: "branch-1" as string | null,
  timezone: "Asia/Tokyo",
}));
vi.mock("@/service", () => ({
  adminService: { createReportExport: service.createReportExport, reportExportDownloadUrl: service.reportExportDownloadUrl },
  useAdminBranch: () => ({ branchId: service.branchId }),
  useAdminBranchDetail: () => ({ data: { id: "branch-1", name: "HIRO", timezone: service.timezone } }),
  useAdminPermission: () => service.canRead,
  useAdminPayments: (branchId: string | null, query: unknown) => { service.payments(branchId, query); return { data: { items: [] }, isLoading: false, mutate: vi.fn() }; },
  useAdminReportExport: (exportId: string | null) => service.exportStatus(exportId),
}));
vi.mock("@/lib/app-toast", () => ({ notifySuccess: vi.fn() }));
vi.mock("@/components/blocks/admin/AdminPageLayout", () => ({ AdminPageLayout: ({ children }: { children: ReactNode }) => <main>{children}</main> }));
// HeroUI's Select is not drivable in jsdom; a native select keeps the same value/onChange contract.
vi.mock("@/components/blocks/admin/AdminSelectField", () => ({
  AdminSelectField: ({ label, value, options, onChange }: { label: string; value: string; options: ReadonlyArray<{ value: string; label: string }>; onChange: (value: string) => void }) =>
    <select aria-label={label} data-testid="method" value={value} onChange={(event) => onChange(event.target.value)}>{options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select>,
}));
import { PaymentHistoryScreen } from "./PaymentHistoryScreen";

const catalogues = { vi: vi_, ja } as const;
function show(locale: keyof typeof catalogues = "vi") {
  render(<NextIntlClientProvider locale={locale} messages={catalogues[locale]} timeZone="Asia/Tokyo"><PaymentHistoryScreen /></NextIntlClientProvider>);
}
const exportButton = (locale: keyof typeof catalogues = "vi") => screen.getByRole("button", { name: catalogues[locale].admin.payments.history.exportExcel });
const queued = { exportId: "export-1", status: "QUEUED", expiresAt: "2026-12-14T00:00:00.000Z" };
const lastList = () => service.payments.mock.lastCall?.[1] as Record<string, unknown>;
// What actually goes over the wire: undefined keys are dropped by JSON.
const wire = (value: unknown) => JSON.parse(JSON.stringify(value));

beforeEach(() => {
  service.canRead = true;
  service.branchId = "branch-1";
  service.timezone = "Asia/Tokyo";
  service.exportStatus.mockReturnValue({ data: undefined, mutate: vi.fn() });
  service.createReportExport.mockResolvedValue(queued);
});
afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe("export sends exactly the list's filters", () => {
  it("with no filters set: only branchId, no limit, no empty strings", async () => {
    show();
    fireEvent.click(exportButton());
    await waitFor(() => expect(service.createReportExport).toHaveBeenCalledTimes(1));
    expect(wire(service.createReportExport.mock.calls[0][0])).toEqual({ reportType: "PAYMENT_HISTORY", format: "XLSX", locale: "vi", filters: { branchId: "branch-1" } });
    expect(lastList().limit).toBe(100); // the list's page cap is not sent to the export
  });

  it("includes the method filter, and every filter equals the list query", async () => {
    show();
    fireEvent.change(screen.getByTestId("method"), { target: { value: "PAYPAY" } });
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "0901" } });
    fireEvent.change(screen.getByLabelText(vi_.admin.payments.history.fromDate), { target: { value: "2026-12-01" } });
    fireEvent.click(exportButton());
    await waitFor(() => expect(service.createReportExport).toHaveBeenCalledTimes(1));
    const { filters } = service.createReportExport.mock.calls[0][0];
    const list = { ...lastList(), limit: undefined };
    expect(wire(filters)).toEqual({ branchId: "branch-1", method: "PAYPAY", q: "0901", from: "2026-12-01T00:00:00+09:00" });
    expect(wire(filters)).toEqual(wire({ branchId: "branch-1", ...list }));
  });

  it("uses the branch's own timezone for the day bounds, like the list", async () => {
    service.timezone = "Asia/Ho_Chi_Minh";
    show();
    fireEvent.change(screen.getByLabelText(vi_.admin.payments.history.toDate), { target: { value: "2026-12-13" } });
    fireEvent.click(exportButton());
    await waitFor(() => expect(service.createReportExport).toHaveBeenCalledTimes(1));
    // End of 13/12 in Ho Chi Minh (UTC+7) is the exclusive bound 14/12 00:00 +07:00, like the list.
    expect(service.createReportExport.mock.calls[0][0].filters.to).toBe("2026-12-14T00:00:00+07:00");
    expect(service.createReportExport.mock.calls[0][0].filters.to).toBe(lastList().to);
  });

  it("after Clear filters, the export goes back to the branch only", async () => {
    show();
    fireEvent.change(screen.getByTestId("method"), { target: { value: "CASH" } });
    fireEvent.click(screen.getByRole("button", { name: vi_.admin.payments.history.clearFilters }));
    fireEvent.click(exportButton());
    await waitFor(() => expect(service.createReportExport).toHaveBeenCalledTimes(1));
    expect(wire(service.createReportExport.mock.calls[0][0].filters)).toEqual({ branchId: "branch-1" });
  });

  it("asks for the file in the console's language (ja)", async () => {
    show("ja");
    fireEvent.click(exportButton("ja"));
    await waitFor(() => expect(service.createReportExport).toHaveBeenCalledTimes(1));
    expect(service.createReportExport.mock.calls[0][0].locale).toBe("ja");
  });
});

describe("export availability and errors", () => {
  it("is disabled with no branch selected", () => {
    service.branchId = null;
    show();
    expect((exportButton() as HTMLButtonElement).disabled).toBe(true);
  });

  it("is not offered at all without payment.read.branch", () => {
    service.canRead = false;
    show();
    expect(screen.queryByRole("button", { name: vi_.admin.payments.history.exportExcel })).toBeNull();
    expect(service.createReportExport).not.toHaveBeenCalled();
  });

  it.each([
    { code: "VALIDATION_FAILED", status: 422, locale: "vi" as const },
    { code: "VALIDATION_FAILED", status: 422, locale: "ja" as const },
    { code: "FORBIDDEN", status: 403, locale: "vi" as const },
  ])("shows the translated $code ($status) refusal in $locale, not the raw API message", async ({ code, status, locale }) => {
    service.createReportExport.mockRejectedValue(Object.assign(new Error("Loai bao cao khong hop le."), { code, status }));
    show(locale);
    fireEvent.click(exportButton(locale));
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toBe((catalogues[locale].admin.apiErrors as Record<string, string>)[code]);
    expect(alert.textContent).not.toContain("khong hop le");
  });

  it("names a failed file's reason (scope refusal)", async () => {
    service.exportStatus.mockImplementation((id: string | null) => ({ data: id ? { exportId: id, status: "FAILED", errorCode: "REPORT_SCOPE_FORBIDDEN" } : undefined, mutate: vi.fn() }));
    show();
    fireEvent.click(exportButton());
    expect((await screen.findByRole("alert")).textContent).toBe(vi_.admin.dashboard.overview.export.failedScope);
    expect(screen.queryByRole("button", { name: vi_.admin.payments.history.getLink })).toBeNull();
  });

  it("does not offer a download link before the file is READY", async () => {
    service.exportStatus.mockImplementation((id: string | null) => ({ data: id ? { exportId: id, status: "RUNNING" } : undefined, mutate: vi.fn() }));
    show();
    fireEvent.click(exportButton());
    await screen.findByText(new RegExp(vi_.admin.payments.history.exportLine.split("{")[0]));
    expect(screen.queryByRole("button", { name: vi_.admin.payments.history.getLink })).toBeNull();
    expect(service.reportExportDownloadUrl).not.toHaveBeenCalled();
  });
});
