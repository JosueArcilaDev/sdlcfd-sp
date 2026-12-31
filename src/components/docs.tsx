"use client";

/**
 * Documentos con el formato de Gemma: recibo (CUOTA INICIAL / ABONO), promesa de compraventa,
 * ficha técnica del lote y tabla de amortización. Se ven en pantalla y se imprimen / guardan en PDF.
 */
import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { BENEFICIOS } from "@/config/empresa";
import { clausulasSeccionII } from "@/config/promesa-clausulas";
import { numeroALetras, tasaEA, total, type Cuota } from "@/lib/finance";
import { MODELO_LABEL, cop, fecha, fechaContrato, num, partesFecha, pct } from "@/lib/format";
import { informePorEtapa } from "@/lib/informe-etapas";
import { describeLotes, useStore } from "@/lib/store";
import type { Cliente, Lote, Pago, Venta } from "@/lib/types";

export function DocPage({ children, volver, titulo, documentoId }: { children: ReactNode; volver: string; titulo: string; documentoId?: string }) {
  return (
    <div>
      <div className="no-print mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link href={volver} className="text-sm text-brand-700 hover:underline">← Volver</Link>
          <h1 className="text-xl font-bold">{titulo}</h1>
        </div>
        <div className="flex items-center gap-2">
          {documentoId && (
            <a href={`/api/documentos/${documentoId}`} target="_blank" rel="noreferrer" className="rounded-lg border border-brand-500 px-4 py-2 text-sm font-semibold text-brand-700 hover:bg-brand-50">Descargar PDF</a>
          )}
          <button onClick={() => window.print()} className="rounded-lg bg-brand-500 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-600">{documentoId ? "Imprimir" : "Imprimir / Guardar PDF"}</button>
        </div>
      </div>
      <div className="doc print-reset mx-auto max-w-[850px] rounded-sm border border-black/10 px-12 py-10 text-[13px] leading-relaxed shadow-sm">{children}</div>
    </div>
  );
}

// eslint-disable-next-line @next/next/no-img-element
const Logo = ({ className = "w-48" }: { className?: string }) => <img src="/santa-providencia-logo.png" alt="Constructora Santa Providencia S.A.S." className={className} />;

const Rule = () => <div className="my-2 border-t border-black" />;

function TablaComprador({ c }: { c?: Cliente }) {
  return (
    <table className="grid-doc my-3 text-[12px]">
      <tbody>
        <tr>
          <td className="w-1/3">Nombre Titular:<div className="font-semibold">{c?.nombre ?? ""}</div></td>
          <td className="w-1/3">Cédula de Ciudadanía:<div className="font-semibold">{c?.documento ?? ""}</div></td>
          <td>Estado Civil:<div className="font-semibold">{c?.estadoCivil ?? ""}</div></td>
        </tr>
        <tr>
          <td colSpan={3}>Dirección Correspondencia: <span className="font-semibold">{c?.direccion ?? ""}</span></td>
        </tr>
        <tr>
          <td>Teléfono Titular:<div className="font-semibold">{c?.telefono || "N/A"}</div></td>
          <td>Celular Titular:<div className="font-semibold">{c?.celular ?? ""}</div></td>
          <td>Correo electrónico Titular:<div className="font-semibold">{c?.email ?? ""}</div></td>
        </tr>
      </tbody>
    </table>
  );
}

function FirmaVendedor() {
  const { empresa } = useStore();
  return (
    <div className="mx-auto mt-14 flex max-w-md items-end gap-4">
      <div className="flex-1 text-center">
        <div className="border-t border-black pt-1 font-bold">{empresa.representanteLegal}</div>
        <div>C.C. No. {empresa.cedulaRepresentante}</div>
        <div>{empresa.razonSocial.replace(/\.$/, "")}</div>
      </div>
      <div className="h-20 w-16 border border-black text-center text-[10px] text-black/50">huella</div>
    </div>
  );
}

function DiaMesAnio({ iso }: { iso: string }) {
  const p = partesFecha(iso);
  return (
    <table className="mx-auto my-2 border-collapse text-center text-[12px]">
      <thead>
        <tr>{["DÍA", "MES", "AÑO"].map((h) => <th key={h} className="border border-black bg-gray-200 px-3">{h}</th>)}</tr>
      </thead>
      <tbody>
        <tr><td className="border border-black px-3">{p.dia}</td><td className="border border-black px-3">{p.mes}</td><td className="border border-black px-3">{p.anio}</td></tr>
      </tbody>
    </table>
  );
}

// ---------- recibo (formato "ABONO (CUOTA).docx") ----------

export function tituloRecibo(p: Pago) {
  if (p.tipo === "inicial") return "CUOTA INICIAL";
  if (p.tipo === "abono_extra") return "ABONO EXTRA A CAPITAL";
  if (p.tipo === "gastos_admin") return "GASTOS ADMINISTRATIVOS";
  if (p.tipo === "reverso") return `REVERSO DEL RECIBO ${p.recibo.replace(/-R$/, "")}`;
  const cuotas = p.aplicadoA.split(", ").filter((x) => x.startsWith("Cuota")).map((x) => x.replace("Cuota ", ""));
  return `ABONO (CUOTA${cuotas.length > 1 ? "S" : ""} ${cuotas.join(", ")})`;
}

