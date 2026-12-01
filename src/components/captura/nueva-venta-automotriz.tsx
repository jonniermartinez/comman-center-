"use client"

import { MessageCircle, Pencil, Plus, Save } from "lucide-react"
import { useState, useTransition } from "react"
import { toast } from "sonner"

import { CampoSelect, CampoTexto, valorOpcional } from "@/components/captura/campos"
import { MoneyInput } from "@/components/money-input"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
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
import {
  LINEAS_NEGOCIO,
  MARCAS_VEHICULO,
  SERVICIOS_OBSEQUIO,
  SERVICIOS_PREMIUM,
} from "@/lib/tipo-empresa"
import { enlaceWhatsApp } from "@/lib/whatsapp"

interface Catalogo {
  code: string
  name: string
}

/** Una venta automotriz ya registrada, como la devuelve el listado. */
export interface VentaAutomotrizExistente {
  id: string
  branch_id: string
  report_date: string
  staff_id: string | null
  ref_credito: string | null
  company_product_id: string | null
  state_code: string | null
  traffic_code: string | null
  channel_code: string | null
  ad_category_code: string | null
  sale_type_code: string | null
  licencia_tipo_id: string | null
  licencia_nombre: string | null
  licencia_id: string | null
  licencia_celular: string | null
  valor_inicial: number
  adicion: number
  descuento: number
  valor_final: number
  recaudo: number
  observacion: string | null
  id_asociado: string | null
  id_referido: string | null
  fecha_entrega: string | null
  orden_servicio: string | null
  marca: string | null
  modelo: string | null
  placa: string | null
  color: string | null
  servicio_detalle: string | null
  linea_negocio: string | null
  servicios_obsequio: string[] | null
  servicios_premium: string[] | null
  posible_adicion: string | null
}

/** Un bloque del formulario: una caja con título. */
function Bloque({
  titulo,
  nota,
  children,
}: {
  titulo: string
  nota?: string
  children: React.ReactNode
}) {
  return (
    <section className="rounded-lg border">
      <header className="border-b bg-muted/30 px-4 py-2.5">
        <h3 className="text-sm font-medium">{titulo}</h3>
        {nota && <p className="mt-0.5 text-xs text-muted-foreground">{nota}</p>}
      </header>
      <div className="space-y-4 p-4">{children}</div>
    </section>
  )
}

/** Varias opciones a la vez (servicios obsequio y premium). */
function CampoVarios({
  titulo,
  opciones,
  elegidas,
  onChange,
}: {
  titulo: string
  opciones: readonly string[]
  elegidas: string[]
  onChange: (valor: string[]) => void
}) {
  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-medium">{titulo}</legend>
      <div className="grid gap-2 sm:grid-cols-2">
        {opciones.map((o) => {
          const id = `${titulo}-${o}`.replace(/\s+/g, "-").toLowerCase()
          const activa = elegidas.includes(o)
          return (
            <div key={o} className="flex items-center gap-2">
              <Checkbox
                id={id}
                checked={activa}
                onCheckedChange={(v) =>
                  onChange(v === true ? [...elegidas, o] : elegidas.filter((x) => x !== o))
                }
              />
              <Label htmlFor={id} className="font-normal">
                {o}
              </Label>
            </div>
          )
        })}
      </div>
    </fieldset>
  )
}

/**
 * Alta de una venta de servicio automotriz.
 *
 * Es el formulario de las empresas de tipo `servicio_automotriz` (069); las
 * escuelas siguen usando `NuevaVenta`. Sigue el orden de la orden de servicio:
 * quién vendió, a quién, a qué vehículo, qué servicio y cuánto.
 *
 * Lo que no se digita porque digitarlo es de donde salen los descuadres:
 *   * El valor final: valor inicial + adición − descuento.
 *   * El recaudo y el saldo: salen de los pagos, que van en su módulo.
 *
 * Es obligatorio decir si la venta es presencial o digital: de ahí salen las
 * cifras del dashboard y la pauta se mide solo con las digitales.
 */
