import { compareSemverVersions } from "@t3tools/shared/semver";

/** Starcode's channels, which match T3 Code's own. */
export type StarcodeChannel = "stable" | "nightly";

export interface StarcodeVersion {
  /** The whole version, such as `0.1.19-nightly.20261231.7085-starcode.2`. */
  readonly version: string;
  readonly channel: StarcodeChannel;
  /** The T3 Code version this build is made from. */
  readonly t3Version: string;
  /** Our count of builds made from that T3 Code version. */
  readonly revision: number;
}

const NUMBER = "(?:0|[1-9]\\d{0,8})";
const T3_VERSION = `${NUMBER}\\.${NUMBER}\\.${NUMBER}(?:-nightly\\.\\d{8}\\.${NUMBER})?`;
const T3_VERSION_PATTERN = new RegExp(`^${T3_VERSION}$`);
const STARCODE_VERSION_PATTERN = new RegExp(`^(${T3_VERSION})-starcode\\.(${NUMBER})$`);

/** The channel of a released T3 Code version, or null for any other build, such as a preview. */
export function t3VersionChannel(t3Version: string): StarcodeChannel | null {
  if (!T3_VERSION_PATTERN.test(t3Version)) return null;
  return t3Version.includes("-nightly.") ? "nightly" : "stable";
}

/** Null unless `value` has exactly one of the two forms that Starcode releases use. */
export function parseStarcodeVersion(value: string): StarcodeVersion | null {
  const match = STARCODE_VERSION_PATTERN.exec(value);
  const t3Version = match?.[1];
  const channel = t3Version === undefined ? null : t3VersionChannel(t3Version);
  if (t3Version === undefined || channel === null) return null;
  return { version: value, channel, t3Version, revision: Number(match![2]) };
}

/** Orders by T3 Code version, then by revision. Negative when `left` is older. */
export function compareStarcodeVersions(left: StarcodeVersion, right: StarcodeVersion): number {
  return (
    compareSemverVersions(left.t3Version, right.t3Version) ||
    Math.sign(left.revision - right.revision)
  );
}
