import type { ClientSettings } from "@t3tools/contracts/settings";
import * as Record from "effect/Record";
import * as Schema from "effect/Schema";

import {
  resolveThreadDetailsVisibility,
  type ThreadDetailsItemId,
} from "../components/chat/threadDetailsItems";

const FOLDERS = { boringSidebarEnabled: true, boringSidebarMultilineRows: false } as const;

// The composer already names the branch and the worktree.
const DETAILS = {
  machineLoad: true,
  context: true,
  usage: true,
  tasks: true,
  repositories: true,
  branch: false,
  workspace: false,
} satisfies Partial<Record<ThreadDetailsItemId, boolean>>;

type LayoutSettings = Pick<
  ClientSettings,
  | "boringSidebarEnabled"
  | "boringSidebarMultilineRows"
  | "threadDetailsItems"
  | "threadDetailsUsageEnabled"
>;

/** What the settings held before Starcode's layout. Null for an item the user never set. */
export const PreviousLayout = Schema.Struct({
  boringSidebarEnabled: Schema.Boolean,
  boringSidebarMultilineRows: Schema.Boolean,
  threadDetailsItems: Schema.Record(Schema.String, Schema.NullOr(Schema.Boolean)),
});
export type PreviousLayout = typeof PreviousLayout.Type;

export function usesStarcodeLayout(settings: LayoutSettings): boolean {
  const shown = resolveThreadDetailsVisibility(settings);
  return (
    settings.boringSidebarEnabled === FOLDERS.boringSidebarEnabled &&
    settings.boringSidebarMultilineRows === FOLDERS.boringSidebarMultilineRows &&
    Object.entries(DETAILS).every(([id, value]) => shown[id as ThreadDetailsItemId] === value)
  );
}

export function rememberLayout(settings: LayoutSettings): PreviousLayout {
  return {
    boringSidebarEnabled: settings.boringSidebarEnabled,
    boringSidebarMultilineRows: settings.boringSidebarMultilineRows,
    threadDetailsItems: Record.map(DETAILS, (_, id) => settings.threadDetailsItems[id] ?? null),
  };
}

export function withStarcodeLayout<Settings extends LayoutSettings>(settings: Settings): Settings {
  return {
    ...settings,
    ...FOLDERS,
    threadDetailsItems: { ...settings.threadDetailsItems, ...DETAILS },
  };
}

/** Puts back what Starcode's layout changed. What the user changed since then stays. */
export function withoutStarcodeLayout<Settings extends LayoutSettings>(
  settings: Settings,
  previous: PreviousLayout,
): Settings {
  const items: { [id: string]: boolean } = { ...settings.threadDetailsItems };
  for (const [id, value] of Object.entries(DETAILS)) {
    if (items[id] !== value) continue;
    const before = previous.threadDetailsItems[id] ?? null;
    if (before === null) delete items[id];
    else items[id] = before;
  }
  const back = <Key extends keyof typeof FOLDERS>(key: Key) =>
    settings[key] === FOLDERS[key] ? previous[key] : settings[key];
  return {
    ...settings,
    boringSidebarEnabled: back("boringSidebarEnabled"),
    boringSidebarMultilineRows: back("boringSidebarMultilineRows"),
    threadDetailsItems: items,
  };
}