export function ReciboDoc({ venta, pago, cliente }: { venta: Venta; pago: Pago; cliente: Cliente }) {
  const { empresa, proyecto } = useStore();
  const lotes = venta.loteIds.map((id) => id.split("-"));
  const correspondiente = lotes.length === 1 ? `al lote ${Number(lotes[0][1])} de la manzana ${lotes[0][0]}` : `a los lotes ${lotes.map((l) => Number(l[1])).join(" y ")} de la manzana ${lotes[0][0]}`;
  const senor = cliente.genero === "F" ? "de la señora" : "del señor";
  const identificado = cliente.genero === "F" ? "identificada" : "identificado";
  const concepto = pago.tipo === "gastos_admin" ? ", por concepto de gastos administrativos" : pago.tipo === "abono_extra" ? ", como abono extra a capital" : "";
  return (
    <div className="relative">
      {pago.estado === "reversado" && (
        <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center" aria-label="Recibo anulado">
          <span className="-rotate-[20deg] rounded-xl border-8 border-red-600/70 px-10 py-3 text-7xl font-black tracking-widest text-red-600/70">ANULADO</span>
        </div>
      )}
      <div className="flex justify-end text-right text-[11px] leading-tight">
        <div className="border-r border-black pr-2">
          Contrato Promesa de Compraventa<br />
          <b>{proyecto.nombre}</b><br />
          {describeLotes(venta.loteIds).replace("Lote ", "Lote No. ")}
        </div>
        <div className="pl-2">Recibo<br /><b>{pago.recibo}</b></div>
      </div>
      <Rule />
      <div className="text-center font-bold leading-snug">
        {tituloRecibo(pago)}<br />CONTRATO DE PROMESA DE COMPRAVENTA<br />{proyecto.nombreDocs}
      </div>
      <Rule />
      <p className="mt-4 font-bold">
        1.LOS PROMETIENTES VENDEDORES: {empresa.razonSocial} identificada con Nit.{empresa.nit}, quien actúa como DESARROLLADORA, CONSTRUCTORA Y OFERENTE del proyecto {proyecto.nombreDocs} y apoderada especial de los propietarios del terreno:
      </p>
      <p className="mt-3"><b>{empresa.representanteLegal}</b> identificado con Cédula de Ciudadanía <b>No. {empresa.cedulaRepresentante} de {empresa.cedulaRepresentanteExpedida}.</b></p>
      <p className="mt-3 font-bold">1.2. EL (LA-LOS) PROMETIENTE (S) COMPRADOR (A-ES):</p>
      <TablaComprador c={cliente} />
      <p className="mt-4">
        Se recibe {senor} <b>{cliente.nombre.toUpperCase()}</b> {identificado} con cédula de ciudadanía <b>N° {cliente.documento}</b>, la suma de <b>{numeroALetras(pago.monto)}</b> m/cte. (<b>{cop(pago.monto)}</b>) en <b><i>{pago.medio === "efectivo" ? "efectivo" : pago.medio === "transferencia" ? "transferencia bancaria" : "consignación"}</i></b>, correspondientes {correspondiente}{concepto}.
      </p>
      {(pago.mora || pago.intereses || pago.capital) ? (
        <table className="grid-doc mt-3 text-[11px]">
          <tbody>
            <tr className="bg-gray-100"><td colSpan={2} className="font-bold">Aplicación del pago (cláusula TERCERA, numeral 3): {pago.aplicadoA}</td></tr>
            {!!pago.mora && <tr><td>Intereses de mora</td><td className="text-right">{cop(pago.mora)}</td></tr>}
            {!!pago.intereses && <tr><td>Intereses corrientes</td><td className="text-right">{cop(pago.intereses)}</td></tr>}
            {!!pago.capital && <tr><td>Abono al precio (capital)</td><td className="text-right">{cop(pago.capital)}</td></tr>}
          </tbody>
        </table>
      ) : null}
      <p className="mt-6 text-center text-[12px]">Para constancia de lo anterior, se firma en el municipio de {empresa.ciudadFirma} en dos ejemplares de igual tenor, a los</p>
      <DiaMesAnio iso={pago.fecha} />
      <p className="mt-6 text-center font-bold">LOS PROMETIENTES VENDEDORES</p>
      <FirmaVendedor />
      <Rule />
    </div>
  );
}

// ---------- promesa de compraventa ----------

function FormaDePago({ cuotas }: { cuotas: Cuota[] }) {
  const mitad = Math.ceil(cuotas.length / 2);
  const izq = cuotas.slice(0, mitad), der = cuotas.slice(mitad);
  const Celdas = ({ c }: { c?: Cuota }) =>
    c ? (
      <>
        <td className="text-center font-semibold">{c.tipo === "inicial" ? c.etiqueta.toUpperCase() : c.etiqueta}</td>
        <td className="text-right">{cop(c.valor)}</td>
        <td className="text-center">{partesFecha(c.fecha).dia} {partesFecha(c.fecha).mesLargo.toUpperCase()} {partesFecha(c.fecha).anio}</td>
      </>
    ) : (
      <><td>------</td><td>-------</td><td>--------</td></>
    );
  return (
    <table className="grid-doc my-3 text-[11px]">
      <thead>
        <tr className="bg-gray-200">{["Cuota", "Valor a Pagar", "Fecha a Pagar", "Cuota", "Valor a Pagar", "Fecha a Pagar"].map((h, i) => <th key={i}>{h}</th>)}</tr>
      </thead>
      <tbody>
        {izq.map((c, i) => (
          <tr key={i}><Celdas c={c} /><Celdas c={der[i]} /></tr>
        ))}
      </tbody>
    </table>
  );
}

