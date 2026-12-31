import { useAtomValue } from "@effect/atom-react";
import * as Atom from "effect/reactivity/Atom";

import { useClientSettings } from "../hooks/useSettings";
import { environmentServerConfigsAtom } from "../state/server";
import { showsSidebarRowLayout } from "./sidebarRowLayoutSetting";

const threadGroupsAtom = Atom.make((get) =>
  [...get(environmentServerConfigsAtom).values()].some(
    ({ settings }) => settings.threadGroupsEnabled,
  ),
).pipe(Atom.withLabel("starcode-thread-groups"));

/** `showsSidebarRowLayout` for the current settings, with thread groups on for any machine. */
export function useShowsSidebarRowLayout(): boolean {
  const threadGroups = useAtomValue(threadGroupsAtom);
  return useClientSettings((settings) => showsSidebarRowLayout(settings, threadGroups));
}
