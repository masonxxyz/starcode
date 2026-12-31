// oxlint-disable effecttsgo/node-builtin-import -- a plain test that reads the source SVG once.
import * as NodeFS from "node:fs";
import type { DesktopAppBranding } from "@t3tools/contracts/ipc";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";

import { searchSettings } from "~/components/settings/settingsSearch";
import indexHtml from "../../index.html?raw";
import { STARCODE_GLYPH_PATH } from "./brand";

async function brandingIn(branding: DesktopAppBranding) {
  vi.resetModules();
  vi.stubGlobal("window", { desktopBridge: { getAppBranding: () => branding } });
  return import("~/branding");
}

/** What the inline script in index.html titles the window before the app loads. */
function bootTitleIn(branding: DesktopAppBranding | null) {
  const script = Array.from(
    indexHtml.matchAll(/<script>([\s\S]*?)<\/script>/g),
    (match) => match[1]!,
  );
  const source = script.find((text) => text.includes("getAppBranding"))!;
  const document = { title: "" };
  new Function("window", "document", source)(
    { desktopBridge: { getAppBranding: () => branding } },
    document,
  );
  return document.title;
}

afterEach(() => vi.unstubAllGlobals());

describe("app name", () => {
  it("is Starcode in the desktop app, with only the release channel taken from it", async () => {
    const nightly: DesktopAppBranding = {
      baseName: "T3 Code",
      stageLabel: "Nightly",
      displayName: "T3 Code (Nightly)",
    };
    const app = await brandingIn(nightly);
    expect(app.APP_BASE_NAME).toBe("Starcode");
    expect(app.APP_STAGE_LABEL).toBe("Nightly");
    expect(app.APP_DISPLAY_NAME).toBe("Starcode (Nightly)");
    expect(bootTitleIn(nightly)).toBe("Starcode (Nightly)");

    const unlabelled = { ...nightly, stageLabel: "Alpha", displayName: "T3 Code" } as const;
    expect((await brandingIn(unlabelled)).APP_DISPLAY_NAME).toBe("Starcode");
    expect(bootTitleIn(unlabelled)).toBe("Starcode");
    expect(bootTitleIn(null)).toBe("");
  });
});

describe("brand glyph", () => {
  it("draws the same path as the source SVG", () => {
    const source = NodeFS.readFileSync(
      new URL("../../../../starcode/brand/glyph.svg", import.meta.url),
      "utf8",
    );
    expect(source).toContain(`d="${STARCODE_GLYPH_PATH}"`);
  });
});

describe("settings search", () => {
  it("finds the About Starcode rows", () => {
    const found = (query: string) => searchSettings(query).map((item) => item.id);
    expect(found("about starcode")).toEqual(
      expect.arrayContaining(["starcode-version", "starcode-source", "credits"]),
    );
    expect(found("credits")).toContain("credits");
    expect(found("report bug")).toContain("starcode-source");
  });
});
