import { describe, expect, it } from "vitest";
import { buildGenreTree, flattenTree } from "./hooks";
import type { GenreResponse } from "./api/types";

let seq = 0;
function genre(partial: Partial<GenreResponse> & Pick<GenreResponse, "id" | "name">): GenreResponse {
  seq += 1;
  return {
    code: partial.name.toUpperCase().replace(/\W+/g, "_"),
    description: null,
    displayOrder: 0,
    active: true,
    parentGenreId: null,
    subGenres: [],
    createdDate: `2026-01-0${(seq % 9) + 1}T00:00:00`,
    updatedDate: `2026-01-0${(seq % 9) + 1}T00:00:00`,
    ...partial,
  };
}

const names = (list: Array<{ name: string }>) => list.map((g) => g.name);

describe("buildGenreTree", () => {
  it("nests genres under their parent and sets depth", () => {
    const tree = buildGenreTree([
      genre({ id: 1, name: "Fiction" }),
      genre({ id: 2, name: "Mystery", parentGenreId: 1 }),
      genre({ id: 3, name: "Cosy mystery", parentGenreId: 2 }),
      genre({ id: 4, name: "Poetry", displayOrder: 1 }),
    ]);
    expect(names(tree)).toEqual(["Fiction", "Poetry"]);
    expect(tree[0].depth).toBe(0);
    expect(names(tree[0].children)).toEqual(["Mystery"]);
    expect(tree[0].children[0].depth).toBe(1);
    expect(tree[0].children[0].children[0]).toMatchObject({ name: "Cosy mystery", depth: 2 });
  });

  it("handles children listed before their parent", () => {
    const tree = buildGenreTree([genre({ id: 2, name: "Mystery", parentGenreId: 1 }), genre({ id: 1, name: "Fiction" })]);
    expect(names(tree)).toEqual(["Fiction"]);
    expect(names(tree[0].children)).toEqual(["Mystery"]);
  });

  it("sorts siblings by displayOrder, then by name", () => {
    const tree = buildGenreTree([
      genre({ id: 1, name: "Zines", displayOrder: 0 }),
      genre({ id: 2, name: "Essays", displayOrder: 2 }),
      genre({ id: 3, name: "Atlases", displayOrder: 0 }),
      genre({ id: 4, name: "Biography", displayOrder: 1 }),
    ]);
    expect(names(tree)).toEqual(["Atlases", "Zines", "Biography", "Essays"]);
  });

  it("turns orphans (missing or inactive-and-hidden parents) into roots", () => {
    // Members only receive active genres, so a child's parent can be absent.
    const tree = buildGenreTree([genre({ id: 5, name: "Sonnets", parentGenreId: 99 }), genre({ id: 6, name: "Odes" })]);
    expect(names(tree)).toEqual(["Odes", "Sonnets"]);
    expect(tree.every((n) => n.depth === 0)).toBe(true);
  });

  it("treats a genre that names itself as parent as a root", () => {
    const tree = buildGenreTree([genre({ id: 7, name: "Loop", parentGenreId: 7 })]);
    expect(names(tree)).toEqual(["Loop"]);
    expect(tree[0].children).toEqual([]);
  });

  it("does not mutate its input", () => {
    const input = [genre({ id: 1, name: "Fiction" }), genre({ id: 2, name: "Mystery", parentGenreId: 1 })];
    const snapshot = structuredClone(input);
    buildGenreTree(input);
    expect(input).toEqual(snapshot);
  });

  it("returns an empty tree for no genres", () => {
    expect(buildGenreTree([])).toEqual([]);
  });
});

describe("flattenTree", () => {
  it("lists nodes depth-first in display order, parents before children", () => {
    const flat = flattenTree(
      buildGenreTree([
        genre({ id: 1, name: "Fiction", displayOrder: 0 }),
        genre({ id: 2, name: "Science fiction", parentGenreId: 1, displayOrder: 1 }),
        genre({ id: 3, name: "Mystery", parentGenreId: 1, displayOrder: 0 }),
        genre({ id: 4, name: "Non-fiction", displayOrder: 1 }),
        genre({ id: 5, name: "History", parentGenreId: 4 }),
      ]),
    );
    expect(flat.map((g) => `${"-".repeat(g.depth)}${g.name}`)).toEqual([
      "Fiction",
      "-Mystery",
      "-Science fiction",
      "Non-fiction",
      "-History",
    ]);
  });

  it("returns every genre exactly once", () => {
    const input = Array.from({ length: 30 }, (_, i) =>
      genre({ id: i + 1, name: `G${i + 1}`, parentGenreId: i === 0 ? null : Math.ceil(i / 3) }),
    );
    const flat = flattenTree(buildGenreTree(input));
    expect(flat).toHaveLength(30);
    expect(new Set(flat.map((g) => g.id)).size).toBe(30);
  });
});
