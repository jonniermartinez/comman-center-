"use client"

import { Pencil, Plus, Save } from "lucide-react"
import { useState, useTransition } from "react"
import { toast } from "sonner"

import { CampoSelect, CampoTexto, valorOpcional } from "@/components/captura/campos"
import { MoneyInput } from "@/components/money-input"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import type { ProductoVendible } from "@/lib/data/company"
import { saveSale } from "@/lib/data/records-actions"
import { formatCOP, todayISO } from "@/lib/format"

interface Catalogo {
  code: string
  name: string
}

/** Una venta de CDA ya registrada, como la devuelve el listado. */
export interface VentaCdaExistente {
  id: string
  branch_id: string
  report_date: string
  staff_id: string | null
  ref_credito: string | null
  company_product_id: string | null
  state_code: string | null
  licencia_tipo_id: string | null
  licencia_nombre: string | null
  licencia_id: string | null
  licencia_celular: string | null
  valor_final: number
  recaudo: number
  observacion: string | null
  placa: string | null
}

/**
 * Alta de una venta de un Centro de Diagnóstico Automotor (CDA).
 *
 * Los comerciales la digitan a mano: no llega de Kommo ni de un cotizador. Una
 * venta es un servicio —técnico-mecánica, revisión o SOAT— con su cliente, su
 * placa y su valor. Lo que no se digita: el recaudo y el saldo, que salen de
 * los pagos y van en su módulo con los medios de pago del CDA.
 */
