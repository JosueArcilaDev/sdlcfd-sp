/**
 * Datos de la constructora y del proyecto, tomados de los documentos de Gemma
 * (promesa de compraventa, recibo de cuota inicial, plantilla de amortización y ficha del lote).
 * En el sistema real esto vive en la tabla de configuración y lo edita gerencia.
 */
/** En la demo publicada en internet (NEXT_PUBLIC_DEMO_PUBLICA=1) se ocultan los datos sensibles. */
export const DEMO_PUBLICA = process.env.NEXT_PUBLIC_DEMO_PUBLICA === "1";

const NIT_REAL = "901.805.578-9";

export const EMPRESA = {
  razonSocial: "CONSTRUCTORA E INMOBILIARIA GEMMA S.A.S.",
  nit: DEMO_PUBLICA ? "XXX.XXX.XXX-X" : NIT_REAL,
  representanteLegal: "ANDRÉS FELIPE DAZA ÁNGEL",
  cedulaRepresentante: DEMO_PUBLICA ? "X.XXX.XXX.XXX" : "1.107.061.540",
  cedulaRepresentanteExpedida: "Cali",
  direccion: "Carrera 26 # 27-18, Edificio Banco de Bogotá Oficina 205, Barrio Centro, Tuluá, Valle del Cauca",
  ciudadFirma: "Tuluá, Valle del Cauca",
  cuentaRecaudo: DEMO_PUBLICA ? "Cuenta de recaudo de la constructora (dato oculto en la demostración)" : "Cuenta Corriente Davivienda No. 108900471583",
  notaria: "Notaría Tercera del Círculo de Tuluá",
};

/** Oculta en textos fijos (cláusulas) los datos que no deben verse en la demo pública. */
export const ocultarSensibles = (t: string) => (DEMO_PUBLICA ? t.replaceAll(NIT_REAL.replace(/\./g, ""), "XXXXXXXXX-X").replaceAll(NIT_REAL, "XXX.XXX.XXX-X") : t);

export const PROYECTO = {
  nombre: "Urbanización Alejandría",
  nombreDocs: "URBANIZACIÓN ALEJANDRÍA",
  ubicacion: "barrio La María, vereda Venecia, municipio de Bugalagrande, departamento del Valle del Cauca",
  municipio: "Bugalagrande, Valle del Cauca",
  licencia: "Resolución No. LU-19-0002 del 14 de febrero de 2019",
  matriculaGlobal: "384-111868",
  cedulaCatastralGlobal: "00-01-0003-0440-000",
};

/** Condiciones comerciales por defecto (plantilla de amortización y promesa). */
export const CONDICIONES = {
  tasaMensual: 0.017, // 1,7 % mensual (hoja "financiamiento")
  plazoMeses: 72, // 6 años
  gastosAdministrativos: 100_000, // promesa, numeral III
  arrasPct: 0.1, // cláusula DÉCIMA
  clausulaPenalPct: 0.1, // cláusula DÉCIMA PRIMERA
  /**
   * Interés moratorio mensual (art. 884 C. de Co.: 1,5 × interés bancario corriente).
   * VALOR DE EJEMPLO para el prototipo: debe actualizarse con la tasa certificada vigente.
   */
  tasaMoraMensual: 0.02,
  diasSeparacion: 15,
};

/** Medidas de urbanismo de cada frente (ficha técnica del lote). */
export const URBANISMO = { anden: 1, zonaVerde: 2, calzada: 5 };
