import { T, useGT } from "gt-react";

import { SettingsRow } from "../components/settings/settingsLayout";
import { useSearchableSetting } from "../components/settings/settingsSearch";
import { Button } from "../components/ui/button";
import { showLayoutError } from "./LayoutOffer";
import { useStarcodeLayout } from "./useStarcodeLayout";

export function LayoutSettingsRow() {
  const gt = useGT();
  const searchableSetting = useSearchableSetting();
  const { inUse, canUndo, apply, undo } = useStarcodeLayout();
  return (
    <SettingsRow
      {...searchableSetting("starcode-layout")}
      devicePreference
      description={gt`Group the sidebar by project with one-line threads, and keep the branch and worktree controls below the composer. In Thread details, show usage, context, tasks and machine load, and hide the branch and worktree. The standard T3 Code frontend shares these settings.`}
      control={
        <>
          {canUndo ? (
            <Button size="sm" variant="outline" onClick={() => void undo().catch(showLayoutError)}>
              <T>Undo</T>
            </Button>
          ) : null}
          {canUndo && inUse ? null : (
            <Button
              size="sm"
              variant="outline"
              disabled={inUse}
              onClick={() => void apply().catch(showLayoutError)}
            >
              {inUse ? <T>In use</T> : <T>Use layout</T>}
            </Button>
          )}
        </>
      }
    />
  );
}