export function NuevaVentaCda({
  companyId,
  branches,
  staff,
  productosEmpresa,
  tiposId,
  estados,
  canManage,
  myStaffId,
  registro,
}: {
  companyId: string
  branches: { id: string; name: string; is_primary: boolean }[]
  staff: { id: string; full_name: string }[]
  productosEmpresa: ProductoVendible[]
  tiposId: Catalogo[]
  estados: Catalogo[]
  /** Quien administra registra a nombre de cualquiera; el comercial, lo suyo. */
  canManage: boolean
  myStaffId: string | null
  /** Si viene, el formulario corrige esa venta en vez de crear una. */
  registro?: VentaCdaExistente
}) {
  const hoy = todayISO()
  const editando = !!registro
  const [open, setOpen] = useState(false)

  const [fecha, setFecha] = useState(registro?.report_date ?? hoy)
  const [branchId, setBranchId] = useState(
    registro?.branch_id ?? branches.find((b) => b.is_primary)?.id ?? branches[0]?.id ?? "",
  )
  const [staffId, setStaffId] = useState(registro?.staff_id ?? myStaffId ?? "")
  const [estado, setEstado] = useState(registro?.state_code ?? "en_proceso")

  const [tipoDoc, setTipoDoc] = useState(registro?.licencia_tipo_id ?? "cc")
  const [documento, setDocumento] = useState(registro?.licencia_id ?? "")
  const [nombre, setNombre] = useState(registro?.licencia_nombre ?? "")
  const [celular, setCelular] = useState(registro?.licencia_celular ?? "")
  const [placa, setPlaca] = useState(registro?.placa ?? "")

  const [productoId, setProductoId] = useState(registro?.company_product_id ?? "")
  const [valor, setValor] = useState(Number(registro?.valor_final ?? 0))
  const [observacion, setObservacion] = useState(registro?.observacion ?? "")
  const [pendiente, startTransition] = useTransition()

  const recaudado = Number(registro?.recaudo ?? 0)
  // Sin piso en cero: un saldo negativo es un sobrepago y hay que verlo.
  const saldo = valor - recaudado
  const persona = staff.find((s) => s.id === staffId)

  const faltantes = [
    !staffId && "el responsable",
    !fecha && "la fecha",
    nombre.trim().length < 3 && "el nombre del cliente",
    !productoId && "el servicio",
    valor <= 0 && "el valor",
  ].filter(Boolean) as string[]
  const valido = !!branchId && fecha <= hoy && faltantes.length === 0

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {editando ? (
          <Button variant="ghost" size="icon" className="size-8">
            <Pencil className="size-4" />
            <span className="sr-only">Editar la venta de {registro.licencia_nombre}</span>
          </Button>
        ) : (
          <Button>
            <Plus className="size-4" />
            Nueva venta
          </Button>
        )}
      </DialogTrigger>

      <DialogContent className="max-h-[calc(100svh-1.5rem)] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{editando ? "Editar venta" : "Nueva venta"}</DialogTitle>
          <DialogDescription>
            Un servicio vendido: el cliente, su placa, qué servicio se le presta y cuánto vale.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="min-w-0 space-y-2">
              <Label htmlFor="fecha">Fecha de la venta</Label>
              <Input
                id="fecha"
                type="date"
                value={fecha}
                max={hoy}
                onChange={(e) => e.target.value && setFecha(e.target.value)}
              />
            </div>
            <CampoSelect
              id="sede"
              label="Sede"
              value={branchId}
              onChange={setBranchId}
              options={branches.map((b) => ({ value: b.id, label: b.name }))}
            />
            {canManage ? (
              <CampoSelect
                id="responsable"
                label="Responsable"
                value={staffId}
                onChange={setStaffId}
                vacio="Elegir…"
                options={staff.map((s) => ({ value: s.id, label: s.full_name }))}
              />
            ) : (
              <div className="min-w-0 space-y-2">
                <Label>Responsable</Label>
                <p className="flex h-8 items-center text-sm">{persona?.full_name ?? "—"}</p>
              </div>
            )}
            <CampoSelect
              id="estado"
              label="Estado de la venta"
              value={estado}
              onChange={setEstado}
              options={estados.map((e) => ({ value: e.code, label: e.name }))}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <CampoSelect
              id="servicio"
              label="Servicio"
              value={productoId}
              onChange={(v) => {
                setProductoId(v)
                // Si el servicio trae precio se ofrece ese; si no, se digita.
                const elegido = productosEmpresa.find((p) => p.id === v)
                if (elegido && elegido.price > 0 && valor === 0) setValor(elegido.price)
              }}
              vacio="Elegir…"
              options={productosEmpresa.map((p) => ({ value: p.id, label: p.name }))}
            />
            <div className="min-w-0 space-y-2">
              <Label htmlFor="valor">Valor del servicio</Label>
              <MoneyInput id="valor" value={valor} onValueChange={setValor} />
            </div>
          </div>

          <div className="space-y-4">
            <CampoTexto
              id="nombre"
              label="Cliente"
              value={nombre}
              onChange={setNombre}
              placeholder="Nombre completo"
            />
            <div className="grid gap-4 sm:grid-cols-[7rem_1fr_1fr_1fr]">
              <CampoSelect
                id="tipo-doc"
                label="Tipo ID"
                value={tipoDoc}
                onChange={setTipoDoc}
                options={tiposId.map((t) => ({ value: t.code, label: t.name }))}
              />
              <CampoTexto
                id="documento"
                label="Identificación"
                value={documento}
                onChange={setDocumento}
              />
              <CampoTexto id="celular" label="Celular" value={celular} onChange={setCelular} />
              <CampoTexto
                id="placa"
                label="Placa"
                value={placa}
                onChange={(v) => setPlaca(v.toUpperCase())}
              />
            </div>
          </div>

          <div className="min-w-0 space-y-2">
            <Label htmlFor="observacion">Observación</Label>
            <Textarea
              id="observacion"
              value={observacion}
              onChange={(e) => setObservacion(e.target.value)}
              placeholder="Opcional."
              rows={3}
            />
          </div>
        </div>

        <div className="flex flex-wrap items-end justify-between gap-4 border-t pt-4">
          <div className="flex flex-wrap items-end gap-x-6 gap-y-2">
            <div>
              <p className="text-xs text-muted-foreground">Valor</p>
              <p className="text-xl font-semibold tabular-nums">{formatCOP(valor)}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Recaudo</p>
              <p className="font-medium tabular-nums">{formatCOP(recaudado)}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Saldo</p>
              <p className="font-medium tabular-nums">{formatCOP(saldo)}</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancelar
            </Button>
            <Button
              disabled={!valido || pendiente}
              title={faltantes.length ? `Falta ${faltantes.join(", ")}` : undefined}
              onClick={() =>
                startTransition(async () => {
                  const r = await saveSale({
                    id: registro?.id,
                    company_id: companyId,
                    branch_id: branchId,
                    report_date: fecha,
                    staff_id: valorOpcional(staffId),
                    responsable_nombre: persona?.full_name ?? null,
                    ref_credito:
                      registro?.ref_credito ??
                      (documento.trim() ? `${documento.trim()} - ${fecha}` : null),
                    company_product_id: valorOpcional(productoId),
                    state_code: valorOpcional(estado),
                    licencia_tipo_id: valorOpcional(tipoDoc),
                    licencia_id: documento.trim() || null,
                    licencia_nombre: nombre.trim(),
                    licencia_celular: celular.trim() || null,
                    // El cliente es quien compra y quien paga.
                    credito_tipo_id: valorOpcional(tipoDoc),
                    credito_id: documento.trim() || null,
                    credito_nombre: nombre.trim(),
                    credito_celular: celular.trim() || null,
                    valor_inicial: valor,
                    adicion: 0,
                    descuento: 0,
                    valor_final: valor,
                    // Una venta es un servicio.
                    cantidad_final: 1,
                    observacion: observacion.trim() || null,
                    placa: placa.trim() || null,
                  })
                  if (!r.ok) {
                    toast.error(r.error ?? "No se pudo guardar la venta.")
                    return
                  }
                  toast.success(editando ? "Venta actualizada" : "Venta registrada", {
                    description: `${nombre} · ${formatCOP(valor)}`,
                  })
                  setOpen(false)
                })
              }
            >
              <Save className="size-4" />
              {pendiente ? "Guardando…" : editando ? "Guardar cambios" : "Guardar venta"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
