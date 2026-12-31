import { compareSemverVersions } from "@t3tools/shared/semver";

import { type StarcodeChannel, type StarcodeVersion, t3VersionChannel } from "./version";

/**
 * How the installed T3 Code desktop app differs from the T3 Code this build is made from.
 *
 * versionSkew.ts already warns about each server that is behind this client, wherever that server
 * is shown. This is about the desktop app itself, and also covers what that check leaves out on
 * purpose: a T3 Code that is ahead of this build, or on the other channel.
 */
export interface T3VersionMismatch {
  readonly kind: "channel" | "t3-older" | "t3-newer";
  readonly desktopVersion: string;
  readonly desktopChannel: StarcodeChannel;
  /** Dismissing holds for this key, so T3 Code's daily updates do not bring the notice back. */
  readonly dismissKey: string;
}

/** T3 Code releases several nightlies a day, and Starcode follows a little later. */
const NIGHTLY_TOLERANCE_DAYS = 2;
const DAY_MS = 24 * 60 * 60_000;

function nightlyDay(t3Version: string): number {
  const [, year, month, day] = /-nightly\.(\d{4})(\d{2})(\d{2})\./.exec(t3Version) ?? [];
  return Date.UTC(Number(year), Number(month) - 1, Number(day)) / DAY_MS;
}

/** Whether a release is made for a T3 Code that is newer than the installed one. */
export function needsNewerT3(release: StarcodeVersion, desktopVersion: string): boolean {
  return compareSemverVersions(desktopVersion, release.t3Version) < 0;
}

/** Null when they match closely enough, or when the app is not a released T3 Code. */
export function resolveT3VersionMismatch(
  desktopVersion: string,
  build: StarcodeVersion,
): T3VersionMismatch | null {
  const desktopChannel = t3VersionChannel(desktopVersion);
  if (desktopChannel === null) return null;
  if (desktopChannel !== build.channel) {
    const dismissKey = `channel:${desktopChannel}`;
    return { kind: "channel", desktopVersion, desktopChannel, dismissKey };
  }
  const difference = compareSemverVersions(desktopVersion, build.t3Version);
  if (difference === 0) return null;
  if (
    desktopChannel === "nightly" &&
    Math.abs(nightlyDay(desktopVersion) - nightlyDay(build.t3Version)) <= NIGHTLY_TOLERANCE_DAYS
  ) {
    return null;
  }
  const kind = difference < 0 ? "t3-older" : "t3-newer";
  return { kind, desktopVersion, desktopChannel, dismissKey: `${kind}:${build.version}` };
}
