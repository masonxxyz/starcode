import { T, useGT } from "gt-react";

import { APP_VERSION } from "~/branding";
import { SettingsRow, SettingsSection } from "~/components/settings/settingsLayout";
import { useSearchableSetting } from "~/components/settings/settingsSearch";
import { Button } from "~/components/ui/button";

import {
  J3_CODE_REPOSITORY_URL,
  STARCODE_ISSUES_URL,
  STARCODE_NAME,
  STARCODE_REPOSITORY_URL,
  STARCODE_VERSION,
  T3_CODE_NAME,
  T3_CODE_REPOSITORY_URL,
} from "./brand";
import { StarcodeGlyph } from "./StarcodeGlyph";

function GitHubButton({ href, project }: { readonly href: string; readonly project: string }) {
  const gt = useGT();
  return (
    <Button
      render={<a href={href} target="_blank" rel="noreferrer noopener" />}
      size="sm"
      variant="outline"
      aria-label={gt`${{ project }} on GitHub`}
    >
      <T>View on GitHub</T>
    </Button>
  );
}

/** Which Starcode this is, that it is unofficial, and who made what it is built on. */
export function AboutStarcodeSection() {
  const setting = useSearchableSetting();
  const gt = useGT();
  return (
    <SettingsSection
      id="starcode"
      icon={<StarcodeGlyph className="size-4.5" />}
      title={gt`About Starcode`}
      description={gt`Starcode is an unofficial frontend for T3 Code. It is not affiliated with or endorsed by T3 Tools, Inc.`}
    >
      <SettingsRow
        {...setting("starcode-version")}
        description={gt`Built on T3 Code ${{ version: APP_VERSION }}.`}
        control={
          <code className="text-xs font-medium text-muted-foreground">
            {STARCODE_VERSION ?? gt`Development build`}
          </code>
        }
      />
      <SettingsRow
        {...setting("starcode-source")}
        description={gt`Read the code, or report a problem with this interface.`}
        control={
          <div className="flex items-center gap-2">
            <Button
              render={<a href={STARCODE_ISSUES_URL} target="_blank" rel="noreferrer noopener" />}
              size="sm"
              variant="outline"
            >
              <T>Report a problem</T>
            </Button>
            <GitHubButton href={STARCODE_REPOSITORY_URL} project={STARCODE_NAME} />
          </div>
        }
      />
      <SettingsRow
        {...setting("credits")}
        title={gt`T3 Code by Theo Browne, Julius Marminge and the T3 Code contributors`}
        description={gt`The app, the server and most of this interface.`}
        control={<GitHubButton href={T3_CODE_REPOSITORY_URL} project={T3_CODE_NAME} />}
      />
      <SettingsRow
        title={gt`J3 Code by Jeremy (jeremy-prt)`}
        description={gt`The interface Starcode starts from.`}
        control={<GitHubButton href={J3_CODE_REPOSITORY_URL} project="J3 Code" />}
      />
    </SettingsSection>
  );
}
