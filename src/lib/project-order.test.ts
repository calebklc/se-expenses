import { describe, expect, it } from "vitest";
import { nextSortOrder, sortProjects } from "@/lib/project-order";
import type { ProjectRow } from "@/lib/types";

function project(id: string, sort_order: number): ProjectRow {
  return {
    id,
    user: "u",
    name: id,
    description: null,
    icon: null,
    color: null,
    status: "active",
    budget_amount: null,
    sort_order,
    created: 0,
    updated: 0,
  };
}

describe("sortProjects", () => {
  it("leaves an untouched list in API order", () => {
    // The migration gives every row 0, so nothing may get reshuffled.
    const list = [project("newest", 0), project("middle", 0), project("oldest", 0)];
    expect(sortProjects(list).map((p) => p.id)).toEqual(["newest", "middle", "oldest"]);
  });

  it("honours the manual order", () => {
    const list = [project("c", 1), project("a", 0), project("b", 2)];
    expect(sortProjects(list).map((p) => p.id)).toEqual(["a", "c", "b"]);
  });

  it("puts ordered rows before never-moved ones", () => {
    const list = [project("plain1", 0), project("moved", 3), project("plain2", 0)];
    expect(sortProjects(list).map((p) => p.id)).toEqual(["plain1", "plain2", "moved"]);
  });

  it("does not mutate the input", () => {
    const list = [project("b", 1), project("a", 0)];
    sortProjects(list);
    expect(list.map((p) => p.id)).toEqual(["b", "a"]);
  });
});

describe("nextSortOrder", () => {
  it("appends after the last ordered row", () => {
    expect(nextSortOrder([project("a", 0), project("b", 4)])).toBe(5);
  });

  it("appends after an untouched list", () => {
    expect(nextSortOrder([])).toBe(1);
    expect(nextSortOrder([project("a", 0), project("b", 0)])).toBe(1);
  });
});
