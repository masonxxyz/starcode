import { describe, expect, it } from "vite-plus/test";

import { readFeedRelease, safeNotesUrl } from "./channelFeed";

const NOTES = "https://github.com/masonxxyz/starcode/releases/tag/v0.1.18-starcode.1";
const STABLE = {
  version: "0.1.18-starcode.1",
  t3Version: "0.1.18",
  publishedAt: "2026-12-31T18:00:00Z",
  notesUrl: NOTES,
};
const NIGHTLY = {
  ...STABLE,
  version: "0.1.19-nightly.20261231.7085-starcode.2",
  t3Version: "0.1.19-nightly.20261231.7085",
};
const feed = (channels: unknown, schema: unknown = 1) => JSON.stringify({ schema, channels });

describe("readFeedRelease", () => {
  it("reads the asked channel", () => {
    const text = feed({ stable: STABLE, nightly: NIGHTLY });
    expect(readFeedRelease(text, "stable")).toMatchObject({
      version: STABLE.version,
      notesUrl: NOTES,
    });
    expect(readFeedRelease(text, "nightly")).toMatchObject({
      version: NIGHTLY.version,
      channel: "nightly",
    });
  });

  it("offers nothing for a channel that is missing", () => {
    expect(readFeedRelease(feed({ stable: STABLE }), "nightly")).toBeNull();
  });

  it("keeps a good channel next to a broken one", () => {
    const text = feed({ stable: STABLE, nightly: { version: 3 } });
    expect(readFeedRelease(text, "stable")?.version).toBe(STABLE.version);
    expect(readFeedRelease(text, "nightly")).toBeNull();
  });

  it.each([
    ["a version of the other channel", { ...STABLE, version: NIGHTLY.version }],
    ["a version with a command in it", { ...STABLE, version: "0.1.18-starcode.1$(id)" }],
    ["another T3 Code version", { ...STABLE, t3Version: "0.1.17" }],
    ["a date that is none", { ...STABLE, publishedAt: "soon" }],
    ["a missing field", { version: STABLE.version }],
  ])("refuses an entry with %s", (_, entry) => {
    expect(readFeedRelease(feed({ stable: entry }), "stable")).toBeNull();
  });

  it.each(["", "<html>", "[]", feed({ stable: STABLE }, 2), JSON.stringify({ schema: 1 })])(
    "does not take %j for a feed",
    (text) => {
      expect(readFeedRelease(text, "stable")).toBeUndefined();
    },
  );

  it("drops only the notes when they are somewhere else", () => {
    const entry = { ...STABLE, notesUrl: "https://example.com/" };
    expect(readFeedRelease(feed({ stable: entry }), "stable")).toMatchObject({
      version: STABLE.version,
      notesUrl: null,
    });
  });
});

describe("safeNotesUrl", () => {
  it("accepts pages of the Starcode repository", () => {
    expect(safeNotesUrl(NOTES)).toBe(NOTES);
  });

  it.each([
    "",
    "javascript:alert(1)",
    "http://github.com/masonxxyz/starcode/releases",
    "https://github.com/masonxxyz/starcode-evil/releases",
    "https://github.com/masonxxyz/starcode/../../evil/repo",
    "https://github.com/masonxxyz/starcode/%2e%2e/%2e%2e/evil/repo",
    "https://github.com/masonxxyz/starcode/..%2f..%2fevil",
    "https://github.com.evil.example/masonxxyz/starcode/",
    "https://github.com@evil.example/masonxxyz/starcode/",
    "https://user:pass@github.com/masonxxyz/starcode/",
    "https://github.com:8443/masonxxyz/starcode/",
  ])("refuses %s", (url) => {
    expect(safeNotesUrl(url)).toBeNull();
  });
});
