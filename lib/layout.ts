// C3 Table Layout: table IDs and grid positions, from data/layout.json.

import layoutData from "@/data/layout.json";
import type { LayoutTable } from "./types";

export function getLayout(): LayoutTable[] {
  return layoutData.tables;
}

/**
 * Problems in a layout: duplicate IDs, positions outside the grid, two tables
 * on the same cell, or a table without seats. Empty when the layout is valid.
 */
export function layoutProblems(tables: LayoutTable[], rows: number, cols: number): string[] {
  const problems: string[] = [];
  const ids = new Set<string>();
  const cells = new Map<string, string>();
  for (const t of tables) {
    if (ids.has(t.id)) problems.push(`${t.id}: duplicate ID`);
    ids.add(t.id);
    if (t.seats !== undefined && t.seats < 1) problems.push(`${t.id}: no seats`);
    const rowSpan = t.rowSpan ?? 1;
    const colSpan = t.colSpan ?? 1;
    if (t.row < 0 || t.col < 0 || t.row + rowSpan > rows || t.col + colSpan > cols) {
      problems.push(`${t.id}: outside the ${rows} x ${cols} grid`);
    }
    for (let r = t.row; r < t.row + rowSpan; r++) {
      for (let c = t.col; c < t.col + colSpan; c++) {
        const other = cells.get(`${r},${c}`);
        if (other) problems.push(`${t.id}: overlaps ${other}`);
        cells.set(`${r},${c}`, t.id);
      }
    }
  }
  return problems;
}
