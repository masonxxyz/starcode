import { describe, expect, it } from "vite-plus/test";

import { compareStarcodeVersions, parseStarcodeVersion, t3VersionChannel } from "./version";

const parse = (version: string) => {
  const parsed = parseStarcodeVersion(version);
  if (parsed === null) throw new Error(`Not a Starcode version: ${version}`);
  return parsed;
};

describe("parseStarcodeVersion", () => {
  it("reads the two release forms", () => {
    expect(parse("0.1.18-starcode.1")).toEqual({
      version: "0.1.18-starcode.1",
      channel: "stable",
      t3Version: "0.1.18",
      revision: 1,
    });
    expect(parse("0.1.19-nightly.20261231.7085-starcode.2")).toEqual({
      version: "0.1.19-nightly.20261231.7085-starcode.2",
      channel: "nightly",
      t3Version: "0.1.19-nightly.20261231.7085",
      revision: 2,
    });
  });

  it.each([
    "",
    "0.1.18",
    "v0.1.18-starcode.1",
    "0.1.18-starcode",
    "0.1.18-starcode.01",
    "0.1.18-starcode.1 ",
    "0.1.18-starcode.1\n",
    "0.1.18-starcode.1; rm -rf ~",
    "0.1.18-preview.20261231.1-starcode.1",
    "0.1.19-nightly.2026.7085-starcode.2",
    "0.1.18-starcode.99999999999999999999",
  ])("refuses %j", (version) => {
    expect(parseStarcodeVersion(version)).toBeNull();
  });
});

it("orders releases by T3 Code version, then by revision, across channels", () => {
  const ordered = [
    "0.1.9-starcode.12",
    "0.1.18-nightly.20261201.6000-starcode.3",
    "0.1.18-starcode.1",
    "0.1.18-starcode.2",
    "0.1.18-starcode.10",
    "0.1.19-nightly.20261230.7085-starcode.9",
    "0.1.19-nightly.20261231.7085-starcode.1",
    "0.1.19-nightly.20261231.7100-starcode.1",
    "0.1.19-starcode.1",
  ].map(parse);
  expect(ordered.toReversed().toSorted(compareStarcodeVersions)).toEqual(ordered);
  expect(compareStarcodeVersions(ordered[0]!, ordered[0]!)).toBe(0);
});

it("knows the channel of released T3 Code versions only", () => {
  expect(t3VersionChannel("0.1.18")).toBe("stable");
  expect(t3VersionChannel("0.1.19-nightly.20261231.7085")).toBe("nightly");
  expect(t3VersionChannel("0.1.19-preview.20261231.7085")).toBeNull();
  expect(t3VersionChannel("0.0.0-dev")).toBeNull();
});
