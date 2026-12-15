const CLOSE_TOC_EVENT = "zhumo:close-toc";

/** Ask the narrow-screen TOC popover to close when another overlay (search, scorecard) takes over. */
export function closeTocPopover(): void {
  window.dispatchEvent(new Event(CLOSE_TOC_EVENT));
}

export function onCloseTocPopover(handler: () => void): () => void {
  window.addEventListener(CLOSE_TOC_EVENT, handler);
  return () => window.removeEventListener(CLOSE_TOC_EVENT, handler);
}
