import * as Option from "effect/Option";
import * as Schema from "effect/Schema";

import { type StarcodeChannel, type StarcodeVersion, parseStarcodeVersion } from "./version";

export const STARCODE_FEED_URL =
  "https://raw.githubusercontent.com/masonxxyz/starcode/channels/channels.json";
const FEED_TIMEOUT_MS = 15_000;
const FEED_MAX_LENGTH = 64 * 1024;
const REPOSITORY_PATH = "/masonxxyz/starcode/";

export interface StarcodeRelease extends StarcodeVersion {
  /** Release notes on Starcode's own GitHub repository, or null when the feed named another place. */
  readonly notesUrl: string | null;
}

// Channels are decoded one by one, so a bad entry in one never hides the other.
const Feed = Schema.Struct({
  schema: Schema.Literal(1),
  channels: Schema.Struct({
    stable: Schema.optionalKey(Schema.Unknown),
    nightly: Schema.optionalKey(Schema.Unknown),
  }),
});
const FeedChannel = Schema.Struct({
  version: Schema.String,
  t3Version: Schema.String,
  publishedAt: Schema.String,
  notesUrl: Schema.String,
});
const decodeFeed = Schema.decodeUnknownOption(Schema.fromJsonString(Feed));
const decodeFeedChannel = Schema.decodeUnknownOption(FeedChannel);

/** The address to open, normalized, or null unless it is a page of Starcode's own repository. */
export function safeNotesUrl(value: string): string | null {
  if (!URL.canParse(value)) return null;
  const url = new URL(value);
  const trusted =
    url.origin === "https://github.com" &&
    url.username === "" &&
    url.password === "" &&
    url.pathname.startsWith(REPOSITORY_PATH) &&
    // An encoded slash or dot could name another repository once the server decodes it.
    !url.pathname.includes("%");
  return trusted ? url.href : null;
}

/**
 * The release a channel offers, or null when it offers none that can be trusted.
 * Undefined means the text is not a feed at all, so nothing was learned.
 */
export function readFeedRelease(
  text: string,
  channel: StarcodeChannel,
): StarcodeRelease | null | undefined {
  const feed = Option.getOrUndefined(decodeFeed(text));
  if (feed === undefined) return undefined;
  const entry = Option.getOrNull(decodeFeedChannel(feed.channels[channel]));
  if (entry === null || Number.isNaN(Date.parse(entry.publishedAt))) return null;
  const release = parseStarcodeVersion(entry.version);
  if (release?.channel !== channel || release.t3Version !== entry.t3Version) return null;
  return { ...release, notesUrl: safeNotesUrl(entry.notesUrl) };
}

/** Rejects when offline or when the answer is not a feed. */
export async function fetchChannelRelease(
  channel: StarcodeChannel,
): Promise<StarcodeRelease | null> {
  const response = await fetch(STARCODE_FEED_URL, {
    cache: "no-cache",
    credentials: "omit",
    referrerPolicy: "no-referrer",
    redirect: "error",
    signal: AbortSignal.timeout(FEED_TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`The update feed answered ${response.status}.`);
  const text = await response.text();
  const release = text.length > FEED_MAX_LENGTH ? undefined : readFeedRelease(text, channel);
  if (release === undefined) throw new Error("The update feed could not be read.");
  return release;
}
