import { notFound } from "next/navigation"

import { NuevaVenta, type VentaExistente } from "@/components/captura/nueva-venta"
import {
  NuevaVentaAutomotriz,
  type VentaAutomotrizExistente,
} from "@/components/captura/nueva-venta-automotriz"
import { NuevaVentaCda, type VentaCdaExistente } from "@/components/captura/nueva-venta-cda"
import { ArchivarRegistro } from "@/components/registros/archivar-registro"
import { AlertaSeguimiento } from "@/components/ventas/alerta-seguimiento"
import { ExportarExcel } from "@/components/exportar-excel"
import { ModuleMissing } from "@/components/module-missing"
import { RecordFilters } from "@/components/record-filters"
import { EmptyRow, RecordsScaffold } from "@/components/records-scaffold"
import { StatStrip } from "@/components/stat-strip"
import { Badge } from "@/components/ui/badge"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { construirHref, getCompanyContext, nombreDe } from "@/lib/data/company"
import { leerFiltros, listSales, totalesVentas, ventasPorRecontactar } from "@/lib/data/records"
import { formatCOP, formatDate, todayISO } from "@/lib/format"
import { esAutomotriz, esCda } from "@/lib/tipo-empresa"
import { enlaceWhatsApp } from "@/lib/whatsapp"

/**
 * Ventas: una fila por crédito, como la hoja "Base" del Excel.
 *
 * Es el módulo con más columnas del sistema, así que la tabla muestra lo que se
 * mira de un vistazo —cliente, producto, valores y saldo— y el resto queda en
 * el detalle de cada fila.
 */
