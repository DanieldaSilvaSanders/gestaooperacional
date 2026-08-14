import { toDateInputValue } from "./dateUtils";

export type ExportableOnCallSchedule = {
  technicianId: number;
  day: unknown;
};

function calendarInputValue(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export function buildMonthExportText(
  calendarDate: Date,
  monthScheduleDates: Date[],
  schedules: ExportableOnCallSchedule[],
  technicianNames: Record<number, string>,
) {
  const monthTitle = calendarDate.toLocaleDateString("pt-BR", { month: "long", year: "numeric" }).toLocaleUpperCase("pt-BR");
  const lines = monthScheduleDates.map((day) => {
    const dayNumber = String(day.getDate()).padStart(2, "0");
    const monthNumber = String(day.getMonth() + 1).padStart(2, "0");
    const weekday = day.toLocaleDateString("pt-BR", { weekday: "short" }).replace(".", "").toLocaleUpperCase("pt-BR");
    const dateKey = calendarInputValue(day);
    const names = schedules
      .filter((schedule) => toDateInputValue(schedule.day) === dateKey)
      .map((schedule) => (technicianNames[schedule.technicianId] || `TÉCNICO #${schedule.technicianId}`).toLocaleUpperCase("pt-BR"))
      .join(", ");

    return `*${dayNumber}/${monthNumber} (${weekday})* — ${names ? `*${names}*` : "Sem plantão"}`;
  });

  return [`*ESCALA DE SOBREAVISO — ${monthTitle}*`, "", ...lines].join("\n");
}
