import type { ClientSettings } from "@t3tools/contracts/settings";
import * as Record from "effect/Record";
import * as Schema from "effect/Schema";

import {
  resolveThreadDetailsVisibility,
  type ThreadDetailsItemId,
} from "../components/chat/threadDetailsItems";

const SWITCHES = {
  boringSidebarEnabled: true,
  boringSidebarMultilineRows: false,
  persistComposerContextStrip: true,
} as const;

// The row under the composer already names the branch and the worktree.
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
  | "persistComposerContextStrip"
  | "threadDetailsItems"
  | "threadDetailsUsageEnabled"
>;

/** What the settings held before Starcode's layout. Null for an item the user never set. */
export const PreviousLayout = Schema.Struct({
  boringSidebarEnabled: Schema.Boolean,
  boringSidebarMultilineRows: Schema.Boolean,
  /** Missing in what was stored before the layout set it. */
  persistComposerContextStrip: Schema.optionalKey(Schema.Boolean),
  threadDetailsItems: Schema.Record(Schema.String, Schema.NullOr(Schema.Boolean)),
});
export type PreviousLayout = typeof PreviousLayout.Type;

export function usesStarcodeLayout(settings: LayoutSettings): boolean {
  const shown = resolveThreadDetailsVisibility(settings);
  return (
    settings.boringSidebarEnabled === SWITCHES.boringSidebarEnabled &&
    settings.boringSidebarMultilineRows === SWITCHES.boringSidebarMultilineRows &&
    settings.persistComposerContextStrip === SWITCHES.persistComposerContextStrip &&
    Object.entries(DETAILS).every(([id, value]) => shown[id as ThreadDetailsItemId] === value)
  );
}

/** `earlier` is what was remembered when the layout was applied before, and not undone since. */
export function rememberLayout(
  settings: LayoutSettings,
  earlier: PreviousLayout | null = null,
): PreviousLayout {
  const own = earlier === null ? settings : withoutStarcodeLayout(settings, earlier);
  return {
    boringSidebarEnabled: own.boringSidebarEnabled,
    boringSidebarMultilineRows: own.boringSidebarMultilineRows,
    persistComposerContextStrip: own.persistComposerContextStrip,
    threadDetailsItems: Record.map(DETAILS, (_, id) => own.threadDetailsItems[id] ?? null),
  };
}

export function withStarcodeLayout<Settings extends LayoutSettings>(settings: Settings): Settings {
  return {
    ...settings,
    ...SWITCHES,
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
  const back = (key: keyof typeof SWITCHES) =>
    settings[key] === SWITCHES[key] ? (previous[key] ?? settings[key]) : settings[key];
  return {
    ...settings,
    boringSidebarEnabled: back("boringSidebarEnabled"),
    boringSidebarMultilineRows: back("boringSidebarMultilineRows"),
    persistComposerContextStrip: back("persistComposerContextStrip"),
    threadDetailsItems: items,
  };
}
