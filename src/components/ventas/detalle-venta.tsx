"use client"

import { Eye } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"

export type DetalleVentaDatos = {
  titulo: string
  subtitulo: string
  /** Bloques de campos ya resueltos (nombres, no códigos) listos para mostrar. */
  secciones: { titulo: string; campos: { etiqueta: string; valor: string }[] }[]
  /** Texto largo del servicio (detalle completo de lo vendido). */
  servicio: string
}

/**
 * Detalle completo de una venta, en solo lectura.
 *
 * El lápiz de la fila abre el formulario de edición; esto es para mirar la
 * venta entera —servicio, vehículo, cobros— sin riesgo de modificarla.
 */
export function DetalleVenta({ datos }: { datos: DetalleVentaDatos }) {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="ghost" size="icon" aria-label={`Ver detalle de ${datos.titulo}`} title="Ver detalle">
          <Eye className="size-4" />
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{datos.titulo}</DialogTitle>
          <DialogDescription>{datos.subtitulo}</DialogDescription>
        </DialogHeader>

        {datos.servicio && (
          <section>
            <h3 className="mb-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Detalle del servicio
            </h3>
            <p className="whitespace-pre-line rounded-md border bg-muted/40 p-3 text-sm">
              {datos.servicio}
            </p>
          </section>
        )}

        {datos.secciones.map((s) => (
          <section key={s.titulo}>
            <h3 className="mb-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">
              {s.titulo}
            </h3>
            <dl className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm">
              {s.campos.map((c) => (
                <div key={c.etiqueta}>
                  <dt className="text-xs text-muted-foreground">{c.etiqueta}</dt>
                  <dd className="break-words tabular-nums">{c.valor || "—"}</dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </DialogContent>
    </Dialog>
  )
}
