const TYPING = 'input, textarea, [contenteditable]:not([contenteditable="false"]), .xterm';
// As T3's workspaceFocus.ts: a notification is a dialog that is not modal, and blocks nothing.
const OPEN_DIALOG =
  '[role="dialog"]:not([aria-modal="false"]), [role="alertdialog"]:not([aria-modal="false"]), [aria-modal="true"], dialog[open]';

/**
 * Whether `event` is the shortcut that archives the open thread (⌘⇧⌫, Ctrl+Shift+Backspace). The
 * same keys delete text, so they do nothing in a field, even an empty one, or behind a dialog.
 */
export function isArchiveShortcut(event: KeyboardEvent, isMac: boolean): boolean {
  if (event.key !== "Backspace" || !event.shiftKey || event.altKey || event.repeat) return false;
  if (!(isMac ? event.metaKey && !event.ctrlKey : event.ctrlKey && !event.metaKey)) return false;
  if (event.defaultPrevented) return false;
  // The target seen from the window is the host of a shadow tree, not the field inside it.
  const target = event.composedPath()[0] ?? event.target;
  if (target instanceof Element) {
    if (target.closest(`${TYPING}, [data-keybinding-capture]`)) return false;
    // A closed panel can stay in the page, hidden.
    for (const dialog of target.ownerDocument.querySelectorAll(OPEN_DIALOG))
      if (dialog.checkVisibility({ visibilityProperty: true })) return false;
  }
  return true;
}