export function NuevaVentaAutomotriz({
  companyId,
  branches,
  staff,
  productosEmpresa,
  tiposVenta,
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
  tiposVenta: Catalogo[]
  tiposId: Catalogo[]
  estados: Catalogo[]
  /** Quien administra registra a nombre de cualquiera; el comercial, lo suyo. */
  canManage: boolean
  myStaffId: string | null
  /** Si viene, el formulario corrige esa venta en vez de crear una. */
  registro?: VentaAutomotrizExistente
}) {
  const hoy = todayISO()
  const editando = !!registro
  const [open, setOpen] = useState(false)

  const [fecha, setFecha] = useState(registro?.report_date ?? hoy)
  const [tipoVenta, setTipoVenta] = useState(registro?.sale_type_code ?? "")
  const [staffId, setStaffId] = useState(registro?.staff_id ?? myStaffId ?? "")
  const [branchId, setBranchId] = useState(
    registro?.branch_id ?? branches.find((b) => b.is_primary)?.id ?? branches[0]?.id ?? "",
  )
  const [linea, setLinea] = useState(registro?.linea_negocio ?? "")
  const [estado, setEstado] = useState(registro?.state_code ?? "en_proceso")
  const [fechaEntrega, setFechaEntrega] = useState(registro?.fecha_entrega ?? "")
  const [orden, setOrden] = useState(registro?.orden_servicio ?? "")

  const [tipoDoc, setTipoDoc] = useState(registro?.licencia_tipo_id ?? "cc")
  const [documento, setDocumento] = useState(registro?.licencia_id ?? "")
  const [nombre, setNombre] = useState(registro?.licencia_nombre ?? "")
  const [celular, setCelular] = useState(registro?.licencia_celular ?? "")

  const [marca, setMarca] = useState(registro?.marca ?? "")
  const [modelo, setModelo] = useState(registro?.modelo ?? "")
  const [placa, setPlaca] = useState(registro?.placa ?? "")
  const [color, setColor] = useState(registro?.color ?? "")

  const [productoId, setProductoId] = useState(registro?.company_product_id ?? "")
  const [detalle, setDetalle] = useState(registro?.servicio_detalle ?? "")
  const [obsequios, setObsequios] = useState<string[]>(registro?.servicios_obsequio ?? [])
  const [premium, setPremium] = useState<string[]>(registro?.servicios_premium ?? [])

  // El valor inicial sale de la orden de servicio o del cotizador; si el
  // servicio trae precio en la lista, se ofrece ese y se puede corregir.
  const [valorInicial, setValorInicial] = useState(Number(registro?.valor_inicial ?? 0))
  const [adicion, setAdicion] = useState(Number(registro?.adicion ?? 0))
  const [descuento, setDescuento] = useState(Number(registro?.descuento ?? 0))

  const [idAsociado, setIdAsociado] = useState(registro?.id_asociado ?? "")
  const [idReferido, setIdReferido] = useState(registro?.id_referido ?? "")
  const [posibleAdicion, setPosibleAdicion] = useState(registro?.posible_adicion ?? "")
  const [observacion, setObservacion] = useState(registro?.observacion ?? "")
  const [pendiente, startTransition] = useTransition()

  const valorFinal = Math.max(0, valorInicial + adicion - descuento)
  // El recaudo son los pagos ya registrados contra esta venta.
  const recaudado = Number(registro?.recaudo ?? 0)
  // Sin piso en cero: un saldo negativo es un sobrepago y hay que verlo.
  const saldo = valorFinal - recaudado
  const persona = staff.find((s) => s.id === staffId)
  const whatsapp = enlaceWhatsApp(celular)

  const faltantes = [
    !tipoVenta && "el tipo de venta",
    !staffId && "el responsable",
    !fecha && "la fecha",
    !linea && "la línea de negocio",
    nombre.trim().length < 3 && "el nombre del cliente",
    !celular.trim() && "el celular",
    !productoId && "el servicio",
    valorInicial <= 0 && "el valor inicial",
  ].filter(Boolean) as string[]
  const valido = !!branchId && fecha <= hoy && faltantes.length === 0 && descuento <= valorInicial + adicion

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

      <DialogContent className="grid h-[calc(100svh-1.5rem)] w-[calc(100vw-1.5rem)] max-h-none grid-rows-[auto_minmax(0,1fr)_auto] gap-0 overflow-hidden p-0 sm:max-w-none max-sm:overflow-hidden max-sm:py-0">
        <DialogHeader className="border-b px-4 py-4 sm:px-6 max-sm:pt-[max(1rem,env(safe-area-inset-top))]">
          <DialogTitle>{editando ? "Editar venta" : "Nueva venta"}</DialogTitle>
          <DialogDescription>
            Un servicio vendido: el cliente, su vehículo, qué se le va a hacer y cuánto cuesta.
          </DialogDescription>
        </DialogHeader>

        <div className="overflow-y-auto px-4 py-5 sm:px-6">
          <div className="grid items-start gap-5 lg:grid-cols-2 xl:grid-cols-3">
            {/* ============== Columna izquierda: la venta y el cliente ============== */}
            <div className="space-y-5">
              <Bloque titulo="La venta">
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
                  <CampoSelect
                    id="tipo-venta"
                    label="Tipo de venta"
                    value={tipoVenta}
                    onChange={setTipoVenta}
                    vacio="Elegir…"
                    options={tiposVenta.map((t) => ({ value: t.code, label: t.name }))}
                  />
                  <CampoSelect
                    id="linea"
                    label="Línea de negocio"
                    value={linea}
                    onChange={setLinea}
                    vacio="Elegir…"
                    options={LINEAS_NEGOCIO.map((l) => ({ value: l.code, label: l.name }))}
                  />
                </div>
                <p className="text-xs text-muted-foreground">
                  Digital es la venta que llega por pauta; presencial, la que se cierra en el punto
                  físico. De ahí salen las cifras del dashboard y el ROAS.
                </p>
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
                <div className="grid gap-4 sm:grid-cols-2">
                  <CampoSelect
                    id="estado"
                    label="Estado de la venta"
                    value={estado}
                    onChange={setEstado}
                    options={estados.map((e) => ({ value: e.code, label: e.name }))}
                  />
                  <div className="min-w-0 space-y-2">
                    <Label htmlFor="fecha-entrega">Fecha de entrega</Label>
                    <Input
                      id="fecha-entrega"
                      type="date"
                      value={fechaEntrega}
                      onChange={(e) => setFechaEntrega(e.target.value)}
                    />
                  </div>
                </div>
                <CampoTexto
                  id="orden"
                  label="Orden de servicio"
                  value={orden}
                  onChange={setOrden}
                  placeholder="Número de la orden"
                />
              </Bloque>

              <Bloque titulo="Cliente">
                <CampoTexto
                  id="nombre"
                  label="Nombre"
                  value={nombre}
                  onChange={setNombre}
                  placeholder="Nombre completo"
                />
                <div className="grid gap-4 sm:grid-cols-[7rem_1fr_1fr]">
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
                  <div className="min-w-0 space-y-2">
                    <Label htmlFor="celular">Celular</Label>
                    <div className="flex items-center gap-2">
                      <Input
                        id="celular"
                        value={celular}
                        onChange={(e) => setCelular(e.target.value)}
                      />
                      <Button
                        asChild={!!whatsapp}
                        variant="outline"
                        size="icon"
                        className="size-9 shrink-0"
                        disabled={!whatsapp}
                        title={
                          whatsapp
                            ? `Escribirle a ${nombre || "este número"} por WhatsApp`
                            : "Escribe un celular para poder abrir WhatsApp"
                        }
                      >
                        {whatsapp ? (
                          <a href={whatsapp} target="_blank" rel="noopener noreferrer">
                            <MessageCircle className="size-4" />
                            <span className="sr-only">Abrir WhatsApp</span>
                          </a>
                        ) : (
                          <MessageCircle className="size-4" />
                        )}
                      </Button>
                    </div>
                  </div>
                </div>
              </Bloque>

              <Bloque titulo="Vehículo">
                <div className="grid gap-4 sm:grid-cols-2">
                  <CampoSelect
                    id="marca"
                    label="Marca"
                    value={marca}
                    onChange={setMarca}
                    vacio="Sin definir"
                    options={MARCAS_VEHICULO.map((m) => ({ value: m, label: m }))}
                  />
                  <CampoTexto id="modelo" label="Modelo" value={modelo} onChange={setModelo} />
                  <CampoTexto
                    id="placa"
                    label="Placa"
                    value={placa}
                    onChange={(v) => setPlaca(v.toUpperCase())}
                  />
                  <CampoTexto id="color" label="Color" value={color} onChange={setColor} />
                </div>
              </Bloque>
            </div>

            {/* ============== Columna del medio: el servicio ============== */}
            <div className="space-y-5">
              <Bloque titulo="Servicio">
                <CampoSelect
                  id="servicio"
                  label="Servicio"
                  value={productoId}
                  onChange={(v) => {
                    setProductoId(v)
                    // Si el servicio trae precio en la lista se ofrece ese; si
                    // no, el valor sale de la orden de servicio y se digita.
                    const elegido = productosEmpresa.find((p) => p.id === v)
                    if (elegido && elegido.price > 0) setValorInicial(elegido.price)
                  }}
                  vacio="Elegir…"
                  options={productosEmpresa.map((p) => ({
                    value: p.id,
                    label: p.price > 0 ? `${p.name} · ${formatCOP(p.price)}` : p.name,
                  }))}
                />
                <div className="min-w-0 space-y-2">
                  <Label htmlFor="detalle">Detalle del servicio</Label>
                  <Textarea
                    id="detalle"
                    value={detalle}
                    onChange={(e) => setDetalle(e.target.value)}
                    placeholder="Qué incluye, en qué partes del vehículo…"
                    rows={3}
                  />
                </div>
                <CampoVarios
                  titulo="Servicios obsequio"
                  opciones={SERVICIOS_OBSEQUIO}
                  elegidas={obsequios}
                  onChange={setObsequios}
                />
                <CampoVarios
                  titulo="Servicios premium"
                  opciones={SERVICIOS_PREMIUM}
                  elegidas={premium}
                  onChange={setPremium}
                />
              </Bloque>

              <Bloque titulo="Valores" nota="El valor final se calcula; el recaudo sale de los pagos.">
                <div className="grid gap-4 sm:grid-cols-3">
                  <div className="min-w-0 space-y-2">
                    <Label htmlFor="valor-inicial">Valor inicial</Label>
                    <MoneyInput
                      id="valor-inicial"
                      value={valorInicial}
                      onValueChange={setValorInicial}
                    />
                  </div>
                  <div className="min-w-0 space-y-2">
                    <Label htmlFor="adicion">Adición</Label>
                    <MoneyInput id="adicion" value={adicion} onValueChange={setAdicion} />
                  </div>
                  <div className="min-w-0 space-y-2">
                    <Label htmlFor="descuento">Descuento</Label>
                    <MoneyInput id="descuento" value={descuento} onValueChange={setDescuento} />
                  </div>
                </div>
                {descuento > valorInicial + adicion && (
                  <p className="text-xs text-destructive">
                    El descuento no puede ser mayor que el valor inicial más la adición.
                  </p>
                )}
              </Bloque>
            </div>

            {/* ============== Columna derecha: lo que se cruza y la nota ============== */}
            <div className="space-y-5">
              <Bloque titulo="Seguimiento">
                <div className="grid gap-4 sm:grid-cols-2">
                  <CampoTexto
                    id="id-asociado"
                    label="Id asociado"
                    value={idAsociado}
                    onChange={setIdAsociado}
                  />
                  <CampoTexto
                    id="id-referido"
                    label="Id referido"
                    value={idReferido}
                    onChange={setIdReferido}
                  />
                </div>
                <CampoTexto
                  id="posible-adicion"
                  label="Posible adición"
                  value={posibleAdicion}
                  onChange={setPosibleAdicion}
                  placeholder="Qué más se le podría ofrecer"
                />
              </Bloque>

              <Bloque titulo="Observación" nota="Opcional.">
                <Textarea
                  id="observacion"
                  value={observacion}
                  onChange={(e) => setObservacion(e.target.value)}
                  placeholder="Lo que haya que saber de esta venta y no quepa en un campo."
                  rows={4}
                />
              </Bloque>
            </div>
          </div>
        </div>

        {/* Resumen pegado al pie: es la cifra que se está negociando. */}
        <div className="border-t bg-muted/30 px-4 py-3 sm:px-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="flex flex-wrap items-end gap-x-6 gap-y-2">
              <div>
                <p className="text-xs text-muted-foreground">Valor inicial</p>
                <p className="font-medium tabular-nums">{formatCOP(valorInicial)}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Adición</p>
                <p className="font-medium tabular-nums">{formatCOP(adicion)}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Descuento</p>
                <p className="font-medium tabular-nums">{formatCOP(descuento)}</p>
              </div>
              <div className="border-l pl-6">
                <p className="text-xs text-muted-foreground">Valor final</p>
                <p className="text-xl font-semibold tabular-nums">{formatCOP(valorFinal)}</p>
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
                      sale_type_code: valorOpcional(tipoVenta),
                      // El canal, el tráfico y la categoría del anuncio no se
                      // piden en este formato; al corregir una venta se conservan.
                      traffic_code: registro?.traffic_code ?? null,
                      channel_code: registro?.channel_code ?? null,
                      ad_category_code: registro?.ad_category_code ?? null,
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
                      valor_inicial: valorInicial,
                      adicion,
                      descuento,
                      valor_final: valorFinal,
                      // No hay licencias: una venta es un servicio.
                      cantidad_final: 1,
                      observacion: observacion.trim() || null,
                      linea_negocio: valorOpcional(linea),
                      fecha_entrega: fechaEntrega || null,
                      orden_servicio: orden.trim() || null,
                      marca: valorOpcional(marca),
                      modelo: modelo.trim() || null,
                      placa: placa.trim() || null,
                      color: color.trim() || null,
                      servicio_detalle: detalle.trim() || null,
                      servicios_obsequio: obsequios,
                      servicios_premium: premium,
                      posible_adicion: posibleAdicion.trim() || null,
                      id_asociado: idAsociado.trim() || null,
                      id_referido: idReferido.trim() || null,
                    })
                    if (!r.ok) {
                      toast.error(r.error ?? "No se pudo guardar la venta.")
                      return
                    }
                    toast.success(editando ? "Venta actualizada" : "Venta registrada", {
                      description: `${nombre} · ${formatCOP(valorFinal)}`,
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
          {!editando && (
            <p className="mt-2 text-xs text-muted-foreground">
              Al guardar, la venta queda firmada: corregirla después solo lo puede hacer quien tenga
              permiso de edición.
            </p>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
