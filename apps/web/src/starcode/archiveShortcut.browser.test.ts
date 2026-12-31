import { describe, expect, it } from "vite-plus/test";

import { isArchiveShortcut } from "./archiveShortcut";

/** Whether the shortcut archives when it is pressed on `[data-focus]` in `html`. */
function press(html: string, init: KeyboardEventInit = {}, before?: (event: Event) => void) {
  using stack = new DisposableStack();
  stack.defer(() => document.body.replaceChildren());
  document.body.innerHTML = html;
  const target = document.querySelector("[data-focus]") ?? document.body;
  if (before) target.addEventListener("keydown", before);
  let archives = false;
  const listen = (event: KeyboardEvent) => {
    archives = isArchiveShortcut(event, false);
  };
  window.addEventListener("keydown", listen);
  target.dispatchEvent(
    new KeyboardEvent("keydown", {
      key: "Backspace",
      ctrlKey: true,
      shiftKey: true,
      bubbles: true,
      cancelable: true,
      composed: true,
      ...init,
    }),
  );
  window.removeEventListener("keydown", listen);
  return archives;
}

describe("isArchiveShortcut", () => {
  it("archives from the page and from a button", () => {
    expect(press("")).toBe(true);
    expect(press("<button data-focus></button>")).toBe(true);
  });

  it("needs exactly its own keys, pressed once", () => {
    expect(press("", { shiftKey: false })).toBe(false);
    expect(press("", { ctrlKey: false, metaKey: true })).toBe(false);
    expect(press("", { altKey: true })).toBe(false);
    expect(press("", { repeat: true })).toBe(false);
  });

  it.each([
    "<input data-focus>",
    "<textarea data-focus></textarea>",
    "<textarea data-focus>text</textarea>",
    '<div contenteditable="true"><p data-focus></p></div>',
    '<div class="xterm"><div data-focus></div></div>',
  ])("does nothing in %s", (html) => {
    expect(press(html)).toBe(false);
  });

  it("does nothing in a field inside a shadow tree", () => {
    using stack = new DisposableStack();
    stack.defer(() => document.body.replaceChildren());
    document.body.innerHTML = "<div></div>";
    const shadow = document.querySelector("div")!.attachShadow({ mode: "open" });
    const field = shadow.appendChild(document.createElement("input"));
    let archives: boolean | undefined;
    const listen = (event: KeyboardEvent) => {
      archives = isArchiveShortcut(event, false);
    };
    window.addEventListener("keydown", listen);
    field.dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "Backspace",
        ctrlKey: true,
        shiftKey: true,
        bubbles: true,
        composed: true,
      }),
    );
    window.removeEventListener("keydown", listen);
    expect(archives).toBe(false);
  });

  it("does nothing while a dialog is open, wherever the focus is", () => {
    expect(press('<button data-focus></button><div role="dialog">Open</div>')).toBe(false);
    expect(press('<button data-focus></button><div role="alertdialog">Open</div>')).toBe(false);
    expect(press('<button data-focus></button><div role="dialog" hidden>Closed</div>')).toBe(true);
  });

  it("still archives while a notification shows", () => {
    for (const role of ["dialog", "alertdialog"]) {
      const toast = `<div role="${role}" aria-modal="false">Saved</div>`;
      expect(press(`<button data-focus></button>${toast}`)).toBe(true);
    }
  });

  it("does nothing when something else handled the keys", () => {
    expect(press("<button data-focus></button>", {}, (event) => event.preventDefault())).toBe(
      false,
    );
  });
});
