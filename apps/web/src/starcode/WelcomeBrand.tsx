import { T } from "gt-react";

import { STARCODE_NAME } from "./brand";
import { StarcodeGlyph } from "./StarcodeGlyph";

/** Tops the first-run pages, so a new user knows whose interface this is. */
export function WelcomeBrand() {
  return (
    <div className="mb-8 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm [@media(max-height:30rem)]:mb-2">
      <StarcodeGlyph className="size-5 shrink-0 text-foreground" />
      <span className="font-semibold tracking-tight text-foreground">{STARCODE_NAME}</span>
      <span className="text-muted-foreground">
        <T>Unofficial frontend for T3 Code</T>
      </span>
    </div>
  );
}
