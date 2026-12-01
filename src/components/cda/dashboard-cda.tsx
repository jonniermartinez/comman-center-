import { PageHeader } from "@/components/page-header"
import { StatStrip } from "@/components/stat-strip"
import { monthLabel } from "@/lib/kpi"
import { createClient } from "@/lib/supabase/server"

/**
 * Dashboard de un Centro de Diagnóstico Automotor (CDA).
 *
 * Solo dos cifras, las dos sumando todos los servicios del CDA: la facturación
 * total y las ventas totales del mes. No pasa por nada de las escuelas ni del
 * servicio automotriz. Las cifras las suma Postgres (v_cda_totales, 071): una
 * venta anulada no cuenta.
 */
export async function DashboardCda({
  companyId,
  companyName,
  mes,
}: {
  companyId: string
  companyName: string
  /** Primer día del mes, `YYYY-MM-01`. */
  mes: string
}) {
  const supabase = await createClient()
  const { data } = await supabase
    .from("v_cda_totales")
    .select("ventas, facturacion")
    .eq("company_id", companyId)
    .eq("period_month", mes)

  const filas = data ?? []
  const ventas = filas.reduce((a, f) => a + Number(f.ventas ?? 0), 0)
  const facturacion = filas.reduce((a, f) => a + Number(f.facturacion ?? 0), 0)

  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader
        title={companyName}
        description={`Resultados de ${monthLabel(mes)}. Suma todos los servicios del CDA, en todas sus sedes.`}
      />
      <StatStrip
        items={[
          {
            label: "Facturación total",
            value: facturacion,
            unit: "moneda",
            hint: "Todos los servicios del mes",
          },
          {
            label: "Ventas total",
            value: ventas,
            unit: "cantidad",
            hint: "Todos los servicios del mes",
          },
        ]}
      />
    </div>
  )
}
