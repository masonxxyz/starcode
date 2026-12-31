import { expect, it } from "vite-plus/test";

import { readStarcodeBuild, starcodeBuildDefine } from "../../../vite/starcodeBuild";

it("reads a release build's version and channel from the environment", () => {
  expect(readStarcodeBuild({})).toBeNull();
  expect(
    readStarcodeBuild({ STARCODE_VERSION: "0.1.18-starcode.1", STARCODE_CHANNEL: "stable" }),
  ).toMatchObject({ version: "0.1.18-starcode.1", channel: "stable", t3Version: "0.1.18" });
});

it("fails a release whose version or channel is wrong", () => {
  expect(() =>
    readStarcodeBuild({ STARCODE_VERSION: "0.1.18", STARCODE_CHANNEL: "stable" }),
  ).toThrow("STARCODE_VERSION");
  expect(() =>
    readStarcodeBuild({ STARCODE_VERSION: "0.1.18-starcode.1", STARCODE_CHANNEL: "nightly" }),
  ).toThrow("STARCODE_CHANNEL");
  expect(() => readStarcodeBuild({ STARCODE_VERSION: "0.1.18-starcode.1" })).toThrow(
    "STARCODE_CHANNEL",
  );
});

it("keeps T3 Code's own release links on T3 Code's repository", () => {
  expect(starcodeBuildDefine()["import.meta.env.T3CODE_DESKTOP_UPDATE_REPOSITORY"]).toBe('""');
});
