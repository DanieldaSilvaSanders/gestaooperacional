import { describe, expect, it } from "vitest";
import { getObservationPreview } from "./observationUtils";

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
