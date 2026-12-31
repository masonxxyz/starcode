import { DEFAULT_CLIENT_SETTINGS } from "@t3tools/contracts/settings";
import * as Struct from "effect/Struct";
import { describe, expect, it } from "vite-plus/test";

import {
  rememberLayout,
  usesStarcodeLayout,
  withoutStarcodeLayout,
  withStarcodeLayout,
} from "./layout";

const settings = {
  ...DEFAULT_CLIENT_SETTINGS,
  boringSidebarMultilineRows: true,
  threadDetailsItems: { branch: true, scripts: false },
};

describe("Starcode's layout", () => {
  it("changes only the sidebar's folders, the row under the composer and the thread details items", () => {
    const applied = withStarcodeLayout(settings);
    expect(usesStarcodeLayout(settings)).toBe(false);
    expect(usesStarcodeLayout(applied)).toBe(true);
    const changed = Struct.keys(applied).filter((key) => applied[key] !== settings[key]);
    expect(changed.toSorted()).toEqual([
      "boringSidebarEnabled",
      "boringSidebarMultilineRows",
      "persistComposerContextStrip",
      "threadDetailsItems",
    ]);
    expect(applied.threadDetailsItems).toMatchObject({ scripts: false, branch: false });
  });

  it("undoes to exactly what was there", () => {
    expect(withoutStarcodeLayout(withStarcodeLayout(settings), rememberLayout(settings))).toEqual(
      settings,
    );
  });

  it("undoes to the user's own settings after it was applied twice", () => {
    const previous = rememberLayout(settings);
    const changed = { ...withStarcodeLayout(settings), persistComposerContextStrip: false };
    const again = rememberLayout(changed, previous);
    expect(withoutStarcodeLayout(withStarcodeLayout(changed), again)).toEqual(settings);
  });

  it("undoes what an older Starcode remembered, which did not name the row under the composer", () => {
    const { persistComposerContextStrip: _, ...older } = rememberLayout(settings);
    expect(withoutStarcodeLayout(withStarcodeLayout(settings), older)).toEqual({
      ...settings,
      persistComposerContextStrip: true,
    });
  });

  it("keeps what the user changed after applying it", () => {
    const applied = withStarcodeLayout(settings);
    const changed = {
      ...applied,
      boringSidebarEnabled: false,
      threadDetailsItems: { ...applied.threadDetailsItems, usage: false, servers: false },
    };
    const undone = withoutStarcodeLayout(changed, rememberLayout(settings));
    expect(undone.boringSidebarEnabled).toBe(false);
    expect(undone.boringSidebarMultilineRows).toBe(true);
    expect(undone.threadDetailsItems).toEqual({
      branch: true,
      scripts: false,
      servers: false,
      usage: false,
    });
  });
});
