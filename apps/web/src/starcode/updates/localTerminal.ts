import { runAtomCommand } from "@t3tools/client-runtime/state/runtime";
import { terminalOutputText } from "@t3tools/client-runtime/state/terminal";
import { AuthTerminalOperateScope } from "@t3tools/contracts/auth";
import { type EnvironmentId, ThreadId } from "@t3tools/contracts/baseSchemas";
import { PRIMARY_LOCAL_ENVIRONMENT_ID } from "@t3tools/contracts/ipc";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import * as Atom from "effect/reactivity/Atom";

import { environmentCatalog } from "../../connection/catalog";
import { isLocalEnvironmentDisabled } from "../../localEnvironment";
import { appAtomRegistry } from "../../rpc/atomRegistry";
import { primaryEnvironmentIdAtom } from "../../state/primaryEnvironment";
import { serverEnvironment } from "../../state/server";
import { environmentSession, sessionHasScope } from "../../state/session";
import { terminalEnvironment } from "../../state/terminal";

/** Not a real thread, so the terminal shows in no thread's drawer. Onboarding does the same. */
const UPDATE_THREAD_ID = ThreadId.make("starcode-update");
/** Wide, so that no line of output wraps. */
const TERMINAL_SIZE = { cols: 500, rows: 50 };

const sameOrigin = (left: string, right: string) =>
  URL.canParse(left) && URL.canParse(right) && new URL(left).origin === new URL(right).origin;

/**
 * The server that the desktop app runs on this computer, or null when there is none to use.
 *
 * Only the app's own answer counts: a server elsewhere, or one that is merely called primary, could
 * be another computer. In WSL-only mode it is the server inside WSL, which can start Windows
 * programs.
 */
export const updateEnvironmentIdAtom = Atom.make((get): EnvironmentId | null => {
  const environmentId = get(primaryEnvironmentIdAtom);
  const catalog = get(environmentCatalog.catalogValueAtom);
  const bridge = window.desktopBridge;
  if (environmentId === null || bridge === undefined || isLocalEnvironmentDisabled()) return null;
  const target = catalog.entries.get(environmentId)?.target;
  const local = bridge
    .getLocalEnvironmentBootstraps()
    .find((bootstrap) => bootstrap.id === PRIMARY_LOCAL_ENVIRONMENT_ID);
  if (
    target?._tag !== "PrimaryConnectionTarget" ||
    !local?.httpBaseUrl ||
    !sameOrigin(target.httpBaseUrl, local.httpBaseUrl)
  ) {
    return null;
  }
  const config = get(serverEnvironment.configValueAtom(environmentId));
  const session = get(environmentSession.sessionStateAtom(environmentId));
  if (config === null || !sessionHasScope(session, AuthTerminalOperateScope)) return null;
  // The command is chosen for the desktop's system. Windows is the one system whose local server
  // may run on another, Linux in WSL.
  const windowsServer = config.environment.platform.os === "windows";
  return bridge.getClientPlatform() === "win32" || !windowsServer ? environmentId : null;
}).pipe(Atom.withLabel("web-starcode-update-environment-id"));

/** Everything a terminal printed so far, or null once it is gone or cannot be read. */
export type TerminalListener = (output: string | null) => void;

export interface LocalTerminal {
  readonly environmentId: EnvironmentId;
  readonly terminalId: string;
  readonly listen: (listener: TerminalListener) => () => void;
  readonly pressEnter: () => void;
  readonly close: () => Promise<void>;
}

const typeInto = (environmentId: EnvironmentId, terminalId: string, data: string) =>
  runAtomCommand(
    appAtomRegistry,
    terminalEnvironment.write,
    { environmentId, input: { threadId: UPDATE_THREAD_ID, terminalId, data } },
    { reportFailure: false },
  );

/** A terminal that is already open, such as one from before the window reloaded. */
export function attachLocalTerminal(
  environmentId: EnvironmentId,
  terminalId: string,
): LocalTerminal {
  const input = { threadId: UPDATE_THREAD_ID, terminalId };
  return {
    environmentId,
    terminalId,
    listen: (listener) =>
      appAtomRegistry.subscribe(
        // Observing never starts a shell, which attaching could.
        terminalEnvironment.observe({ environmentId, input }),
        (result) => {
          if (result._tag === "Failure") return listener(null);
          const buffer = AsyncResult.getOrElse(result, () => null);
          // Version 0 is the seed that is there before the server answers.
          if (buffer === null || buffer.version === 0) return;
          const ended = buffer.status !== "running" && buffer.status !== "starting";
          listener(terminalOutputText(buffer.output));
          if (ended) listener(null);
        },
        { immediate: true },
      ),
    pressEnter: () => void typeInto(environmentId, terminalId, "\r"),
    close: async () => {
      await runAtomCommand(
        appAtomRegistry,
        terminalEnvironment.close,
        { environmentId, input: { ...input, deleteHistory: true } },
        { reportFailure: false },
      );
    },
  };
}

/** Opens a terminal on this computer and runs `command` in it. Null when it cannot. */
export async function runInLocalTerminal(
  environmentId: EnvironmentId,
  terminalId: string,
  command: string,
): Promise<LocalTerminal | null> {
  const config = appAtomRegistry.get(serverEnvironment.configValueAtom(environmentId));
  if (config === null) return null;
  const input = { threadId: UPDATE_THREAD_ID, terminalId };
  const opened = await runAtomCommand(
    appAtomRegistry,
    terminalEnvironment.open,
    {
      environmentId,
      input: { ...input, ...TERMINAL_SIZE, cwd: config.homeDirectory ?? config.cwd },
    },
    { reportFailure: false },
  );
  if (opened._tag !== "Success") return null;
  const terminal = attachLocalTerminal(environmentId, terminalId);
  const wrote = await typeInto(environmentId, terminalId, `${command}\r`);
  if (wrote._tag === "Success") return terminal;
  await terminal.close();
  return null;
}
