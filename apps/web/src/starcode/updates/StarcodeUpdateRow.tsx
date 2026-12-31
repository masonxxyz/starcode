import { formatRelativeTimeLabel } from "@t3tools/client-runtime/relative-time";
import { T, msg, useGT, useMessages } from "gt-react";
import type { ReactNode } from "react";

import { APP_VERSION } from "../../branding";
import { Button } from "../../components/ui/button";
import { SettingsRow } from "../../components/settings/settingsLayout";
import { useSearchableSetting } from "../../components/settings/settingsSearch";
import { useCopyToClipboard } from "../../hooks/useCopyToClipboard";
import { useNowMinute } from "../../hooks/useNowMinute";
import { useDesktopUpdateState } from "../../state/desktopUpdate";
import { STARCODE_BUILD } from "./build";
import { type StarcodeBuildProps, canUpdateStarcode } from "./StarcodeUpdates";
import { startStarcodeUpdate } from "./startStarcodeUpdate";
import { updateCommandsFor } from "./updateCommand";
import { isHeldBack, rememberedUpdate } from "./updateMemory";
import { checkForUpdate, useStarcodeUpdateStore } from "./updateStore";
import {
  channelName,
  failureText,
  mismatchCommand,
  mismatchText,
  upToDateText,
  waitingText,
} from "./updateText";
import type { StarcodeVersion } from "./version";
import { resolveT3VersionMismatch } from "./versionMatch";

/** The installed Starcode version, when it last looked for a new one, and the buttons to do so. */
export function StarcodeUpdateRow({ build = STARCODE_BUILD }: StarcodeBuildProps) {
  const gt = useGT();
  const setting = useSearchableSetting()("starcode-version");
  const builtOn = gt`Built on T3 Code ${{ version: APP_VERSION }}.`;
  if (build === null) {
    return (
      <SettingsRow
        {...setting}
        description={
          <>
            {builtOn} {gt`Development build. It does not look for updates.`}
          </>
        }
      />
    );
  }
  const title = (
    <span className="inline-flex flex-wrap items-baseline gap-x-2">
      {setting.title}
      <code className="text-2xs font-medium text-muted-foreground">{build.version}</code>
    </span>
  );
  return canUpdateStarcode() ? (
    <UpdateRow build={build} id={setting.id} title={title} builtOn={builtOn} />
  ) : (
    <SettingsRow id={setting.id} title={title} description={builtOn} />
  );
}

interface UpdateRowProps {
  readonly build: StarcodeVersion;
  readonly id: string;
  readonly title: ReactNode;
  readonly builtOn: string;
}

function UpdateRow({ build, id, title, builtOn }: UpdateRowProps) {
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
  const waits = update !== null && isHeldBack(memory, update.version, desktopVersion);
  const mismatch = desktopVersion === null ? null : resolveT3VersionMismatch(desktopVersion, build);
  const running = run.status === "running";
  const command =
    run.status === "failed" && run.failure !== "unchanged"
      ? updateCommandsFor(window.desktopBridge?.getClientPlatform() ?? "")?.manual
      : run.status === "idle"
        ? mismatchCommand(mismatch)
        : undefined;

  const checked =
    memory.checkedAt === undefined
      ? gt`Not checked for updates yet.`
      : gt`Checked for updates ${{
          time: formatRelativeTimeLabel(new Date(memory.checkedAt).toISOString(), messages),
        }}.`;
  const state = checkFailed
    ? gt`Could not check for updates. Try again when you are online.`
    : update !== null
      ? waits
        ? waitingText(update, messages)
        : gt`Version ${{ version: update.version }} is available.`
      : checked;
  const status = running
    ? (run.progress ?? gt`Updating. The window reloads when it is done.`)
    : run.status === "installed"
      ? gt`The update is installed. Reload the window to use it.`
      : run.status === "failed"
        ? failureText(run, build, messages).description
        : run.status === "up-to-date"
          ? // Otherwise the description says what the release waits for.
            run.waiting === null
            ? upToDateText(run, build, messages).description
            : undefined
          : mismatch !== null
            ? mismatchText(mismatch, build, messages).description
            : undefined;

  return (
    <SettingsRow
      id={id}
      title={title}
      description={
        <>
          {builtOn} {gt`${{ channel: channelName(build.channel, messages) }} channel.`} {state}
        </>
      }
      status={status}
      control={
        <div className="flex flex-wrap justify-end gap-2">
          {command !== undefined ? (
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
          ) : update !== null && !waits ? (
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
