/**
 * Starcode shares its localStorage with the stock frontend. The theme choice lives under its own
 * keys, so a switch here leaves stock alone, and stock never reads the id of a theme it lacks.
 * The library of custom themes (`t3code:themes:v1`) stays shared: both can read what is in it.
 * index.html repeats these keys in its boot scripts.
 */
export const STARCODE_THEME_STORAGE_KEY = "starcode:theme";
export const STARCODE_THEME_FOLLOW_SYSTEM_STORAGE_KEY = "starcode:theme-follow-system";
export const STARCODE_THEME_APPEARANCE_MODE_STORAGE_KEY = "starcode:theme-appearance-mode";
export const STARCODE_THEME_HALVES_STORAGE_KEY = "starcode:theme-halves:v1";
export const STARCODE_DEFAULT_THEME_APPLIED_PREFIX = "starcode:default-theme-applied:";
export const STARCODE_DEFAULT_APPEARANCE_APPLIED_PREFIX = "starcode:default-appearance-applied:";
/** When Starcode first opened in this browser, as an ISO time. */
export const STARCODE_FIRST_OPENED_STORAGE_KEY = "starcode:first-opened-at";

/**
 * A default theme that was set on the server before Starcode first opened is not adopted: the
 * stock frontend already offered it, and it would replace Starcode's own look on the first start.
 * One set later, by an agent the user asked, applies as it does in stock.
 */
export function defaultSetSinceFirstOpen(setAt: string): boolean {
  if (typeof window === "undefined") return true;
  let firstOpenedAt: string | null;
  try {
    firstOpenedAt = window.localStorage.getItem(STARCODE_FIRST_OPENED_STORAGE_KEY);
  } catch {
    return true;
  }
  if (firstOpenedAt === null) return true;
  const opened = Date.parse(firstOpenedAt);
  // No time means a server too old to record one, so the default predates Starcode.
  return Number.isNaN(opened) || Date.parse(setAt) > opened;
}
