import { describe, expect, it } from "vitest";
import { leerEnv } from "../env";
import { configDb } from "./driver";

describe("modo demostración (DEMO=1)", () => {
  it("configDb usa PGlite en memoria aunque sea producción y no haya DATABASE_URL", () => {
    expect(configDb(undefined, true, true)).toEqual({ modo: "memoria" });
    expect(() => configDb(undefined, true, false)).toThrow(/DATABASE_URL/);
  });

  it("el entorno no exige DATABASE_URL ni R2", () => {
    const base = { BETTER_AUTH_SECRET: "x", BETTER_AUTH_URL: "http://localhost:3200", TOKEN_INTERNO_SECRET: "y" };
    expect(() => leerEnv({ ...base, DEMO: "1" } as unknown as NodeJS.ProcessEnv, true)).not.toThrow();
    expect(() => leerEnv(base as unknown as NodeJS.ProcessEnv, true)).toThrow(/DATABASE_URL/);
  });

  it(
    "la BD en memoria se migra y se siembra una sola vez, enmascarada y con abono extra, refinanciación y reverso",
    async () => {
      Object.assign(process.env, { BETTER_AUTH_SECRET: "demo-secreto-de-pruebas-0123456789abcdef", BETTER_AUTH_URL: "http://localhost:3200", TOKEN_INTERNO_SECRET: "t" });
      const { crearDbDemo } = await import("./demo");
      const { empresa, pago, planVersion, user } = await import("./schema");
      const db = crearDbDemo(() => {});
      const t0 = Date.now();
      // Dos consultas en paralelo: comparten la misma preparación.
      const [[e], usuarios] = await Promise.all([db.select().from(empresa), db.select().from(user)]);
      console.log(`siembra demo en memoria: ${Date.now() - t0} ms`);
      expect(e.nit).toBe("XXX.XXX.XXX-X");
      expect(e.cedulaRepresentante).toBe("X.XXX.XXX.XXX");
      expect(e.cuentaRecaudo).toBe("Cuenta de recaudo de la constructora (dato oculto en la demostración)");
      expect(usuarios).toHaveLength(5);
      const pagos = await db.select().from(pago);
      expect(pagos.some((p) => p.tipo === "abono_extra")).toBe(true);
      expect(pagos.some((p) => p.tipo === "reverso")).toBe(true);
      const versiones = await db.select().from(planVersion);
      expect(versiones.some((v) => v.motivo === "refinanciacion")).toBe(true);
      expect(await db.select().from(empresa)).toHaveLength(1);
    },
    60_000,
  );
});
