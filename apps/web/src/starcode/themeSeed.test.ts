import { describe, expect, it } from "vite-plus/test";

import indexHtml from "../../index.html?raw";
import {
  defaultSetSinceFirstOpen,
  STARCODE_FIRST_OPENED_STORAGE_KEY,
  STARCODE_THEME_APPEARANCE_MODE_STORAGE_KEY,
  STARCODE_THEME_STORAGE_KEY,
} from "./themeStorage";

const seedScript = (() => {
  const match = indexHtml.match(/<script data-starcode-theme-seed>([\s\S]*?)<\/script>/);
  if (!match?.[1]) throw new Error("Could not find the theme seed script in index.html");
  return match[1];
})();

function seed(stored: Record<string, string>): Record<string, string> {
  const storage = { ...stored };
  new Function("window", seedScript)({
    localStorage: {
      getItem: (key: string) => storage[key] ?? null,
      setItem: (key: string, value: string) => void (storage[key] = value),
    },
  });
  return storage;
}

describe("the first start of Starcode", () => {
  it("runs before the boot script, which paints from what it stores", () => {
    expect(indexHtml.indexOf("<script data-starcode-theme-seed>")).toBeLessThan(
      indexHtml.indexOf("<script>"),
    );
  });

  it.each([
    { name: "nothing stored", stock: {}, mode: "system" },
    { name: "a stock mode", stock: { "t3code:theme-appearance-mode": "light" }, mode: "light" },
    {
      name: "a stock theme that follows the system",
      stock: { "t3code:theme": "grove", "t3code:theme-follow-system": "true" },
      mode: "system",
    },
    { name: "the bare stock light theme", stock: { "t3code:theme": "light" }, mode: "light" },
    { name: "a legacy dark theme", stock: { "t3code:theme": "t3-chat-dark" }, mode: "dark" },
  ])("picks Starcode and keeps light or dark: $name", ({ stock, mode }) => {
    const after = seed(stock);
    expect(after[STARCODE_THEME_STORAGE_KEY]).toBe("starcode");
    expect(after[STARCODE_THEME_APPEARANCE_MODE_STORAGE_KEY]).toBe(mode);
    expect(Date.parse(after[STARCODE_FIRST_OPENED_STORAGE_KEY]!)).not.toBeNaN();
    // The stock frontend's own keys are as they were.
    expect(
      Object.fromEntries(Object.entries(after).filter(([key]) => key.startsWith("t3code:"))),
    ).toEqual(stock);
  });

  it("leaves a choice made in Starcode alone", () => {
    const chosen = { [STARCODE_THEME_STORAGE_KEY]: "ocean" };
    expect(seed({ ...chosen, "t3code:theme": "grove" })).toEqual({
      ...chosen,
      "t3code:theme": "grove",
    });
  });

  it("survives blocked storage", () => {
    const blocked = () => {
      throw new Error("storage blocked");
    };
    expect(() =>
      new Function("window", seedScript)({ localStorage: { getItem: blocked, setItem: blocked } }),
    ).not.toThrow();
  });
});

describe("defaultSetSinceFirstOpen", () => {
  const withFirstOpen = (firstOpened: string | null, setAt: string) => {
    const before = globalThis.window;
    Object.defineProperty(globalThis, "window", {
      configurable: true,
      value: { localStorage: { getItem: () => firstOpened } },
    });
    try {
      return defaultSetSinceFirstOpen(setAt);
    } finally {
      Object.defineProperty(globalThis, "window", { configurable: true, value: before });
    }
  };

  it("skips a server default from before Starcode and takes a later one", () => {
    const opened = "2026-12-31T10:00:00.000Z";
    expect(withFirstOpen(opened, "2026-12-30T10:00:00.000Z")).toBe(false);
    expect(withFirstOpen(opened, "")).toBe(false);
    expect(withFirstOpen(opened, "2026-12-31T10:00:01.000Z")).toBe(true);
    expect(withFirstOpen(null, "2026-12-30T10:00:00.000Z")).toBe(true);
  });
});
