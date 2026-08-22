export function getObservationPreview(value?: string | null): string {
  return (value ?? "").replace(/\s+/g, " ").trim();
}
