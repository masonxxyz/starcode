import { useState } from "react";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";

import { keptUnderFold, subchatRows, type SubchatListOptions } from "./subchats";

/** The family rows of the sidebar, and which parents are folded. Folding lasts for the session. */
export function useSubchatRows(
  input: SubchatListOptions & {
    /** The thread keys the sidebar shows, in order. */
    readonly keys: readonly string[];
    readonly openKey: string | null;
    readonly threadByKey: ReadonlyMap<string, EnvironmentThreadShell>;
  },
) {
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(() => new Set());
  const kept = keptUnderFold(input.keys, input.openKey, input.threadByKey);
  const { rows, hidden } = subchatRows(input.keys, { ...input, collapsed, kept });
  const toggle = (key: string) =>
    setCollapsed((current) => {
      const next = new Set(current);
      if (!next.delete(key)) next.add(key);
      return next;
    });
  return {
    rows,
    hidden,
    toggle,
    // Filtered here: a sidebar render that did it would lose the compiler's drag caching.
    orderedThreadKeys: input.keys.filter((key) => !hidden.has(key)),
  };
}
