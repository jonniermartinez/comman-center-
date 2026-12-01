import type { NextRequest } from "next/server"

import { loadCatalogoCda } from "@/lib/data/cda"
import { getCompanyContext, nombreDe } from "@/lib/data/company"
import { descargaXlsx, encabezadoDe } from "@/lib/data/exportar"
import { allSales, leerFiltros } from "@/lib/data/records"
import { esAutomotriz, esCda } from "@/lib/tipo-empresa"

/**
 * Las ventas del filtro, en Excel: las mismas que muestra el listado con ese
 * rango, esa sede, ese responsable y esa búsqueda, pero todas y no una página.
 * Lo que puede ver cada quien lo sigue decidiendo la base (RLS), igual que en
 * la pantalla.
 */
export async function GET(req: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const company = await getCompanyContext(slug)
  if (!company || !company.modules.includes("ventas")) {
    return new Response("No encontrado", { status: 404 })
  }

  const automotriz = esAutomotriz(company.tipo)
  const cda = esCda(company.tipo)
  const combos = cda ? (await loadCatalogoCda(company.id)).combos : []
  const filtros = leerFiltros(Object.fromEntries(req.nextUrl.searchParams))
  const { rows, truncado } = await allSales(company.id, filtros)

  const sede = (id: string) => company.branches.find((b) => b.id === id)?.name ?? ""
  const catalogo = (lista: { code: string; name: string }[], code: string | null) =>
    code ? nombreDe(lista, code) : ""
  const producto = (id: string | null, code: string | null) =>
    (id ? company.productosEmpresa.find((p) => p.id === id)?.name : null) ??
    catalogo(company.productos, code)

  return descargaXlsx(
    {
      nombre: "Ventas",
      encabezado: encabezadoDe("Ventas", company.name, filtros, {
        filas: rows.length,
        truncado,
        otros: [
          filtros.branchId ? `Sede: ${sede(filtros.branchId)}` : null,
          filtros.staffId
            ? `Responsable: ${company.staff.find((s) => s.id === filtros.staffId)?.full_name ?? ""}`
            : null,
          filtros.estado ? `Estado: ${nombreDe(company.estados, filtros.estado)}` : null,
        ],
      }),
      columnas: cda ? columnasCda : automotriz ? columnasAutomotriz : [
        { titulo: "Fecha", ancho: 12 },
        { titulo: "Sede", ancho: 18 },
        { titulo: "Responsable", ancho: 24 },
        { titulo: "Tipo de venta", ancho: 14 },
        { titulo: "Canal", ancho: 14 },
        { titulo: "Titular de la licencia", ancho: 34 },
        { titulo: "Documento", ancho: 14 },
        { titulo: "Celular", ancho: 14 },
        { titulo: "Titular del crédito", ancho: 34 },
        { titulo: "Documento crédito", ancho: 16 },
        { titulo: "Producto", ancho: 14 },
        { titulo: "Licencias", ancho: 10 },
        { titulo: "Financiación", ancho: 16 },
        { titulo: "Valor de lista", ancho: 14 },
        { titulo: "Bonos", ancho: 12 },
        { titulo: "Adiciones", ancho: 12 },
        { titulo: "Valor final", ancho: 14 },
        { titulo: "Recaudo", ancho: 14 },
        { titulo: "Saldo", ancho: 14 },
        { titulo: "Estado", ancho: 16 },
        { titulo: "Escuela", ancho: 18 },
        { titulo: "Tráfico", ancho: 14 },
        { titulo: "Categoría del anuncio", ancho: 20 },
        { titulo: "Referencia del crédito", ancho: 22 },
        { titulo: "Observación", ancho: 40 },
      ],
      filas: cda ? rows.map((v) => [
        { fecha: v.report_date },
        sede(v.branch_id),
        v.responsable_nombre,
        catalogo(company.estados, v.state_code),
        v.licencia_id,
        v.licencia_nombre,
        v.licencia_celular,
        v.placa,
        v.combo_id
          ? (combos.find((c) => c.id === v.combo_id)?.name ?? "Combo")
          : producto(v.company_product_id, v.product_code),
        v.combo_id ? "Combo" : "Servicio",
        catalogo(company.traficos, v.traffic_code),
        catalogo(company.canales, v.channel_code),
        { pesos: Number(v.valor_final) },
        { pesos: Number(v.recaudo) },
        { pesos: Number(v.saldo) },
        v.observacion,
      ]) : automotriz ? rows.map((v) => [
        { fecha: v.report_date },
        sede(v.branch_id),
        v.responsable_nombre,
        catalogo(company.tiposVenta, v.sale_type_code),
        v.linea_negocio ?? "",
        catalogo(company.estados, v.state_code),
        v.fecha_entrega ? { fecha: v.fecha_entrega } : "",
        v.orden_servicio,
        v.licencia_id,
        v.licencia_nombre,
        v.licencia_celular,
        v.marca,
        v.modelo,
        v.placa,
        v.color,
        producto(v.company_product_id, v.product_code),
        v.servicio_detalle,
        (v.servicios_obsequio ?? []).join(", "),
        (v.servicios_premium ?? []).join(", "),
        { pesos: Number(v.valor_inicial) },
        { pesos: Number(v.adicion) },
        { pesos: Number(v.descuento) },
        { pesos: Number(v.valor_final) },
        { pesos: Number(v.recaudo) },
        { pesos: Number(v.saldo) },
        v.id_asociado,
        v.id_referido,
        v.posible_adicion,
        v.observacion,
      ]) : rows.map((v) => [
        { fecha: v.report_date },
        sede(v.branch_id),
        v.responsable_nombre,
        catalogo(company.tiposVenta, v.sale_type_code),
        catalogo(company.canales, v.channel_code),
        v.licencia_nombre,
        v.licencia_id,
        v.licencia_celular,
        v.credito_nombre,
        v.credito_id,
        producto(v.company_product_id, v.product_code),
        Number(v.cantidad_final),
        catalogo(company.financiaciones, v.financing_code),
        { pesos: Number(v.valor_inicial) },
        { pesos: Number(v.descuento) },
        { pesos: Number(v.adicion) },
        { pesos: Number(v.valor_final) },
        { pesos: Number(v.recaudo) },
        { pesos: Number(v.saldo) },
        catalogo(company.estados, v.state_code),
        catalogo(company.escuelas, v.school_code),
        catalogo(company.traficos, v.traffic_code),
        catalogo(company.categorias, v.ad_category_code),
        v.ref_credito,
        v.observacion,
      ]),
    },
    slug,
    filtros,
  )
}

