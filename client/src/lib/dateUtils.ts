export function toDate(value: unknown) {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value as string | number);
  return Number.isNaN(date.getTime()) ? null : date;
}

/**
 * Formats a timestamp that represents a business date using its UTC calendar parts.
 * This avoids turning 00:00 UTC into the previous day in Brazil and other westward timezones.
 */
export function formatDateOnly(value: unknown) {
  const date = toDate(value);
  if (!date) return "";
  return new Intl.DateTimeFormat("pt-BR", { timeZone: "UTC" }).format(date);
}

/** Converts a persisted timestamp to the YYYY-MM-DD value expected by input[type=date]. */
export function toDateInputValue(value: unknown) {
  const date = toDate(value);
  if (!date) return "";
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}
