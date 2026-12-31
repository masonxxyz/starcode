import type * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Queue from "effect/Queue";
import * as Stream from "effect/Stream";
import type { DesktopUpdateState } from "@t3tools/contracts/ipc";
import { WS_METHODS } from "@t3tools/contracts/rpc";
import type { TerminalAttachStreamEvent } from "@t3tools/contracts/terminal";
import { expect, it, vi } from "vite-plus/test";
import { page } from "vite-plus/test/browser";

import "~/index.css";

import { ToastProvider } from "~/components/ui/toast";
import { AppAtomRegistryProvider } from "~/rpc/atomRegistry";
import { answerRpc, installFakeEnvironment, type FakeDriver } from "../../../test/fakeEnvironment";
import { act, render, stubGlobal } from "../../../test/render";
import { STARCODE_FEED_URL } from "./channelFeed";
import { StarcodeUpdateRow } from "./StarcodeUpdateRow";
import { StarcodeUpdates } from "./StarcodeUpdates";
import { updateCommandsFor } from "./updateCommand";
import { useStarcodeUpdateStore } from "./updateStore";
import { parseStarcodeVersion } from "./version";

// oxlint-disable-next-line t3code/no-mock-soup-in-tests -- the socket is the only fake layer, as in the other fake environment tests
vi.mock(
  "../../../../../packages/client-runtime/src/connection/driver.ts",
  async (importOriginal) => {
    const [actual, { fakeDriver }, Layer] = await Promise.all([
      importOriginal<{ readonly ConnectionDriver: Context.Key<unknown, FakeDriver> }>(),
      import("../../../test/fakeEnvironment"),
      import("effect/Layer"),
    ]);
    return { ...actual, layer: Layer.succeed(actual.ConnectionDriver, fakeDriver) };
  },
);

const BUILD = parseStarcodeVersion("0.1.18-starcode.1");
const NOTES_URL = "https://github.com/masonxxyz/starcode/releases/tag/v0.1.18-starcode.2";
const FEED = {
  schema: 1,
  channels: {
    stable: {
      version: "0.1.18-starcode.2",
      t3Version: "0.1.18",
      publishedAt: "2026-12-31T00:00:00Z",
      notesUrl: NOTES_URL,
    },
  },
};
/** Made for a T3 Code that the user does not have yet. */
const NEWER_T3_FEED = {
  schema: 1,
  channels: {
    stable: { ...FEED.channels.stable, version: "0.1.19-starcode.1", t3Version: "0.1.19" },
  },
};
const UP_TO_DATE = "[starcode-start:7]\r\nstarcode: up-to-date\r\n[starcode-result:0]\r\n";
const COMMANDS = updateCommandsFor("darwin")!;

const desktopState = (currentVersion: string): DesktopUpdateState => ({
  enabled: true,
  status: "up-to-date",
  channel: "latest",
  currentVersion,
  hostArch: "arm64",
  appArch: "arm64",
  runningUnderArm64Translation: false,
  availableVersion: null,
  downloadedVersion: null,
  releaseNotes: [],
  omittedReleaseCount: 0,
  downloadPercent: null,
  checkedAt: null,
  message: null,
  errorContext: null,
  canRetry: false,
});

/** A server terminal that records what is typed and prints what the test says. */
function fakeTerminal() {
  const typed: string[] = [];
  const closed = vi.fn();
  let output: Queue.Queue<TerminalAttachStreamEvent> | undefined;
  let ids = { threadId: "", terminalId: "" };
  const snapshot = () => ({
    ...ids,
    cwd: "/workspace/render",
    worktreePath: null,
    status: "running" as const,
    pid: 1,
    history: "",
    exitCode: null,
    exitSignal: null,
    label: "Terminal",
    updatedAt: "2026-12-31T00:00:00.000Z",
  });
  const answers = [
    answerRpc(WS_METHODS.terminalOpen, (input: typeof ids) => {
      ids = { threadId: input.threadId, terminalId: input.terminalId };
      return Effect.succeed(snapshot());
    }),
    answerRpc(WS_METHODS.terminalWrite, (input: { readonly data: string }) =>
      Effect.sync(() => void typed.push(input.data)),
    ),
    answerRpc(WS_METHODS.terminalObserve, () =>
      Stream.unwrap(
        Effect.gen(function* () {
          output = yield* Queue.unbounded<TerminalAttachStreamEvent>();
          yield* Queue.offer(output, { type: "snapshot", snapshot: snapshot() });
          return Stream.fromQueue(output);
        }),
      ),
    ),
    answerRpc(WS_METHODS.terminalClose, () => Effect.sync(() => void closed())),
  ];
  return {
    typed,
    closed,
    print: (data: string) => {
      if (output === undefined) throw new Error("Nobody reads the terminal");
      Queue.offerUnsafe(output, { ...ids, type: "output", data });
    },
    [Symbol.dispose]: () => {
      for (const answer of answers) answer[Symbol.dispose]();
    },
  };
}

// The app keeps one subscription for its whole life, so it outlives the bridge of one test.
const desktopListeners = new Set<(state: DesktopUpdateState) => void>();

