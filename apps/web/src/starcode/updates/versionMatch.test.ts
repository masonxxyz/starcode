import { expect, it } from "vite-plus/test";

import { parseStarcodeVersion } from "./version";
import { resolveT3VersionMismatch } from "./versionMatch";

const STABLE = parseStarcodeVersion("0.1.18-starcode.1")!;
const NIGHTLY = parseStarcodeVersion("0.1.19-nightly.20261230.7085-starcode.2")!;

it.each([
  ["0.1.18", STABLE, undefined],
  ["0.1.17", STABLE, "t3-older"],
  ["0.1.19", STABLE, "t3-newer"],
  ["0.1.19-nightly.20261230.7085", STABLE, "channel"],
  ["0.1.18", NIGHTLY, "channel"],
  ["0.1.19-nightly.20261230.7085", NIGHTLY, undefined],
  // T3 Code releases several nightlies a day, and the day after a release has a new number.
  ["0.1.19-nightly.20261230.7090", NIGHTLY, undefined],
  ["0.1.20-nightly.20270101.7110", NIGHTLY, undefined],
  ["0.1.19-nightly.20261228.7001", NIGHTLY, undefined],
  ["0.1.20-nightly.20270102.7140", NIGHTLY, "t3-newer"],
  ["0.1.19-nightly.20261227.6950", NIGHTLY, "t3-older"],
  // Not a release: nobody can say what it matches.
  ["0.0.0-dev", STABLE, undefined],
] as const)("compares T3 Code %s with the build", (desktopVersion, build, kind) => {
  expect(resolveT3VersionMismatch(desktopVersion, build)?.kind).toBe(kind);
});

it("stays dismissed while T3 Code goes on updating", () => {
  const key = (version: string, build = NIGHTLY) =>
    resolveT3VersionMismatch(version, build)?.dismissKey;
  expect(key("0.1.20-nightly.20270105.7200")).toBe(key("0.1.20-nightly.20270106.7230"));
  expect(key("0.1.20-nightly.20270105.7200", STABLE)).toBe(
    key("0.1.20-nightly.20270106.7230", parseStarcodeVersion("0.1.18-starcode.2")!),
  );
});
