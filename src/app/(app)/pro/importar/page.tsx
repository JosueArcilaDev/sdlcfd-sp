"use client";

import { useMemo, useState } from "react";
import { cop } from "@/lib/format";
import { useStore } from "@/lib/store";
import { COLUMNAS_IMPORTAR, archivoEjemplo, validarImportacion, type FilaImportar } from "@/lib/vista-previa";
import { PaginaVistaPrevia } from "@/components/VistaPrevia";
import { Button, Card, Empty } from "@/components/ui";

export default function ImportarVentasPage() {
  const s = useStore();
  const [filas, setFilas] = useState<FilaImportar[] | null>(null);
  const [confirmado, setConfirmado] = useState(false);
  const validacion = useMemo(() => (filas ? validarImportacion(filas, s.clientes, s.hoy) : []), [filas, s.clientes, s.hoy]);
  const validas = validacion.filter((v) => v.errores.length === 0);

  const descargarPlantilla = () => {
    const ejemplo = ["1115000000", "Nombre Apellido", "G-01", "62000000", "15000000", "0,017", "72", "3", "45980000"];
    const csv = "﻿" + [COLUMNAS_IMPORTAR, ejemplo].map((l) => l.join(";")).join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "plantilla-importacion-ventas.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  const cargar = () => {
    const disponibles = s.lotes.filter((l) => s.estadoLote(l) === "disponible").map((l) => ({ id: l.id, precio: l.precio }));
    setFilas(archivoEjemplo(disponibles, s.clientes, s.hoy));
    setConfirmado(false);
  };

  return (
    <PaginaVistaPrevia
      titulo="Importar ventas desde Excel"
      entrega={3}
      subtitulo="Para la migración inicial y cargas posteriores: validación → vista previa con errores por fila → confirmación. El plan se reconstruye con el motor y se compara con el saldo del archivo."
      acciones={
        <>
          <Button variant="secondary" onClick={descargarPlantilla}>Descargar plantilla</Button>
          <Button onClick={cargar}>Cargar archivo de ejemplo</Button>
        </>
      }
    >
      {!filas ? (
        <Card><Empty>Descargue la plantilla, llénela y súbala, o use <b>Cargar archivo de ejemplo</b>.</Empty></Card>
      ) : (
        <Card
          title={`ventas_migracion.xlsx · ${filas.length} filas · ${validas.length} válidas · ${filas.length - validas.length} con errores`}
          actions={<Button disabled={confirmado || validas.length === 0} onClick={() => setConfirmado(true)}>Confirmar {validas.length} ventas</Button>}
        >
          {confirmado && (
            <p role="status" className="mb-4 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
              Importación simulada: {validas.length} ventas quedarían creadas con origen «importación». Las filas con errores quedan en revisión.
            </p>
          )}
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-black/55">
                <tr className="border-b border-black/10">
                  <th className="py-2 pr-3">Fila</th><th className="pr-3">Documento</th><th className="pr-3">Cliente</th><th className="pr-3">Lote</th>
                  <th className="pr-3 text-right">Precio</th><th className="pr-3 text-right">Inicial</th><th className="pr-3 text-right">Plazo · pagadas</th>
                  <th className="pr-3 text-right">Saldo del archivo</th><th className="pr-3 text-right">Saldo del motor</th><th>Resultado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/5">
                {validacion.map(({ fila: f, errores, saldoMotor }) => (
                  <tr key={f.fila} className={errores.length ? "bg-red-50/60" : ""}>
                    <td className="py-2.5 pr-3">{f.fila}</td>
                    <td className={`pr-3 font-mono text-xs ${errores.some((e) => e.includes("ocumento")) ? "font-bold text-red-700" : ""}`}>{f.documento}</td>
                    <td className="pr-3">{f.nombre}</td>
                    <td className="pr-3">{f.lote}</td>
                    <td className="num pr-3 text-right">{cop(f.precio)}</td>
                    <td className="num pr-3 text-right">{cop(f.inicial)}</td>
                    <td className="num pr-3 text-right">{f.plazo} · {f.cuotasPagadas}</td>
                    <td className={`num pr-3 text-right ${errores.some((e) => e.includes("saldo")) ? "font-bold text-red-700" : ""}`}>{cop(f.saldoReportado)}</td>
                    <td className="num pr-3 text-right">{cop(saldoMotor)}</td>
                    <td>
                      {errores.length === 0 ? (
                        <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-800">Lista</span>
                      ) : (
                        <ul className="space-y-0.5 text-xs font-medium text-red-700">{errores.map((e) => <li key={e}>⚠ {e}</li>)}</ul>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </PaginaVistaPrevia>
  );
}
