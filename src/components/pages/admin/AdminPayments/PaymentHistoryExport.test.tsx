// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import messages from "../../../../../messages/vi.json";

const service = vi.hoisted(() => ({
  createReportExport: vi.fn(),
  reportExportDownloadUrl: vi.fn(),
  exportStatus: vi.fn(),
  payments: vi.fn(),
  canRead: true,
}));
vi.mock("@/service", () => ({
  adminService: { createReportExport: service.createReportExport, reportExportDownloadUrl: service.reportExportDownloadUrl },
  useAdminBranch: () => ({ branchId: "branch-1" }),
  useAdminBranchDetail: () => ({ data: { id: "branch-1", name: "HIRO", timezone: "Asia/Tokyo" } }),
  useAdminPermission: () => service.canRead,
  useAdminPayments: service.payments,
  useAdminReportExport: (exportId: string | null) => service.exportStatus(exportId),
}));
vi.mock("@/lib/app-toast", () => ({ notifySuccess: vi.fn() }));
vi.mock("@/components/blocks/admin/AdminPageLayout", () => ({ AdminPageLayout: ({ children }: { children: ReactNode }) => <main>{children}</main> }));
import { PaymentHistoryScreen } from "./PaymentHistoryScreen";

function show() {
  render(<NextIntlClientProvider locale="vi" messages={messages} timeZone="Asia/Tokyo"><PaymentHistoryScreen /></NextIntlClientProvider>);
}
const exportButton = () => screen.getByRole("button", { name: /Xuất Excel/ });

beforeEach(() => {
  service.canRead = true;
  service.payments.mockReturnValue({ data: { items: [] }, isLoading: false, mutate: vi.fn() });
  service.exportStatus.mockReturnValue({ data: undefined, mutate: vi.fn() });
});
afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe("payment history summary", () => {
  it.each([
    { isLoading: true, data: undefined },
    { isLoading: false, data: { items: [] }, error: new Error("failed") },
  ])("shows placeholders until the list loads successfully", (result) => {
    service.payments.mockReturnValue(result);
    show();
    expect(screen.getAllByText("\u2014")).toHaveLength(4);
  });

  it("shows zero totals for a successfully loaded empty list", () => {
    show();
    expect(screen.getByText("0")).toBeTruthy();
    expect(screen.getAllByText("\u00a50")).toHaveLength(3);
  });
});

describe("payment history Excel export", () => {
  it("queues PAYMENT_HISTORY with exactly the list's current filters", async () => {
    service.createReportExport.mockResolvedValue({ exportId: "export-1", status: "QUEUED", expiresAt: "2026-12-14T00:00:00.000Z" });
    show();
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "  Tâm " } });
    fireEvent.change(screen.getByLabelText("Từ ngày"), { target: { value: "2026-12-01" } });
    fireEvent.change(screen.getByLabelText("Đến ngày"), { target: { value: "2026-12-13" } });
    fireEvent.click(exportButton());
    await waitFor(() => expect(service.createReportExport).toHaveBeenCalledTimes(1));
    const listQuery = service.payments.mock.lastCall?.[1] as Record<string, unknown>;
    const { filters, ...rest } = service.createReportExport.mock.calls[0][0];
    expect(rest).toEqual({ reportType: "PAYMENT_HISTORY", format: "XLSX", locale: "vi" });
    expect(filters).toEqual({ branchId: "branch-1", q: "Tâm", from: "2026-12-01T00:00:00+09:00", to: "2026-12-14T00:00:00+09:00" });
    expect(filters).toEqual({ branchId: "branch-1", q: listQuery.q, from: listQuery.from, to: listQuery.to });
    expect(await screen.findByText(/Xuất file: /)).toBeTruthy();
    expect(service.exportStatus).toHaveBeenLastCalledWith("export-1");
  });

  it("offers the download link once the file is ready", async () => {
    service.createReportExport.mockResolvedValue({ exportId: "export-1", status: "QUEUED", expiresAt: "2026-12-14T00:00:00.000Z" });
    service.reportExportDownloadUrl.mockResolvedValue({ signedUrl: "https://files.example/export-1.xlsx" });
    service.exportStatus.mockImplementation((id: string | null) => ({ data: id ? { exportId: id, status: "READY" } : undefined, mutate: vi.fn() }));
    show();
    fireEvent.click(exportButton());
    fireEvent.click(await screen.findByRole("button", { name: "Lấy link tải" }));
    const link = await screen.findByRole("link", { name: "Tải file" });
    expect(link.getAttribute("href")).toBe("https://files.example/export-1.xlsx");
    expect(service.reportExportDownloadUrl).toHaveBeenCalledWith("export-1");
  });

  it("drops a queued file when the filters change, since it no longer matches the list", async () => {
    service.createReportExport.mockResolvedValue({ exportId: "export-1", status: "QUEUED", expiresAt: "2026-12-14T00:00:00.000Z" });
    show();
    fireEvent.click(exportButton());
    await screen.findByText(/Xuất file: /);
    fireEvent.change(screen.getByLabelText("Từ ngày"), { target: { value: "2026-12-01" } });
    expect(screen.queryByText(/Xuất file: /)).toBeNull();
    expect(service.exportStatus).toHaveBeenLastCalledWith(null);
  });

  it("shows the translated API refusal while the API does not know the report yet", async () => {
    service.createReportExport.mockRejectedValue(Object.assign(new Error("reportType khong hop le"), { code: "VALIDATION_FAILED", status: 422 }));
    show();
    fireEvent.click(exportButton());
    expect((await screen.findByRole("alert")).textContent).toBe("Thông tin chưa hợp lệ. Kiểm tra lại rồi thử lại.");
    expect(exportButton()).toHaveProperty("disabled", false);
  });

  it("clears an export error when the filters change, like the stale file", async () => {
    service.createReportExport.mockRejectedValue(Object.assign(new Error("reportType khong hop le"), { code: "VALIDATION_FAILED", status: 422 }));
    show();
    fireEvent.click(exportButton());
    expect((await screen.findByRole("alert")).textContent).toBe("Thông tin chưa hợp lệ. Kiểm tra lại rồi thử lại.");
    fireEvent.change(screen.getByLabelText("Từ ngày"), { target: { value: "2026-12-01" } });
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("is disabled while a request is in flight", async () => {
    let finish: (value: unknown) => void = () => {};
    service.createReportExport.mockReturnValue(new Promise((resolve) => { finish = resolve; }));
    show();
    fireEvent.click(exportButton());
    await waitFor(() => expect(exportButton()).toHaveProperty("disabled", true));
    finish({ exportId: "export-1", status: "QUEUED", expiresAt: "2026-12-14T00:00:00.000Z" });
    await waitFor(() => expect(exportButton()).toHaveProperty("disabled", false));
  });

  it("is not offered without permission to read the branch's payments", () => {
    service.canRead = false;
    show();
    expect(screen.queryByRole("button", { name: /Xuất Excel/ })).toBeNull();
  });
});
