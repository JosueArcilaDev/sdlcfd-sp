type LoteBuscable = { manzana: string; numero: number };

/**
 * Filtra lotes por lo que el usuario escribe: la letra de la manzana ("G"), el número ("5")
 * o ambos ("G5", "G-05", "manzana G lote 5"). El número busca por prefijo mientras se escribe
 * ("1" → 1, 10, 12…), con los números exactos primero; el resto conserva el orden recibido.
 */
export function buscarLotes<T extends LoteBuscable>(lotes: readonly T[], texto: string): T[] {
  const limpio = texto
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\b(manzana|mza|mz|lote)\b/g, " ");
  const letras = limpio.replace(/[^a-z]/g, "");
  const digitos = limpio.replace(/\D/g, "").replace(/^0+(?=\d)/, "");
  if (!letras && !digitos) return [...lotes];
  const encontrados = lotes.filter(
    (l) => (!letras || l.manzana.toLowerCase() === letras) && (!digitos || String(l.numero).startsWith(digitos)),
  );
  if (!digitos) return encontrados;
  const exacto = (l: T) => (String(l.numero) === digitos ? 0 : 1);
  return encontrados.sort((a, b) => exacto(a) - exacto(b));
}
