import { describe, expect, it } from "vitest";
import { getObservationPreview, getTechnicianMessage } from "./observationUtils";

describe("getObservationPreview", () => {
  it("normaliza quebras de linha e espaços para uma única linha", () => {
    expect(getObservationPreview("Primeira linha\n---\n  Segunda   linha")).toBe("Primeira linha --- Segunda linha");
  });

  it("aceita valores nulos ou vazios", () => {
    expect(getObservationPreview(null)).toBe("");
    expect(getObservationPreview(undefined)).toBe("");
    expect(getObservationPreview("  ")).toBe("");
  });
});

describe("getTechnicianMessage", () => {
  it("remove o nome do técnico de mensagens acumuladas", () => {
    expect(getTechnicianMessage("Daniel Sanders- Viatec: Teste.\n---\nDaniel Sanders- Viatec: Outra mensagem.")).toBe("Teste.\n---\nOutra mensagem.");
  });

  it("preserva mensagens sem prefixo de autoria", () => {
    expect(getTechnicianMessage("Somente a mensagem do técnico.")).toBe("Somente a mensagem do técnico.");
  });
});