interface DesktopOptions {
  readonly feed?: () => Response;
  readonly t3Version?: string;
  readonly localServer?: boolean;
}

/** T3 Code's window on a Mac with a local server, running Starcode 0.1.18-starcode.1. */
async function desktopWindow({
  feed = () => Response.json(FEED),
  t3Version = "0.1.18",
  localServer = true,
}: DesktopOptions = {}) {
  localStorage.clear();
  useStarcodeUpdateStore.setState(
    { ...useStarcodeUpdateStore.getInitialState(), memory: {} },
    true,
  );
  await using stack = new AsyncDisposableStack();
  stack.use(installFakeEnvironment([]));
  const fetchEnvironment = globalThis.fetch;
  const askFeed = vi.fn(feed);
  stack.use(
    stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) =>
      input === STARCODE_FEED_URL ? askFeed() : fetchEnvironment(input, init),
    ),
  );
  const openExternal = vi.fn(async () => true);
  stack.use(
    stubGlobal("desktopBridge", {
      getClientPlatform: () => "darwin",
      getLocalEnvironmentEnabled: () => true,
      getLocalEnvironmentBearerToken: async () => null,
      getLocalEnvironmentBootstraps: () =>
        localServer
          ? [
              {
                id: "primary",
                label: "This Mac",
                httpBaseUrl: window.location.origin,
                wsBaseUrl: window.location.origin.replace(/^http/, "ws"),
              },
            ]
          : [],
      getUpdateState: async () => desktopState(t3Version),
      onUpdateState: (listener: (state: DesktopUpdateState) => void) => {
        desktopListeners.add(listener);
        return () => desktopListeners.delete(listener);
      },
      getWindowZoomFactor: () => 1,
      openExternal,
    }),
  );
  for (const listener of desktopListeners) listener(desktopState(t3Version));
  const copied = vi.spyOn(navigator.clipboard, "writeText").mockResolvedValue();
  stack.use(copied);
  await page.viewport(1400, 900);
  return { window: stack.move(), askFeed, copied, openExternal };
}

const renderUpdates = () =>
  render(
    <AppAtomRegistryProvider>
      <ToastProvider timeout={0}>
        <StarcodeUpdates build={BUILD} />
        <StarcodeUpdateRow build={BUILD} />
      </ToastProvider>
    </AppAtomRegistryProvider>,
  );

/** What T3 Code's window does when the user comes back to it. */
const returnToWindow = () => document.dispatchEvent(new Event("visibilitychange"));

const available = page.getByText("Starcode 0.1.18-starcode.2 is available");
const toast = page.getByRole("dialog").filter({ hasText: "Starcode" });

it("offers a new version once, and stays quiet after Later", async () => {
  const { window, askFeed, openExternal } = await desktopWindow();
  await using _window = window;
  await using _screen = await renderUpdates();
  returnToWindow();
  await expect.element(available).toBeVisible();
  await toast.getByRole("button", { name: "What's new" }).click();
  expect(openExternal).toHaveBeenCalledWith(NOTES_URL);

  await toast.getByRole("button", { name: "Later" }).click();
  await expect.element(available).not.toBeInTheDocument();
  returnToWindow();
  returnToWindow();
  await expect.element(available).not.toBeInTheDocument();
  expect(askFeed).toHaveBeenCalledOnce();
});

it("updates through the local server's terminal and shows each step", async () => {
  using terminal = fakeTerminal();
  const { window } = await desktopWindow();
  await using _window = window;
  await using _screen = await renderUpdates();
  returnToWindow();
  await toast.getByRole("button", { name: "Update", exact: true }).click();
  await expect.element(toast.getByText("Updating Starcode")).toBeVisible();
  await vi.waitFor(() => expect(terminal.typed).toEqual([`${COMMANDS.automatic}\r`]));

  terminal.print("[starcode-start:7]\r\nstarcode: downloading 0.1.18-starcode.2\r\n");
  await expect.element(toast.getByText("downloading 0.1.18-starcode.2")).toBeVisible();

  terminal.print("[starcode-result:0]\r\n");
  await expect.element(toast.getByText("Starcode is updated")).toBeVisible();
  await vi.waitFor(() => expect(terminal.closed).toHaveBeenCalledOnce());
});

it("says that a version waits for T3 Code, and offers it again once that changed", async () => {
  using terminal = fakeTerminal();
  const { window } = await desktopWindow({ feed: () => Response.json(NEWER_T3_FEED) });
  await using _window = window;
  await using screen = await renderUpdates();
  const offer = page.getByText("Starcode 0.1.19-starcode.1 is available");
  returnToWindow();
  await expect.element(offer).toBeVisible();
  await toast.getByRole("button", { name: "Update", exact: true }).click();
  await vi.waitFor(() => expect(terminal.typed).toHaveLength(1));
  terminal.print(UP_TO_DATE);

  const waiting =
    "Starcode 0.1.19-starcode.1 is made for T3 Code 0.1.19. Update T3 Code to get it.";
  await expect
    .element(toast.getByText("You have the newest Starcode for your T3 Code"))
    .toBeVisible();
  await expect.element(toast.getByText(waiting)).toBeVisible();
  await expect.element(page.getByText(/reload/i)).not.toBeInTheDocument();
  expect(localStorage.getItem("starcode:update-run:v1")).toBeNull();

  await toast.getByRole("button", { name: "Got it" }).click();
  await expect.element(toast).not.toBeInTheDocument();
  await expect.element(screen.getByText(waiting, { exact: false })).toBeVisible();
  await expect
    .element(screen.getByRole("button", { name: "Update", exact: true }))
    .not.toBeInTheDocument();

  await act(async () => {
    for (const listener of desktopListeners) listener(desktopState("0.1.19"));
  });
  await expect.element(offer).toBeVisible();
});

