import { msg } from "gt-react";

import type { MessageResolver } from "../../i18n/messages";
import { updateCommandsFor } from "./updateCommand";
import type { RunState } from "./updateStore";
import type { StarcodeChannel, StarcodeVersion } from "./version";
import type { T3VersionMismatch } from "./versionMatch";

interface NoticeText {
  readonly title: string;
  readonly description: string;
}

export function channelName(channel: StarcodeChannel, resolve: MessageResolver): string {
  return channel === "nightly"
    ? resolve(msg({ context: "release track" })`Nightly`)
    : resolve(msg({ context: "release track" })`Stable`);
}

/** What went wrong and what to do about it. The notice has the button that copies the command. */
export function failureText(
  run: Extract<RunState, { readonly status: "failed" }>,
  build: StarcodeVersion,
  resolve: MessageResolver,
): NoticeText {
  const version = build.version;
  const title = resolve(msg("Could not update Starcode"));
  switch (run.failure) {
    case "unavailable":
      return {
        title: resolve(msg("Update Starcode from a terminal")),
        description: resolve(
          msg(
            "T3 Code's local server is not available to do it for you. Copy the command and run it in a terminal on this computer.",
          ),
        ),
      };
    case "missing":
      return {
        title,
        description: resolve(
          msg(
            "The starcode command is not where its installer puts it. Install Starcode again, or copy the command and run it in a terminal on this computer.",
          ),
        ),
      };
    case "no-answer":
      return {
        title,
        description: resolve(
          msg(
            "The update command did not answer. Copy it and run it in a terminal on this computer.",
          ),
        ),
      };
    case "failed":
      return {
        title,
        description: resolve(
          run.message === null
            ? msg`The update command failed, so you still have ${{ version }}. Copy it and run it in a terminal to see why.`
            : msg`${{ error: run.message }} You still have ${{ version }}. You can also copy the command and run it in a terminal.`,
        ),
      };
    case "unchanged":
      return {
        title: resolve(msg("This window still runs the old Starcode")),
        description: resolve(
          msg`The update finished, but this window loaded ${{ version }}. Choose the folder Starcode is installed in under View > Use Custom Frontend in T3 Code's menu.`,
        ),
      };
  }
}

/** Why the update command had nothing to install. It never means that the window will reload. */
export function upToDateText(
  run: Extract<RunState, { readonly status: "up-to-date" }>,
  build: StarcodeVersion,
  resolve: MessageResolver,
): NoticeText {
  if (run.waiting === null) {
    return {
      title: resolve(msg("There was nothing new to install")),
      description: resolve(
        msg`The newest Starcode for your T3 Code is already installed, but this window runs ${{ version: build.version }}. Reload it. If that does not help, choose the folder Starcode is installed in under View > Use Custom Frontend in T3 Code's menu.`,
      ),
    };
  }
  return {
    title: resolve(msg("You have the newest Starcode for your T3 Code")),
    description: waitingText(run.waiting, resolve),
  };
}

/** What brings a release that the installed T3 Code is too old for. */
export function waitingText(release: StarcodeVersion, resolve: MessageResolver): string {
  const { t3Version, version } = release;
  return resolve(
    msg`Starcode ${{ version }} is made for T3 Code ${{ t3Version }}. Update T3 Code to get it.`,
  );
}

/** The command that puts Starcode on T3 Code's channel, when that is what is wrong. */
export function mismatchCommand(mismatch: T3VersionMismatch | null): string | undefined {
  if (mismatch?.kind !== "channel") return undefined;
  const commands = updateCommandsFor(window.desktopBridge?.getClientPlatform() ?? "");
  return commands?.forChannel[mismatch.desktopChannel];
}

/** How the T3 Code app differs from the one this build is made for, and which of the two to update. */
export function mismatchText(
  mismatch: T3VersionMismatch,
  build: StarcodeVersion,
  resolve: MessageResolver,
): NoticeText {
  const { desktopVersion } = mismatch;
  const t3Version = build.t3Version;
  switch (mismatch.kind) {
    case "channel": {
      const t3Channel = channelName(mismatch.desktopChannel, resolve);
      const starcodeChannel = channelName(build.channel, resolve);
      const command = mismatchCommand(mismatch);
      return {
        title: resolve(msg("Starcode and T3 Code are on different channels")),
        description: resolve(
          command === undefined
            ? msg`T3 Code is on ${{ t3Channel }} and Starcode is on ${{ starcodeChannel }}, so some things may not work. Install Starcode's ${{ t3Channel }} build, or switch T3 Code's update track.`
            : msg`T3 Code is on ${{ t3Channel }} and Starcode is on ${{ starcodeChannel }}, so some things may not work. Switch T3 Code's update track, or run this command in a terminal on this computer to get Starcode's ${{ t3Channel }} build: ${{ command }}`,
        ),
      };
    }
    case "t3-older":
      return {
        title: resolve(msg("T3 Code is older than this Starcode")),
        description: resolve(
          msg`This Starcode is made for T3 Code ${{ t3Version }} and you have ${{ desktopVersion }}, so some things may not work. Update T3 Code.`,
        ),
      };
    case "t3-newer":
      return {
        title: resolve(msg("T3 Code is newer than this Starcode")),
        description: resolve(
          msg`This Starcode is made for T3 Code ${{ t3Version }} and you have ${{ desktopVersion }}, so some things may not work. Update Starcode when its next version is out.`,
        ),
      };
  }
}
