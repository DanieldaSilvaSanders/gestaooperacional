import { describe, expect, it } from "vitest";
import { buildMonthImageGrid } from "./onCallImageExport";

describe("on-call image export grid", () => {
  it("places technicians in the correct civil date cell", () => {
    const grid = buildMonthImageGrid(
      new Date(2026, 7, 1),
      [{ technicianId: 7, day: new Date("2026-08-15T00:00:00.000Z") }],
      { 7: "Daniel Sanders" },
    );

    const day15 = grid.find((cell) => cell.date?.getDate() === 15);
    const day14 = grid.find((cell) => cell.date?.getDate() === 14);

    expect(day15?.names).toEqual(["DANIEL SANDERS"]);
    expect(day14?.names).toEqual([]);
  });

  it("includes empty cells around the first and last day of the month", () => {
    const grid = buildMonthImageGrid(new Date(2026, 4, 1), [], {});

    expect(grid.length % 7).toBe(0);
    expect(grid.filter((cell) => cell.date === null).length).toBeGreaterThan(0);
  });
});
