import { describe, expect, it } from "vitest";
import { diffLinhas } from "./diff";

describe("diffLinhas", () => {
  it("marca linhas adicionadas, removidas e iguais", () => {
    const r = diffLinhas("a\nb\nc", "a\nx\nc");
    expect(r.map((l) => `${l.tipo}:${l.texto}`)).toEqual(["igual:a", "removida:b", "adicionada:x", "igual:c"]);
  });
  it("textos idênticos não geram diferenças", () => {
    expect(diffLinhas("um\ndois", "um\ndois").every((l) => l.tipo === "igual")).toBe(true);
  });
});
