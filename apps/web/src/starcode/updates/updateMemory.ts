import { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import * as Schema from "effect/Schema";

import {
  getLocalStorageItem,
  removeLocalStorageItem,
  setLocalStorageItem,
} from "../../hooks/useLocalStorage";
import { type StarcodeRelease, safeNotesUrl } from "./channelFeed";
import { type StarcodeVersion, compareStarcodeVersions, parseStarcodeVersion } from "./version";

// The stock T3 Code frontend shares this localStorage and never reads keys of this prefix.
const MEMORY_KEY = "starcode:updates:v1";
const RUN_KEY = "starcode:update-run:v1";

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
export const CHECK_INTERVAL_MS = 4 * HOUR_MS;
/** A window that just opened checks sooner, but not when it only reloaded. */
export const STARTUP_CHECK_INTERVAL_MS = 30 * MINUTE_MS;
export const LATER_MS = 24 * HOUR_MS;

const Memory = Schema.Struct({
  checkedAt: Schema.optionalKey(Schema.Number),
  latest: Schema.optionalKey(
    Schema.Struct({ version: Schema.String, notesUrl: Schema.NullOr(Schema.String) }),
  ),
  later: Schema.optionalKey(Schema.Struct({ version: Schema.String, until: Schema.Number })),
  /** A version the command did not install, as it needs a newer T3 Code than `desktopVersion`. */
  heldBack: Schema.optionalKey(
    Schema.Struct({ version: Schema.String, desktopVersion: Schema.NullOr(Schema.String) }),
  ),
  dismissedMismatch: Schema.optionalKey(Schema.String),
});
export type UpdateMemory = typeof Memory.Type;

const UpdateRun = Schema.Struct({
  environmentId: EnvironmentId,
  terminalId: Schema.String,
  /** The Starcode version that started the update. */
  fromVersion: Schema.String,
  startedAt: Schema.Number,
  /** The command reported success, so a window that is still on `fromVersion` did not change. */
  succeeded: Schema.Boolean,
});
/** An update in progress. It outlives the window, which T3 Code reloads as soon as files change. */
export type UpdateRun = typeof UpdateRun.Type;

export function readUpdateMemory(): UpdateMemory {
  try {
    return getLocalStorageItem(MEMORY_KEY, Memory) ?? {};
  } catch {
    return {};
  }
}

/** Storage can be full or blocked. The update then only forgets, so nobody needs to hear of it. */
export function writeUpdateMemory(memory: UpdateMemory): void {
  try {
    setLocalStorageItem(MEMORY_KEY, memory, Memory);
  } catch {}
}

export function readUpdateRun(): UpdateRun | null {
  try {
    return getLocalStorageItem(RUN_KEY, UpdateRun);
  } catch {
    return null;
  }
}

export function writeUpdateRun(run: UpdateRun | null): void {
  try {
    if (run === null) removeLocalStorageItem(RUN_KEY);
    else setLocalStorageItem(RUN_KEY, run, UpdateRun);
  } catch {}
}

/** Whether `interval` passed since the last check. A clock set back counts as passed. */
export function isCheckDue(memory: UpdateMemory, now: number, interval: number): boolean {
  const elapsed = now - (memory.checkedAt ?? Number.NEGATIVE_INFINITY);
  return elapsed >= interval || elapsed < 0;
}

/** "Later" holds for a day, and only for the version it was said about. */
export function isPostponed(memory: UpdateMemory, version: string, now: number): boolean {
  const later = memory.later;
  if (later?.version !== version) return false;
  const remaining = later.until - now;
  return remaining > 0 && remaining <= LATER_MS;
}

/**
 * Whether `version` waits for another T3 Code. It ends with a newer Starcode or another T3 Code.
 * Until the desktop app has told its version, nothing says that it changed.
 */
export function isHeldBack(
  memory: UpdateMemory,
  version: string,
  desktopVersion: string | null,
): boolean {
  const heldBack = memory.heldBack;
  if (heldBack?.version !== version) return false;
  return desktopVersion === null || heldBack.desktopVersion === desktopVersion;
}

/** The remembered release when it is newer than `build`. Stored text is checked like the feed. */
export function rememberedUpdate(
  memory: UpdateMemory,
  build: StarcodeVersion,
): StarcodeRelease | null {
  const latest = parseStarcodeVersion(memory.latest?.version ?? "");
  if (latest === null || !isUpdateFor(build, latest)) return null;
  return { ...latest, notesUrl: safeNotesUrl(memory.latest?.notesUrl ?? "") };
}

function isUpdateFor(build: StarcodeVersion, release: StarcodeVersion): boolean {
  return release.channel === build.channel && compareStarcodeVersions(release, build) > 0;
}
