import { EnvironmentId, ThreadId } from "@t3tools/contracts/baseSchemas";
import { describe, expect, it } from "vite-plus/test";

import { inboxRowIds, indexInOrder, planInboxDrop } from "./inboxDrop";

const thread = (id: string, group?: string) => ({
  environmentId: EnvironmentId.make("local"),
  id: ThreadId.make(id),
  group: group === undefined ? null : { id: group, name: group },
});

describe("planInboxDrop", () => {
  const drop = {
    pinned: false,
    settled: false,
    writable: true,
    supportsSettlement: true,
  };

  it("leaves an active thread where the Inbox puts it", () => {
    expect(planInboxDrop({ ...drop, section: "active" })).toEqual({ kind: "none" });
  });

  it.each([
    { section: "pinned", pinned: true, settled: false, change: { unpin: true } },
    { section: "settled", pinned: false, settled: true, change: { unsettle: true } },
    { section: "snoozed", pinned: false, settled: false, change: { unsnooze: true } },
  ] as const)("brings back a $section thread without writing any order", ({ change, ...from }) => {
    expect(planInboxDrop({ ...drop, ...from })).toEqual({
      kind: "move-active",
      order: [],
      assignments: [],
      unpin: false,
      unsettle: false,
      unsnooze: false,
      ...change,
    });
  });

  it("does nothing for a running thread or one that cannot be changed", () => {
    expect(planInboxDrop({ ...drop, section: "working" }).kind).toBe("none");
    expect(planInboxDrop({ ...drop, section: "pinned", pinned: true, writable: false }).kind).toBe(
      "none",
    );
    expect(
      planInboxDrop({ ...drop, section: "settled", settled: true, supportsSettlement: false }).kind,
    ).toBe("none");
  });
});

describe("inboxRowIds", () => {
  it("lists titles, group headings and threads as the sidebar draws them", () => {
    const ids = inboxRowIds(
      [
        { id: "toi", fils: [] },
        { id: "termine", fils: [thread("a")] },
        { id: "recents", fils: [thread("b", "g"), thread("c", "g"), thread("d")] },
      ],
      (marker) => marker,
    );
    expect(ids).toEqual([
      "inbox-termine",
      "local:a",
      "inbox-recents",
      "group:active:g",
      "local:b",
      "local:c",
      "local:d",
    ]);
  });
});

describe("indexInOrder", () => {
  it("puts a row after the last one that comes before it", () => {
    expect(indexInOrder(["title", "a", "b"], ["title", "a", "x", "b"], "x")).toBe(2);
    expect(indexInOrder(["title", "a", "b"], ["x", "title", "a", "b"], "x")).toBe(0);
  });

  it("copes with a title that goes away and one that is not drawn yet", () => {
    expect(indexInOrder(["emptied", "title", "a"], ["title", "x", "a"], "x")).toBe(2);
    expect(indexInOrder(["title", "a"], ["title", "a", "new title", "x"], "x")).toBe(2);
  });

  it("puts a row with no known place last", () => {
    expect(indexInOrder(["title", "a"], ["title", "a"], "x")).toBe(2);
  });
});
