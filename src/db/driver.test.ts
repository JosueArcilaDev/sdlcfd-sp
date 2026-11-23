import { describe, expect, it } from "vitest";
import { configDb } from "./driver";

const PG = "postgresql://u:p@ep-x.neon.tech/db";

describe("configDb", () => {
  it("DEMO sin URL: memoria", () => {
    expect(configDb(undefined, true, true)).toEqual({ modo: "memoria" });
  });
  it("DEMO con URL postgres: neon", () => {
    expect(configDb(PG, true, true)).toEqual({ modo: "neon", url: PG });
  });
  it("sin DEMO y URL pglite en desarrollo: pglite", () => {
    expect(configDb("pglite:./x", false, false)).toEqual({ modo: "pglite", directorio: "./x" });
  });
  it("producción sin URL y sin DEMO: error", () => {
    expect(() => configDb(undefined, true, false)).toThrow(/DATABASE_URL/);
  });
});
