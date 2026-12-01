import Link from "next/link"

import { PageHeader } from "@/components/page-header"
import { SectionCard, SectionCardHeader } from "@/components/section-card"
import { StatStrip } from "@/components/stat-strip"
import { Badge } from "@/components/ui/badge"
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { loadCdaMensual, type FilaCda } from "@/lib/data/cda"
import { formatCOP, formatNumber } from "@/lib/format"
import { monthLabel } from "@/lib/kpi"

const VACIA: Omit<FilaCda, "branch_id"> = {
  soat_cant: 0,
  soat_fact: 0,
  tm_cant: 0,
  tm_fact: 0,
  combo_cant: 0,
  combo_fact: 0,
  ventas: 0,
  facturacion: 0,
  recaudo: 0,
}

function sumar(filas: Omit<FilaCda, "branch_id">[]): Omit<FilaCda, "branch_id"> {
  return filas.reduce(
    (t, f) => ({
      soat_cant: t.soat_cant + f.soat_cant,
      soat_fact: t.soat_fact + f.soat_fact,
      tm_cant: t.tm_cant + f.tm_cant,
      tm_fact: t.tm_fact + f.tm_fact,
      combo_cant: t.combo_cant + f.combo_cant,
      combo_fact: t.combo_fact + f.combo_fact,
      ventas: t.ventas + f.ventas,
      facturacion: t.facturacion + f.facturacion,
      recaudo: t.recaudo + f.recaudo,
    }),
    VACIA,
  )
}

/**
 * Dashboard de un CDA: SOAT, técnico-mecánica, combos, facturación y recaudo,
 * de toda la empresa o de una sede.
 *
 * Las cifras salen de la vista `v_cda_mensual`, que ya las trae por sede. El
 * consolidado es la suma de esas filas, así que lo que se ve de toda la
 * empresa siempre cuadra con el desglose de abajo.
 */
export async function DashboardCda({
  companyId,
  companyName,
  slug,
  mes,
  branches,
  sedeId,
}: {
  companyId: string
  companyName: string
  slug: string
  mes: string
  branches: { id: string; name: string }[]
  /** Sede elegida; sin ella se ve el consolidado. */
  sedeId?: string
}) {
  const filas = await loadCdaMensual(companyId, mes)
  const porSede = new Map(filas.map((f) => [f.branch_id, f]))

  // Una sede archivada con ventas del mes sigue contando en el consolidado:
  // se lista aparte para que el desglose cuadre con el total.
  const archivadas = filas
    .filter((f) => !branches.some((b) => b.id === f.branch_id))
    .map((f) => ({ id: f.branch_id, name: "Sede archivada" }))
  const sedes = [...branches, ...archivadas]

  const elegida = sedeId && sedes.some((s) => s.id === sedeId) ? sedeId : undefined
  const t = elegida ? (porSede.get(elegida) ?? VACIA) : sumar(filas)
  const ambito = elegida ? (sedes.find((s) => s.id === elegida)?.name ?? "") : "toda la empresa"
  const total = sumar(filas)

  const href = (id?: string) => {
    const p = new URLSearchParams()
    if (id) p.set("sede", id)
    const q = p.toString()
    return q ? `/e/${slug}?${q}` : `/e/${slug}`
  }

  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader
        title={companyName}
        description={`Resultados de ${monthLabel(mes)} de ${ambito}. Todo sale de las ventas y los pagos registrados: nada se digita aparte.`}
      />

      <nav aria-label="Sede" className="mb-4 flex flex-wrap gap-2">
        <Link href={href()}>
          <Badge variant={elegida ? "outline" : "default"}>Consolidado</Badge>
        </Link>
        {sedes.map((s) => (
          <Link key={s.id} href={href(s.id)}>
            <Badge variant={elegida === s.id ? "default" : "outline"}>{s.name}</Badge>
          </Link>
        ))}
      </nav>

      <StatStrip
        className="mb-6"
        items={[
          {
            label: "SOAT vendidos",
            value: t.soat_cant,
            unit: "cantidad",
            hint: `Facturación ${formatCOP(t.soat_fact)}`,
          },
          {
            label: "Revisiones técnico-mecánica",
            value: t.tm_cant,
            unit: "cantidad",
            hint: `Facturación ${formatCOP(t.tm_fact)}`,
          },
          {
            label: "Combos vendidos",
            value: t.combo_cant,
            unit: "cantidad",
            hint: `Facturación ${formatCOP(t.combo_fact)}`,
          },
          { label: "Facturación", value: t.facturacion, unit: "moneda" },
          { label: "Recaudo", value: t.recaudo, unit: "moneda" },
        ]}
      />

      <SectionCard>
        <SectionCardHeader
          title="Por sede"
          description={`${monthLabel(mes)}: cantidad y facturación de cada producto, y lo recaudado.`}
        />
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Sede</TableHead>
              <TableHead className="text-right">SOAT</TableHead>
              <TableHead className="text-right">Técnico-mecánica</TableHead>
              <TableHead className="text-right">Combos</TableHead>
              <TableHead className="text-right">Facturación</TableHead>
              <TableHead className="text-right">Recaudo</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {sedes.map((s) => {
              const f = porSede.get(s.id) ?? VACIA
              return (
                <TableRow key={s.id} className={elegida && elegida !== s.id ? "opacity-50" : undefined}>
                  <TableCell className="font-medium">{s.name}</TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatNumber(f.soat_cant)}
                    <span className="block text-xs text-muted-foreground">{formatCOP(f.soat_fact)}</span>
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatNumber(f.tm_cant)}
                    <span className="block text-xs text-muted-foreground">{formatCOP(f.tm_fact)}</span>
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatNumber(f.combo_cant)}
                    <span className="block text-xs text-muted-foreground">{formatCOP(f.combo_fact)}</span>
                  </TableCell>
                  <TableCell className="text-right font-medium tabular-nums">{formatCOP(f.facturacion)}</TableCell>
                  <TableCell className="text-right tabular-nums text-muted-foreground">{formatCOP(f.recaudo)}</TableCell>
                </TableRow>
              )
            })}
          </TableBody>
          <TableFooter>
            <TableRow>
              <TableCell className="font-medium">Toda la empresa</TableCell>
              <TableCell className="text-right tabular-nums">
                {formatNumber(total.soat_cant)}
                <span className="block text-xs text-muted-foreground">{formatCOP(total.soat_fact)}</span>
              </TableCell>
              <TableCell className="text-right tabular-nums">
                {formatNumber(total.tm_cant)}
                <span className="block text-xs text-muted-foreground">{formatCOP(total.tm_fact)}</span>
              </TableCell>
              <TableCell className="text-right tabular-nums">
                {formatNumber(total.combo_cant)}
                <span className="block text-xs text-muted-foreground">{formatCOP(total.combo_fact)}</span>
              </TableCell>
              <TableCell className="text-right font-medium tabular-nums">{formatCOP(total.facturacion)}</TableCell>
              <TableCell className="text-right tabular-nums">{formatCOP(total.recaudo)}</TableCell>
            </TableRow>
          </TableFooter>
        </Table>
      </SectionCard>
    </div>
  )
}
