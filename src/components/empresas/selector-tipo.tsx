"use client"

import { cn } from "@/lib/utils"
import { TIPOS_EMPRESA, type TipoEmpresa } from "@/lib/tipo-empresa"

/**
 * Escoge el tipo de la empresa: escuela de conducción, servicio automotriz o centro de diagnóstico automotor (CDA).
 * Cada tipo trae su propio formato de ventas, dashboard y objetivos (069).
 */
export function SelectorTipo({
  value,
  onChange,
  disabled,
}: {
  value: TipoEmpresa
  onChange: (tipo: TipoEmpresa) => void
  disabled?: boolean
}) {
  return (
    <div className="grid gap-2 sm:grid-cols-3" role="radiogroup" aria-label="Tipo de empresa">
      {TIPOS_EMPRESA.map((t) => (
        <button
          key={t.code}
          type="button"
          role="radio"
          aria-checked={value === t.code}
          disabled={disabled}
          onClick={() => onChange(t.code)}
          className={cn(
            "rounded-md border p-3 text-left text-sm transition disabled:opacity-60",
            value === t.code ? "border-foreground bg-muted" : "hover:bg-muted/50",
          )}
        >
          <span className="block font-medium">{t.name}</span>
          <span className="block text-xs text-muted-foreground">
            {t.code === "escuela"
              ? "Licencias, renovaciones y financieras."
              : t.code === "cda"
                ? "Técnico-mecánica, revisiones y SOAT, con combos y precio por sede."
                : "Servicios con vehículo, venta física y digital."}
          </span>
        </button>
      ))}
    </div>
  )
}
