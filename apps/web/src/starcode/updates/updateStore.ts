import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import { create } from "zustand";

import { randomUUID } from "../../lib/utils";
import { appAtomRegistry } from "../../rpc/atomRegistry";
import { desktopUpdateStateAtom } from "../../state/desktopUpdate";
import { type StarcodeRelease, fetchChannelRelease } from "./channelFeed";
import {
  type LocalTerminal,
  attachLocalTerminal,
  runInLocalTerminal,
  updateEnvironmentIdAtom,
} from "./localTerminal";
import { RUN_TIMEOUT_MS, followUpdate } from "./runUpdate";
import { updateCommandsFor } from "./updateCommand";
import {
  LATER_MS,
  type UpdateMemory,
  type UpdateRun,
  isCheckDue,
  readUpdateMemory,
  readUpdateRun,
  rememberedUpdate,
  writeUpdateMemory,
  writeUpdateRun,
} from "./updateMemory";
import type { StarcodeVersion } from "./version";
import { needsNewerT3 } from "./versionMatch";

export type UpdateFailure =
  /** This computer has no local server to run the command on. */
  | "unavailable"
  | "missing"
  | "no-answer"
  | "failed"
  /** The update succeeded, yet this window still loads the old build. */
  | "unchanged";

export type RunState =
  | { readonly status: "idle" }
  /** Hidden once the user closed its notice. The update goes on, and only its end is shown. */
  | { readonly status: "running"; readonly progress: string | null; readonly hidden: boolean }
  /** The new build is in place, and T3 Code is about to reload the window. */
  | { readonly status: "installed" }
  /** Nothing was installed. `waiting` is the offered release when it needs a newer T3 Code. */
  | { readonly status: "up-to-date"; readonly waiting: StarcodeRelease | null }
  | {
      readonly status: "failed";
      readonly failure: UpdateFailure;
      readonly message: string | null;
    };

interface StarcodeUpdateState {
  readonly memory: UpdateMemory;
  /** The time of the last look at the clock, which decides whether "Later" is over. */
  readonly now: number;
  readonly checking: boolean;
  /** A check the user asked for failed. The ones we start fail silently. */
  readonly checkFailed: boolean;
  /** The first check of this window is over, whatever it found. */
  readonly settled: boolean;
  readonly run: RunState;
  /** This window is the first one after an update. */
  readonly justUpdated: boolean;
}

const IDLE: RunState = { status: "idle" };
const STARTING: RunState = { status: "running", progress: null, hidden: false };

export const useStarcodeUpdateStore = create<StarcodeUpdateState>()(() => ({
  memory: readUpdateMemory(),
  now: Date.now(),
  checking: false,
  checkFailed: false,
  settled: false,
  run: IDLE,
  justUpdated: false,
}));
const { getState, setState } = useStarcodeUpdateStore;

/** Another window may have written since, so a change starts from what is stored now. */
function changeMemory(change: Partial<UpdateMemory>): void {
  const memory = { ...readUpdateMemory(), ...change };
  writeUpdateMemory(memory);
  setState({ memory, now: Date.now() });
}

/** Asks the feed when `interval` passed since the last check. */
export async function checkForUpdate(build: StarcodeVersion, interval: number): Promise<void> {
  if (getState().checking) return;
  const memory = readUpdateMemory();
  const now = Date.now();
  setState({ memory, now });
  const askedByUser = interval === 0;
  if (!isCheckDue(memory, now, interval) || (!askedByUser && !navigator.onLine)) {
    setState({ settled: true });
    return;
  }
  setState({ checking: true, checkFailed: false });
  try {
    const release = await fetchChannelRelease(build.channel);
    // A channel that offers nothing keeps no older offer either.
    const { latest: _latest, ...rest } = readUpdateMemory();
    const next: UpdateMemory = {
      ...rest,
      checkedAt: Date.now(),
      ...(release ? { latest: { version: release.version, notesUrl: release.notesUrl } } : {}),
    };
    writeUpdateMemory(next);
    setState({ memory: next, now: Date.now() });
  } catch {
    setState({ checkFailed: askedByUser });
  } finally {
    setState({ checking: false, settled: true });
  }
}

export function postponeUpdate(version: string): void {
  changeMemory({ later: { version, until: Date.now() + LATER_MS } });
}