it("still tells about the channel when a version waits for T3 Code", async () => {
  using terminal = fakeTerminal();
  const { window } = await desktopWindow({
    feed: () => Response.json(NEWER_T3_FEED),
    t3Version: "0.1.19-nightly.20261231.7085",
  });
  await using _window = window;
  await using _screen = await renderUpdates();
  returnToWindow();
  await toast.getByRole("button", { name: "Update", exact: true }).click();
  await vi.waitFor(() => expect(terminal.typed).toHaveLength(1));
  terminal.print(UP_TO_DATE);
  await toast.getByRole("button", { name: "Got it" }).click();
  await expect
    .element(toast.getByText("Starcode and T3 Code are on different channels"))
    .toBeVisible();
});

it("does not blame T3 Code when the offered version fits it", async () => {
  using terminal = fakeTerminal();
  const { window } = await desktopWindow();
  await using _window = window;
  await using _screen = await renderUpdates();
  returnToWindow();
  await toast.getByRole("button", { name: "Update", exact: true }).click();
  await vi.waitFor(() => expect(terminal.typed).toHaveLength(1));
  terminal.print(UP_TO_DATE);
  await expect.element(toast.getByText("There was nothing new to install")).toBeVisible();
  expect(localStorage.getItem("starcode:update-run:v1")).toBeNull();
});

it("shows the command's own error and copies the command", async () => {
  using terminal = fakeTerminal();
  const { window, copied } = await desktopWindow();
  await using _window = window;
  await using _screen = await renderUpdates();
  returnToWindow();
  await toast.getByRole("button", { name: "Update", exact: true }).click();
  await vi.waitFor(() => expect(terminal.typed).toHaveLength(1));

  terminal.print(
    "[starcode-start:7]\r\nstarcode: error: the checksum is wrong\r\n[starcode-result:1]\r\n",
  );
  await expect.element(toast.getByText(/^the checksum is wrong/)).toBeVisible();
  await toast.getByRole("button", { name: "Copy command" }).click();
  expect(copied).toHaveBeenCalledWith(COMMANDS.manual);
});

it("only offers the command when this computer runs no server", async () => {
  using terminal = fakeTerminal();
  const { window, copied } = await desktopWindow({ localServer: false });
  await using _window = window;
  await using _screen = await renderUpdates();
  returnToWindow();
  await toast.getByRole("button", { name: "Update", exact: true }).click();
  await expect.element(toast.getByText("Update Starcode from a terminal")).toBeVisible();
  await toast.getByRole("button", { name: "Copy command" }).click();
  expect(copied).toHaveBeenCalledWith(COMMANDS.manual);
  expect(terminal.typed).toEqual([]);
});

it("says once that T3 Code is on another channel, and copies the command for it", async () => {
  const { window, copied } = await desktopWindow({
    feed: () => Response.json({ schema: 1, channels: {} }),
    t3Version: "0.1.19-nightly.20261231.7085",
  });
  await using _window = window;
  await using _screen = await renderUpdates();
  returnToWindow();
  const notice = toast.getByText("Starcode and T3 Code are on different channels");
  await expect.element(notice).toBeVisible();
  const command = "~/.starcode/bin/starcode update --channel nightly";
  await expect.element(toast.getByText(command, { exact: false })).toBeVisible();
  await toast.getByRole("button", { name: "Copy command" }).click();
  expect(copied).toHaveBeenCalledWith(command);
  await toast.getByRole("button", { name: "Got it" }).click();
  await expect.element(notice).not.toBeInTheDocument();
});

it("checks from settings, and tells only there when that fails", async () => {
  let online = false;
  const { window, askFeed } = await desktopWindow({
    feed: () => (online ? Response.json(FEED) : Response.error()),
  });
  await using _window = window;
  await using screen = await renderUpdates();
  await expect
    .element(screen.getByText(/Stable channel\. Not checked for updates yet\./))
    .toBeVisible();
  const check = screen.getByRole("button", { name: "Check for updates" }).last();
  await check.click();
  await expect.element(screen.getByText(/Could not check for updates/)).toBeVisible();
  await expect.element(available).not.toBeInTheDocument();

  online = true;
  await check.click();
  await expect.element(screen.getByText(/Version 0\.1\.18-starcode\.2 is available/)).toBeVisible();
  await expect.element(available).toBeVisible();
  expect(askFeed).toHaveBeenCalledTimes(2);
});