export default async function VentasPage({ params, searchParams }: PageProps<"/e/[slug]/ventas">) {
  const { slug } = await params
  const sp = await searchParams
  const company = await getCompanyContext(slug)
  if (!company) notFound()
  if (!company.modules.includes("ventas")) {
    return <ModuleMissing companySlug={slug} companyName={company.name} />
  }

  const filtros = leerFiltros(sp)
  // Cuántas ventas piden recontacto: se cuenta sobre todo lo que alcanza el
  // filtro, no sobre la página que se está viendo.
  const hoy = todayISO()
  const automotriz = esAutomotriz(company.tipo)
  const cda = esCda(company.tipo)
  const [pagina, totales, porRecontactar] = await Promise.all([
    listSales(company.id, filtros),
    totalesVentas(company.id, filtros),
    // El seguimiento a 85 días es de las escuelas (certificar la licencia).
    automotriz || cda ? Promise.resolve(0) : ventasPorRecontactar(company.id, filtros, hoy),
  ])

  const sede = (id: string) => company.branches.find((b) => b.id === id)?.name ?? "—"
  const nombreDeProducto = (id: string | null) =>
    id ? (company.productosEmpresa.find((p) => p.id === id)?.name ?? null) : null
  const filtrando = Object.values(sp).some((v) => typeof v === "string" && v)

  return (
    <RecordsScaffold
      title="Ventas"
      description={
        cda
          ? `Servicios vendidos por ${company.name}. Cada fila es un servicio, con su cliente, su valor y su saldo.`
          : automotriz
          ? `Servicios vendidos por ${company.name}. Cada fila es una venta, con su cliente, su vehículo, su valor y su saldo.`
          : `Créditos vendidos por ${company.name}. Cada fila es una licencia financiada, con su cliente, su valor y su saldo.`
      }
      actions={
        <>
          <ExportarExcel />
          {cda ? (
            <NuevaVentaCda
              companyId={company.id}
              branches={company.branches}
              staff={company.staff}
              productosEmpresa={company.productosEmpresa}
              tiposId={company.tiposId}
              estados={company.estados}
              canManage={company.canManage}
              myStaffId={company.myStaffId}
            />
          ) : automotriz ? (
            <NuevaVentaAutomotriz
              companyId={company.id}
              branches={company.branches}
              staff={company.staff}
              productosEmpresa={company.productosEmpresa}
              tiposVenta={company.tiposVenta}
              tiposId={company.tiposId}
              estados={company.estados}
              canManage={company.canManage}
              myStaffId={company.myStaffId}
            />
          ) : (
          <NuevaVenta
            companyId={company.id}
            branches={company.branches}
            staff={company.staff}
            financiaciones={company.financiaciones}
            productosEmpresa={company.productosEmpresa}
            traficos={company.traficos}
            canales={company.canales}
            categorias={company.categorias}
            tiposVenta={company.tiposVenta}
            centrosMedicos={company.centrosMedicos}
            tiposId={company.tiposId}
            escuelas={company.escuelas}
            estados={company.estados}
            canManage={company.canManage}
            puedeEditar={company.puedeEditarVentas}
            myStaffId={company.myStaffId}
          />
          )}
        </>
      }
      filters={
        <RecordFilters
          sedes={company.branches}
          responsables={company.staff}
          estados={company.estados}
          buscar="Nombre o documento del cliente…"
          archivadas
        />
      }
      summary={
        <StatStrip
          className="mb-4"
          items={
            cda
              ? [
                  { label: "Ventas", value: pagina.total, unit: "cantidad" },
                  // En un CDA cada venta es un servicio: acá van los servicios, no las licencias.
                  { label: "Servicios", value: Math.round(totales.licencias), unit: "cantidad" },
                  { label: "Facturación", value: totales.facturacion, unit: "moneda" },
                  { label: "Recaudado", value: totales.recaudo, unit: "moneda" },
                  { label: "Saldo", value: totales.saldo, unit: "moneda" },
                ]
              : automotriz
              ? [
                  { label: "Ventas", value: pagina.total, unit: "cantidad" },
                  { label: "Facturación", value: totales.facturacion, unit: "moneda" },
                  { label: "Recaudado", value: totales.recaudo, unit: "moneda" },
                  { label: "Saldo", value: totales.saldo, unit: "moneda" },
                ]
              : [
                  { label: "Ventas", value: pagina.total, unit: "cantidad" },
                  {
                    label: "Licencias",
                    value: Math.round(totales.licencias),
                    unit: "cantidad",
                  },
                  {
                    label: "Facturación",
                    value: totales.facturacion,
                    unit: "moneda",
                  },
                  { label: "Recaudado", value: totales.recaudo, unit: "moneda" },
                  { label: "Saldo", value: totales.saldo, unit: "moneda" },
                  {
                    label: "Por recontactar",
                    value: porRecontactar,
                    unit: "cantidad",
                    hint: "Sin certificar a los 85 días",
                  },
                ]
          }
        />
      }
      total={pagina.total}
      page={pagina.page}
      pageSize={pagina.pageSize}
      hrefPagina={(p) => construirHref(`/e/${slug}/ventas`, sp, p)}
    >
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="w-28">Fecha</TableHead>
            <TableHead>Cliente</TableHead>
            <TableHead className="w-24">{automotriz || cda ? "Servicio" : "Producto"}</TableHead>
            {cda ? (
              <TableHead className="w-24">Placa</TableHead>
            ) : (
              <>
                <TableHead className="w-28">{automotriz ? "Vehículo" : "Financiación"}</TableHead>
                <TableHead className="w-32">{automotriz ? "Tipo de venta" : "Tráfico"}</TableHead>
              </>
            )}
            <TableHead>Responsable</TableHead>
            <TableHead className="w-28">Estado</TableHead>
            <TableHead className="text-right">Valor</TableHead>
            <TableHead className="text-right">Recaudo</TableHead>
            <TableHead className="text-right">Saldo</TableHead>
            <TableHead className="w-20" />
          </TableRow>
        </TableHeader>
        <TableBody>
          {pagina.rows.map((v) => (
            <TableRow key={v.id}>
              <TableCell className="tabular-nums">{formatDate(v.report_date)}</TableCell>
              <TableCell>
                <p className="max-w-56 truncate text-sm">{v.licencia_nombre ?? "—"}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {v.licencia_id ?? ""} · {sede(v.branch_id)}
                </p>
                {v.licencia_celular && (
                  <p className="truncate text-xs text-muted-foreground tabular-nums">
                    {enlaceWhatsApp(v.licencia_celular) ? (
                      <a
                        href={enlaceWhatsApp(v.licencia_celular)!}
                        target="_blank"
                        rel="noreferrer"
                        className="hover:underline"
                      >
                        {v.licencia_celular}
                      </a>
                    ) : (
                      v.licencia_celular
                    )}
                  </p>
                )}
              </TableCell>
              <TableCell className="text-sm">
                {nombreDeProducto(v.company_product_id) ??
                  nombreDe(company.productos, v.product_code)}
              </TableCell>
              {cda ? (
                <TableCell className="text-sm tabular-nums">{v.placa ?? "—"}</TableCell>
              ) : automotriz ? (
                <>
                  <TableCell className="text-sm">
                    <p className="max-w-40 truncate">
                      {[v.marca, v.modelo].filter(Boolean).join(" ") || "—"}
                    </p>
                    {v.placa && (
                      <p className="truncate text-xs text-muted-foreground tabular-nums">
                        {v.placa}
                      </p>
                    )}
                  </TableCell>
                  <TableCell className="text-sm">
                    {nombreDe(company.tiposVenta, v.sale_type_code)}
                  </TableCell>
                </>
              ) : (
                <>
                  <TableCell className="text-sm">
                    {nombreDe(company.financiaciones, v.financing_code)}
                  </TableCell>
                  <TableCell className="text-sm">
                    {v.traffic_code ? nombreDe(company.traficos, v.traffic_code) : "—"}
                  </TableCell>
                </>
              )}
              <TableCell className="max-w-40 truncate text-sm">
                {v.responsable_nombre ?? "—"}
              </TableCell>
              <TableCell>
                <div className="flex items-center gap-1.5">
                  <Badge
                    variant={v.state_code === "certificado" || v.state_code === "entregado" ? "default" : "outline"}
                    className="text-[10px] whitespace-nowrap"
                  >
                    {nombreDe(company.estados, v.state_code)}
                  </Badge>
                  {!automotriz && !cda && (
                    <AlertaSeguimiento
                      fecha={v.report_date}
                      estado={v.state_code}
                      estadoNombre={nombreDe(company.estados, v.state_code)}
                      hoy={hoy}
                      cliente={v.licencia_nombre ?? "El cliente"}
                    />
                  )}
                </div>
              </TableCell>
              <TableCell className="text-right font-medium tabular-nums">
                {formatCOP(Number(v.valor_final))}
              </TableCell>
              <TableCell className="text-right tabular-nums text-muted-foreground">
                {formatCOP(Number(v.recaudo))}
              </TableCell>
              <TableCell
                className={
                  Number(v.saldo) > 0
                    ? "text-right font-medium tabular-nums text-amber-600"
                    : "text-right tabular-nums text-muted-foreground"
                }
              >
                {formatCOP(Number(v.saldo))}
              </TableCell>
              <TableCell>
                {/* Una venta guardada la corrige el super admin o un coordinador
                    habilitado en esta empresa (062): a los demás no se les
                    ofrece un lápiz que la base va a rechazar. Archivarla es
                    solo del super admin. */}
                {company.puedeEditarVentas && (
                  <div className="flex justify-end">
                    {cda ? (
                      <NuevaVentaCda
                        companyId={company.id}
                        branches={company.branches}
                        staff={company.staff}
                        productosEmpresa={company.productosEmpresa}
                        tiposId={company.tiposId}
                        estados={company.estados}
                        canManage={company.canManage}
                        myStaffId={company.myStaffId}
                        registro={v as unknown as VentaCdaExistente}
                      />
                    ) : automotriz ? (
                      <NuevaVentaAutomotriz
                        companyId={company.id}
                        branches={company.branches}
                        staff={company.staff}
                        productosEmpresa={company.productosEmpresa}
                        tiposVenta={company.tiposVenta}
                        tiposId={company.tiposId}
                        estados={company.estados}
                        canManage={company.canManage}
                        myStaffId={company.myStaffId}
                        registro={v as unknown as VentaAutomotrizExistente}
                      />
                    ) : (
                    <NuevaVenta
                      companyId={company.id}
                      branches={company.branches}
                      staff={company.staff}
                      financiaciones={company.financiaciones}
                      productosEmpresa={company.productosEmpresa}
                      traficos={company.traficos}
                      canales={company.canales}
                      categorias={company.categorias}
                      tiposVenta={company.tiposVenta}
                      centrosMedicos={company.centrosMedicos}
                      tiposId={company.tiposId}
                      escuelas={company.escuelas}
                      estados={company.estados}
                      canManage={company.canManage}
                      puedeEditar={company.puedeEditarVentas}
                      myStaffId={company.myStaffId}
                      registro={v as unknown as VentaExistente}
                    />
                    )}
                    {company.isSuperAdmin && (
                      <ArchivarRegistro
                        tipo="venta"
                        id={v.id}
                        nombre={v.licencia_nombre ?? "este cliente"}
                        archivado={!!v.archived_at}
                      />
                    )}
                  </div>
                )}
              </TableCell>
            </TableRow>
          ))}

          {pagina.rows.length === 0 && <EmptyRow colSpan={cda ? 10 : 11} filtrando={filtrando} />}
        </TableBody>
      </Table>
    </RecordsScaffold>
  )
}
