import type { SVGProps } from "react";

import { STARCODE_GLYPH_PATH } from "./brand";

/** Starcode's mark in the current text color. */
export function StarcodeGlyph(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden xmlns="http://www.w3.org/2000/svg" {...props}>
      <path d={STARCODE_GLYPH_PATH} fill="currentColor" />
    </svg>
  );
}
