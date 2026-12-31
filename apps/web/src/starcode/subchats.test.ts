import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import { EnvironmentId, ThreadId } from "@t3tools/contracts/baseSchemas";
import { describe, expect, it } from "vite-plus/test";

import {
  keptUnderFold,
  nestSubchats,
  subchatParents,
  subchatRows,
  type SubchatParents,
} from "./subchats";

const LOCAL = EnvironmentId.make("local");
const LAPTOP = EnvironmentId.make("laptop");

function shell(id: string, over: Partial<EnvironmentThreadShell> = {}): EnvironmentThreadShell {
  const thread: Partial<EnvironmentThreadShell> = {
    id: ThreadId.make(id),
    environmentId: LOCAL,
    forkedFrom: null,
    lineage: { parentThreadId: null, relationshipToParent: null, rootThreadId: ThreadId.make(id) },
    ...over,
  };
  return thread as EnvironmentThreadShell;
}

const forkOf = (parent: string): Partial<EnvironmentThreadShell> => ({
  lineage: {
    parentThreadId: ThreadId.make(parent),
    relationshipToParent: "fork",
    rootThreadId: ThreadId.make(parent),
  },
});

const parentsOf = (edges: Record<string, string>): SubchatParents => new Map(Object.entries(edges));
const oneList = () => "list";
const nest = (
  keys: readonly string[],
  edges: Record<string, string>,
  place: "parent" | "first" = "parent",
  containerOf: (key: string) => string = oneList,
) => nestSubchats(keys, (key) => key, { parents: parentsOf(edges), containerOf, place });
const rowsOf = (
  keys: readonly string[],
  edges: Record<string, string>,
  collapsed: readonly string[] = [],
  kept: readonly string[] = [],
) =>
  subchatRows(keys, {
    parents: parentsOf(edges),
    containerOf: oneList,
    collapsed: new Set(collapsed),
    kept: new Set(kept),
  });

describe("subchatParents", () => {
  it("links a fork to the thread it came from", () => {
    expect([...subchatParents([shell("a"), shell("b", forkOf("a"))])]).toEqual([
      ["local:b", "local:a"],
    ]);
  });

  it("links a delegated task to its parent in another environment", () => {
    const task = shell("task", {
      environmentId: LAPTOP,
      delegatedFrom: { environmentId: LOCAL, threadId: ThreadId.make("a"), title: "A" },
    });
    expect([...subchatParents([shell("a"), task])]).toEqual([["laptop:task", "local:a"]]);
  });

  it("leaves out a parent the sidebar does not list, and one with the same id elsewhere", () => {
    expect(subchatParents([shell("b", forkOf("a"))]).size).toBe(0);
    expect(
      subchatParents([shell("a", { environmentId: LAPTOP }), shell("b", forkOf("a"))]).size,
    ).toBe(0);
  });
});

describe("nestSubchats", () => {
  it("returns the same list when nothing is related", () => {
    const keys = ["a", "b"];
    expect(nest(keys, {})).toBe(keys);
    expect(nest(keys, { b: "gone" })).toBe(keys);
  });

  it("puts children after their parent and keeps siblings in list order", () => {
    expect(nest(["c2", "x", "a", "c1", "g"], { c1: "a", c2: "a", g: "c1" })).toEqual([
      "x",
      "a",
      "c2",
      "c1",
      "g",
    ]);
  });

  it("puts a family where its most recent member was", () => {
    expect(nest(["g", "x", "a", "c"], { c: "a", g: "c" }, "first")).toEqual(["a", "c", "g", "x"]);
  });

  it("only nests within one container", () => {
    const containerOf = (key: string) => (key === "c" ? "group" : "list");
    expect(nest(["c", "a", "d"], { c: "a", d: "a" }, "parent", containerOf)).toEqual([
      "c",
      "a",
      "d",
    ]);
  });

  it("keeps every thread when the relations form a loop", () => {
    for (const place of ["parent", "first"] as const) {
      const nested = nest(["a", "b", "c"], { a: "b", b: "c", c: "a" }, place);
      expect([...nested].sort()).toEqual(["a", "b", "c"]);
    }
    expect(nest(["a"], { a: "a" })).toEqual(["a"]);
  });
});

describe("subchatRows", () => {
  const edges = { c1: "a", g: "c1", c2: "a" };
  const keys = ["a", "c1", "g", "c2", "x"];

  it("has no rows for threads without a listed relative", () => {
    const { rows } = rowsOf(keys, edges);
    expect([...rows.keys()]).toEqual(["a", "c1", "g", "c2"]);
  });

  it("draws a line past a row while a later sibling follows", () => {
    const { rows } = rowsOf(keys, edges);
    expect(rows.get("a")).toMatchObject({ depth: 0, hasChildren: true, rails: [] });
    expect(rows.get("c1")).toMatchObject({ depth: 1, parent: "a", rails: [1] });
    expect(rows.get("g")).toMatchObject({ depth: 2, parent: "c1", rails: [1] });
    expect(rows.get("c2")).toMatchObject({ depth: 1, rails: [], hasChildren: false });
  });

  it("knows the last family of its container", () => {
    expect(rowsOf(keys, edges).rows.get("c2")?.endsContainer).toBe(false);
    expect(rowsOf(["x", "a", "c1"], edges).rows.get("c1")?.endsContainer).toBe(true);
  });

  it("hides everything under a collapsed parent", () => {
    const { rows, hidden } = rowsOf(keys, edges, ["a"]);
    expect([...hidden]).toEqual(["c1", "g", "c2"]);
    expect(rows.get("a")).toMatchObject({ collapsed: true, hasChildren: true });
    expect([...rowsOf(keys, edges, ["c1"]).hidden]).toEqual(["g"]);
  });

  it("keeps the open thread, under its closest shown ancestor", () => {
    const { rows, hidden } = rowsOf(keys, edges, ["a"], ["g"]);
    expect([...hidden]).toEqual(["c1", "c2"]);
    expect(rows.get("g")).toMatchObject({ parent: "a", rails: [] });
  });

  it("keeps a child that waits for an answer or an approval, and hides it once answered", () => {
    const calm = { hasPendingApprovals: false, hasPendingUserInput: false };
    const hiddenWith = (threads: ReadonlyArray<readonly [string, typeof calm]>) => [
      ...rowsOf(keys, edges, ["a"], [...keptUnderFold(keys, "x", new Map(threads))]).hidden,
    ];
    expect(hiddenWith([["c1", { ...calm, hasPendingApprovals: true }]])).toEqual(["g", "c2"]);
    expect(hiddenWith([["g", { ...calm, hasPendingUserInput: true }]])).toEqual(["c1", "c2"]);
    expect(hiddenWith([["c1", calm]])).toEqual(["c1", "g", "c2"]);
  });
});
