import { afterEach, expect, it, vi } from "vite-plus/test";

import { triageClientMetadata } from "./triageClient";

afterEach(() => vi.unstubAllGlobals());

it("tells the triage agent that this is Starcode, and where its bugs belong", () => {
  vi.stubGlobal("navigator", { userAgent: "Electron", platform: "MacIntel", maxTouchPoints: 0 });
  vi.stubGlobal("window", {
    location: new URL("t3code://app/"),
    desktopBridge: { getClientPlatform: () => "darwin" },
  });
  const client = triageClientMetadata();
  expect(client).toMatchObject({ surface: "desktop", os: "macOS" });
  expect(client.label).toMatch(/^Starcode .+ an unofficial custom frontend .+ T3 Code Desktop$/);
  expect(client.label).toContain("https://github.com/masonxxyz/starcode/issues");
});
