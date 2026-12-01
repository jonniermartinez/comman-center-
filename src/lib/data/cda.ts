import "server-only"

import type { CatalogoCda, CategoriaCda } from "@/lib/cda"
import { createClient } from "@/lib/supabase/server"

/** Una fila del tablero de CDA: un mes de una sede (vista v_cda_mensual). */
export interface FilaCda {
  branch_id: string
  soat_cant: number
  soat_fact: number
  tm_cant: number
  tm_fact: number
  combo_cant: number
  combo_fact: number
  ventas: number
  facturacion: number
  recaudo: number
}

/**
 * Ventas, facturación y recaudo del mes por sede.
 *
 * Nada se suma acá: la vista ya trae las cifras por sede y el consolidado es
 * la suma de sus filas, así que el total de la empresa y el de cada sede
 * nunca pueden descuadrar.
 */
export async function loadCdaMensual(companyId: string, mes: string): Promise<FilaCda[]> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from("v_cda_mensual")
    .select("*")
    .eq("company_id", companyId)
    .eq("period_month", mes)
  if (error) throw new Error(error.message)
  return (data ?? [])
    .filter((r) => r.branch_id)
    .map((r) => ({
      branch_id: r.branch_id as string,
      soat_cant: Number(r.soat_cant),
      soat_fact: Number(r.soat_fact),
      tm_cant: Number(r.tm_cant),
      tm_fact: Number(r.tm_fact),
      combo_cant: Number(r.combo_cant),
      combo_fact: Number(r.combo_fact),
      ventas: Number(r.ventas),
      facturacion: Number(r.facturacion),
      recaudo: Number(r.recaudo),
    }))
}

/** Servicios y combos del CDA con sus precios por sede. */
export async function loadCatalogoCda(companyId: string): Promise<CatalogoCda> {
  const supabase = await createClient()
  const [servicios, preciosServicio, combos, items, preciosCombo] = await Promise.all([
    supabase
      .from("company_products")
      .select("id, name, categoria, active")
      .eq("company_id", companyId)
      .order("sort_order")
      .order("name"),
    supabase
      .from("company_product_prices")
      .select("company_product_id, branch_id, price")
      .eq("company_id", companyId),
    supabase
      .from("company_combos")
      .select("id, name, active")
      .eq("company_id", companyId)
      .order("sort_order")
      .order("name"),
    supabase.from("company_combo_items").select("combo_id, company_product_id"),
    supabase
      .from("company_combo_prices")
      .select("combo_id, branch_id, price")
      .eq("company_id", companyId),
  ])
  const fallo = [servicios, preciosServicio, combos, items, preciosCombo].find((r) => r.error)
  if (fallo?.error) throw new Error(fallo.error.message)

  const nombres = new Map((servicios.data ?? []).map((s) => [s.id, s.name]))
  const porServicio: Record<string, Record<string, number>> = {}
  for (const p of preciosServicio.data ?? []) {
    ;(porServicio[p.company_product_id] ??= {})[p.branch_id] = Number(p.price)
  }
  const porCombo: Record<string, Record<string, number>> = {}
  for (const p of preciosCombo.data ?? []) {
    ;(porCombo[p.combo_id] ??= {})[p.branch_id] = Number(p.price)
  }

  return {
    servicios: (servicios.data ?? []).map((s) => ({
      id: s.id,
      name: s.name,
      categoria: (s.categoria as CategoriaCda | null) ?? null,
      active: s.active,
      precios: porServicio[s.id] ?? {},
    })),
    combos: (combos.data ?? []).map((c) => ({
      id: c.id,
      name: c.name,
      active: c.active,
      servicios: (items.data ?? [])
        .filter((i) => i.combo_id === c.id && nombres.has(i.company_product_id))
        .map((i) => ({ id: i.company_product_id, name: nombres.get(i.company_product_id)! })),
      precios: porCombo[c.id] ?? {},
    })),
  }
}
