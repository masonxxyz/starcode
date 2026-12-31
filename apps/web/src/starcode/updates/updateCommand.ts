import type { StarcodeChannel } from "./version";

/**
 * The commands that update Starcode, and how to read what they print. Every command is a constant:
 * nothing from the update feed may reach a shell.
 */

// The shell echoes what we type, so no marker may match the typed text: each needs a value that
// only the running script can fill in.
const START_MARKER = /\[starcode-start:\d+\]/;
const RESULT_MARKER = /\[starcode-result:(-?\d+|missing)\]/;
const ERROR_PREFIX = "starcode: error: ";
const PROGRESS_PREFIX = "starcode: ";
/** Printed instead of any progress when nothing newer fits the installed T3 Code. */
const UP_TO_DATE_LINE = "starcode: up-to-date";
const MAX_LINE_LENGTH = 300;

// Single-quoted for `sh -c`, which bash, zsh, fish, tcsh and nushell all pass on unchanged. So it
// holds no single quote, backslash or exclamation mark.
const POSIX_SCRIPT = [
  'c="$HOME/.starcode/bin/starcode"',
  'echo "[starcode-start:$$]"',
  "r=missing",
  'if [ -x "$c" ]; then "$c" update; r=$?; fi',
  'echo "[starcode-result:$r]"',
].join("; ");

// A child process runs the script, so its exit code is right whether it exits, throws or ends.
const WINDOWS_SCRIPT = [
  "$ProgressPreference = 'SilentlyContinue'",
  "$s = Join-Path $env:LOCALAPPDATA 'Starcode\\starcode.ps1'",
  'Write-Output "[starcode-start:$PID]"',
  "$r = 'missing'",
  "if (Test-Path -LiteralPath $s) { & (Join-Path $PSHOME 'powershell.exe') -NoProfile -ExecutionPolicy Bypass -File $s update; $r = $LASTEXITCODE }",
  'Write-Output "[starcode-result:$r]"',
].join("\n");

/** Base64 of UTF-16LE, which is what PowerShell's -EncodedCommand reads. The script is ASCII. */
function encodePowerShell(script: string): string {
  return btoa(Array.from(script, (character) => `${character}\0`).join(""));
}

/** What a computer runs, from Node's name for its system. Null for a system Starcode has no command for. */
export interface UpdateCommands {
  /** Typed into T3 Code's own terminal. Works in any common shell and reports its result. */
  readonly automatic: string;
  /** Shown to the user, to paste into a terminal of theirs. */
  readonly manual: string;
  /** The same, for installing the build of a channel and staying on it. */
  readonly forChannel: Readonly<Record<StarcodeChannel, string>>;
}

const POSIX_MANUAL = "~/.starcode/bin/starcode update";
// No `$`: a PowerShell window would expand it before the inner one reads the path.
const windowsManual = (args: string) =>
  `powershell.exe -NoProfile -ExecutionPolicy Bypass -Command "& (Join-Path ([Environment]::GetFolderPath('LocalApplicationData')) 'Starcode\\starcode.ps1') ${args}"`;

export function updateCommandsFor(clientPlatform: string): UpdateCommands | null {
  if (clientPlatform === "win32") {
    return {
      // cmd, PowerShell, Git Bash and WSL (through Windows interop) all find powershell.exe, and
      // the encoded script has nothing any of them would expand.
      automatic: `powershell.exe -NoProfile -ExecutionPolicy Bypass -EncodedCommand ${encodePowerShell(WINDOWS_SCRIPT)}`,
      manual: windowsManual("update"),
      forChannel: {
        stable: windowsManual("update -Channel stable"),
        nightly: windowsManual("update -Channel nightly"),
      },
    };
  }
  if (clientPlatform === "darwin" || clientPlatform === "linux") {
    return {
      automatic: `sh -c '${POSIX_SCRIPT}'`,
      manual: POSIX_MANUAL,
      forChannel: {
        stable: `${POSIX_MANUAL} --channel stable`,
        nightly: `${POSIX_MANUAL} --channel nightly`,
      },
    };
  }
  return null;
}

export type UpdateResult =
  | { readonly kind: "updated" }
  /** Nothing was installed: the newest build for the installed T3 Code is already there. */
  | { readonly kind: "up-to-date" }
  /** The starcode command is not on this computer. */
  | { readonly kind: "missing" }
  | { readonly kind: "failed"; readonly message: string | null };

export interface UpdateOutput {
  /** The script runs. Until then the shell may still be starting, or not understand it. */
  readonly started: boolean;
  /** The last thing the command said it is doing. */
  readonly progress: string | null;
  readonly result: UpdateResult | null;
}

/** Terminal output as lines of text. Windows moves the cursor where other systems print a newline. */
function terminalLines(output: string): ReadonlyArray<string> {
  return output
    .replace(/\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)/g, "")
    .replace(/\x1b\[\d*(?:;\d*)?[Hf]/g, "\n")
    .replace(/\x1b\[(\d*)C/g, (_, count: string) => " ".repeat(Math.min(Number(count) || 1, 200)))
    .replace(/\x1b(?:\[[0-?]*[ -/]*[@-~]|[ -/]*[0-~])/g, "")
    .split(/[\r\n]+/)
    .map((line) => line.replace(/[\x00-\x1f\x7f-\x9f]/g, "").trim())
    .filter((line) => line !== "");
}

const lastWithPrefix = (lines: ReadonlyArray<string>, prefix: string): string | null =>
  lines
    .findLast((line) => line.startsWith(prefix))
    ?.slice(prefix.length)
    .slice(0, MAX_LINE_LENGTH) || null;

export function parseUpdateOutput(output: string): UpdateOutput {
  const lines = terminalLines(output);
  const start = lines.findIndex((line) => START_MARKER.test(line));
  if (start === -1) return { started: false, progress: null, result: null };
  const printed = lines.slice(start);
  const error = lastWithPrefix(printed, ERROR_PREFIX);
  const code = printed.map((line) => RESULT_MARKER.exec(line)?.[1]).find((value) => value);
  return {
    started: true,
    progress: lastWithPrefix(
      printed.filter((line) => !line.startsWith(ERROR_PREFIX) && line !== UP_TO_DATE_LINE),
      PROGRESS_PREFIX,
    ),
    result:
      code === undefined
        ? null
        : code === "missing"
          ? { kind: "missing" }
          : code === "0"
            ? { kind: printed.includes(UP_TO_DATE_LINE) ? "up-to-date" : "updated" }
            : { kind: "failed", message: error },
  };
}
