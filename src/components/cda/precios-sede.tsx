"use client"

import { Save } from "lucide-react"
import { useState, useTransition } from "react"
import { toast } from "sonner"

import { MoneyInput } from "@/components/money-input"
import { Button } from "@/components/ui/button"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import type { CatalogoCda } from "@/lib/cda"
import { guardarPreciosCda, type PrecioSede } from "@/lib/data/cda-actions"

type Mapa = Record<string, Record<string, number>>

/**
 * Precios de cada servicio y de cada combo en cada sede.
 *
 * Una celda vacía es una sede sin precio todavía: el comercial no podrá
 * elegir ese servicio en esa sede hasta que se fije. Solo se envía lo que
 * cambió, para no pisar el trabajo de otra persona con valores viejos.
 */
export function PreciosSede({
  companyId,
  branches,
  catalogo,
}: {
  companyId: string
  branches: { id: string; name: string }[]
  catalogo: CatalogoCda
}) {
  const inicialServicios: Mapa = Object.fromEntries(catalogo.servicios.map((s) => [s.id, { ...s.precios }]))
  const inicialCombos: Mapa = Object.fromEntries(catalogo.combos.map((c) => [c.id, { ...c.precios }]))
  const [servicios, setServicios] = useState<Mapa>(inicialServicios)
  const [combos, setCombos] = useState<Mapa>(inicialCombos)
  const [pendiente, startTransition] = useTransition()

  const cambios = (actual: Mapa, inicial: Mapa): PrecioSede[] =>
    Object.entries(actual).flatMap(([id, porSede]) =>
      Object.entries(porSede)
        .filter(([sede, precio]) => inicial[id]?.[sede] !== precio)
        .map(([branch_id, price]) => ({ id, branch_id, price })),
    )
  const nuevosServicios = cambios(servicios, inicialServicios)
  const nuevosCombos = cambios(combos, inicialCombos)
  const hayCambios = nuevosServicios.length + nuevosCombos.length > 0

  const fila = (
    id: string,
    nombre: string,
    nota: string | null,
    valores: Mapa,
    poner: (m: Mapa) => void,
    activo: boolean,
  ) => (
    <TableRow key={id} className={activo ? undefined : "opacity-55"}>
      <TableCell className="min-w-56">
        <p className="font-medium">{nombre}</p>
        {nota && <p className="text-xs text-muted-foreground">{nota}</p>}
      </TableCell>
      {branches.map((b) => (
        <TableCell key={b.id} className="min-w-36">
          <MoneyInput
            aria-label={`${nombre} en ${b.name}`}
            value={valores[id]?.[b.id] ?? 0}
            onValueChange={(v) => poner({ ...valores, [id]: { ...valores[id], [b.id]: v } })}
          />
        </TableCell>
      ))}
    </TableRow>
  )

  return (
    <div className="space-y-4">
      <div className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Servicio o combo</TableHead>
              {branches.map((b) => (
                <TableHead key={b.id} className="whitespace-nowrap">
                  {b.name}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {catalogo.servicios.map((s) => fila(s.id, s.name, null, servicios, setServicios, s.active))}
            {catalogo.combos.map((c) =>
              fila(
                c.id,
                c.name,
                c.servicios.map((x) => x.name).join(" + ") || null,
                combos,
                setCombos,
                c.active,
              ),
            )}
          </TableBody>
        </Table>
      </div>
      <div className="flex items-center justify-end gap-3">
        <p className="text-xs text-muted-foreground">
          {hayCambios
            ? `${nuevosServicios.length + nuevosCombos.length} precio(s) sin guardar`
            : "Sin cambios"}
        </p>
        <Button
          disabled={!hayCambios || pendiente}
          onClick={() =>
            startTransition(async () => {
              const r = await guardarPreciosCda(companyId, nuevosServicios, nuevosCombos)
              if (!r.ok) {
                toast.error(r.error ?? "No se pudieron guardar los precios.")
                return
              }
              toast.success("Precios guardados")
            })
          }
        >
          <Save className="size-4" />
          {pendiente ? "Guardando…" : "Guardar precios"}
        </Button>
      </div>
    </div>
  )
}
