import { useState } from "react";

import { subchatRows, type SubchatListOptions } from "./subchats";

/** The family rows of the sidebar, and which parents are folded. Folding lasts for the session. */
export function useSubchatRows(
  input: SubchatListOptions & {
    /** The thread keys the sidebar shows, in order. */
    readonly keys: readonly string[];
    readonly openKey: string | null;
  },
) {
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(() => new Set());
  const { rows, hidden } = subchatRows(input.keys, { ...input, collapsed });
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
