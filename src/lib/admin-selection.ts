export type SelectableAdminRecord = {
  readonly id: string;
};

/**
 * The record the user opened: its current row while the list has it, otherwise the row as it was
 * when they clicked it. Never another record. A poll, a filter or a new page may move the list, but
 * only a click may change who a form or a message is for.
 */
export function resolveSelection<T extends SelectableAdminRecord>(
  records: ReadonlyArray<T>,
  opened: T | null,
): T | null {
  return opened && (records.find((record) => record.id === opened.id) ?? opened);
}
