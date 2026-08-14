import { describe, expect, it } from "vitest";
import { buildMonthExportText } from "./onCallExport";

describe("on-call WhatsApp export", () => {
  it("formats the month, weekdays, assigned technicians and empty days", () => {
    const calendarDate = new Date(2026, 7, 1);
    const dates = [new Date(2026, 7, 1), new Date(2026, 7, 2)];
    const schedules = [{ technicianId: 7, day: new Date("2026-08-01T00:00:00.000Z") }];

    const text = buildMonthExportText(calendarDate, dates, schedules, { 7: "Daniel Sanders" });

    expect(text).toContain("*ESCALA DE SOBREAVISO — AGOSTO DE 2026*");
    expect(text).toContain("*01/08 (SÁB)* — *DANIEL SANDERS*");
    expect(text).toContain("*02/08 (DOM)* — Sem plantão");
  });

  it("keeps a schedule stored at UTC noon on its civil day", () => {
    const date = new Date(2026, 8, 15);
    const text = buildMonthExportText(
      date,
      [date],
      [{ technicianId: 9, day: new Date("2026-09-15T12:00:00.000Z") }],
      { 9: "Técnico de Teste" },
    );

    expect(text).toContain("*15/09 (TER)* — *TÉCNICO DE TESTE*");
  });
});
