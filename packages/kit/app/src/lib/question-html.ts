import {
  isLanguageCode,
  lookupLocalizedText,
  normalizeLanguageCode,
} from "../../../shared/i18n";
import type { QuestionMeta } from "../../../shared/types";

export type LocalizedQuestionField = "title" | "subtitle";

/** Normalized i18n language codes declared by the localized title/subtitle maps. */
export function questionLanguages(meta: QuestionMeta): string[] {
  const codes = new Set<string>();
  for (const map of [meta.titleI18n, meta.subtitleI18n]) {
    for (const key of Object.keys(map ?? {})) {
      if (isLanguageCode(key)) codes.add(normalizeLanguageCode(key));
    }
  }
  return [...codes];
}

/** Resolve a localized title/subtitle, falling back to the base frontmatter value. */
export function localizedQuestionText(
  meta: QuestionMeta,
  field: LocalizedQuestionField,
  language?: string | null,
): string {
  const map = field === "title" ? meta.titleI18n : meta.subtitleI18n;
  const translated = lookupLocalizedText(map, language)?.trim();
  return translated || (meta[field] ?? "").trim();
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const FONT_LINK_HOSTS = [
  "fonts.googleapis.com",
  "fonts.gstatic.com",
  "fontsapi.zeoseven.com",
];

const DEFAULT_FONT_LINKS = [
  '<link rel="preconnect" href="https://fonts.googleapis.com" />',
  '<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />',
  '<link rel="preconnect" href="https://fontsapi.zeoseven.com" crossorigin />',
  '<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=Cascadia+Code:wght@200..700&family=Castoro:ital@0;1&display=swap" rel="stylesheet" />',
  '<link rel="stylesheet" href="https://fontsapi.zeoseven.com/2246/main/result.css" />',
  '<link rel="stylesheet" href="https://fontsapi.zeoseven.com/159/main/result.css" />',
].join("\n");

function htmlLanguage(language?: string | null): string {
  const code = (language ?? "").trim();
  if (isLanguageCode(code)) return normalizeLanguageCode(code);
  if (/^中文|zh/i.test(code)) return "zh";
  if (/english/i.test(code)) return "en";
  return "zh";
}

/** Same-origin CSS currently applied to the page, including dev style tags and built stylesheets. */
export function collectPageCss(): string {
  if (typeof document === "undefined") return "";
  const chunks: string[] = [];
  const seen = new Set<string>();

  const push = (css: string) => {
    const text = css.trim();
    if (!text || seen.has(text)) return;
    seen.add(text);
    chunks.push(text);
  };

  document.querySelectorAll("style").forEach((style) => {
    push(style.textContent ?? "");
  });

  for (const sheet of Array.from(document.styleSheets)) {
    if (!sheet.href) continue;
    try {
      const rules = Array.from(sheet.cssRules)
        .map((rule) => rule.cssText)
        .join("\n");
      push(rules);
    } catch {
      // Cross-origin sheets (fonts) are linked in the standalone document instead.
    }
  }

  return chunks.join("\n");
}

/** Font preconnect/stylesheet links copied from the current document. */
export function collectFontLinks(): string {
  if (typeof document === "undefined") return DEFAULT_FONT_LINKS;
  const links = Array.from(
    document.head.querySelectorAll<HTMLLinkElement>(
      'link[rel="preconnect"], link[rel="stylesheet"]',
    ),
  ).filter((link) => {
    try {
      const host = new URL(link.href, window.location.href).host;
      return FONT_LINK_HOSTS.includes(host);
    } catch {
      return false;
    }
  });
  if (links.length === 0) return DEFAULT_FONT_LINKS;
  return links.map((link) => link.outerHTML).join("\n");
}

export interface QuestionHtmlOptions {
  meta: QuestionMeta;
  language?: string | null;
  bodyHtml: string;
  styles: string;
  fontLinks?: string;
}

/** Build a standalone document containing only the localized title, subtitle and statement body. */
export function buildQuestionHtml({
  meta,
  language,
  bodyHtml,
  styles,
  fontLinks = DEFAULT_FONT_LINKS,
}: QuestionHtmlOptions): string {
  const title = localizedQuestionText(meta, "title", language);
  const subtitle = localizedQuestionText(meta, "subtitle", language);
  const safeTitle = escapeHtml(title);
  const safeSubtitle = escapeHtml(subtitle);

  return `<!doctype html>
<html lang="${escapeHtml(htmlLanguage(language))}">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${safeTitle}</title>
${fontLinks}
<style>
${styles}
</style>
</head>
<body>
<section class="hero">
  <div class="hero__inner">
    <h1>${safeTitle}</h1>
${subtitle ? `    <p class="hero__sub">${safeSubtitle}</p>\n` : ""}  </div>
</section>
<main class="wrap">
  <article class="article">
    <div class="qcard">
      <div class="qcard__body">
${bodyHtml}
      </div>
    </div>
  </article>
</main>
</body>
</html>
`;
}
