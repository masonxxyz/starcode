import type { LocalTerminal } from "./localTerminal";
import { type UpdateResult, parseUpdateOutput } from "./updateCommand";

/**
 * PowerShell on macOS and Linux reads an Enter typed while it starts as a line break, and then waits
 * with the command on its prompt. A second Enter runs it. Any other shell sees an empty line.
 */
export const SECOND_ENTER_MS = 8_000;
/** Slow shell startup files run before the command does. */
export const START_TIMEOUT_MS = 60_000;
/** Long enough for a slow download. */
export const RUN_TIMEOUT_MS = 15 * 60_000;

export type UpdateOutcome =
  | UpdateResult
  /** The shell never ran the command, or its terminal went away before it reported a result. */
  | { readonly kind: "no-answer" };

/** Follows the update command to its result, then closes its terminal. */
export function followUpdate(
  terminal: Pick<LocalTerminal, "listen" | "pressEnter" | "close">,
  onProgress: (progress: string) => void,
): Promise<UpdateOutcome> {
  return new Promise((resolve) => {
    let settled = false;
    let started = false;
    let stopListening: (() => void) | undefined;
    const settle = (outcome: UpdateOutcome) => {
      if (settled) return;
      settled = true;
      clearTimeout(enterTimer);
      clearTimeout(startTimer);
      clearTimeout(runTimer);
      stopListening?.();
      void terminal.close();
      resolve(outcome);
    };
    const enterTimer = setTimeout(() => {
      if (!started) terminal.pressEnter();
    }, SECOND_ENTER_MS);
    const startTimer = setTimeout(() => {
      if (!started) settle({ kind: "no-answer" });
    }, START_TIMEOUT_MS);
    const runTimer = setTimeout(() => settle({ kind: "no-answer" }), RUN_TIMEOUT_MS);
    stopListening = terminal.listen((text) => {
      if (settled) return;
      if (text === null) return settle({ kind: "no-answer" });
      const output = parseUpdateOutput(text);
      started ||= output.started;
      if (output.result !== null) settle(output.result);
      else if (output.progress !== null) onProgress(output.progress);
    });
    // The terminal can answer while `listen` is still running.
    if (settled) stopListening();
  });
}
