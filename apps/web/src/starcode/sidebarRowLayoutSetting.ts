import type { ClientSettings } from "@t3tools/contracts/settings";

/**
 * Whether T3's "Sidebar thread rows" setting shows in Starcode. Starcode has no thread cards; only
 * the two-line folder rows and the rows of thread groups (both Labs) place their items by it.
 * Elsewhere the setting is not offered, and its stored value stays as it is for the standard
 * T3 Code frontend.
 */
export const showsSidebarRowLayout = (
  settings: Pick<ClientSettings, "boringSidebarEnabled" | "boringSidebarMultilineRows">,
  threadGroups: boolean,
): boolean =>
  threadGroups || (settings.boringSidebarEnabled && settings.boringSidebarMultilineRows);
