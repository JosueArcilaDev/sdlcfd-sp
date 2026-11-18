import { describe, expect, it } from "vitest";
import { hoyBogota } from "./fecha";

describe("hoyBogota", () => {
  it("a las 21:00 en Bogotá (02:00 UTC del día siguiente) sigue siendo el mismo día", () => {
    expect(hoyBogota(new Date("2026-11-19T02:00:00Z"))).toBe("2026-11-18");
  });
  it("a las 00:30 en Bogotá ya es el día nuevo", () => {
    expect(hoyBogota(new Date("2026-11-19T05:30:00Z"))).toBe("2026-11-19");
  });
});
