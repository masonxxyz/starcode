import { resolveThreadOrigin } from "@t3tools/client-runtime/thread-origin";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import { scopedThreadKey, scopeThreadRef } from "@t3tools/client-runtime/environment";

import { attendUneReponse } from "../components/j3/affichageSidebar.logic";

/** Child thread key to parent thread key. */
export type SubchatParents = ReadonlyMap<string, string>;

/**
 * Which of `threads` each one was forked, delegated or branched off from. T3's lists still decide
 * what the sidebar shows, such as no subagents. Shells do not say which agent launched a thread.
 */
export function subchatParents(threads: readonly EnvironmentThreadShell[]): SubchatParents {
  const listed = new Set(threads.map(threadKeyOf));
  const parents = new Map<string, string>();
  for (const thread of threads) {
    const origin = resolveThreadOrigin(thread, thread.environmentId);
    if (origin === null || origin.kind === "workflow") continue;
    const parent = scopedThreadKey(origin.ref);
    if (listed.has(parent)) parents.set(threadKeyOf(thread), parent);
  }
  return parents;
}

function threadKeyOf(thread: EnvironmentThreadShell): string {
  return scopedThreadKey(scopeThreadRef(thread.environmentId, thread.id));
}

export interface SubchatListOptions {
  readonly parents: SubchatParents;
  /** A child nests only under a parent in the same container, such as one section or one group. */
  readonly containerOf: (key: string) => string;
}

/** The parents that count within `keys`, less any that would close a loop. */
function parentsWithin(
  keys: readonly string[],
  { parents, containerOf }: SubchatListOptions,
): ReadonlyMap<string, string> {
  const present = new Set(keys);
  const within = new Map<string, string>();
  for (const key of keys) {
    const parent = parents.get(key);
    if (parent === undefined || !present.has(parent) || containerOf(parent) !== containerOf(key))
      continue;
    let ancestor: string | undefined = parent;
    while (ancestor !== undefined && ancestor !== key) ancestor = within.get(ancestor);
    if (ancestor === undefined) within.set(key, parent);
  }
  return within;
}

function childrenByParent(
  keys: readonly string[],
  parentOf: ReadonlyMap<string, string>,
): ReadonlyMap<string, readonly string[]> {
  const children = new Map<string, string[]>();
  for (const key of keys) {
    const parent = parentOf.get(key);
    if (parent === undefined) continue;
    const siblings = children.get(parent);
    if (siblings) siblings.push(key);
    else children.set(parent, [key]);
  }
  return children;
}

/**
 * The same threads with each child right after its parent, and every other order kept. `place`
 * says where a family goes: at its parent's place in a list the user orders by hand, or at the
 * place of whichever member came first in a list sorted by activity.
 */
export function nestSubchats<Item>(
  items: readonly Item[],
  keyOf: (item: Item) => string,
  options: SubchatListOptions & { readonly place: "parent" | "first" },
): readonly Item[] {
  const keys = items.map(keyOf);
  const parentOf = parentsWithin(keys, options);
  if (parentOf.size === 0) return items;
  const children = childrenByParent(keys, parentOf);
  const byKey = new Map(items.map((item) => [keyOf(item), item] as const));
  const nested: Item[] = [];
  const placed = new Set<string>();
  const place = (key: string) => {
    if (placed.has(key)) return;
    placed.add(key);
    nested.push(byKey.get(key)!);
    for (const child of children.get(key) ?? []) place(child);
  };
  for (const key of keys) {
    let root = key;
    for (let parent = parentOf.get(root); parent !== undefined; parent = parentOf.get(root)) {
      if (options.place === "parent") break;
      root = parent;
    }
    if (parentOf.has(root)) continue;
    place(root);
  }
  return nested;
}

/** How a row draws its place in a family. Threads with no listed relative have none. */
export interface SubchatRow {
  readonly depth: number;
  /** The closest shown ancestor. */
  readonly parent: string | undefined;
  readonly hasChildren: boolean;
  readonly collapsed: boolean;
  /** Depths whose line runs on below this row, towards a later sibling. */
  readonly rails: readonly number[];
  /** No other family or thread follows in its container, so the container's own line ends. */
  readonly endsContainer: boolean;
}

/** The threads that a folded parent must not hide: the open one, and those that wait for the user. */
export function keptUnderFold(
  keys: readonly string[],
  openKey: string | null,
  threadByKey: ReadonlyMap<string, Parameters<typeof attendUneReponse>[0]>,
): ReadonlySet<string> {
  return new Set(
    keys.filter((key) => {
      const thread = threadByKey.get(key);
      return key === openKey || (thread !== undefined && attendUneReponse(thread));
    }),
  );
}

/**
 * The rows of `keys`, which `nestSubchats` ordered and the list shows. A collapsed parent hides
 * what is under it, except the threads in `kept`: the open one, which stays listed as it does in
 * T3's own shelves, and those that wait for the user.
 */
export function subchatRows(
  keys: readonly string[],
  options: SubchatListOptions & {
    readonly collapsed: ReadonlySet<string>;
    readonly kept: ReadonlySet<string>;
  },
): { readonly rows: ReadonlyMap<string, SubchatRow>; readonly hidden: ReadonlySet<string> } {
  const parentOf = parentsWithin(keys, options);
  const rows = new Map<string, SubchatRow>();
  const hidden = new Set<string>();
  if (parentOf.size === 0) return { rows, hidden };
  const lastRoot = new Map<string, string>();
  for (const key of keys) if (!parentOf.has(key)) lastRoot.set(options.containerOf(key), key);
  const isHidden = (key: string): boolean => {
    if (options.kept.has(key)) return false;
    for (let parent = parentOf.get(key); parent !== undefined; parent = parentOf.get(parent)) {
      if (options.collapsed.has(parent)) return true;
    }
    return false;
  };
  for (const key of keys) if (isHidden(key)) hidden.add(key);
  const allChildren = childrenByParent(keys, parentOf);
  const shownChildren = childrenByParent(
    keys.filter((key) => !hidden.has(key)),
    parentOf,
  );
  const visit = (
    key: string,
    depth: number,
    rails: readonly number[],
    endsContainer: boolean,
  ): void => {
    const children = allChildren.get(key) ?? [];
    if (depth === 0 && children.length === 0) return;
    if (!hidden.has(key)) {
      let parent = parentOf.get(key);
      while (parent !== undefined && hidden.has(parent)) parent = parentOf.get(parent);
      rows.set(key, {
        depth,
        parent,
        hasChildren: children.length > 0,
        collapsed: options.collapsed.has(key),
        rails,
        endsContainer,
      });
    }
    const last = shownChildren.get(key)?.at(-1);
    let pastLast = last === undefined;
    for (const child of children) {
      if (child === last) pastLast = true;
      visit(child, depth + 1, pastLast ? rails : [...rails, depth + 1], endsContainer);
    }
  };
  for (const key of keys) {
    if (!parentOf.has(key)) {
      visit(key, 0, [], lastRoot.get(options.containerOf(key)) === key);
    }
  }
  return { rows, hidden };
}
