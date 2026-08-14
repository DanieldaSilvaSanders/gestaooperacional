export type OnCallScheduleForRule = {
  id: number;
  technicianId: number;
  day: Date | string;
};

const UTC_DAY_MS = 24 * 60 * 60 * 1000;

export function normalizeScheduleDay(value: string) {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const dateOnly = new Date(`${value}T12:00:00.000Z`);
    return Number.isNaN(dateOnly.getTime()) ? null : dateOnly;
  }

  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return null;
  parsed.setUTCHours(12, 0, 0, 0);
  return parsed;
}

export function startOfUtcDay(value: Date | string) {
  const date = value instanceof Date ? new Date(value) : new Date(value);
  date.setUTCHours(0, 0, 0, 0);
  return date;
}

export function findConsecutiveScheduleConflict(
  schedules: OnCallScheduleForRule[],
  technicianId: number,
  day: Date,
  excludedIds: number[] = [],
) {
  const targetDay = startOfUtcDay(day).getTime();
  const excluded = new Set(excludedIds);

  return schedules.find((schedule) => {
    if (schedule.technicianId !== technicianId || excluded.has(schedule.id)) return false;
    const scheduleDay = startOfUtcDay(schedule.day).getTime();
    return Math.abs(scheduleDay - targetDay) === UTC_DAY_MS;
  }) ?? null;
}