export function PromesaDoc({ venta, cliente, lotes }: { venta: Venta; cliente: Cliente; lotes: Lote[] }) {
  const { empresa, proyecto, condiciones } = useStore();
  const area = lotes.reduce((a, l) => a + l.area, 0);
  const cuotas = [...venta.iniciales, ...venta.plan];
  const l0 = lotes[0];
  return (
    <>
      <div className="flex justify-center"><Logo /></div>
      <Rule />
      <div className="text-center text-[15px] font-bold leading-snug">CONTRATO DE PROMESA DE COMPRAVENTA<br />{proyecto.nombreDocs}</div>
      <Rule />
      <p>La presente promesa de compraventa comprende dos secciones, a saber:</p>
      <ul className="ml-8 list-disc"><li>SECCIÓN I: TERMINOS GENERALES DEL CONTRATO</li><li>SECCIÓN II: DESARROLLO DEL CONTRATO</li></ul>

      <p className="mt-4 text-center font-bold underline">SECCIÓN I: TÉRMINOS GENERALES DEL CONTRATO</p>
      <p className="mt-2 font-bold underline">I.PARTES INTERVINIENTES:</p>
      <p className="mt-2 font-bold">1.LOS PROMETIENTES VENDEDORES:</p>
      <p><b>{empresa.razonSocial.replace(/\.$/, "")}</b> identificada con Nit. <b>No. {empresa.nit.replace(/\./g, "")}</b></p>
      <p className="mt-2 font-bold">1.2. EL (LA-LOS) PROMETIENTE (S) COMPRADOR (A-ES):</p>
      <TablaComprador c={cliente} />

      <p className="mt-3 font-bold underline">II.OBJETO DEL CONTRATO:</p>
      <p className="text-justify">LOS PROMETIENTES VENDEDORES PROMETEN transferir a título de venta real y perpetua enajenación a favor de EL (LA-LOS) PROMETIENTE (S) COMPRADOR (A-ES) y éste PROMETE adquirir al mismo título, el derecho de dominio, propiedad y posesión real y material que tiene y ejerce sobre el <u>LOTE DE TERRENO</u> que especifica a continuación:</p>
      <table className="grid-doc my-3 text-center text-[11px]">
        <thead><tr className="bg-gray-200"><th>INMUEBLE</th><th>ÁREA (M2)</th><th>NOMENCLATURA</th><th>MATRICULA INMOBILIARIA</th><th>CEDULA CATASTRAL GLOBAL</th></tr></thead>
        <tbody>
          {lotes.map((l) => (
            <tr key={l.id}><td className="font-bold">LOTE {l.numero} MANZANA {l.manzana}</td><td>{num(l.area)} M2</td><td>{l.nomenclatura}</td><td>{l.matricula}</td><td className="font-bold">{proyecto.cedulaCatastralGlobal}</td></tr>
          ))}
        </tbody>
      </table>
      <p className="text-justify">Lote de terreno de zona urbana, con servicios públicos, ubicado en el PROYECTO DE VIVIENDA, denominado {proyecto.nombreDocs}, {proyecto.ubicacion}.</p>
      {lotes.map((l) => (
        <p key={l.id} className="mt-2"><b>LINDEROS ESPECIALES{lotes.length > 1 ? ` LOTE ${l.numero}` : ""}:</b> NORTE: {l.frente} M con {l.linderos.norte}; SUR: {l.frente} M con {l.linderos.sur}; ORIENTE: {l.fondo} M con {l.linderos.oriente}; OCCIDENTE: {l.fondo} M con {l.linderos.occidente}.</p>
      ))}

      <p className="mt-3 font-bold underline">III.PRECIO Y FORMA DE PAGO:</p>
      <table className="grid-doc my-2 w-auto text-[12px]"><tbody><tr><td className="bg-gray-200 font-bold">El precio del inmueble objeto de este contrato, es la suma de</td><td className="font-bold">{cop(venta.precio - venta.descuento)}</td></tr></tbody></table>
      <p className="text-[11px] italic">({numeroALetras(venta.precio - venta.descuento)} M/CTE)</p>
      <p className="mt-2">Cantidad que pagará(n) EL (LA, LOS) PROMETIENTE(S) COMPRADOR (A, ES) a LOS PROMETIENTES VENDEDORES de la siguiente forma:</p>
      <FormaDePago cuotas={cuotas} />
      {venta.modelo === "credito" && (
        <p className="text-justify text-[12px]">El saldo de {cop(venta.montoCredito)} se financia directamente con LOS PROMETIENTES VENDEDORES a una tasa del {pct(venta.tasaMensual)} mensual ({pct(tasaEA(venta.tasaMensual))} efectivo anual), en {venta.plan.length} cuotas fijas de {cop(venta.cuotaFija)}, según la tabla de amortización anexa. Total intereses proyectados: {cop(total(venta.plan, "interes"))}.</p>
      )}
      <p className="mt-2 text-justify">{empresa.razonSocial.replace(/\.$/, "")} identificada con Nit. No. {empresa.nit.replace(/\./g, "")}, en calidad de PROMOTOR, DESARROLLADOR Y OFERENTE del proyecto {proyecto.nombreDocs}, será quien maneje la caja y efectúe la tesorería de los recursos del proyecto, por tanto, LOS PROPIETARIOS DEL TERRENO, autorizan que {empresa.razonSocial.replace(/\.$/, "")} identificada con Nit. No. {empresa.nit.replace(/\./g, "")}, reciba directamente los dineros provenientes de EL (LA-LOS) PROMETIENTE (S) COMPRADOR (A-ES) para la compra de los inmuebles del proyecto en cualquiera de las siguientes cuentas a nombre de {empresa.razonSocial.replace(/\.$/, "")}:</p>
      <p className="mt-1 font-bold">{empresa.cuentaRecaudo}</p>
      <p className="mt-2 text-justify">EL PROMOTOR, DESARROLLADOR, y OFERENTE, {empresa.razonSocial.replace(/\.$/, "")}, realizara todos los procesos contables que conlleve el proyecto y será el responsable ante las Entidades correspondientes de las obligaciones tributarias que se generen.</p>
      <p className="mt-2">Adicionalmente se pagará por concepto de gastos administrativos la suma de <b>{cop(venta.gastosAdmin)}</b> en las mismas cuentas antes especificadas.</p>

      <p className="mt-3 text-justify"><b>IV.FECHA DE FIRMA DE ESCRITURA DE VENTA:</b> La Escritura Pública con la que se propone dar cumplimiento al objeto principal de la presente promesa será otorgada en la {empresa.notaria}, dentro de los treinta días calendario contados a partir de que se cumplan las condiciones que se enumeran a continuación, previo acuerdo de las partes respecto al día y hora exacta. Si por razones justificadas las partes no pueden dar cumplimiento con dicha fecha, la escritura se tendrá que otorgar como máximo dentro de los 8 días calendarios siguientes a la fecha fijada.</p>
      <p className="mt-1">Para la firma de la escritura pública de compraventa deben estar cumplidas las siguientes condiciones:</p>
      <ol className="ml-6 list-decimal">
        <li>Que las obras de urbanismo estén terminadas y los servicios públicos instalados.</li>
        <li>Que EL (LA-LOS) PROMETIENTE (S) COMPRADOR (A-ES) haya(n) cancelado la totalidad del precio total del inmueble.</li>
        <li>Que EL(LA,LOS) PROMETIENTE(S) COMPRADOR(A,ES) haya(n) cancelado los gastos notariales en la notaria definida.</li>
        <li>Que EL (LA-LOS) PROMETIENTE (S) COMPRADOR (A-ES) haya(n) consignado el valor de los gastos de boleta fiscal y registro en la cuenta que le indique LOS PROMETIENTES VENDEDORES.</li>
        <li>Que en la {empresa.notaria} reposen los paz y salvos de predial, valorización y departamental del predio.</li>
        <li>Que la {empresa.notaria} aliste la Escritura Pública de compraventa y agende la firma del instrumento público.</li>
      </ol>
      <p className="mt-1 text-justify">LOS PROMETIENTES VENDEDORES, coordinaran con la Notaria y EL (LA-LOS) PROMETIENTE (S) COMPRADOR (A-ES) el agendamiento de la firma del instrumento público y lo formalizara mediante citación que será enviada por correo electrónico.</p>
      <p className="mt-3 text-justify"><b>V.FECHA DE ENTREGA DE LOS INMUEBLES:</b> LOS PROMETIENTES VENDEDORES harán entrega real y material a EL(LA)(LOS) COMPRADOR(A)(ES) del lote de terreno, previo el trámite de registro de la Escritura Pública y una vez se encuentre cancelado la totalidad del saldo del precio total del inmueble, siempre que las obras de urbanismo estén terminadas y los servicios públicos estén instalados.</p>
      <p className="mt-3 font-bold">VI.DIRECCIONES PARA NOTIFICACIONES:</p>
      <p>PROMETIENTES VENDEDORES: {empresa.direccion}.</p>
      <p>EL (LA-LOS) PROMETIENTE (S) COMPRADOR (A-ES): {cliente.direccion}</p>

      <p className="page-break mt-6 font-bold">SECCIÓN II.DESARROLLO DEL CONTRATO</p>
      {clausulasSeccionII(proyecto).map((p, i) => {
        const m = p.match(/^((?:[A-ZÁÉÍÓÚÑ]+ ?)+[.:]|PAR[AÁ]GRAFO [A-ZÁÉÍÓÚ]+[.:]?)/);
        return (
          <p key={i} className="mt-2 text-justify">
            {m ? <><b>{m[0]}</b>{p.slice(m[0].length)}</> : p}
          </p>
        );
      })}
      <p className="mt-4">Para constancia de lo anterior, se firma en {empresa.ciudadFirma.split(",")[0]}, Valle del Cauca en dos ejemplares de igual tenor, a los {fechaContrato(venta.fecha)}</p>

      <p className="mt-6 font-bold">LOS PROMETIENTES VENDEDORES</p>
      <div className="mt-12 flex items-end gap-4">
        <div className="flex-1 border-t border-black pt-1">
          {empresa.representanteLegal}<br />C.C. No. {empresa.cedulaRepresentante.replace(/\./g, "")}<br />
          Actuando en calidad de Representante Legal de {empresa.razonSocial.replace(/\.$/, "")} identificada con Nit. No. {empresa.nit.replace(/\./g, "")}
        </div>
        <div className="h-20 w-16 border border-black text-center text-[10px] text-black/50">huella</div>
      </div>
      <p className="mt-8 font-bold">EL(LA,LOS) PROMETIENTE(S) COMPRADOR(A,ES)</p>
      <div className="mt-12 grid grid-cols-2 gap-8">
        {[cliente, undefined].map((c, i) => (
          <div key={i} className="flex items-end gap-2">
            <div className="flex-1 border-t border-black pt-1">FIRMA {c && <b>{c.nombre.toUpperCase()}</b>}<br />CEDULA No. {c?.documento ?? "______________"}<br />ESTADO CIVIL: {c?.estadoCivil ?? "______________"}</div>
            <div className="h-16 w-12 border border-black text-center text-[9px] text-black/50">huella</div>
          </div>
        ))}
      </div>
      <p className="mt-8 font-bold">TESTIGOS</p>
      <div className="mt-10 grid grid-cols-2 gap-8">
        {[1, 2].map((t) => <div key={t} className="border-t border-black pt-1">TESTIGO {t}:<br />Nombre: ______________________<br />C.C. No. ______________________</div>)}
      </div>
      <p className="mt-6 text-[10px] text-black/50">Arras de retracto (10 %): {cop((venta.precio - venta.descuento) * condiciones.arrasPct)} · Cláusula penal (10 %): {cop((venta.precio - venta.descuento) * condiciones.clausulaPenalPct)} · Lote(s): {l0 && describeLotes(venta.loteIds)} · Área total {num(area)} m² · {MODELO_LABEL[venta.modelo]}</p>
    </>
  );
}

