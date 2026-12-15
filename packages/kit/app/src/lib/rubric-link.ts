import type { ScoreItem } from "../../../shared/types";

export type RubricTargetSource = "prose" | "rubric" | "summary";

export interface RubricTarget {
  /** The element to scroll to. Absent when only the scorecard's `fullCredit` text is available. */
  element: HTMLElement | null;
  /** Sanitized inline HTML for the popover body. */
  html: string;
  source: RubricTargetSource;
}

const FLASH_CLASS = "rubric-flash";
const FLASH_MS = 1800;
let flashTimer: number | undefined;

function normalize(text: string): string {
  return text.replace(/\s+/g, " ").trim().toLowerCase();
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** A tiny Markdown subset for fallback text that never passed through the MDX renderer. */
export function inlineMarkdownHtml(text: string): string {
  return escapeHtml(text)
    .replace(/`([^`]+)`/g, '<code class="inline">$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
}

const ALLOWED_TAGS = new Set([
  "STRONG",
  "B",
  "EM",
  "I",
  "CODE",
  "DEL",
  "S",
  "BR",
  "SPAN",
  "SUB",
  "SUP",
]);

const STRIP_TAGS =
  "script, style, button, input, textarea, select, svg, img, video, audio, iframe, object, embed, nav";

/** Keep only inline formatting from a rendered article fragment. */
function sanitizeHtml(node: HTMLElement): string {
  const clone = node.cloneNode(true) as HTMLElement;
  clone.querySelectorAll(STRIP_TAGS).forEach((element) => element.remove());

  const walker = document.createTreeWalker(clone, NodeFilter.SHOW_ELEMENT);
  const elements: HTMLElement[] = [];
  while (walker.nextNode()) elements.push(walker.currentNode as HTMLElement);

  for (const element of elements.reverse()) {
    if (!element.parentNode) continue;
    if (ALLOWED_TAGS.has(element.tagName)) {
      Array.from(element.attributes).forEach((attribute) =>
        element.removeAttribute(attribute.name),
      );
      if (element.tagName === "CODE") element.className = "inline";
    } else {
      element.replaceWith(...Array.from(element.childNodes));
    }
  }
  return clone.innerHTML;
}

function labelCandidates(element: HTMLElement): string[] {
  if (element.tagName === "TR") {
    const firstCell = element.querySelector("td");
    return firstCell ? [normalize(firstCell.textContent ?? "")] : [];
  }

  const candidates: string[] = [];

  // A list item or paragraph usually starts with a bold label: **并发窗口（30）**：…
  let node: Element | null = element;
  while (node) {
    const first: Element | null = node.firstElementChild;
    if (!first) break;
    if (first.tagName === "STRONG" || first.tagName === "B") {
      candidates.push(normalize(first.textContent ?? ""));
      break;
    }
    if (first.tagName === "P" || first.tagName === "DIV") {
      node = first;
      continue;
    }
    break;
  }

  // Plain text label followed by a colon: 并发窗口（30）：…
  const full = normalize(element.textContent ?? "");
  const colon = full.search(/[：:]/);
  if (colon > 0) candidates.push(full.slice(0, colon).trim());
  if (full) candidates.push(full);
  return candidates;
}

function matchScore(candidate: string, label: string): number | null {
  if (!candidate) return null;
  const clean = candidate.replace(/[：:]\s*$/, "").trim();
  const withoutSuffix = clean.replace(/\s*[（(][^）)]*[）)]\s*$/, "").trim();
  if (clean === label || withoutSuffix === label) return 0;
  if (clean.startsWith(label) || withoutSuffix.startsWith(label)) return 1;
  return null;
}

function follows(element: Node, anchor: Node): boolean {
  return Boolean(
    anchor.compareDocumentPosition(element) & Node.DOCUMENT_POSITION_FOLLOWING,
  );
}

function findProseTarget(
  article: HTMLElement,
  rubric: HTMLElement | null,
  item: ScoreItem,
): HTMLElement | null {
  if (!rubric) return null;

  // The score criteria chapter is the region from the nearest h2 before <Rubric /> to the next h2.
  const headings = Array.from(article.querySelectorAll<HTMLElement>("h2"));
  let heading: HTMLElement | null = null;
  for (const candidate of headings) {
    if (follows(rubric, candidate)) heading = candidate;
  }
  const nextHeading = heading
    ? (headings[headings.indexOf(heading) + 1] ?? null)
    : null;
  if (!heading) return null;

  const label = normalize(item.label);
  if (!label) return null;

  let best: { element: HTMLElement; score: number } | null = null;
  const candidates = article.querySelectorAll<HTMLElement>("li, tr, p");
  for (const element of candidates) {
    if (element.closest("[data-rubric-table]")) continue;
    if (!follows(element, heading)) continue;
    if (nextHeading && !follows(nextHeading, element)) continue;

    for (const value of labelCandidates(element)) {
      const score = matchScore(value, label);
      if (score === null) continue;
      if (!best || score < best.score) best = { element, score };
      break;
    }
    if (best?.score === 0) break;
  }
  return best?.element ?? null;
}

function targetFromElement(
  element: HTMLElement,
  source: RubricTargetSource,
): RubricTarget {
  if (element.tagName === "TR") {
    const cells = Array.from(element.querySelectorAll("td"));
    const shown = cells.length > 1 ? cells.slice(1) : cells;
    return {
      element,
      source,
      html: shown
        .map((cell) => sanitizeHtml(cell as HTMLElement))
        .join('<span class="rubric-sep"> · </span>'),
    };
  }
  return { element, source, html: sanitizeHtml(element) };
}

/**
 * Find where a scorecard item is explained in the rendered question.
 * Order: explicit marker -> prose in the criteria chapter -> the generated <Rubric /> row.
 */
export function resolveRubricTarget(item: ScoreItem): RubricTarget {
  const article = document.querySelector<HTMLElement>(".article");

  if (article) {
    const explicit = Array.from(
      article.querySelectorAll<HTMLElement>("[data-rubric-item]"),
    ).find((element) => element.dataset.rubricItem === item.id);
    if (explicit) return targetFromElement(explicit, "prose");

    const rubric =
      article.querySelector<HTMLElement>("[data-rubric-table]") ?? null;
    const prose = findProseTarget(article, rubric, item);
    if (prose) return targetFromElement(prose, "prose");

    if (rubric) {
      const row = Array.from(
        rubric.querySelectorAll<HTMLElement>("[data-rubric-row]"),
      ).find((element) => element.dataset.rubricRow === item.id);
      if (row) return targetFromElement(row, "rubric");
    }
  }

  return {
    element: null,
    source: "summary",
    html: item.fullCredit ? inlineMarkdownHtml(item.fullCredit) : "",
  };
}

/** Scroll the target into view and briefly mark it so the eye can find it after the jump. */
export function scrollToRubricTarget(element: HTMLElement): void {
  const details = element.closest("details");
  if (details && !details.open) details.open = true;

  document
    .querySelectorAll(`.${FLASH_CLASS}`)
    .forEach((node) => node.classList.remove(FLASH_CLASS));
  // Reading offsetWidth restarts the CSS animation when the same target is clicked twice.
  void element.offsetWidth;
  element.classList.add(FLASH_CLASS);

  if (flashTimer !== undefined) window.clearTimeout(flashTimer);
  flashTimer = window.setTimeout(() => {
    element.classList.remove(FLASH_CLASS);
    flashTimer = undefined;
  }, FLASH_MS);

  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  element.scrollIntoView({
    behavior: reduce ? "auto" : "smooth",
    block: element.tagName === "TR" ? "center" : "start",
  });
}
