import type { ClientSettings } from "@t3tools/contracts/settings";

/**
 * Whether T3's "Sidebar thread rows" setting shows in Starcode: only the two-line folder rows and
 * thread groups (both Labs) place items by it, and one-line rows leave out what it hides.
 */
export const showsSidebarRowLayout = (
  settings: Pick<
    ClientSettings,
    "boringSidebarEnabled" | "boringSidebarMultilineRows" | "sidebarRowLayout"
  >,
  threadGroups: boolean,
): boolean =>
  threadGroups ||
  (settings.sidebarRowLayout.hidden ?? []).length > 0 ||
  (settings.boringSidebarEnabled && settings.boringSidebarMultilineRows);
