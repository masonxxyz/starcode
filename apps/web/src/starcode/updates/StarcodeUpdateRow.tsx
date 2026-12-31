import { formatRelativeTimeLabel } from "@t3tools/client-runtime/relative-time";
import { T, msg, useGT, useMessages } from "gt-react";

import { Button } from "../../components/ui/button";
import { SettingsRow } from "../../components/settings/settingsLayout";
import { useCopyToClipboard } from "../../hooks/useCopyToClipboard";
import { useNowMinute } from "../../hooks/useNowMinute";
import { useDesktopUpdateState } from "../../state/desktopUpdate";
import { STARCODE_BUILD } from "./build";
import { type StarcodeBuildProps, canUpdateStarcode } from "./StarcodeUpdates";
import { startStarcodeUpdate } from "./startStarcodeUpdate";
import { updateCommandsFor } from "./updateCommand";
import { rememberedUpdate } from "./updateMemory";
import { checkForUpdate, useStarcodeUpdateStore } from "./updateStore";
import { channelName, failureText, mismatchText } from "./updateText";
import type { StarcodeVersion } from "./version";
import { resolveT3VersionMismatch } from "./versionMatch";

/** The installed Starcode version, when it last looked for a new one, and the buttons to do so. */
export function StarcodeUpdateRow({ build = STARCODE_BUILD }: StarcodeBuildProps) {
  const gt = useGT();
  if (build === null) {
    return (
      <SettingsRow
        title={gt`Starcode`}
        description={gt`Development build. It does not look for updates.`}
      />
    );
  }
  return canUpdateStarcode() ? (
    <UpdateRow build={build} />
  ) : (
    <SettingsRow title={<VersionTitle build={build} />} />
  );
}

function VersionTitle({ build }: { readonly build: StarcodeVersion }) {
  const gt = useGT();
  return (
    <span className="inline-flex flex-wrap items-baseline gap-x-2">
      {gt`Starcode`}
      <code className="text-2xs font-medium text-muted-foreground">{build.version}</code>
    </span>
  );
}

function UpdateRow({ build }: { readonly build: StarcodeVersion }) {
  const gt = useGT();
  const messages = useMessages();
  useNowMinute();
  const { memory, checking, checkFailed, run } = useStarcodeUpdateStore();
  const desktopVersion = useDesktopUpdateState()?.currentVersion ?? null;
  const { copyToClipboard, isCopied } = useCopyToClipboard<void>({
    target: {
      target: "update command",
      unavailableMessage: msg("Clipboard API is unavailable while copying the update command."),
      failureMessage: msg("Failed to copy the update command to the clipboard."),
    },
  });
  const update = rememberedUpdate(memory, build);
  const command = updateCommandsFor(window.desktopBridge?.getClientPlatform() ?? "")?.manual;
  const mismatch = desktopVersion === null ? null : resolveT3VersionMismatch(desktopVersion, build);
  const running = run.status === "running";

  const checked =
    memory.checkedAt === undefined
      ? gt`Not checked for updates yet.`
      : gt`Checked for updates ${{
          time: formatRelativeTimeLabel(new Date(memory.checkedAt).toISOString(), messages),
        }}.`;
  const state = checkFailed
    ? gt`Could not check for updates. Try again when you are online.`
    : update !== null
      ? gt`Version ${{ version: update.version }} is available.`
      : checked;
  const status = running
    ? (run.progress ?? gt`Updating. The window reloads when it is done.`)
    : run.status === "installed"
      ? gt`The update is installed. Reload the window to use it.`
      : run.status === "failed"
        ? failureText(run, build, messages).description
        : mismatch !== null
          ? mismatchText(mismatch, build, messages).description
          : undefined;

  return (
    <SettingsRow
      title={<VersionTitle build={build} />}
      description={
        <>
          {gt`${{ channel: channelName(build.channel, messages) }} channel.`} {state}
        </>
      }
      status={status}
      control={
        <div className="flex flex-wrap justify-end gap-2">
          {run.status === "failed" && run.failure !== "unchanged" && command !== undefined ? (
            <Button size="sm" variant="outline" onClick={() => copyToClipboard(command, undefined)}>
              {isCopied ? gt`Copied` : gt`Copy command`}
            </Button>
          ) : null}
          <Button
            size="sm"
            variant="outline"
            disabled={checking || running}
            onClick={() => void checkForUpdate(build, 0)}
          >
            {checking ? gt`Checking…` : gt`Check for updates`}
          </Button>
          {run.status === "installed" ? (
            <Button size="sm" onClick={() => window.location.reload()}>
              <T>Reload</T>
            </Button>
          ) : update !== null ? (
            <Button
              size="sm"
              disabled={running}
              onClick={() => void startStarcodeUpdate(build, messages)}
            >
              {running ? gt`Updating…` : gt({ context: "verb" })`Update`}
            </Button>
          ) : null}
        </div>
      }
    />
  );
}
