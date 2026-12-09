import { describe, expect, it } from "vitest";
import { PROTOCOLO_RE, percentual } from "./utils";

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
