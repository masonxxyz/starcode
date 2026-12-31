// oxlint-disable effecttsgo/node-builtin-import -- runs the real command with the system's sh and a fake starcode on disk.
import * as NodeChildProcess from "node:child_process";
import * as NodeFS from "node:fs";
import * as NodeOS from "node:os";
import * as NodePath from "node:path";

import { describe, expect, it } from "vite-plus/test";

import { parseUpdateOutput, updateCommandsFor } from "./updateCommand";

const START = "[starcode-start:4242]\r\n";

describe("updateCommandsFor", () => {
  it("has a command for each system the desktop app runs on", () => {
    expect(updateCommandsFor("darwin")).toEqual(updateCommandsFor("linux"));
    expect(updateCommandsFor("linux")?.manual).toBe("~/.starcode/bin/starcode update");
    expect(updateCommandsFor("freebsd")).toBeNull();
  });

  it("switches to a channel with the same command", () => {
    expect(updateCommandsFor("darwin")!.forChannel).toEqual({
      stable: "~/.starcode/bin/starcode update --channel stable",
      nightly: "~/.starcode/bin/starcode update --channel nightly",
    });
    const windows = updateCommandsFor("win32")!;
    expect(windows.manual).toMatch(/'Starcode\\starcode\.ps1'\) update"$/);
    expect(windows.forChannel.nightly).toBe(
      windows.manual.replace(/update"$/, 'update -Channel nightly"'),
    );
  });

  it("gives Windows shells nothing they could expand", () => {
    const command = updateCommandsFor("win32")!.automatic;
    expect(command).toMatch(
      /^powershell\.exe -NoProfile -ExecutionPolicy Bypass -EncodedCommand [A-Za-z0-9+/]+=*$/,
    );
    // cmd reads at most 8191 characters.
    expect(command.length).toBeLessThan(4_000);
    const script = Buffer.from(command.split(" ").at(-1)!, "base64").toString("utf16le");
    expect(script).toContain("Join-Path $env:LOCALAPPDATA 'Starcode\\starcode.ps1'");
    expect(script).toContain("-File $s update");
  });

  it("types no quote, backslash or exclamation mark that a Unix shell reads differently", () => {
    const command = updateCommandsFor("linux")!.automatic;
    expect(command.match(/^sh -c '([^'\\!]+)'$/)).not.toBeNull();
  });

  it("does not take the echo of the typed command for output", () => {
    for (const platform of ["linux", "win32"]) {
      const echo = `$ ${updateCommandsFor(platform)!.automatic}\r\n`;
      expect(parseUpdateOutput(echo).started).toBe(false);
      expect(parseUpdateOutput(`${echo}${START}`).result).toBeNull();
    }
  });
});

// Windows has no sh.
describe.skipIf(NodePath.sep === "\\")("the Unix command", () => {
  const run = (starcode: string | null) => {
    const home = NodeFS.mkdtempSync(NodePath.join(NodeOS.tmpdir(), "starcode home "));
    try {
      if (starcode !== null) {
        const bin = NodePath.join(home, ".starcode", "bin");
        NodeFS.mkdirSync(bin, { recursive: true });
        NodeFS.writeFileSync(NodePath.join(bin, "starcode"), `#!/bin/sh\n${starcode}\n`, {
          mode: 0o755,
        });
      }
      const output = NodeChildProcess.execFileSync(
        "sh",
        ["-c", updateCommandsFor("linux")!.automatic],
        { env: { ...process.env, HOME: home }, encoding: "utf8" },
      );
      return parseUpdateOutput(output);
    } finally {
      NodeFS.rmSync(home, { recursive: true, force: true });
    }
  };

  it("reports success", () => {
    const output = run('[ "$1" = update ] || exit 9; echo "starcode: downloading"');
    expect(output).toEqual({
      started: true,
      progress: "downloading",
      result: { kind: "updated" },
    });
  });

  it("reports that nothing newer fits, which is neither an update nor progress", () => {
    expect(run('echo "starcode: up-to-date"; echo "It is already installed."')).toEqual({
      started: true,
      progress: null,
      result: { kind: "up-to-date" },
    });
  });

  it("reports the error of a failed update", () => {
    expect(run('echo "starcode: error: the checksum is wrong"; exit 3').result).toEqual({
      kind: "failed",
      message: "the checksum is wrong",
    });
  });

  it("reports a missing command", () => {
    expect(run(null).result).toEqual({ kind: "missing" });
  });
});

describe("parseUpdateOutput", () => {
  it("waits for the start and for the whole result", () => {
    expect(parseUpdateOutput("user@host ~ $ ").started).toBe(false);
    expect(parseUpdateOutput(`${START}[starcode-result:1`)).toMatchObject({
      started: true,
      result: null,
    });
  });

  it("reads past colors, titles, progress bars and cursor moves", () => {
    const output =
      "\x1b]0;title\x07\x1b[?25l\x1b[2J\x1b[H[starcode-start:7]\x1b[2;1H" +
      "starcode:\x1b[1Cdownloading\r##  10%\r####  20%\x1b[3;1H" +
      "\x1b[31mstarcode: error: no space left\x1b[0m\x1b[K\x1b[4;1H[starcode-result:1]\x1b[?25h";
    expect(parseUpdateOutput(output)).toEqual({
      started: true,
      progress: "downloading",
      result: { kind: "failed", message: "no space left" },
    });
  });

  it("keeps the last step and does not call an error progress", () => {
    const output = `${START}starcode: downloading\nstarcode: checking\nstarcode: error: bad\n`;
    expect(parseUpdateOutput(output).progress).toBe("checking");
  });

  it("takes only the whole line of a command that succeeded for up to date", () => {
    const kind = (line: string, code: number) =>
      parseUpdateOutput(`${START}${line}\r\n[starcode-result:${code}]\r\n`).result?.kind;
    expect(kind("\x1b[32mstarcode: up-to-date\x1b[0m", 0)).toBe("up-to-date");
    expect(kind("starcode: up-to-date", 1)).toBe("failed");
    expect(kind("starcode: up-to-date builds.txt", 0)).toBe("updated");
  });

  it("reads the negative exit codes of Windows", () => {
    expect(parseUpdateOutput(`${START}[starcode-result:-1073741510]`).result).toEqual({
      kind: "failed",
      message: null,
    });
  });

  it("ignores errors from before the command, and cuts long ones", () => {
    const long = "x".repeat(5_000);
    const output = `starcode: error: old\n${START}starcode: error: ${long}\n[starcode-result:1]`;
    const { result } = parseUpdateOutput(output);
    expect(result).toEqual({ kind: "failed", message: "x".repeat(300) });
  });
});
