/**
 * Datos de la constructora y del proyecto Alejandría, tomados de los documentos de Gemma
 * (promesa de compraventa, recibo de cuota inicial, plantilla de amortización y ficha del lote).
 * La aplicación los lee de la BD (tablas empresa y proyecto, editables por gerencia); este archivo
 * solo alimenta la siembra de la demo (`src/db/seed.ts`), los datos simulados y las pruebas.
 */
export const EMPRESA = {
  razonSocial: "CONSTRUCTORA E INMOBILIARIA GEMMA S.A.S.",
  nit: "901.805.578-9",
  representanteLegal: "ANDRÉS FELIPE DAZA ÁNGEL",
  cedulaRepresentante: "1.107.061.540",
  cedulaRepresentanteExpedida: "Cali",
  direccion: "Carrera 26 # 27-18, Edificio Banco de Bogotá Oficina 205, Barrio Centro, Tuluá, Valle del Cauca",
  ciudadFirma: "Tuluá, Valle del Cauca",
  cuentaRecaudo: "Cuenta Corriente Davivienda No. 108900471583",
  notaria: "Notaría Tercera del Círculo de Tuluá",
};

export const PROYECTO = {
  nombre: "Urbanización Alejandría",
  nombreDocs: "URBANIZACIÓN ALEJANDRÍA",
  ubicacion: "barrio La María, vereda Venecia, municipio de Bugalagrande, departamento del Valle del Cauca",
  municipio: "Bugalagrande, Valle del Cauca",
  licencia: "Resolución No. LU-19-0002 del 14 de febrero de 2019",
  /** Cláusula SEGUNDA de la promesa (cadena de tradición); se siembra solo para Alejandría. */
  tradicion: "El lote de mayor extensión sobre el cual se desarrolla el proyecto Urbanización Alejandría fue adquirido por LOS PROMETIENTES VENDEDORES mediante las escrituras públicas: CUATROCIENTOS NOVENTA Y TRES (493) DE FECHA SEIS (06) DE MAYO DEL AÑO 1963, OTORGADA EN LA NOTARIA PRIMERA DE TULUÁ, SEISCIENTOS CATORCE (614) DE FECHA DOCE (12) DE MARZO DEL AÑO 1992, OTORGADA EN LA NOTARIA SEGUNDA DE TULUÁ, SETECIENTOS UNO (701) DE FECHA TREINTA (30) DE MAYO DEL AÑO 1996, OTORGADA EN LA NOTARIA TERCERA DE TULUÁ, SEISCIENTOS SESENTA Y NUEVE (669) DE FECHA VEINTICINCO (25) DE MAYO DEL AÑO 1996, OTORGADA EN LA NOTARIA TERCERA DE TULUÁ, SETECIENTOS (700) DE FECHA VEINTICINCO (25) DE MAYO DEL AÑO 1996, OTORGADA EN LA NOTARIA TERCERA DE TULUÁ, SETECIENTOS DOS (702) DE FECHA VEINTICINCO (25) DE MAYO DEL AÑO 1996, OTORGADA EN LA NOTARIA TERCERA DE TULUÁ, MIL SETECIENTOS UNO (1.701) DE FECHA TREINTA (30) DE JUNIO DEL AÑO 2001, OTORGADA EN LA NOTARIA TERCERA DE TULUÁ, MIL TRESCIENTOS (1.399); OTORGADA EN LA NOTARIA TERCERA DE TULUÁ VALLE,OCHOCIENTOS CUARENTA Y CUATRO (844) DE ABRIL 06 DEL AÑO 2021, OTROGADA EN LA NOTARIA TERCERA DE TULUA VALLE; todos los actos registrados en la matricula inmobiliaria No.384-111868 de la Oficina de Registro de Instrumentos Públicos de Tuluá, predio de mayor extensión, sobre el cual fue sometido a loteo según escritura pública número DOS MIL OCHOCIENTOS SETENTA Y CUATRO (2.874) OTORGADA EN LA NOTARIA TERCERA DE TULUA VALLE, EL DOCE (12) DE OCTUBRE DEL DOS MIL DIECINUEVE (2.019) donde nace el predio objeto de esta compraventa.",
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

/** Beneficios del proyecto que se listan en la ficha técnica del lote. */
export const BENEFICIOS = ["Escrituras", "Licencia urbana", "Agua", "Energía", "Alcantarillado", "Calle pavimentada", "Andenes pavimentados"] as const;