// ---------- ficha técnica del lote (imagen de WhatsApp) ----------

/** Código de lote presente como figura en el plano (mismo criterio que `lotesDeSvg` en catálogo). */
const enPlano = (svg: string, codigo: string) =>
  /^[A-Z]+-\d+$/.test(codigo) && new RegExp(`<(?:path|polygon|rect)\\b[^>]*\\bid="${codigo}"`).test(svg);

/** Recorte del plano del proyecto alrededor del lote, marcado en rojo. Se omite si el lote no tiene figura en el plano. */
export function MiniUbicacion({ lote }: { lote: Lote }) {
  const { planoSvg } = useStore();
  const ref = useRef<HTMLDivElement>(null);
  const [listo, setListo] = useState(false);
  const hay = !!planoSvg && enPlano(planoSvg, lote.id);

  useEffect(() => {
    // El SVG se escribe a mano: con dangerouslySetInnerHTML, React lo reescribía al volver a pintar y se perdía el recorte.
    if (!ref.current || !hay) return;
    ref.current.innerHTML = planoSvg;
    const svg = ref.current.querySelector("svg");
    const fig = svg && Array.from(svg.querySelectorAll<SVGGraphicsElement>("[id]")).find((el) => el.id === lote.id);
    if (!svg || !fig) return;
    svg.querySelectorAll<SVGElement>("path[id], polygon[id], rect[id]").forEach((el) => {
      if (!/^[A-Z]+-\d+$/.test(el.id)) return;
      el.style.fill = "#ffffff";
      el.style.stroke = el.id === lote.id ? "#da0000" : "#9a9a9a";
      el.style.strokeWidth = el.id === lote.id ? "4" : "1";
    });
    // La figura elegida va al final de su grupo para que su borde rojo no quede tapado.
    fig.parentNode?.appendChild(fig);
    const b = fig.getBBox();
    // Números de lote legibles sobre fondo blanco.
    svg.querySelectorAll<SVGElement>("text.lbl").forEach((t) => (t.style.fill = "#555"));
    const lado = Math.max(b.width, b.height) * 9;
    const alto = lado * 0.8;
    // Sin salirse del plano: el recorte se corre hacia adentro cuando el lote está en un borde.
    const [vx, vy, vw, vh] = (svg.getAttribute("viewBox") ?? "").split(/[\s,]+/).map(Number);
    const dentro = (v: number, min: number, largo: number, tam: number) => (Number.isFinite(min) && Number.isFinite(largo) && largo > tam ? Math.min(Math.max(v, min), min + largo - tam) : v);
    const x = dentro(b.x + b.width / 2 - lado / 2, vx, vw, lado);
    const y = dentro(b.y + b.height / 2 - alto / 2, vy, vh, alto);
    svg.setAttribute("viewBox", `${x} ${y} ${lado} ${alto}`);
    setListo(true);
  }, [planoSvg, lote.id, hay]);

  if (!hay) return null;
  return <div ref={ref} className={`plano ${listo ? "" : "invisible"}`} aria-label={`Ubicación del lote ${lote.id} en el plano`} />;
}