export function dismissMismatch(dismissKey: string): void {
  changeMemory({ dismissedMismatch: dismissKey });
}

export function dismissRun(): void {
  const { run } = getState();
  setState({ run: run.status === "running" ? { ...run, hidden: true } : IDLE });
}

const fail = (failure: UpdateFailure, message: string | null = null) =>
  setState({ run: { status: "failed", failure, message } });

/** The command found nothing newer that fits, although the feed offers a newer version. */
function settleUpToDate(build: StarcodeVersion): void {
  const offered = rememberedUpdate(readUpdateMemory(), build);
  const desktopVersion =
    AsyncResult.getOrElse(appAtomRegistry.get(desktopUpdateStateAtom), () => null)
      ?.currentVersion ?? null;
  const waiting =
    offered !== null && (desktopVersion === null || needsNewerT3(offered, desktopVersion))
      ? offered
      : null;
  if (waiting !== null) changeMemory({ heldBack: { version: waiting.version, desktopVersion } });
  setState({ run: { status: "up-to-date", waiting } });
}

async function follow(
  terminal: LocalTerminal,
  run: UpdateRun,
  build: StarcodeVersion,
): Promise<void> {
  const outcome = await followUpdate(terminal, (progress) => {
    const current = getState().run;
    if (current.status === "running" && current.progress !== progress) {
      setState({ run: { ...current, progress } });
    }
  });
  if (outcome.kind === "updated") {
    writeUpdateRun({ ...run, succeeded: true });
    setState({ run: { status: "installed" } });
    return;
  }
  writeUpdateRun(null);
  if (outcome.kind === "up-to-date") return settleUpToDate(build);
  fail(outcome.kind, outcome.kind === "failed" ? outcome.message : null);
}

/** Runs the starcode command on this computer. T3 Code reloads the window once files change. */
export async function startUpdate(build: StarcodeVersion): Promise<void> {
  if (getState().run.status === "running") return;
  const command = updateCommandsFor(window.desktopBridge?.getClientPlatform() ?? "")?.automatic;
  const environmentId = appAtomRegistry.get(updateEnvironmentIdAtom);
  if (command === undefined || environmentId === null) return fail("unavailable");
  setState({ run: STARTING });
  const run: UpdateRun = {
    environmentId,
    terminalId: `starcode-update-${randomUUID()}`,
    fromVersion: build.version,
    startedAt: Date.now(),
    succeeded: false,
  };
  writeUpdateRun(run);
  const terminal = await runInLocalTerminal(environmentId, run.terminalId, command);
  if (terminal === null) {
    writeUpdateRun(null);
    return fail("no-answer");
  }
  await follow(terminal, run, build);
}

// Taken out of storage when the window loads, so that each result is told once.
let lastRun: UpdateRun | null = null;

/** Reads what an update from before this window loaded came to. */
export function reviewLastRun(build: StarcodeVersion): void {
  const run = readUpdateRun();
  if (run === null) return;
  const updated = run.fromVersion !== build.version;
  const stale = Math.abs(Date.now() - run.startedAt) > RUN_TIMEOUT_MS;
  if (!updated && !run.succeeded && !stale) {
    lastRun = run;
    return;
  }
  writeUpdateRun(null);
  if (stale) return;
  if (updated) {
    lastRun = run;
    setState({ justUpdated: true });
  } else {
    fail("unchanged");
  }
}

/** Follows a command that still ran when the window reloaded, and closes its terminal. */
export async function resumeLastRun(
  build: StarcodeVersion,
  environmentId: EnvironmentId,
): Promise<void> {
  const run = lastRun;
  if (run?.environmentId !== environmentId || getState().run.status === "running") return;
  lastRun = null;
  const terminal = attachLocalTerminal(environmentId, run.terminalId);
  if (run.fromVersion === build.version) {
    setState({ run: STARTING });
    await follow(terminal, run, build);
    // T3 Code restarted and took the terminal with it. Nobody waits for that answer any more.
    const outcome = getState().run;
    if (outcome.status === "failed" && outcome.failure === "no-answer") dismissRun();
    return;
  }
  // The new build is what this window runs, so only the command's own cleanup is left to wait for.
  await followUpdate(terminal, () => {});
}

export function acknowledgeUpdated(): void {
  setState({ justUpdated: false });
}
