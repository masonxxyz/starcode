import * as Schema from "effect/Schema";
import { useLocalStorage } from "./useLocalStorage";

/** Off until chosen: a project the user just added has no threads, and must not seem lost. */
export function useHideEmptyProjects() {
  return useLocalStorage("t3.sidebar.hideEmptyProjects", false, Schema.Boolean);
}
