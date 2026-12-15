export const TABS_SYNC_EVENT = "zhumo-review:tabs-sync";
export const TABS_STORAGE_PREFIX = "zhumo-review:tabs:";

export function tabsStorageKey(labels: string[]): string {
  return `${TABS_STORAGE_PREFIX}${encodeURIComponent([...new Set(labels)].sort().join("|"))}`;
}

/** Read the persisted selected label for a set of tab labels, if it is still valid. */
export function readStoredTabLabel(labels: string[]): string | null {
  if (typeof window === "undefined" || labels.length === 0) return null;
  try {
    const saved = window.localStorage.getItem(tabsStorageKey(labels));
    return saved && labels.includes(saved) ? saved : null;
  } catch {
    return null;
  }
}
