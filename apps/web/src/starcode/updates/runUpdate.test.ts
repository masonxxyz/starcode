import { afterEach, beforeEach, expect, it, vi } from "vite-plus/test";

import type { TerminalListener } from "./localTerminal";
import { RUN_TIMEOUT_MS, SECOND_ENTER_MS, START_TIMEOUT_MS, followUpdate } from "./runUpdate";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

function fakeTerminal(first?: string) {
  let listener: TerminalListener = () => {};
  const stop = vi.fn();
  const close = vi.fn(async () => {});
  const pressEnter = vi.fn();
  const print = (output: string | null) => listener(output);
  const listen = (next: TerminalListener) => {
    listener = next;
    if (first !== undefined) next(first);
    return stop;
  };
  return { listen, pressEnter, close, stop, print };
}

const START = "[starcode-start:1]\n";

it("reports steps, then the result, and closes the terminal once", async () => {
  const terminal = fakeTerminal();
  const steps: string[] = [];
  const outcome = followUpdate(terminal, (step) => steps.push(step));
  terminal.print("$ sh -c ...");
  terminal.print(`${START}starcode: downloading\n`);
  terminal.print(`${START}starcode: downloading\n[starcode-result:0]\n`);
  terminal.print(null);
  await expect(outcome).resolves.toEqual({ kind: "updated" });
  expect(steps).toEqual(["downloading"]);
  expect(terminal.close).toHaveBeenCalledOnce();
  expect(terminal.stop).toHaveBeenCalled();
});

it("reads a result that was there before it listened", async () => {
  const terminal = fakeTerminal(`${START}[starcode-result:missing]\n`);
  await expect(followUpdate(terminal, () => {})).resolves.toEqual({ kind: "missing" });
  expect(terminal.stop).toHaveBeenCalled();
});

it("presses Enter once more when the command waits on the prompt", async () => {
  const terminal = fakeTerminal();
  const outcome = followUpdate(terminal, () => {});
  await vi.advanceTimersByTimeAsync(SECOND_ENTER_MS);
  expect(terminal.pressEnter).toHaveBeenCalledOnce();
  terminal.print(`${START}[starcode-result:0]\n`);
  await expect(outcome).resolves.toEqual({ kind: "updated" });
});

it("types nothing into a command that runs", async () => {
  const terminal = fakeTerminal(START);
  void followUpdate(terminal, () => {});
  await vi.advanceTimersByTimeAsync(START_TIMEOUT_MS);
  expect(terminal.pressEnter).not.toHaveBeenCalled();
});

it("gives up when the shell never runs the command", async () => {
  const terminal = fakeTerminal();
  const outcome = followUpdate(terminal, () => {});
  terminal.print("Would you like to update your shell? [Y/n]");
  await vi.advanceTimersByTimeAsync(START_TIMEOUT_MS);
  await expect(outcome).resolves.toEqual({ kind: "no-answer" });
  expect(terminal.close).toHaveBeenCalledOnce();
});

it("gives a started update much longer, but not forever", async () => {
  const terminal = fakeTerminal(START);
  const settled = vi.fn();
  const outcome = followUpdate(terminal, () => {}).then(settled);
  await vi.advanceTimersByTimeAsync(RUN_TIMEOUT_MS - 1);
  expect(settled).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(1);
  await outcome;
  expect(settled).toHaveBeenCalledWith({ kind: "no-answer" });
});

it("ends when the terminal goes away", async () => {
  const terminal = fakeTerminal(START);
  const outcome = followUpdate(terminal, () => {});
  terminal.print(null);
  await expect(outcome).resolves.toEqual({ kind: "no-answer" });
});
