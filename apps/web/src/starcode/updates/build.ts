import { type StarcodeVersion, parseStarcodeVersion } from "./version";

/** What this frontend was released as, or null for a development build, which never updates. */
export const STARCODE_BUILD: StarcodeVersion | null = parseStarcodeVersion(
  import.meta.env.STARCODE_VERSION ?? "",
);