/**
 * Croquis del lote como en la diapositiva de la constructora: la vía a la izquierda (calzada, andén y zona verde)
 * y el lote acostado, con el frente sobre la vía y el fondo a lo largo. Sin vía conocida se dibuja solo el lote.
 */
function Croquis({ lote }: { lote: Lote }) {
  const { urbanismo } = useStore();
  const esVia = (s: string) => !!s.trim() && !/lote No\. \d+/.test(s);
  const hayVia = [lote.linderos.norte, lote.linderos.sur, lote.linderos.oriente, lote.linderos.occidente].some(esVia);
  const frente = lote.frente || 1, fondo = lote.fondo || 1;
  const x0 = hayVia ? 170 : 60;
  const escala = Math.min((500 - x0) / fondo, 190 / frente);
  const w = fondo * escala, h = frente * escala;
  const y0 = 150 - h / 2;
  const m = (v: number) => `${num(v)} M`;
  const linea = "#9b8fd0";
  return (
    <svg viewBox="0 0 520 300" className="w-full" fontFamily="Arial, sans-serif" aria-label={`Croquis del lote ${lote.id}`}>
      {hayVia && (
        <g>
          <rect x={20} y={10} width={34} height={280} fill="#d9d9d9" />
          <line x1={54} y1={150} x2={92} y2={150} stroke="#555" strokeWidth={1} />
          <text x={73} y={164} fontSize={11} textAnchor="middle" fill="#222">{num(urbanismo.anden)} ML</text>
          <rect x={92} y={10} width={44} height={280} fill="#92d050" />
          <text x={114} y={146} fontSize={12} textAnchor="middle" fill="#222">{num(urbanismo.zonaVerde)} ML</text>
          <line x1={136} y1={150} x2={x0} y2={150} stroke="#555" strokeWidth={1} />
        </g>
      )}
      <line x1={x0} y1={y0} x2={x0 + w} y2={y0} stroke={linea} strokeWidth={1.5} />
      <line x1={x0} y1={y0 + h} x2={x0 + w} y2={y0 + h} stroke={linea} strokeWidth={1.5} />
      <line x1={x0} y1={y0} x2={x0} y2={y0 + h} stroke={linea} strokeWidth={1.5} />
      <line x1={x0 + w} y1={y0} x2={x0 + w} y2={y0 + h} stroke={linea} strokeWidth={1.5} />
      <text x={x0 + w / 2} y={y0 - 6} fontSize={13} textAnchor="middle" fill="#222">{m(lote.fondo)}</text>
      <text x={x0 + w / 2} y={y0 + h + 16} fontSize={13} textAnchor="middle" fill="#222">{m(lote.fondo)}</text>
      <text x={x0 + 6} y={y0 + h / 2 + 4} fontSize={13} fill="#222">{m(lote.frente)}</text>
      <text x={x0 + w - 6} y={y0 + h / 2 + 4} fontSize={13} textAnchor="end" fill="#222">{m(lote.frente)}</text>
      <text x={x0 + w / 2} y={150} fontSize={64} textAnchor="middle" dominantBaseline="central" fill="#555" transform={`rotate(-90 ${x0 + w / 2} 150)`}>{lote.numero}</text>
    </svg>
  );
}

