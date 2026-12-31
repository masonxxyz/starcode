import type { AuthClientPresentationMetadata } from "@t3tools/contracts/auth";

import { currentClientMetadata } from "../connection/platform";
import {
  STARCODE_ISSUES_URL,
  STARCODE_NAME,
  STARCODE_VERSION,
  T3_CODE_REPOSITORY_URL,
} from "./brand";

/**
 * What a triage tells its agent about this client. The server copies the label into the agent's
 * instructions, which otherwise treat every bug as one of T3 Code itself.
 */
export function triageClientMetadata(): AuthClientPresentationMetadata {
  const client = currentClientMetadata();
  const name = `${STARCODE_NAME} ${STARCODE_VERSION ?? "(development build)"}`;
  return {
    ...client,
    // The server puts the app's version right after the label, so the label ends with the app.
    // oxlint-disable-next-line t3code/no-untranslated-copy -- instructions for an agent, like the server's own
    label: `${name}, an unofficial custom frontend whose interface differs from T3 Code's (interface bugs belong at ${STARCODE_ISSUES_URL}, not at ${T3_CODE_REPOSITORY_URL}), running in ${client.label}`,
  };
}
