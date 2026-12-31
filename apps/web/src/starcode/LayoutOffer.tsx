import { T } from "gt-react";
import * as Schema from "effect/Schema";
import { useEffect, useEffectEvent } from "react";

import { stackedThreadToast } from "../components/ui/toastHelpers";
import { toastManager } from "../components/ui/toast";
import { useClientSettingsHydrationStatus } from "../hooks/useSettings";
import { useLocalStorage } from "../hooks/useLocalStorage";
import { useStarcodeLayout } from "./useStarcodeLayout";

export const LAYOUT_OFFER_ANSWERED_STORAGE_KEY = "starcode:layout-offer-answered";

export function showLayoutError() {
  toastManager.add(
    stackedThreadToast({ type: "error", title: <T>Could not change the layout</T> }),
  );
}

/** Asks once whether to use Starcode's layout. Any answer, or closing it, ends the question. */
export function LayoutOffer() {
  const [answered, setAnswered] = useLocalStorage(
    LAYOUT_OFFER_ANSWERED_STORAGE_KEY,
    false,
    Schema.Boolean,
  );
  const { inUse, apply } = useStarcodeLayout();
  const ready = useClientSettingsHydrationStatus() === "ready";
  const answer = useEffectEvent(() => setAnswered(true));
  const accept = useEffectEvent(() => void apply().catch(showLayoutError));

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- opens and closes an imperative toastManager toast to match whether the question is open
  useEffect(() => {
    if (!ready || answered) return;
    // Already set up this way, so there is nothing to ask, now or after a later change.
    if (inUse) {
      answer();
      return;
    }
    let mounted = true;
    const toastId = toastManager.add({
      ...stackedThreadToast({
        type: "info",
        title: <T>Use Starcode's layout?</T>,
        description: (
          <T>
            It groups the sidebar by project, keeps the branch and worktree controls below the
            composer, and shows usage, context and machine load in Thread details. The standard T3
            Code frontend shares these settings. You can undo this in Settings under Appearance.
          </T>
        ),
        timeout: 0,
        actionProps: {
          children: <T>Use layout</T>,
          onClick: () => {
            accept();
            toastManager.close(toastId);
          },
        },
        data: {
          hideCopyButton: true,
          secondaryActionProps: {
            children: <T>Keep mine</T>,
            onClick: () => toastManager.close(toastId),
          },
        },
      }),
      onClose: () => {
        if (mounted) answer();
      },
    });
    return () => {
      mounted = false;
      toastManager.close(toastId);
    };
  }, [ready, answered, inUse]);

  return null;
}
