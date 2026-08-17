import { toDateInputValue } from "./dateUtils";

export type ExportableOnCallSchedule = {
  technicianId: number;
  day: unknown;
};

export type OnCallImageCell = {
  date: Date | null;
  names: string[];
};

function calendarInputValue(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export function buildMonthImageGrid(
  calendarDate: Date,
  schedules: ExportableOnCallSchedule[],
  technicianNames: Record<number, string>,
): OnCallImageCell[] {
  const year = calendarDate.getFullYear();
  const month = calendarDate.getMonth();
  const monthStart = new Date(year, month, 1);
  const monthDays = new Date(year, month + 1, 0).getDate();
  const leadingDays = monthStart.getDay();
  const totalCells = Math.ceil((leadingDays + monthDays) / 7) * 7;

  return Array.from({ length: totalCells }, (_, index) => {
    if (index < leadingDays || index >= leadingDays + monthDays) return { date: null, names: [] };

    const date = new Date(year, month, index - leadingDays + 1);
    const dateKey = calendarInputValue(date);
    const names = schedules
      .filter((schedule) => toDateInputValue(schedule.day) === dateKey)
      .map((schedule) => (technicianNames[schedule.technicianId] || `TÉCNICO #${schedule.technicianId}`).toLocaleUpperCase("pt-BR"));

    return { date, names };
  });
}

function drawCenteredText(ctx: CanvasRenderingContext2D, text: string, x: number, y: number) {
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, x, y);
}

function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.split(" ");
  const lines: string[] = [];
  let currentLine = "";

  for (const word of words) {
    const testLine = currentLine ? `${currentLine} ${word}` : word;
    const metrics = ctx.measureText(testLine);
    if (metrics.width > maxWidth && currentLine) {
      lines.push(currentLine);
      currentLine = word;
    } else {
      currentLine = testLine;
    }
  }
  if (currentLine) lines.push(currentLine);
  return lines;
}

export async function renderOnCallScheduleToPng(
  calendarDate: Date,
  schedules: ExportableOnCallSchedule[],
  technicianNames: Record<number, string>,
): Promise<Blob> {
  if (typeof document === "undefined") throw new Error("A exportação de imagem precisa ser executada no navegador.");

  const cellWidth = 240;
  const titleHeight = 100;
  const monthHeight = 100;
  const weekdayHeight = 70;
  const rowHeight = 180;
  const grid = buildMonthImageGrid(calendarDate, schedules, technicianNames);
  const rowCount = Math.ceil(grid.length / 7);
  const canvas = document.createElement("canvas");
  canvas.width = cellWidth * 7;
  canvas.height = titleHeight + monthHeight + weekdayHeight + rowCount * rowHeight + 20;

  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Não foi possível preparar a imagem da escala.");

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = "#111827";
  ctx.font = "900 34px Arial, sans-serif";
  drawCenteredText(ctx, `TABELA DE PLANTÃO ${calendarDate.getFullYear()}`, canvas.width / 2, titleHeight / 2);

  ctx.fillStyle = "#12d400";
  ctx.fillRect(0, titleHeight, canvas.width, monthHeight);
  ctx.fillStyle = "#ffffff";
  ctx.font = "900 42px Arial, sans-serif";
  drawCenteredText(ctx, calendarDate.toLocaleDateString("pt-BR", { month: "long" }).toLocaleUpperCase("pt-BR"), canvas.width / 2, titleHeight + monthHeight / 2);

  const weekdays = ["DOMINGO", "SEGUNDA", "TERÇA", "QUARTA", "QUINTA", "SEXTA", "SÁBADO"];
  const weekdayTop = titleHeight + monthHeight;
  ctx.fillStyle = "#f1f3f5";
  ctx.fillRect(0, weekdayTop, canvas.width, weekdayHeight);
  ctx.fillStyle = "#1f2937";
  ctx.font = "900 20px Arial, sans-serif";
  weekdays.forEach((weekday, index) => drawCenteredText(ctx, weekday, index * cellWidth + cellWidth / 2, weekdayTop + weekdayHeight / 2));

  const gridTop = weekdayTop + weekdayHeight;
  grid.forEach((cell, index) => {
    const column = index % 7;
    const row = Math.floor(index / 7);
    const x = column * cellWidth;
    const y = gridTop + row * rowHeight;

    ctx.fillStyle = cell.date ? "#e8f5ff" : "#ffffff";
    ctx.fillRect(x, y, cellWidth, rowHeight);
    ctx.strokeStyle = "#aeb7c2";
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, cellWidth - 1, rowHeight - 1);

    if (!cell.date) return;

    ctx.fillStyle = "#ffffff";
    ctx.fillRect(x, y, cellWidth, 45);
    ctx.strokeStyle = "#cbd5e1";
    ctx.beginPath();
    ctx.moveTo(x, y + 45.5);
    ctx.lineTo(x + cellWidth, y + 45.5);
    ctx.stroke();

    ctx.fillStyle = "#1e293b";
    ctx.font = "bold 19px Arial, sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(`Dia ${cell.date.getDate()}`, x + 16, y + 22.5);

    if (cell.names.length === 0) {
      ctx.fillStyle = "#94a3b8";
      ctx.font = "600 18px Arial, sans-serif";
      drawCenteredText(ctx, "Sem plantão", x + cellWidth / 2, y + 45 + (rowHeight - 45) / 2);
      return;
    }

    ctx.fillStyle = "#000000";
    ctx.font = "900 20px Arial, sans-serif";
    const availableWidth = cellWidth - 24;
    const allLines: string[] = [];
    for (const name of cell.names) {
      const lines = wrapText(ctx, name, availableWidth);
      allLines.push(...lines);
    }

    const lineHeight = 26;
    const totalBlockHeight = allLines.length * lineHeight;
    const startY = y + 45 + (rowHeight - 45 - totalBlockHeight) / 2 + lineHeight / 2;

    allLines.forEach((line, lineIndex) => {
      drawCenteredText(ctx, line, x + cellWidth / 2, startY + lineIndex * lineHeight);
    });
  });

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("Não foi possível gerar o PNG da escala."));
    }, "image/png");
  });
}
