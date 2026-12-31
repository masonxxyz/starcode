import type { Plugin } from "vite-plus";

import { type StarcodeVersion, parseStarcodeVersion } from "../src/starcode/updates/version";

/** Read by the starcode command and the installers, so they know what a folder holds. */
const MANIFEST_FILE = "starcode.json";

/** What this build is released as, or null for a development build. Fails on a mistyped release. */
export function readStarcodeBuild(
  env: Readonly<Record<string, string | undefined>>,
): StarcodeVersion | null {
  const value = env.STARCODE_VERSION?.trim() ?? "";
  const channel = env.STARCODE_CHANNEL?.trim() ?? "";
  if (value === "") return null;
  const version = parseStarcodeVersion(value);
  if (version === null) {
    throw new Error(
      `STARCODE_VERSION is "${value}". It must look like 0.1.18-starcode.1 or 0.1.19-nightly.20261231.7085-starcode.2.`,
    );
  }
  if (version.channel !== channel) {
    throw new Error(
      `STARCODE_CHANNEL is "${channel}", but ${value} is a ${version.channel} version.`,
    );
  }
  return version;
}

export function starcodeBuildDefine(): Record<string, string> {
  const build = readStarcodeBuild(process.env);
  return {
    "import.meta.env.STARCODE_VERSION": JSON.stringify(build?.version ?? ""),
    "import.meta.env.STARCODE_CHANNEL": JSON.stringify(build?.channel ?? ""),
    // On GitHub this would name our repository, yet T3 Code's own releases are not there.
    "import.meta.env.T3CODE_DESKTOP_UPDATE_REPOSITORY": JSON.stringify(""),
  };
}

/** Writes `starcode.json` next to `index.html` in a release build. */
export function starcodeBuildPlugin(): Plugin {
  const build = readStarcodeBuild(process.env);
  return {
    name: "starcode:build-manifest",
    apply: "build",
    generateBundle() {
      if (build === null) return;
      const { version, channel, t3Version } = build;
      const appVersion = process.env.APP_VERSION?.trim();
      if (appVersion && appVersion !== t3Version) {
        this.warn(`APP_VERSION is ${appVersion}, but ${version} is built on T3 Code ${t3Version}.`);
      }
      this.emitFile({
        type: "asset",
        fileName: MANIFEST_FILE,
        source: `${JSON.stringify({ version, channel, t3Version }, null, 2)}\n`,
      });
    },
  };
}