/** Las columnas de la venta de servicio automotriz (069). */
const columnasAutomotriz = [
  { titulo: "Fecha", ancho: 12 },
  { titulo: "Sede", ancho: 18 },
  { titulo: "Responsable", ancho: 24 },
  { titulo: "Tipo de venta", ancho: 14 },
  { titulo: "Línea de negocio", ancho: 16 },
  { titulo: "Estado", ancho: 14 },
  { titulo: "Fecha de entrega", ancho: 16 },
  { titulo: "Orden de servicio", ancho: 16 },
  { titulo: "Identificación", ancho: 16 },
  { titulo: "Nombre", ancho: 30 },
  { titulo: "Celular", ancho: 14 },
  { titulo: "Marca", ancho: 14 },
  { titulo: "Modelo", ancho: 14 },
  { titulo: "Placa", ancho: 10 },
  { titulo: "Color", ancho: 12 },
  { titulo: "Servicio", ancho: 22 },
  { titulo: "Detalle del servicio", ancho: 30 },
  { titulo: "Servicios obsequio", ancho: 28 },
  { titulo: "Servicios premium", ancho: 28 },
  { titulo: "Valor inicial", ancho: 14 },
  { titulo: "Adición", ancho: 12 },
  { titulo: "Descuento", ancho: 12 },
  { titulo: "Valor final", ancho: 14 },
  { titulo: "Recaudo", ancho: 14 },
  { titulo: "Saldo", ancho: 14 },
  { titulo: "Id asociado", ancho: 14 },
  { titulo: "Id referido", ancho: 14 },
  { titulo: "Posible adición", ancho: 24 },
  { titulo: "Observación", ancho: 40 },
]

/** Las columnas de la venta de un CDA (070). */
const columnasCda = [
  { titulo: "Fecha", ancho: 12 },
  { titulo: "Sede", ancho: 22 },
  { titulo: "Responsable", ancho: 24 },
  { titulo: "Estado", ancho: 14 },
  { titulo: "Documento", ancho: 16 },
  { titulo: "Cliente", ancho: 30 },
  { titulo: "Celular", ancho: 14 },
  { titulo: "Placa", ancho: 10 },
  { titulo: "Servicio o combo", ancho: 36 },
  { titulo: "Clase", ancho: 10 },
  { titulo: "Origen del tráfico", ancho: 20 },
  { titulo: "Canal", ancho: 14 },
  { titulo: "Valor", ancho: 14 },
  { titulo: "Recaudo", ancho: 14 },
  { titulo: "Saldo", ancho: 14 },
  { titulo: "Observación", ancho: 40 },
]
