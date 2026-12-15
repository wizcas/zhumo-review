export const TIMER_STORAGE_PREFIX = "zhumo-review:timer:";
export const FALLBACK_MINUTES = 30;
export const MIN_MINUTES = 1;
export const MAX_MINUTES = 180;

const DURATION_RE =
  /(\d+(?:\.\d+)?)\s*(hours?|hrs?|h|小时|时|minutes?|mins?|min|m|分钟|分)?/i;

function clampMinutes(value: number): number {
  return Math.max(MIN_MINUTES, Math.min(MAX_MINUTES, value));
}

/** Parse the recommended duration text (e.g. "45 min", "40 分钟", "1.5h") into minutes. */
export function parseDurationMinutes(
  duration?: string,
  fallback = FALLBACK_MINUTES,
): number {
  if (!duration) return clampMinutes(fallback);
  const match = duration.match(DURATION_RE);
  if (!match) return clampMinutes(fallback);
  const value = Number(match[1]);
  if (!Number.isFinite(value) || value <= 0) return clampMinutes(fallback);
  const unit = (match[2] ?? "").toLowerCase();
  const isHours =
    unit === "h" ||
    unit.startsWith("hr") ||
    unit.startsWith("hour") ||
    unit === "小时" ||
    unit === "时";
  const minutes = Math.round(isHours ? value * 60 : value);
  return clampMinutes(minutes);
}

export function timerStorageKey(questionId: string): string {
  return `${TIMER_STORAGE_PREFIX}${encodeURIComponent(questionId)}`;
}

export function readCustomMinutes(questionId: string): number | null {
  if (typeof window === "undefined") return null;
  try {
    const saved = window.localStorage.getItem(timerStorageKey(questionId));
    if (!saved) return null;
    const value = Number(saved);
    if (!Number.isFinite(value) || value < MIN_MINUTES) return null;
    return clampMinutes(Math.round(value));
  } catch {
    return null;
  }
}

export function writeCustomMinutes(questionId: string, minutes: number): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      timerStorageKey(questionId),
      String(clampMinutes(Math.round(minutes))),
    );
  } catch {
    // Ignore storage failures (private mode, quota, etc.).
  }
}

export function clearCustomMinutes(questionId: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(timerStorageKey(questionId));
  } catch {
    // Ignore storage failures.
  }
}
