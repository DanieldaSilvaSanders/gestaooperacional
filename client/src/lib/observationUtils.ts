function isLikelyAuthorPrefix(prefix: string): boolean {
  const normalized = prefix.trim();
  if (!normalized) return false;

  if (/^(?:técnico|auxiliar técnico|técnico infra)(?:\s+#?\d+)?$/i.test(normalized)) {
    return true;
  }

  const words = normalized.split(/\s+/);
  return words.length >= 2 && words.length <= 8 && words.every((word) => (
    /^[A-ZÀ-Ý][A-Za-zÀ-ÿ'’.()\-]*$/.test(word) || /^#?\d+$/.test(word)
  ));
}

function removeAuthorPrefix(segment: string): string {
  const trimmed = segment.trim();
  const match = trimmed.match(/^([^:\n]{2,120}):\s*/);
  if (!match || !isLikelyAuthorPrefix(match[1])) return trimmed;
  return trimmed.slice(match[0].length).trim();
}

/** Remove nomes/identificadores que já foram gravados antes da mensagem técnica. */
export function getTechnicianMessage(value?: string | null): string {
  return (value ?? "")
    .split(/\s*---\s*/g)
    .map(removeAuthorPrefix)
    .filter(Boolean)
    .join("\n---\n");
}

export function getObservationPreview(value?: string | null): string {
  return (value ?? "").replace(/\s+/g, " ").trim();
}
