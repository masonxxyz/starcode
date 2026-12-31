import { parseThemeColor, themeContrastRatio, themeOklchToRgb } from "@t3tools/shared/themeColors";
import type { ThemeColorRole } from "@t3tools/shared/themePalettes";
import { RESERVED_THEME_IDS } from "@t3tools/shared/themePalettes";
import { themeCssLoadsRemoteFiles } from "@t3tools/shared/themeCss";
import { describe, expect, it } from "vite-plus/test";

import { getThemeColorsForMode, getThemeDefinition, getThemeModes } from "../themePalette";
import { STARCODE_THEME, STARCODE_THEME_ID } from "./starcodeTheme";

function contrast(mode: "light" | "dark", text: ThemeColorRole, surface: ThemeColorRole): number {
  const colors = getThemeColorsForMode(STARCODE_THEME, mode)!;
  return themeContrastRatio(
    themeOklchToRgb(parseThemeColor(colors[text])!.color),
    themeOklchToRgb(parseThemeColor(colors[surface])!.color),
  );
}

const READABLE: ReadonlyArray<readonly [ThemeColorRole, ReadonlyArray<ThemeColorRole>]> = [
  ["text", ["canvas", "surface", "surfaceRaised", "surfaceOverlay", "muted"]],
  ["textMuted", ["canvas", "surface", "surfaceRaised", "surfaceOverlay"]],
  ["mutedForeground", ["canvas", "muted", "surfaceOverlay"]],
  ["placeholder", ["canvas", "surface"]],
  ["secondaryForeground", ["secondary"]],
  ["accentSurfaceForeground", ["accentSurface"]],
  ["accentForeground", ["accent"]],
  ["accent", ["canvas"]],
  ["messageForeground", ["messageSurface"]],
  ["messageActionForeground", ["messageAction", "messageActionHover"]],
  ["codeForeground", ["codeBackground"]],
  ["errorForeground", ["canvas", "errorSurface"]],
  ["warningForeground", ["canvas", "warningSurface"]],
  ["updateForeground", ["canvas", "updateSurface"]],
  ["searchMatchForeground", ["searchMatchBackground"]],
  ["searchMatchActiveForeground", ["searchMatchActiveBackground"]],
  ["sidebarForeground", ["sidebar", "sidebarRowHover", "sidebarRowActive", "sidebarRowSelected"]],
  ["sidebarMutedForeground", ["sidebar", "sidebarRowHover"]],
  ["terminalForeground", ["terminalBackground", "terminalSelection"]],
];

describe("the Starcode theme", () => {
  it("is built in, dark at heart, with a light side", () => {
    expect(getThemeDefinition(STARCODE_THEME_ID)).toBe(STARCODE_THEME);
    expect(STARCODE_THEME.appearance).toBe("dark");
    expect(getThemeModes(STARCODE_THEME).toSorted()).toEqual(["dark", "light"]);
    // A custom theme must not be able to take its place.
    expect(RESERVED_THEME_IDS.has(STARCODE_THEME_ID)).toBe(true);
  });

  it.each(["light", "dark"] as const)("keeps its text readable in %s mode", (mode) => {
    const tooFaint = READABLE.flatMap(([text, surfaces]) =>
      surfaces
        .map((surface) => ({ text, surface, ratio: contrast(mode, text, surface) }))
        .filter(({ ratio }) => !(ratio >= 4.5)),
    );
    expect(tooFaint).toEqual([]);
  });

  it("holds up on the selected row, where the light side must not be fainter than the dark one", () => {
    expect(contrast("light", "sidebarMutedForeground", "sidebarRowSelected")).toBeGreaterThan(4.5);
    expect(contrast("dark", "sidebarMutedForeground", "sidebarRowSelected")).toBeGreaterThan(3.5);
  });

  it("writes no color of one side into the shared sheet", () => {
    const css = STARCODE_THEME.css!;
    expect(themeCssLoadsRemoteFiles(css)).toBe(false);
    expect(css).not.toMatch(/#[0-9a-f]{3,8}\b(?![^{]*\{)/i);
    expect(css).not.toMatch(/rgba?\(\s*255/);
  });

  it("depends on no translated label, machine or theme id", () => {
    expect(STARCODE_THEME.css).not.toMatch(/aria-label|__LOCAL|data-theme-id/);
  });
});
