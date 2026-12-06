// C3 Table Layout: the layout file drawn from the cafeteria sketch (P2) is valid.

import { describe, expect, it } from "vitest";
import layoutData from "@/data/layout.json";
import { getLayout, layoutProblems } from "./layout";

describe("C3 table layout", () => {
  it("P2: the cafeteria layout has 8 tables and 24 seats, as on the sketch", () => {
    const tables = getLayout();
    expect(tables.map((t) => t.id)).toEqual(["T1", "T2", "T3", "T4", "T5", "T6", "T7", "T8"]);
    expect(tables.reduce((sum, t) => sum + (t.seats ?? 0), 0)).toBe(24);
  });

  it("P2: no duplicate ID, no table outside the grid, no two tables on one cell", () => {
    expect(layoutProblems(getLayout(), layoutData.rows, layoutData.cols)).toEqual([]);
  });

  it("finds the problems it checks for", () => {
    expect(
      layoutProblems(
        [
          { id: "T1", row: 0, col: 0, rowSpan: 2 },
          { id: "T1", row: 1, col: 0, seats: 0 },
          { id: "T3", row: 0, col: 3 },
        ],
        2,
        3,
      ),
    ).toEqual(["T1: duplicate ID", "T1: no seats", "T1: overlaps T1", "T3: outside the 2 x 3 grid"]);
  });
});
