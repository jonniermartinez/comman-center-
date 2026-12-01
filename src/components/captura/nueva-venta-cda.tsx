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
import type { CatalogoCda } from "@/lib/cda"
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
  combo_id: string | null
  state_code: string | null
  traffic_code: string | null
  channel_code: string | null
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
 * Alta de una venta de CDA: un servicio o un combo, en una sede.
 *
 * Es el formulario de las empresas de tipo `cda`; las escuelas y la clínica
 * siguen con el suyo. El valor se ofrece con el precio que ese servicio o
 * combo tiene en la sede elegida y se puede corregir, porque el valor de la
 * venta es el que se cobró. El recaudo no se digita: sale de los pagos, que
 * van en su módulo, y de ahí salen el saldo y el recaudo del dashboard.
 *
 * El origen del tráfico y el canal son los mismos catálogos de las escuelas.
 */
export function NuevaVentaCda({
  companyId,
  branches,
  staff,
  catalogo,
  tiposId,
  estados,
  traficos,
  canales,
  canManage,
  myStaffId,
  registro,
}: {
  companyId: string
  branches: { id: string; name: string; is_primary: boolean }[]
  staff: { id: string; full_name: string }[]
  catalogo: CatalogoCda
  tiposId: Catalogo[]
  estados: Catalogo[]
  traficos: Catalogo[]
  canales: Catalogo[]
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

  const [esCombo, setEsCombo] = useState(!!registro?.combo_id)
  const [servicioId, setServicioId] = useState(registro?.company_product_id ?? "")
  const [comboId, setComboId] = useState(registro?.combo_id ?? "")

  const [tipoDoc, setTipoDoc] = useState(registro?.licencia_tipo_id ?? "cc")
  const [documento, setDocumento] = useState(registro?.licencia_id ?? "")
  const [nombre, setNombre] = useState(registro?.licencia_nombre ?? "")
  const [celular, setCelular] = useState(registro?.licencia_celular ?? "")
  const [placa, setPlaca] = useState(registro?.placa ?? "")

  const [trafico, setTrafico] = useState(registro?.traffic_code ?? "")
  const [canal, setCanal] = useState(registro?.channel_code ?? "")
  const [observacion, setObservacion] = useState(registro?.observacion ?? "")

  // El valor sigue al precio de la sede mientras nadie lo haya corregido.
  const [valor, setValor] = useState(Number(registro?.valor_final ?? 0))
  const [valorTocado, setValorTocado] = useState(editando)
  const [pendiente, startTransition] = useTransition()

  const servicios = catalogo.servicios.filter((s) => s.active || s.id === servicioId)
  const combos = catalogo.combos.filter((c) => c.active || c.id === comboId)

  function precioDe(sede: string, combo: boolean, servicio: string, comboElegido: string) {
    return combo
      ? (catalogo.combos.find((c) => c.id === comboElegido)?.precios[sede] ?? 0)
      : (catalogo.servicios.find((s) => s.id === servicio)?.precios[sede] ?? 0)
  }
  /** Recalcula el valor sugerido con lo que acaba de cambiar. */
  function sugerir(next: { sede?: string; combo?: boolean; servicio?: string; comboElegido?: string }) {
    if (valorTocado) return
    setValor(
      precioDe(
        next.sede ?? branchId,
        next.combo ?? esCombo,
        next.servicio ?? servicioId,
        next.comboElegido ?? comboId,
      ),
    )
  }

  const saldo = valor - Number(registro?.recaudo ?? 0)
  const persona = staff.find((s) => s.id === staffId)

  const faltantes = [
    !staffId && "el responsable",
    !fecha && "la fecha",
    nombre.trim().length < 3 && "el nombre del cliente",
    !celular.trim() && "el celular",
    !placa.trim() && "la placa",
    (esCombo ? !comboId : !servicioId) && (esCombo ? "el combo" : "el servicio"),
    !trafico && "el origen del tráfico",
    valor <= 0 && "el valor de la venta",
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
            Un servicio o un combo vendido: el cliente, su vehículo y cuánto cuesta.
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
              onChange={(v) => {
                setBranchId(v)
                sugerir({ sede: v })
              }}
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

          <fieldset className="space-y-3 rounded-lg border p-4">
            <legend className="px-1 text-sm font-medium">Qué se vendió</legend>
            <div className="flex gap-2" role="radiogroup" aria-label="Servicio o combo">
              {[
                { combo: false, label: "Un servicio" },
                { combo: true, label: "Un combo" },
              ].map((o) => (
                <Button
                  key={o.label}
                  type="button"
                  role="radio"
                  aria-checked={esCombo === o.combo}
                  variant={esCombo === o.combo ? "default" : "outline"}
                  onClick={() => {
                    setEsCombo(o.combo)
                    sugerir({ combo: o.combo })
                  }}
                >
                  {o.label}
                </Button>
              ))}
            </div>
            {esCombo ? (
              <CampoSelect
                id="combo"
                label="Combo"
                value={comboId}
                onChange={(v) => {
                  setComboId(v)
                  sugerir({ comboElegido: v })
                }}
                vacio="Elegir…"
                options={combos.map((c) => ({
                  value: c.id,
                  label: `${c.name}${c.precios[branchId] ? ` · ${formatCOP(c.precios[branchId])}` : ""}`,
                }))}
              />
            ) : (
              <CampoSelect
                id="servicio"
                label="Servicio"
                value={servicioId}
                onChange={(v) => {
                  setServicioId(v)
                  sugerir({ servicio: v })
                }}
                vacio="Elegir…"
                options={servicios.map((s) => ({
                  value: s.id,
                  label: `${s.name}${s.precios[branchId] ? ` · ${formatCOP(s.precios[branchId])}` : ""}`,
                }))}
              />
            )}
            <div className="min-w-0 space-y-2">
              <Label htmlFor="valor">Valor de la venta</Label>
              <MoneyInput
                id="valor"
                value={valor}
                onValueChange={(v) => {
                  setValor(v)
                  setValorTocado(true)
                }}
              />
              <p className="text-xs text-muted-foreground">
                Se ofrece el precio de la sede; si se cobró otro valor, se corrige acá.
              </p>
            </div>
          </fieldset>

          <fieldset className="space-y-3 rounded-lg border p-4">
            <legend className="px-1 text-sm font-medium">Cliente y vehículo</legend>
            <div className="grid gap-4 sm:grid-cols-2">
              <CampoSelect
                id="tipo-doc"
                label="Tipo de documento"
                value={tipoDoc}
                onChange={setTipoDoc}
                options={tiposId.map((t) => ({ value: t.code, label: t.name }))}
              />
              <CampoTexto id="documento" label="Documento" value={documento} onChange={setDocumento} />
              <CampoTexto id="nombre" label="Nombre del cliente" value={nombre} onChange={setNombre} />
              <CampoTexto id="celular" label="Celular" value={celular} onChange={setCelular} />
              <CampoTexto
                id="placa"
                label="Placa"
                value={placa}
                onChange={(v) => setPlaca(v.toUpperCase())}
                placeholder="ABC123"
              />
            </div>
          </fieldset>

          <fieldset className="space-y-3 rounded-lg border p-4">
            <legend className="px-1 text-sm font-medium">Origen de la venta</legend>
            <div className="grid gap-4 sm:grid-cols-2">
              <CampoSelect
                id="trafico"
                label="Origen del tráfico"
                value={trafico}
                onChange={setTrafico}
                vacio="Elegir…"
                options={traficos.map((t) => ({ value: t.code, label: t.name }))}
              />
              <CampoSelect
                id="canal"
                label="Canal"
                value={canal}
                onChange={setCanal}
                vacio="Sin canal"
                options={canales.map((c) => ({ value: c.code, label: c.name }))}
              />
            </div>
            <div className="min-w-0 space-y-2">
              <Label htmlFor="observacion">Observación</Label>
              <Textarea
                id="observacion"
                value={observacion}
                onChange={(e) => setObservacion(e.target.value)}
                rows={2}
              />
            </div>
          </fieldset>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
            <div className="text-sm">
              <p className="text-xs text-muted-foreground">Valor</p>
              <p className="font-medium tabular-nums">{formatCOP(valor)}</p>
              {editando && (
                <p className="text-xs text-muted-foreground tabular-nums">
                  Recaudado {formatCOP(Number(registro?.recaudo ?? 0))} · saldo {formatCOP(saldo)}
                </p>
              )}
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
                      company_product_id: esCombo ? null : valorOpcional(servicioId),
                      combo_id: esCombo ? valorOpcional(comboId) : null,
                      state_code: valorOpcional(estado),
                      traffic_code: valorOpcional(trafico),
                      channel_code: valorOpcional(canal),
                      licencia_tipo_id: valorOpcional(tipoDoc),
                      licencia_id: documento.trim() || null,
                      licencia_nombre: nombre.trim(),
                      licencia_celular: celular.trim() || null,
                      // El cliente es quien compra y quien paga: no hay titular
                      // de crédito aparte.
                      credito_tipo_id: valorOpcional(tipoDoc),
                      credito_id: documento.trim() || null,
                      credito_nombre: nombre.trim(),
                      credito_celular: celular.trim() || null,
                      valor_inicial: valor,
                      adicion: 0,
                      descuento: 0,
                      valor_final: valor,
                      // No hay licencias: una venta es un servicio o un combo.
                      cantidad_final: 1,
                      placa: placa.trim() || null,
                      observacion: observacion.trim() || null,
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
        </div>
      </DialogContent>
    </Dialog>
  )
}
