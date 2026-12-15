const LANGUAGE_CODE_PATTERN = /^[a-z]{2,3}(?:-[a-z0-9]{2,8})*$/i;

/** Standard i18n language tag, e.g. zh, en, zh-CN, pt-BR. */
export function isLanguageCode(value: string): boolean {
  return LANGUAGE_CODE_PATTERN.test(value.trim());
}

export function normalizeLanguageCode(value: string): string {
  return value.trim().toLowerCase();
}

/** Case-insensitive lookup in a localized text map keyed by language code. */
export function lookupLocalizedText(
  map: Record<string, string> | undefined,
  language?: string | null,
): string | undefined {
  if (!map || !language) return undefined;
  const target = normalizeLanguageCode(language);
  for (const [key, value] of Object.entries(map)) {
    if (normalizeLanguageCode(key) === target) return value;
  }
  return undefined;
}
