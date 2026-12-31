import "~/index.css";
import { type ClientSettings, DEFAULT_CLIENT_SETTINGS } from "@t3tools/contracts/settings";
import { describe, expect, it } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";

import { act, render } from "../../test/render";
import { ToastProvider } from "../components/ui/toast";
import {
  __resetClientSettingsPersistenceForTests,
  __setClientSettingsForTests,
  getClientSettings,
} from "../hooks/useSettings";
import { LAYOUT_OFFER_ANSWERED_STORAGE_KEY, LayoutOffer } from "./LayoutOffer";
import { LayoutSettingsRow } from "./LayoutSettingsRow";
import { usesStarcodeLayout, withStarcodeLayout } from "./layout";
import { LAYOUT_PREVIOUS_STORAGE_KEY } from "./useStarcodeLayout";

const mine = {
  ...DEFAULT_CLIENT_SETTINGS,
  boringSidebarMultilineRows: true,
  threadDetailsItems: { scripts: false },
};
const question = () => page.getByText("Use Starcode's layout?");
const answered = () => localStorage.getItem(LAYOUT_OFFER_ANSWERED_STORAGE_KEY);
const show = () =>
  render(
    <ToastProvider>
      <LayoutOffer />
      <LayoutSettingsRow />
    </ToastProvider>,
  );

/** Starts with these settings and an unanswered offer, and leaves nothing behind. */
function startWith(settings: ClientSettings): Disposable {
  const forget = () => {
    localStorage.removeItem(LAYOUT_OFFER_ANSWERED_STORAGE_KEY);
    localStorage.removeItem(LAYOUT_PREVIOUS_STORAGE_KEY);
  };
  forget();
  __setClientSettingsForTests(settings);
  return {
    [Symbol.dispose]: () => {
      forget();
      __resetClientSettingsPersistenceForTests();
    },
  };
}

describe("LayoutOffer", () => {
  it("changes nothing until the user answers, nor when they decline", async () => {
    using _start = startWith(mine);
    await using screen = await show();
    await expect.element(question()).toBeVisible();
    expect(getClientSettings()).toBe(mine);
    await userEvent.click(page.getByRole("button", { name: "Keep mine" }));
    await expect.element(question()).not.toBeInTheDocument();
    expect(getClientSettings()).toBe(mine);
    expect(answered()).toBe("true");
    await screen.unmount();

    await using _again = await show();
    await expect.element(page.getByText("Starcode layout")).toBeVisible();
    await expect.element(question()).not.toBeInTheDocument();
  });

  it("applies the layout, and the settings row undoes it", async () => {
    using _start = startWith(mine);
    await using _screen = await show();
    await userEvent.click(page.getByRole("button", { name: "Use layout" }).last());
    await expect.poll(() => usesStarcodeLayout(getClientSettings())).toBe(true);
    await userEvent.click(page.getByRole("button", { name: "Undo" }));
    await expect.poll(getClientSettings).toEqual(mine);
    await expect.element(page.getByRole("button", { name: "Use layout" })).toBeEnabled();
    await expect.element(question()).not.toBeInTheDocument();
  });

  it("asks again after a reload that came before any answer", async () => {
    using _start = startWith(mine);
    await using first = await show();
    await expect.element(question()).toBeVisible();
    await first.unmount();
    expect(answered()).toBeNull();
  });

  it("does not ask someone who has the layout, now or after they change it", async () => {
    using _start = startWith(withStarcodeLayout(mine));
    await using _screen = await show();
    await expect.element(page.getByRole("button", { name: "In use" })).toBeDisabled();
    await expect.poll(answered).toBe("true");
    await act(async () => __setClientSettingsForTests(mine));
    await expect.element(question()).not.toBeInTheDocument();
  });
});
