const EDITABLE_SELECTOR =
  "input, textarea, select, [contenteditable='true'], [role='textbox']";

/**
 * Whether a keyboard event started inside something that consumes text or has its own key handling.
 * Used by single-key shortcuts so typing `]` or `/` in a field never triggers global navigation.
 */
export function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  return target.closest(EDITABLE_SELECTOR) !== null;
}

/** Display label for the primary shortcut modifier on this platform. */
export function modKeyLabel(): string {
  if (typeof navigator === "undefined") return "Ctrl";
  return /Mac|iPhone|iPad|iPod/i.test(navigator.platform) ? "⌘" : "Ctrl";
}
