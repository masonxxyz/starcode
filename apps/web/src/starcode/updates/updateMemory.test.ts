import { describe, expect, it } from "vite-plus/test";

import {
  CHECK_INTERVAL_MS,
  LATER_MS,
  STARTUP_CHECK_INTERVAL_MS,
  isCheckDue,
  isHeldBack,
  isPostponed,
  rememberedUpdate,
} from "./updateMemory";
import { parseStarcodeVersion } from "./version";

const NOW = Date.UTC(2026, 11, 31, 18);
const BUILD = parseStarcodeVersion("0.1.18-starcode.1")!;
const remembered = (version: string) =>
  rememberedUpdate({ latest: { version, notesUrl: null } }, BUILD)?.version ?? null;

describe("isCheckDue", () => {
  it("is due at once when nothing was ever checked, or when the user asks", () => {
    expect(isCheckDue({}, NOW, CHECK_INTERVAL_MS)).toBe(true);
    expect(isCheckDue({ checkedAt: NOW }, NOW, 0)).toBe(true);
  });

  it("waits for the interval", () => {
    const memory = { checkedAt: NOW - STARTUP_CHECK_INTERVAL_MS };
    expect(isCheckDue(memory, NOW, STARTUP_CHECK_INTERVAL_MS)).toBe(true);
    expect(isCheckDue(memory, NOW, CHECK_INTERVAL_MS)).toBe(false);
    expect(isCheckDue({ checkedAt: NOW - CHECK_INTERVAL_MS }, NOW, CHECK_INTERVAL_MS)).toBe(true);
  });

  it("is due when the clock was set back", () => {
    expect(isCheckDue({ checkedAt: NOW + 1 }, NOW, CHECK_INTERVAL_MS)).toBe(true);
  });
});

describe("isPostponed", () => {
  const memory = { later: { version: "0.1.18-starcode.2", until: NOW + LATER_MS } };

  it("holds for a day", () => {
    expect(isPostponed(memory, "0.1.18-starcode.2", NOW)).toBe(true);
    expect(isPostponed(memory, "0.1.18-starcode.2", NOW + LATER_MS - 1)).toBe(true);
    expect(isPostponed(memory, "0.1.18-starcode.2", NOW + LATER_MS)).toBe(false);
  });

  it("ends with a newer version", () => {
    expect(isPostponed(memory, "0.1.18-starcode.3", NOW)).toBe(false);
  });

  it("does not hold for longer when the clock was set back", () => {
    expect(isPostponed(memory, "0.1.18-starcode.2", NOW - 60_000)).toBe(false);
  });
});

describe("isHeldBack", () => {
  const memory = { heldBack: { version: "0.1.19-starcode.1", desktopVersion: "0.1.18" } };

  it("holds until T3 Code or Starcode has another version", () => {
    expect(isHeldBack(memory, "0.1.19-starcode.1", "0.1.18")).toBe(true);
    expect(isHeldBack(memory, "0.1.19-starcode.1", "0.1.19")).toBe(false);
    expect(isHeldBack(memory, "0.1.19-starcode.2", "0.1.18")).toBe(false);
    expect(isHeldBack({}, "0.1.19-starcode.1", "0.1.18")).toBe(false);
  });

  it("does not end while the version of T3 Code is not known yet", () => {
    expect(isHeldBack(memory, "0.1.19-starcode.1", null)).toBe(true);
    const unknown = { heldBack: { version: "0.1.19-starcode.1", desktopVersion: null } };
    expect(isHeldBack(unknown, "0.1.19-starcode.1", null)).toBe(true);
    expect(isHeldBack(unknown, "0.1.19-starcode.1", "0.1.18")).toBe(false);
  });
});

describe("rememberedUpdate", () => {
  it("offers only newer versions of the same channel", () => {
    expect(remembered("0.1.18-starcode.2")).toBe("0.1.18-starcode.2");
    expect(remembered("0.1.18-starcode.1")).toBeNull();
    expect(remembered("0.1.17-starcode.9")).toBeNull();
    expect(remembered("0.1.19-nightly.20261231.7085-starcode.1")).toBeNull();
  });

  it("does not trust what is stored", () => {
    expect(remembered("9.9.9")).toBeNull();
    const latest = { version: "0.1.19-starcode.1", notesUrl: "https://example.com/" };
    expect(rememberedUpdate({ latest }, BUILD)?.notesUrl).toBeNull();
  });
});
