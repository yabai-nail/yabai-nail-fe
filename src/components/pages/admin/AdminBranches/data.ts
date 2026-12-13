import type { AdminBranch } from "@/service";
import { matchesSearch } from "@/lib/admin-search";
import { branchOpeningHours, type BranchOpeningHours } from "@/lib/branch-opening-hours";

export type BranchRow = BranchOpeningHours & {
  readonly id: string;
  readonly name: string;
  readonly address?: string;
  readonly status?: string;
  readonly timezone?: string;
  readonly phone?: string | null;
  readonly accessNote?: string | null;
  readonly imageUrl?: string | null;
  readonly version: number;
};

/**
 * Backend trả cờ boolean `active`; bảng hiển thị dùng mã trạng thái dạng chuỗi.
 * Thiếu cờ (undefined) thì trả undefined để ô hiển thị "—" thay vì đoán bừa.
 */
export function branchStatusFromActive(active: boolean | undefined): string | undefined {
  if (active === undefined) return undefined;
  return active ? "ACTIVE" : "INACTIVE";
}

export function adaptBranch(branch: AdminBranch): BranchRow {
  return {
    id: branch.id,
    name: branch.name,
    address: branch.address,
    status: branchStatusFromActive(branch.active),
    timezone: branch.timezone,
    phone: branch.phone ?? null,
    accessNote: branch.accessNote ?? null,
    imageUrl: branch.imageUrl ?? null,
    version: branch.version,
    ...branchOpeningHours(branch),
  };
}

export const branchFixtures: ReadonlyArray<BranchRow> = [
  { id: "br1", name: "YABAI NAIL Thảo Điền", address: "12 Xuân Thủy, Thủ Đức, TP.HCM", status: "ACTIVE", timezone: "Asia/Ho_Chi_Minh", version: 1 },
  { id: "br2", name: "YABAI NAIL Quận 1", address: "45 Lê Lợi, Quận 1, TP.HCM", status: "ACTIVE", timezone: "Asia/Ho_Chi_Minh", version: 2 },
  { id: "br3", name: "YABAI NAIL Hà Nội", address: "88 Bà Triệu, Hoàn Kiếm, Hà Nội", status: "INACTIVE", timezone: "Asia/Ho_Chi_Minh", version: 1 },
];

export function filterBranches(
  rows: ReadonlyArray<BranchRow>,
  query: string,
): ReadonlyArray<BranchRow> {
  return rows.filter((row) => matchesSearch(query, [row.name, row.address]));
}

export { paginate } from "@/lib/admin-pagination";
