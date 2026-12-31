import type { ToastManagerAddOptions } from "@base-ui/react/toast";
import { useAtomValue } from "@effect/atom-react";
import { msg, useGT, useMessages } from "gt-react";
import { DownloadIcon } from "lucide-react";
import { useEffect } from "react";

import { type ThreadToastData, toastManager } from "../../components/ui/toast";
import { isGuestPage } from "../../guestPage";
import { useCopyToClipboard } from "../../hooks/useCopyToClipboard";
import { isHostedStaticApp } from "../../hostedPairing";
import { ensureLocalApi } from "../../localApi";
import { useDesktopUpdateState } from "../../state/desktopUpdate";
import { STARCODE_BUILD } from "./build";
import { updateEnvironmentIdAtom } from "./localTerminal";
import { startStarcodeUpdate } from "./startStarcodeUpdate";
import { updateCommandsFor } from "./updateCommand";
import {
  CHECK_INTERVAL_MS,
  STARTUP_CHECK_INTERVAL_MS,
  isHeldBack,
  isPostponed,
  rememberedUpdate,
} from "./updateMemory";
import {
  acknowledgeUpdated,
  checkForUpdate,
  dismissMismatch,
  dismissRun,
  postponeUpdate,
  resumeLastRun,
  reviewLastRun,
  useStarcodeUpdateStore,
} from "./updateStore";
import { failureText, mismatchCommand, mismatchText, upToDateText } from "./updateText";
import type { StarcodeVersion } from "./version";
import { needsNewerT3, resolveT3VersionMismatch } from "./versionMatch";

/** The app has better things to load first. */
const STARTUP_DELAY_MS = 15_000;
/** How often we look whether a check is due, or whether "Later" is over. This asks nobody. */
const TICK_MS = 15 * 60_000;
const UPDATED_TIMEOUT_MS = 8_000;

/** Only the desktop app can load Starcode from a folder, so only there it can be updated. */
export function canUpdateStarcode(): boolean {
  return window.desktopBridge !== undefined && !isHostedStaticApp() && !isGuestPage();
}

export interface StarcodeBuildProps {
  /** This build. Only tests pass another. */
  readonly build?: StarcodeVersion | null;
}

/** Looks for new versions of Starcode and shows at most one notice about them. */
export function StarcodeUpdates({ build = STARCODE_BUILD }: StarcodeBuildProps) {
  return build !== null && canUpdateStarcode() ? <UpdateCoordinator build={build} /> : null;
}

interface Notice {
  readonly key: string;
  readonly toast: ToastManagerAddOptions<ThreadToastData>;
  /** The user closed the notice, or its time was up. */
  readonly onClose: () => void;
}

