import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import { scopedThreadKey, scopeThreadRef } from "@t3tools/client-runtime/environment";

import type { SectionInbox } from "../components/j3/affichageSidebar.logic";

/** The list marker that draws the title of an Inbox section. */
export type InboxTitleMarker = `inbox-${SectionInbox}`;

const MARKERS: ReadonlyMap<string, SectionInbox> = new Map([
  ["inbox-toi", "toi"],
  ["inbox-termine", "termine"],
  ["inbox-recents", "recents"],
]);

/** The Inbox section that `marker` is the title of, if it is one. */
export const inboxSectionOfMarker = (marker: string): SectionInbox | undefined =>
  MARKERS.get(marker);

interface InboxSection {
  readonly id: SectionInbox;
  readonly fils: ReadonlyArray<Pick<EnvironmentThreadShell, "environmentId" | "id" | "group">>;
}

/** The row ids of the Inbox's sections, top to bottom: each title, group heading and thread. */
export function inboxRowIds(
  sections: readonly InboxSection[],
  markerId: (marker: InboxTitleMarker) => string,
): readonly string[] {
  const headings = new Set<string>();
  return sections.flatMap(({ id, fils }) => [
    ...(fils.length > 0 ? [markerId(`inbox-${id}`)] : []),
    ...fils.flatMap((thread) => {
      const key = scopedThreadKey(scopeThreadRef(thread.environmentId, thread.id));
      const heading = thread.group ? `group:active:${thread.group.id}` : undefined;
      if (heading === undefined || headings.has(heading)) return [key];
      headings.add(heading);
      return [heading, key];
    }),
  ]);
}

/**
 * What a drop in the Inbox's active rows does. The Inbox places a thread by its status, its family
 * and its activity, so its neighbors say nothing about T3's saved order. A drop there changes only
 * the thread's own state and never writes an order key; an active thread has no state to change.
 */
export function planInboxDrop(input: {
  readonly section: "pinned" | "active" | "working" | "snoozed" | "settled";
  readonly pinned: boolean;
  readonly settled: boolean;
  /** The thread's machine is connected and accepts changes. */
  readonly writable: boolean;
  readonly supportsSettlement: boolean;
}) {
  const { section, pinned, settled } = input;
  if (
    section === "working" ||
    !input.writable ||
    (settled && !input.supportsSettlement) ||
    (section === "active" && !pinned && !settled)
  )
    return { kind: "none" } as const;
  return {
    kind: "move-active",
    order: [],
    assignments: [],
    unpin: pinned,
    unsettle: settled,
    unsnooze: section === "snoozed",
  } as const;
}

/** Where `id` goes among `rows` so that they follow `order`: right after the last row before it. */
export function indexInOrder(
  rows: readonly string[],
  order: readonly string[],
  id: string,
): number {
  const rank = order.indexOf(id);
  if (rank === -1) return rows.length;
  const before = new Set(order.slice(0, rank));
  return rows.findLastIndex((row) => before.has(row)) + 1;
}