const Caja = ({ titulo, children, className = "" }: { titulo: ReactNode; children: ReactNode; className?: string }) => (
  <div className={`border border-black ${className}`}>
    <div className="border-b border-black bg-black/10 px-2 py-1 text-center font-bold leading-tight">{titulo}</div>
    {children}
  </div>
);

export function FichaLoteDoc({ lote, precio }: { lote: Lote; precio?: number }) {
  const { urbanismo, proyecto } = useStore();
  const tipo = lote.esquinero ? "esquinero" : "medianero";
  const nombreCorto = proyecto.nombreDocs.replace(/^URBANIZACI[ÓO]N\s+/i, "");
  const conEl = (s: string) => s.replace("lote No.", "el lote No.");
  return (
    <>
      {/* La ficha se imprime en hoja horizontal, como la diapositiva. */}
      <style>{"@media print { @page { size: letter landscape; } }"}</style>
      <div className="grid grid-cols-[1fr_1.5fr] items-center gap-6">
        <div className="flex justify-center"><Logo className="w-44" /></div>
        <div className="text-center text-2xl font-extrabold leading-tight">
          PROYECTO URBANÍSTICO<br />{nombreCorto}<br /><span className="text-xl">{proyecto.municipio.replace(/,/g, "").toUpperCase()}</span>
        </div>
      </div>
      <div className="mt-4 grid grid-cols-[1fr_1.5fr] gap-5">
        <div className="space-y-4">
          <Caja titulo="UBICACIÓN">
            <div className="p-1"><MiniUbicacion lote={lote} /></div>
          </Caja>
          <div className="grid grid-cols-2 border border-black text-[12px]">
            <div className="border-b border-r border-black bg-black/10 py-1 text-center font-bold">ÁREA Y MEDIDAS</div>
            <div className="border-b border-black bg-black/10 py-1 text-center font-bold">BENEFICIOS</div>
            <ul className="list-disc border-r border-black py-1 pl-6 pr-1 leading-5">
              <li>Área: {num(lote.area)} M2</li>
              <li>Norte: {num(lote.frente)} M</li>
              <li>Sur: {num(lote.frente)} M</li>
              <li>Oriente: {num(lote.fondo)} M</li>
              <li>Occidente: {num(lote.fondo)} M</li>
              <li>Andén: {num(urbanismo.anden)} ML</li>
              <li>Zona verde: {num(urbanismo.zonaVerde)} ML</li>
              <li>Calzada: {num(urbanismo.calzada)} ML</li>
            </ul>
            <ul className="list-disc py-1 pl-6 pr-1 leading-5">
              {BENEFICIOS.map((b) => <li key={b}>{b}</li>)}
            </ul>
          </div>
        </div>
        <div className="space-y-4">
          <Caja titulo={<>LOTE #{lote.numero} MANZANA {lote.manzana}<br />{proyecto.nombreDocs}</>}>
            <div className="p-3"><Croquis lote={lote} /></div>
          </Caja>
          <Caja titulo="DESCRIPCIÓN">
            <p className="p-2 text-justify">
              Lote No. {lote.numero} de la manzana ({lote.manzana}) tiene como característica general ser un lote {tipo} de una de las manzanas, se ubica al norte con {conEl(lote.linderos.norte)}, al sur con {conEl(lote.linderos.sur)}, al oriente con {conEl(lote.linderos.oriente)} y al occidente con {conEl(lote.linderos.occidente)}.
            </p>
          </Caja>
          {precio !== undefined && (
            <Caja titulo="VALOR">
              <p className="p-2 text-center text-lg font-extrabold">{cop(precio)}</p>
            </Caja>
          )}
        </div>
      </div>
    </>
  );
}

// ---------- informe de lotes por etapa ----------

/** Por etapa y manzana: lotes disponibles (con sus números) y cuántos hay separados, escriturados y bloqueados. Respeta la etapa del menú. */
export function InformeEtapasDoc() {
  const s = useStore();
  const informe = informePorEtapa(s.etapas, s.lotes, s.estadoLote, s.etapaSeleccionada);
  const celda = "border border-black px-2 py-1";
  return (
    <>
      <div className="flex items-center justify-between gap-6">
        <Logo className="w-32" />
        <div className="text-right font-bold leading-tight">INFORME DE LOTES POR ETAPA<br />{s.proyecto.nombreDocs}<br /><span className="text-xs font-normal">Corte: {fecha(s.hoy)}</span></div>
      </div>
      {informe.length === 0 && <p className="mt-6">Este proyecto no tiene lotes.</p>}
      {informe.map((e) => (
        <section key={e.id} className="mt-6 break-inside-avoid">
          <div className="flex items-baseline justify-between border-b-2 border-black pb-1">
            <h2 className="text-base font-extrabold">{e.nombre.toUpperCase()}</h2>
            <span className="text-xs">{e.totales.disponibles} disponibles de {e.totales.total} lotes</span>
          </div>
          {e.manzanas.length === 0 ? (
            <p className="py-2 text-black/60">Sin lotes asignados.</p>
          ) : (
            <table className="num mt-2 w-full border-collapse text-[12px]">
              <thead className="bg-black/10">
                <tr>
                  <th className={`${celda} text-left`}>Manzana</th>
                  <th className={`${celda} text-right`}>Disponibles</th>
                  <th className={`${celda} text-left`}>Lotes disponibles</th>
                  <th className={`${celda} text-right`}>Separados</th>
                  <th className={`${celda} text-right`}>Escriturados</th>
                  <th className={`${celda} text-right`}>Bloqueados</th>
                  <th className={`${celda} text-right`}>Total</th>
                </tr>
              </thead>
              <tbody>
                {e.manzanas.map((m) => (
                  <tr key={m.manzana}>
                    <td className={`${celda} font-bold`}>{m.manzana}</td>
                    <td className={`${celda} text-right font-bold`}>{m.disponibles.length}</td>
                    <td className={celda}>{m.disponibles.length ? m.disponibles.join(", ") : "—"}</td>
                    <td className={`${celda} text-right`}>{m.separados}</td>
                    <td className={`${celda} text-right`}>{m.vendidos}</td>
                    <td className={`${celda} text-right`}>{m.bloqueados}</td>
                    <td className={`${celda} text-right`}>{m.total}</td>
                  </tr>
                ))}
                <tr className="font-bold">
                  <td className={celda}>Total</td>
                  <td className={`${celda} text-right`}>{e.totales.disponibles}</td>
                  <td className={celda} />
                  <td className={`${celda} text-right`}>{e.totales.separados}</td>
                  <td className={`${celda} text-right`}>{e.totales.vendidos}</td>
                  <td className={`${celda} text-right`}>{e.totales.bloqueados}</td>
                  <td className={`${celda} text-right`}>{e.totales.total}</td>
                </tr>
              </tbody>
            </table>
          )}
        </section>
      ))}
    </>
  );
}

// ---------- tabla de amortización (como la plantilla) ----------

export function TablaAmortizacionDoc({ titulo, valorLote, iniciales, monto, tasa, plazo, desembolso, plan, obligacion }: { titulo: string; valorLote: number; iniciales: Cuota[]; monto: number; tasa: number; plazo: number; desembolso: string; plan: Cuota[]; obligacion?: string }) {
  const d = partesFecha(desembolso);
  const totalAbonado = total(iniciales, "valor");
  return (
    <>
      <div className="flex items-center justify-between"><Logo className="w-32" /><div className="text-right text-sm font-bold">{titulo}</div></div>
      <div className="mt-4 grid grid-cols-[1.2fr_1fr] gap-6 text-[12px]">
        <table className="xl">
          <tbody>
            <tr><th colSpan={4} className="bg-gray-200 text-center">INGRESE LOS DATOS</th></tr>
            <tr><td>Monto:</td><td colSpan={3} className="text-right font-bold">{cop(monto)}</td></tr>
            <tr><td>Tasa (mensual):</td><td colSpan={3} className="text-right font-bold">{pct(tasa)}</td></tr>
            <tr><td>Tiempo (meses):</td><td colSpan={3} className="text-right font-bold">{plazo}</td></tr>
            <tr><td>Fecha desembolso:</td><td className="text-center font-bold">{d.dia}</td><td className="text-center font-bold">{d.mes}</td><td className="text-center font-bold">{d.anio}</td></tr>
            <tr><td /><td className="text-center text-[10px]">Día</td><td className="text-center text-[10px]">Mes</td><td className="text-center text-[10px]">Año</td></tr>
            <tr><td>Obligación:</td><td colSpan={3}>{obligacion}</td></tr>
            <tr><td>Efectiva anual:</td><td colSpan={3} className="text-right">{pct(tasaEA(tasa))}</td></tr>
          </tbody>
        </table>
        <table className="xl">
          <tbody>
            <tr><th colSpan={2} className="bg-gray-200 text-center">LOTES GEMMA</th></tr>
            <tr><td>VALOR LOTE</td><td className="text-right font-bold">{cop(valorLote)}</td></tr>
            {iniciales.map((c, i) => <tr key={i}><td>{i === 0 ? "ABONO 1" : `ABONO 1,${i}`}</td><td className="text-right">{cop(c.valor)}</td></tr>)}
            <tr><td className="font-bold">TOTAL ABONADO</td><td className="text-right font-bold">{cop(totalAbonado)}</td></tr>
            <tr><td>Monto Crédito:</td><td className="text-right">{cop(monto)}</td></tr>
            <tr><td>Tasa (mensual):</td><td className="text-right">{pct(tasa)}</td></tr>
            <tr><td>Tiempo meses:</td><td className="text-right">{plazo}{plazo % 12 === 0 ? ` (${plazo / 12} años)` : ""}</td></tr>
            <tr><td className="font-bold">CUOTA MENSUAL</td><td className="text-right font-bold">{cop(plan[0] ? plan[0].interes + plan[0].capital : 0)}</td></tr>
          </tbody>
        </table>
      </div>
      <p className="mt-5 text-center text-[12px] font-bold">TABLA DE AMORTIZACIÓN CUOTA FIJA CRÉDITO POR: {cop(monto)}</p>
      <table className="xl num mt-1">
        <thead><tr><th>Cuota</th><th colSpan={3}>Vencimiento</th><th>Saldo capital</th><th>Abono extra</th><th>Abono capital</th><th>Intereses</th><th>Total cuota</th></tr></thead>
        <tbody>
          <tr><td className="text-center">0</td><td className="text-right">{d.dia}</td><td>{d.mesCorto}</td><td>{d.anio}</td><td className="text-right">{cop(monto)}</td><td /><td /><td /><td /></tr>
          {plan.map((c) => {
            const p = partesFecha(c.fecha);
            return (
              <tr key={c.n}>
                <td className="text-center">{c.n}</td><td className="text-right">{p.dia}</td><td>{p.mesCorto}</td><td>{p.anio}</td>
                <td className="text-right">{c.saldo === 0 ? "Cancelado" : cop(c.saldo)}</td>
                <td className="text-right">{c.abonoExtra ? cop(c.abonoExtra) : ""}</td>
                <td className="text-right">{cop(c.capital)}</td>
                <td className="text-right">{cop(c.interes)}</td>
                <td className="text-right">{cop(c.valor)}</td>
              </tr>
            );
          })}
          <tr className="font-bold"><td colSpan={5} className="text-right">TOTALES</td><td className="text-right">{cop(total(plan, "abonoExtra"))}</td><td className="text-right">{cop(total(plan, "capital"))}</td><td className="text-right">{cop(total(plan, "interes"))}</td><td className="text-right">{cop(total(plan, "valor"))}</td></tr>
        </tbody>
      </table>
    </>
  );
}
