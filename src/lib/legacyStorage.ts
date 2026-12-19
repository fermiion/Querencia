// Previous namespace for reading existing records and author keys only.
export const LEGACY_NAMESPACE = "unspoken";

export function migrateStorage(storage: Pick<Storage, "getItem" | "setItem" | "removeItem">) {
  for (const suffix of ["save_drafts", "writing_draft_v1", "theme"]) {
    const previous = LEGACY_NAMESPACE + "_" + suffix;
    const current = "querencia_" + suffix;
    const value = storage.getItem(previous);
    if (value === null) continue;
    if (storage.getItem(current) === null) storage.setItem(current, value);
    storage.removeItem(previous);
  }
}
