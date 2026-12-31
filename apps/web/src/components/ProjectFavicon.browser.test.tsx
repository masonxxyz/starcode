import { RegistryContext } from "@effect/atom-react";
import { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import * as Effect from "effect/Effect";
import * as Atom from "effect/reactivity/Atom";
import * as AtomRegistry from "effect/reactivity/AtomRegistry";
import { expect, it, vi } from "vite-plus/test";

import { render } from "../../test/render";
import { ProjectFavicon, type ProjectFaviconProject } from "./ProjectFavicon";
import "../index.css";

const state = vi.hoisted(() => ({
  favicon: undefined as Atom.Atom<string | null> | undefined,
  faviconByCwd: new Map<string, Atom.Atom<string | null>>(),
  refresh: (() => {}) as () => void,
}));
vi.mock(import("../state/assets"), () => ({
  projectFaviconUrlAtom: Object.assign(
    (target: { readonly cwd: string }) => {
      const byCwd = state.faviconByCwd.get(target.cwd);
      if (byCwd) return byCwd;
      if (!state.favicon) throw new Error("Favicon resource not configured");
      return state.favicon;
    },
    { refresh: { label: "project-favicon-url:refresh", run: () => Effect.void } },
  ),
  refreshProjectFaviconUrl: () => state.refresh(),
}));

it("asks for a new URL when a remote icon's URL stops loading", async () => {
  const registry = AtomRegistry.make();
  const favicon = Atom.make<string | null>("http://127.0.0.1:9/api/assets/expired/favicon.svg");
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"><rect width="1" height="1"/></svg>';
  const freshUrl = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
  state.favicon = favicon;
  state.refresh = () => registry.set(favicon, freshUrl);
  const project: ProjectFaviconProject = {
    environmentId: EnvironmentId.make("test"),
    workspaceRoot: "/project",
    title: "Project",
    faviconPath: null,
    projectIcon: null,
  };
  try {
    await using screen = await render(
      <RegistryContext value={registry}>
        <ProjectFavicon project={project} />
      </RegistryContext>,
    );
    await expect
      .poll(() => screen.container.querySelector("img:not(.hidden)")?.getAttribute("src"))
      .toBe(freshUrl);
  } finally {
    URL.revokeObjectURL(freshUrl);
    registry.dispose();
  }
});

// Starcode: the icon a person chose is the icon they see.
it("fills only the plain folder and keeps the pencil for the scratch project", async () => {
  const registry = AtomRegistry.make();
  state.favicon = Atom.make<string | null>(null);
  const project = (name: string, isScratch?: true): ProjectFaviconProject => ({
    environmentId: EnvironmentId.make("test"),
    workspaceRoot: "/project",
    title: "Project",
    faviconPath: null,
    projectIcon: { kind: "lucide", name, color: "blue" },
    ...(isScratch ? { isScratch } : {}),
  });
  const cases = {
    folder: project("folder"),
    "folder-git-2": project("folder-git-2"),
    chat: project("message-square-dashed"),
    scratch: project("message-square-dashed", true),
  };
  try {
    await using screen = await render(
      <RegistryContext value={registry}>
        {Object.entries(cases).map(([id, value]) => (
          <span key={id} data-case={id}>
            <ProjectFavicon project={value} />
          </span>
        ))}
      </RegistryContext>,
    );
    const drawn = (id: string) => screen.container.querySelector(`[data-case="${id}"]`)!;
    await expect.poll(() => drawn("folder").querySelector("svg")).not.toBeNull();
    await expect.poll(() => drawn("folder-git-2").querySelector("svg.lucide")).not.toBeNull();
    await expect.poll(() => drawn("chat").querySelector("svg.lucide")).not.toBeNull();
    expect(drawn("folder").innerHTML).not.toBe(drawn("folder-git-2").innerHTML);
    // The pencil is drawn at once, without the wrapper of a chosen icon.
    expect(drawn("scratch").querySelector(":scope > svg")).not.toBeNull();
    expect(drawn("chat").querySelector(":scope > svg")).toBeNull();
  } finally {
    registry.dispose();
  }
});
