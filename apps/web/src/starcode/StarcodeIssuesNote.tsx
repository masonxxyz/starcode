import { T } from "gt-react";

import { STARCODE_ISSUES_URL } from "./brand";

/** Sits where T3 Code offers to report a problem, so its team does not get Starcode's bugs. */
export function StarcodeIssuesNote() {
  return (
    <T>
      Problems with the Starcode interface belong on{" "}
      <a
        className="underline decoration-current/40 underline-offset-2 hover:text-foreground"
        href={STARCODE_ISSUES_URL}
        target="_blank"
        rel="noreferrer noopener"
      >
        Starcode's issues page
      </a>
      , not with the T3 team.
    </T>
  );
}
