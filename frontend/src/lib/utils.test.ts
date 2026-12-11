import { describe, expect, it } from "vitest";
import { PROTOCOLO_RE, dataHora, percentual } from "./utils";

describe("utils", () => {
  it("valida formato de protocolo", () => {
    expect(PROTOCOLO_RE.test("MTP-2026-000001")).toBe(true);
    expect(PROTOCOLO_RE.test("abc")).toBe(false);
  });
  it("formata percentual e nulo", () => {
    expect(percentual(null)).toBe("—");
    expect(percentual(0.5)).toMatch(/50/);
  });
});

describe("horário das consultas no fuso de Cuiabá", () => {
  it("converte o instante UTC para o mesmo horário local do relógio em Cuiabá", () => {
    expect(dataHora("2026-12-11T12:12:00+00:00")).toBe("11/12/2026, 08:12");
  });
  it("preserva o instante com offset e respeita a virada do dia", () => {
    expect(dataHora("2026-12-11T08:12:00-04:00")).toBe("11/12/2026, 08:12");
    expect(dataHora("2026-12-11T02:30:00Z")).toBe("10/12/2026, 22:30");
  });
});
