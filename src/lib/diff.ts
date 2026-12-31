export type Cambio = { ruta: string; antes: string; despues: string };

const esObjeto = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

function aplanar(v: unknown, prefijo: string, salida: Map<string, unknown>) {
  if (esObjeto(v) && Object.keys(v).length) for (const [k, x] of Object.entries(v)) aplanar(x, prefijo ? `${prefijo}.${k}` : k, salida);
  else if (prefijo) salida.set(prefijo, v);
}

const texto = (v: unknown) => (v === undefined ? "—" : JSON.stringify(v));

/** Diferencia legible entre dos fotos de la bitácora: solo las claves (anidadas con punto) que cambian. */
export function diferencias(antes: unknown, despues: unknown): Cambio[] {
  const a = new Map<string, unknown>();
  const d = new Map<string, unknown>();
  aplanar(antes, "", a);
  aplanar(despues, "", d);
  const claves = [...new Set([...a.keys(), ...d.keys()])].sort();
  return claves
    .filter((k) => JSON.stringify(a.get(k)) !== JSON.stringify(d.get(k)))
    .map((k) => ({ ruta: k, antes: texto(a.get(k)), despues: texto(d.get(k)) }));
}
