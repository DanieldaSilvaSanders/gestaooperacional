import { describe, expect, it } from "vitest";
import { findConsecutiveScheduleConflict, normalizeScheduleDay } from "./oncallRules";

describe("on-call consecutive day rules", () => {
  it("detects consecutive days within the same month", () => {
    const schedules = [{ id: 10, technicianId: 7, day: new Date("2026-08-14T12:00:00.000Z") }];
    const conflict = findConsecutiveScheduleConflict(schedules, 7, new Date("2026-08-15T12:00:00.000Z"));

    expect(conflict?.id).toBe(10);
  });

  it("detects a conflict between the last day and first day of adjacent months", () => {
    const schedules = [{ id: 11, technicianId: 7, day: new Date("2026-08-31T12:00:00.000Z") }];
    const conflict = findConsecutiveScheduleConflict(schedules, 7, new Date("2026-09-01T12:00:00.000Z"));

    expect(conflict?.id).toBe(11);
  });

  it("does not block a non-consecutive day or a different technician", () => {
    const schedules = [{ id: 12, technicianId: 7, day: new Date("2026-08-14T12:00:00.000Z") }];

    expect(findConsecutiveScheduleConflict(schedules, 7, new Date("2026-08-16T12:00:00.000Z"))).toBeNull();
    expect(findConsecutiveScheduleConflict(schedules, 8, new Date("2026-08-15T12:00:00.000Z"))).toBeNull();
  });

  it("ignores the schedule being edited", () => {
    const schedules = [{ id: 13, technicianId: 7, day: new Date("2026-08-15T12:00:00.000Z") }];

    expect(findConsecutiveScheduleConflict(schedules, 7, new Date("2026-08-15T12:00:00.000Z"), [13])).toBeNull();
  });

  it("normalizes civil dates at UTC noon to prevent timezone shifts", () => {
    expect(normalizeScheduleDay("2026-09-01")?.toISOString()).toBe("2026-09-01T12:00:00.000Z");
    expect(normalizeScheduleDay("not-a-date")).toBeNull();
  });
});