function UpdateCoordinator({ build }: { readonly build: StarcodeVersion }) {
  const notice = useNotice(build);
  const environmentId = useAtomValue(updateEnvironmentIdAtom);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- timers and a visibility listener decide when to ask the update feed
  useEffect(() => {
    reviewLastRun(build);
    const check = () => void checkForUpdate(build, CHECK_INTERVAL_MS);
    const startup = window.setTimeout(
      () => void checkForUpdate(build, STARTUP_CHECK_INTERVAL_MS),
      STARTUP_DELAY_MS,
    );
    const tick = window.setInterval(check, TICK_MS);
    const onVisible = () => {
      if (document.visibilityState === "visible") check();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearTimeout(startup);
      window.clearInterval(tick);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [build]);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- picks up the terminal of an update that reloaded this window, once its server is connected
  useEffect(() => {
    if (environmentId !== null) void resumeLastRun(build, environmentId);
  }, [build, environmentId]);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- imperative toast, kept in step with the one notice there is to show
  useEffect(() => showNotice(notice), [notice]);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- closes the imperative toast when its owner goes away
  useEffect(() => () => showNotice(null), []);

  return null;
}

/** The one thing worth saying now: an update's progress, then a new version, then a mismatch. */
function useNotice(build: StarcodeVersion): Notice | null {
  const gt = useGT();
  const messages = useMessages();
  const { memory, now, settled, run, justUpdated } = useStarcodeUpdateStore();
  const desktopVersion = useDesktopUpdateState()?.currentVersion ?? null;
  const { copyToClipboard, isCopied } = useCopyToClipboard<void>({
    target: {
      target: "update command",
      unavailableMessage: msg("Clipboard API is unavailable while copying the update command."),
      failureMessage: msg("Failed to copy the update command to the clipboard."),
    },
  });
  const update = rememberedUpdate(memory, build);
  const startNow = () => void startStarcodeUpdate(build, messages);
  const copyAction = (command: string) => ({
    children: isCopied ? gt`Copied` : gt`Copy command`,
    onClick: () => copyToClipboard(command, undefined),
  });

  if (run.status === "running") {
    if (run.hidden) return null;
    return {
      key: "running",
      toast: {
        type: "loading",
        title: gt`Updating Starcode`,
        description:
          run.progress ?? gt`The window reloads when it is done. Your agents keep going.`,
      },
      onClose: dismissRun,
    };
  }
  if (run.status === "installed") {
    return {
      key: "installed",
      toast: {
        type: "success",
        title: gt`Starcode is updated`,
        description: gt`T3 Code reloads this window in a moment. If it does not, reload it here.`,
        actionProps: { children: gt`Reload`, onClick: () => window.location.reload() },
      },
      onClose: dismissRun,
    };
  }
  if (run.status === "up-to-date") {
    const { waiting } = run;
    const close = () => {
      dismissRun();
      // A release that waits for T3 Code is held back already.
      if (waiting === null && update !== null) postponeUpdate(update.version);
    };
    return {
      key: "up-to-date",
      toast: {
        type: "info",
        ...upToDateText(run, build, messages),
        actionProps:
          waiting === null
            ? { children: gt`Reload`, onClick: () => window.location.reload() }
            : { children: gt`Got it`, onClick: close },
      },
      onClose: close,
    };
  }
  if (run.status === "failed") {
    const command = updateCommandsFor(window.desktopBridge?.getClientPlatform() ?? "")?.manual;
    const canRetry = run.failure !== "unavailable" && run.failure !== "unchanged";
    return {
      key: `failed:${run.failure}`,
      toast: {
        type:
          run.failure === "unavailable"
            ? "info"
            : run.failure === "unchanged"
              ? "warning"
              : "error",
        ...failureText(run, build, messages),
        ...(command !== undefined && run.failure !== "unchanged"
          ? { actionProps: copyAction(command) }
          : {}),
        data: {
          fullDescription: true,
          hideCopyButton: true,
          secondaryActionVariant: "ghost",
          ...(canRetry
            ? { secondaryActionProps: { children: gt`Try again`, onClick: startNow } }
            : {}),
        },
      },
      onClose: () => {
        dismissRun();
        if (update !== null) postponeUpdate(update.version);
      },
    };
  }
  if (justUpdated) {
    return {
      key: "updated",
      toast: {
        type: "success",
        title: gt`Starcode was updated to ${{ version: build.version }}`,
        timeout: UPDATED_TIMEOUT_MS,
      },
      onClose: acknowledgeUpdated,
    };
  }
  // A version that waits for T3 Code can wait for weeks, so it does not hide a mismatch.
  if (update !== null && !isHeldBack(memory, update.version, desktopVersion)) {
    if (isPostponed(memory, update.version, now)) return null;
    const { notesUrl, t3Version, version } = update;
    const later = () => postponeUpdate(version);
    return {
      key: `available:${version}`,
      toast: {
        title: gt`Starcode ${{ version }} is available`,
        description:
          desktopVersion !== null && needsNewerT3(update, desktopVersion)
            ? gt`It is made for T3 Code ${{ t3Version }}, so update T3 Code as well.`
            : gt`You have ${{ version: build.version }}.`,
        actionProps: { children: gt({ context: "verb" })`Update`, onClick: startNow },
        data: {
          leadingIcon: <DownloadIcon aria-hidden className="size-4" />,
          secondaryActionVariant: "ghost",
          secondaryActionProps: { children: gt`Later`, onClick: later },
          ...(notesUrl !== null
            ? {
                additionalActions: [
                  {
                    id: "notes",
                    props: {
                      children: gt`What's new`,
                      onClick: () => void ensureLocalApi().shell.openExternal(notesUrl),
                    },
                  },
                ],
              }
            : {}),
        },
      },
      onClose: later,
    };
  }
  const mismatch =
    settled && desktopVersion !== null ? resolveT3VersionMismatch(desktopVersion, build) : null;
  if (mismatch !== null && memory.dismissedMismatch !== mismatch.dismissKey) {
    const dismiss = () => dismissMismatch(mismatch.dismissKey);
    const command = mismatchCommand(mismatch);
    const gotIt = { children: gt`Got it`, onClick: dismiss };
    return {
      key: mismatch.dismissKey,
      toast: {
        type: "info",
        ...mismatchText(mismatch, build, messages),
        actionProps: command === undefined ? gotIt : copyAction(command),
        ...(command === undefined
          ? {}
          : { data: { secondaryActionVariant: "ghost", secondaryActionProps: gotIt } }),
      },
      onClose: dismiss,
    };
  }
  return null;
}

let shown: { readonly id: string; notice: Notice } | null = null;

function showNotice(notice: Notice | null): void {
  if (shown !== null && shown.notice.key !== notice?.key) {
    const { id } = shown;
    // Cleared first, so that closing it here does not count as the user closing it.
    shown = null;
    toastManager.close(id);
  }
  if (notice === null) return;
  const toast: ToastManagerAddOptions<ThreadToastData> = {
    timeout: 0,
    ...notice.toast,
    data: { actionLayout: "stacked-end", ...notice.toast.data },
  };
  if (shown !== null) {
    shown.notice = notice;
    toastManager.update(shown.id, toast);
    return;
  }
  const id = toastManager.add({
    ...toast,
    onClose: () => {
      if (shown?.id !== id) return;
      const { onClose } = shown.notice;
      shown = null;
      onClose();
    },
  });
  shown = { id, notice };
}
