"use server"

import { revalidatePath } from "next/cache"

import { requireSession } from "@/lib/auth/session"
import { logAudit } from "@/lib/data/audit"
import { createClient } from "@/lib/supabase/server"

export interface Result {
  ok: boolean
  error?: string
}

function refrescar() {
  revalidatePath("/", "layout")
}

export interface PrecioSede {
  /** El servicio o el combo al que pertenece el precio. */
  id: string
  branch_id: string
  price: number
}

/**
 * Guarda precios por sede: los de los servicios y los de los combos, en una
 * sola operación. Quién puede escribir lo decide la base (RLS): solo quien
 * administra la empresa.
 */
export async function guardarPreciosCda(
  companyId: string,
  servicios: PrecioSede[],
  combos: PrecioSede[],
): Promise<Result> {
  const session = await requireSession()
  const supabase = await createClient()

  if ([...servicios, ...combos].some((p) => !Number.isFinite(p.price) || p.price < 0)) {
    return { ok: false, error: "Un precio no puede ser negativo." }
  }

  if (servicios.length) {
    const { error } = await supabase.from("company_product_prices").upsert(
      servicios.map((p) => ({
        company_id: companyId,
        company_product_id: p.id,
        branch_id: p.branch_id,
        price: p.price,
        updated_by: session.profile.id,
      })),
    )
    if (error) return { ok: false, error: error.message }
  }
  if (combos.length) {
    const { error } = await supabase.from("company_combo_prices").upsert(
      combos.map((p) => ({
        company_id: companyId,
        combo_id: p.id,
        branch_id: p.branch_id,
        price: p.price,
        updated_by: session.profile.id,
      })),
    )
    if (error) return { ok: false, error: error.message }
  }

  await logAudit({
    action: "update",
    entity: "company_product_prices",
    entity_id: companyId,
    company_id: companyId,
    after: { servicios: servicios.length, combos: combos.length },
  })
  refrescar()
  return { ok: true }
}

export interface ComboInput {
  id?: string
  company_id: string
  name: string
  /** Los servicios que lo componen: al menos dos. */
  servicios: string[]
  active?: boolean
}

/** Alta o corrección de un combo con los servicios que lo componen. */
export async function guardarComboCda(input: ComboInput): Promise<Result> {
  const session = await requireSession()
  const supabase = await createClient()

  const nombre = input.name.trim()
  if (nombre.length < 3) return { ok: false, error: "El combo necesita un nombre." }
  const servicios = [...new Set(input.servicios)]
  if (servicios.length < 2) return { ok: false, error: "Un combo junta al menos dos servicios." }

  const { data, error } = await supabase
    .from("company_combos")
    .upsert({
      ...(input.id ? { id: input.id } : {}),
      company_id: input.company_id,
      name: nombre,
      active: input.active ?? true,
      ...(input.id ? { updated_by: session.profile.id } : { created_by: session.profile.id }),
    })
    .select("id")
    .single()
  if (error) {
    return {
      ok: false,
      error: /company_combos_nombre_idx|duplicate/.test(error.message)
        ? "Ya existe un combo con ese nombre."
        : error.message,
    }
  }

  // Reemplazo, no mezcla: son dos o tres filas y adivinar cuál sobra solo
  // abre la puerta a dejar un servicio huérfano en el combo.
  const { error: limpieza } = await supabase.from("company_combo_items").delete().eq("combo_id", data.id)
  if (limpieza) return { ok: false, error: limpieza.message }
  const { error: alta } = await supabase
    .from("company_combo_items")
    .insert(servicios.map((company_product_id) => ({ combo_id: data.id, company_product_id })))
  if (alta) return { ok: false, error: alta.message }

  await logAudit({
    action: input.id ? "update" : "create",
    entity: "company_combos",
    entity_id: data.id,
    company_id: input.company_id,
    after: { name: nombre, servicios: servicios.length },
  })
  refrescar()
  return { ok: true }
}

/** Un combo se archiva, no se borra: las ventas viejas lo siguen nombrando. */
export async function archivarComboCda(comboId: string, active: boolean): Promise<Result> {
  await requireSession()
  const supabase = await createClient()
  const { error } = await supabase.from("company_combos").update({ active }).eq("id", comboId)
  if (error) return { ok: false, error: error.message }
  refrescar()
  return { ok: true }
}
