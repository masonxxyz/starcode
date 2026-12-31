import * as Schema from "effect/Schema";

import { persistClientSettingsUpdate, useClientSettings } from "../hooks/useSettings";
import { useLocalStorage } from "../hooks/useLocalStorage";
import {
  PreviousLayout,
  rememberLayout,
  usesStarcodeLayout,
  withoutStarcodeLayout,
  withStarcodeLayout,
} from "./layout";

export const LAYOUT_PREVIOUS_STORAGE_KEY = "starcode:layout-previous";
const StoredPrevious = Schema.NullOr(PreviousLayout);

/** Client settings are shared with the stock frontend, so only a click may call these. */
export function useStarcodeLayout() {
  const inUse = useClientSettings(usesStarcodeLayout);
  const [previous, setPrevious] = useLocalStorage(
    LAYOUT_PREVIOUS_STORAGE_KEY,
    null,
    StoredPrevious,
  );
  return {
    inUse,
    canUndo: previous !== null,
    apply: async () => {
      let before: PreviousLayout | null = null;
      await persistClientSettingsUpdate((settings) => {
        before = rememberLayout(settings, previous);
        return withStarcodeLayout(settings);
      });
      setPrevious(before);
    },
    undo: async () => {
      if (previous === null) return;
      await persistClientSettingsUpdate((settings) => withoutStarcodeLayout(settings, previous));
      setPrevious(null);
    },
  };
}
