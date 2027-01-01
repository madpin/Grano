import { describe, expect, it } from "vitest";
import { kgToG, parseDecimal, pctToBp } from "./format";

describe("parsing", () => {
  it("parses pt-BR and dot decimals", () => {
    expect(parseDecimal("12,5")).toBe(12.5);
    expect(parseDecimal("1.234,5")).toBe(1234.5);
    expect(parseDecimal("12.5")).toBe(12.5);
    expect(parseDecimal("abc")).toBeNaN();
    expect(parseDecimal("")).toBeNaN();
  });
  it("converts units", () => {
    expect(kgToG("5,6")).toBe(5600);
    expect(kgToG("0,001")).toBe(1);
    expect(pctToBp("80")).toBe(8000);
    expect(pctToBp("33,33")).toBe(3333);
  });
});
