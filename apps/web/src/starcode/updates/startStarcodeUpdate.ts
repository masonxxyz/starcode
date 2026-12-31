import { msg } from "gt-react";

import { useComposerDraftStore } from "../../composerDraftStore";
import type { MessageResolver } from "../../i18n/messages";
import { ensureLocalApi } from "../../localApi";
import { startUpdate } from "./updateStore";
import type { StarcodeVersion } from "./version";

/** Draft text survives a reload. Attachments too large to save, or not uploaded yet, do not. */
function hasUnsavedAttachments(): boolean {
  return Object.values(useComposerDraftStore.getState().draftsByThreadKey).some(
    (draft) =>
      draft.nonPersistedImageIds.length > 0 ||
      draft.files.some((file) => file.file !== null && file.uploadedAttachmentId === undefined),
  );
}

/** Updates after a warning about what the reload at the end would lose, if anything. */
export async function startStarcodeUpdate(
  build: StarcodeVersion,
  resolve: MessageResolver,
): Promise<void> {
  if (hasUnsavedAttachments()) {
    const confirmed = await ensureLocalApi().dialogs.confirm(
      resolve(
        msg(
          "Update Starcode now?\nThe window reloads when it is done. Your unsent text is kept, but some attachments in it are not.",
        ),
      ),
    );
    if (!confirmed) return;
  }
  await startUpdate(build);
}
