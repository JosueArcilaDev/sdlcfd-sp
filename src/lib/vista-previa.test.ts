import { describe, expect, it } from "vitest";
import { resumen } from "./finance";
import type { Cliente } from "./types";
import { ventaPrueba } from "./venta-prueba";
import {
  aplicarPlantilla, archivoEjemplo, bandejaRecordatorios, carteraPorEdades, edadDe, extractoEjemplo, moraMensualDesdeIbc,
  recaudoPorMesYMedio, validarImportacion, ventasPorAsesor,
} from "./vista-previa";

const HOY = "2025-08-20";
const cli = (id: string, nombre: string, documento: string): Cliente => ({
  id, nombre, documento, genero: "F", expedida: "", estadoCivil: "", direccion: "", telefono: "", celular: "3001234567", email: `${id}@correo.com`, ciudad: "",
});
const clientes = [cli("c1", "Ana Pérez", "29.123.456"), cli("c2", "Beto Ruiz", "94.555.666")];
const cliente = (id: string) => clientes.find((c) => c.id === id);
const alDia = ventaPrueba({ id: "v1", clienteId: "c1", loteIds: ["G-02"], cuotasPagadas: 7, asesor: "Asesor Demo" });
const enMora = ventaPrueba({ id: "v2", clienteId: "c2", loteIds: ["R-16"], fecha: "2025-01-05", cuotasPagadas: 5, asesor: "Asesora Dos" });
const ventas = [alDia, enMora];

describe("vista previa", () => {
  it("plantilla de WhatsApp reemplaza las variables conocidas", () => {
    expect(aplicarPlantilla("Hola {nombre}, {valor} {otra}", { nombre: "Ana", valor: "$1" })).toBe("Hola Ana, $1 {otra}");
  });

  it("bandeja: solo cuotas con saldo y reglas cuya fecha ya llegó", () => {
    const b = bandejaRecordatorios(ventas, cliente, HOY);
    expect(b.length).toBeGreaterThan(0);
    expect(b.every((m) => m.enviado <= HOY && m.valor > 0)).toBe(true);
    expect(b.some((m) => m.ventaId === "v2")).toBe(true);
  });

  it("extracto: las sugerencias usan valores de cuotas reales", () => {
    const l = extractoEjemplo(ventas, cliente, HOY);
    const alta = l.find((x) => x.coincidencia === "alta")!;
    expect(alta.valor).toBe(alta.sugerencia!.valorCuota);
    expect(l.some((x) => x.coincidencia === "sin sugerencia")).toBe(true);
  });

  it("tasa de mora: 1,5 × IBC efectivo anual pasado a mensual", () => {
    expect(moraMensualDesdeIbc(0.2)).toBeCloseTo(Math.pow(1.3, 1 / 12) - 1, 10);
  });

  it("importación: marca documento duplicado y saldo que no cuadra", () => {
    const filas = archivoEjemplo([{ id: "G-01", precio: 62_000_000 }, { id: "G-03", precio: 62_000_000 }], clientes, HOY);
    const v = validarImportacion(filas, clientes, HOY);
    expect(v[2].errores.join()).toMatch(/duplicado/);
    expect(v[4].errores.join()).toMatch(/no cuadra/);
    expect(v[0].errores).toEqual([]);
  });

  it("edades y recaudo cuadran con el motor", () => {
    expect([0, 1, 30, 31, 61, 91].map(edadDe)).toEqual(["Al día", "1–30", "1–30", "31–60", "61–90", "> 90"]);
    const tramos = carteraPorEdades(ventas, HOY, 0.02);
    const saldo = ventas.reduce((s, v) => s + resumen([...v.iniciales, ...v.plan], HOY, 0.02).saldoCapital, 0);
    expect(tramos.reduce((s, t) => s + t.saldoCapital, 0)).toBe(saldo);
    const rec = recaudoPorMesYMedio(ventas, HOY);
    expect(rec).toHaveLength(6);
    expect(rec.at(-1)!.total).toBe(Object.values(rec.at(-1)!.porMedio).reduce((a, b) => a + b, 0));
    expect(ventasPorAsesor(ventas).map((x) => x.asesor).sort()).toEqual(["Asesor Demo", "Asesora Dos"]);
  });
});
