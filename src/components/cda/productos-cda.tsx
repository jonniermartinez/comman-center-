import { PageHeader } from "@/components/page-header"
import { SectionCard, SectionCardHeader } from "@/components/section-card"
import { StatStrip } from "@/components/stat-strip"
import { Badge } from "@/components/ui/badge"
import { ComboDialog } from "@/components/cda/combo-dialog"
import { PreciosSede } from "@/components/cda/precios-sede"
import { NOMBRE_CATEGORIA_CDA, type CatalogoCda } from "@/lib/cda"

/**
 * Productos de un CDA: los servicios, los combos y lo que vale cada uno en
 * cada sede. No hay precio único de empresa: cada sede maneja el suyo.
 */
export function ProductosCda({
  companyId,
  companyName,
  branches,
  catalogo,
}: {
  companyId: string
  companyName: string
  branches: { id: string; name: string }[]
  catalogo: CatalogoCda
}) {
  const activos = catalogo.servicios.filter((s) => s.active)
  const combosActivos = catalogo.combos.filter((c) => c.active)
  const sinPrecio = activos.reduce(
    (n, s) => n + branches.filter((b) => !s.precios[b.id]).length,
    0,
  )

  return (
    <>
      <PageHeader
        title="Productos"
        description={`Los servicios y combos que vende ${companyName}, con el precio de cada sede. El comercial elige de acá: el valor sale del precio de su sede.`}
        actions={
          <ComboDialog
            companyId={companyId}
            servicios={activos.map((s) => ({ id: s.id, name: s.name }))}
          />
        }
      />

      <StatStrip
        className="mb-6"
        items={[
          { label: "Servicios activos", value: activos.length, unit: "cantidad" },
          { label: "Combos activos", value: combosActivos.length, unit: "cantidad" },
          { label: "Sedes", value: branches.length, unit: "cantidad" },
          {
            label: "Precios por fijar",
            value: sinPrecio,
            unit: "cantidad",
            hint: "Servicios sin precio en alguna sede",
          },
        ]}
      />

      <SectionCard className="mb-4">
        <SectionCardHeader
          title="Precios por sede"
          description="Cada sede fija su valor. Una celda en cero es un servicio sin precio en esa sede."
        />
        <PreciosSede
          companyId={companyId}
          branches={branches}
          catalogo={{
            servicios: catalogo.servicios.filter((s) => s.active),
            combos: catalogo.combos,
          }}
        />
      </SectionCard>

      <SectionCard>
        <SectionCardHeader title="Combos" description="Qué servicios junta cada combo." />
        {catalogo.combos.length === 0 ? (
          <p className="text-sm text-muted-foreground">Todavía no hay combos.</p>
        ) : (
          <ul className="divide-y">
            {catalogo.combos.map((c) => (
              <li key={c.id} className="flex items-center justify-between gap-3 py-3">
                <div className={c.active ? undefined : "opacity-55"}>
                  <p className="text-sm font-medium">
                    {c.name}
                    {!c.active && (
                      <Badge variant="outline" className="ml-2 text-[10px]">
                        Archivado
                      </Badge>
                    )}
                  </p>
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    {c.servicios.map((s) => (
                      <Badge key={s.id} variant="secondary" className="text-[10px] font-normal">
                        {s.name}
                      </Badge>
                    ))}
                  </div>
                </div>
                <ComboDialog
                  companyId={companyId}
                  servicios={activos.map((s) => ({ id: s.id, name: s.name }))}
                  combo={c}
                />
              </li>
            ))}
          </ul>
        )}
        <p className="mt-4 text-xs text-muted-foreground">
          Categorías: {Object.values(NOMBRE_CATEGORIA_CDA).join(" y ")}. Las revisiones cuentan como
          técnico-mecánica en el dashboard.
        </p>
      </SectionCard>
    </>
  )
}
