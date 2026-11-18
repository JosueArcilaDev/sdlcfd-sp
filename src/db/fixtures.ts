import { CONDICIONES, PROYECTO, URBANISMO } from "../config/empresa";
import type { lote, proyecto } from "./schema";

export const proyectoMin: typeof proyecto.$inferInsert = {
  nombre: PROYECTO.nombre,
  nombreDocs: PROYECTO.nombreDocs,
  ubicacion: PROYECTO.ubicacion,
  municipio: PROYECTO.municipio,
  licencia: PROYECTO.licencia,
  matriculaGlobal: PROYECTO.matriculaGlobal,
  cedulaCatastralGlobal: PROYECTO.cedulaCatastralGlobal,
  condiciones: CONDICIONES,
  urbanismo: URBANISMO,
};

/** Falta `proyectoId` al insertar (y normalmente se cambia `codigo`). */
export const loteMin: Omit<typeof lote.$inferInsert, "proyectoId"> = {
  codigo: "G-01",
  manzana: "G",
  numero: 1,
  area: 120,
  frente: 6,
  fondo: 20,
  esquinero: false,
  precio: 30_000_000,
  linderos: { norte: "Lote G-02", sur: "Vía", oriente: "Lote G-10", occidente: "Lote G-12" },
  matricula: "384-000001",
  nomenclatura: "Mz G Lote 1",
};
