import { LEGACY_NAMESPACE } from "./legacyStorage";

export const DRAFT_STORAGE_KEY = "querencia_writing_draft_v1";

export interface WritingDraft {
  content: string;
  category: string;
}

export function readDraft(storage: Pick<Storage, "getItem">): WritingDraft | null {
  if (!draftsEnabled(storage)) return null;
  const raw = storage.getItem(DRAFT_STORAGE_KEY);
  if (!raw) return null;
  let draft: Partial<WritingDraft> | null;
  try { draft = JSON.parse(raw); } catch { return null; }
  return typeof draft?.content === "string" && typeof draft.category === "string"
    ? { content: draft.content, category: draft.category === LEGACY_NAMESPACE ? "querencia" : draft.category }
    : null;
}

export function writeDraft(storage: Pick<Storage, "getItem" | "setItem" | "removeItem">, draft: WritingDraft): void {
  if (draft.content === "" || !draftsEnabled(storage)) storage.removeItem(DRAFT_STORAGE_KEY);
  else storage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(draft));
}


export const DRAFT_PREFERENCE_KEY = "querencia_save_drafts";

export function draftsEnabled(storage: Pick<Storage, "getItem">): boolean {
  return storage.getItem(DRAFT_PREFERENCE_KEY) !== "off";
}

export function setDraftPreference(storage: Pick<Storage, "setItem" | "removeItem">, enabled: boolean): void {
  if (!enabled) storage.removeItem(DRAFT_STORAGE_KEY);
  storage.setItem(DRAFT_PREFERENCE_KEY, enabled ? "on" : "off");
}

// Compare with the version this editor last read or saved before mutating storage.
export function draftMatches(storage: Pick<Storage, "getItem">, expected: WritingDraft | null): boolean {
  const current = readDraft(storage);
  return current === null ? expected === null :
    current.content === expected?.content && current.category === expected.category;
}
