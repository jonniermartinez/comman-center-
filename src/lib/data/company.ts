import "server-only"

import { hoyEnBogota } from "@/lib/mi-jornada"
import { createClient } from "@/lib/supabase/server"
import { ESTADOS_AUTOMOTRIZ, ESTADOS_CDA, esAutomotriz, esCda, normalizarTipo, type TipoEmpresa } from "@/lib/tipo-empresa"

export interface BonoAutorizado {
  id: string
  name: string
  amount: number
}

/** Un producto de la lista de precios de la empresa, con lo que se le puede rebajar. */
export interface ProductoVendible {
  id: string
  name: string
  price: number
  bonos: BonoAutorizado[]
}

export interface CompanyContext {
  id: string
  name: string
  slug: string
  /** Formato de la empresa (069). Todo lo propio de servicio automotriz cuelga de acá. */
  tipo: TipoEmpresa
  crm_label: string | null
  hora_entrada: string
  /** WhatsApp de atención de la oficina, si lo configuraron. */
  whatsapp: string | null
  domain: string | null
  branches: { id: string; name: string; is_primary: boolean }[]
  staff: { id: string; full_name: string }[]
  modules: string[]
  /** Puede registrar a nombre de cualquiera y corregir lo de los demás. */
  canManage: boolean
  /**
   * La persona del equipo que es el usuario en sesión, si está enlazada.
   *
   * Un comercial registra lo suyo; sin este enlace la cuenta existe pero el
   * sistema no sabe cuál de los 128 comerciales es, y no puede registrar nada
   * a su nombre.
   */
  myStaffId: string | null
  /**
   * La hora a la que se espera a quien está mirando: la suya si se la fijaron
   * en Equipo (058), o la de la empresa.
   */
  miHoraEntrada: string
  /**
   * Si quien mira administra la plataforma entera.
   *
   * Una venta guardada solo la corrige el super admin (039): el formulario
   * necesita saberlo para no ofrecer un lápiz que la base va a rechazar.
   */
  isSuperAdmin: boolean
  /**
   * Si quien mira puede corregir una venta ya guardada: el super admin, o un
   * coordinador al que se le encendió la casilla en esta empresa (062).
   */
  puedeEditarVentas: boolean
  /** Catálogos para los formularios de alta. */
  financiaciones: { code: string; name: string; es_mixta: boolean }[]
  /** La lista de precios de esta empresa. Es de donde sale el valor de una venta. */
  productosEmpresa: ProductoVendible[]
  traficos: { code: string; name: string }[]
  /** Canal por el que llegó el cliente (Facebook, WhatsApp, referido…). */
  canales: { code: string; name: string }[]
  /** Categoría del anuncio que lo trajo. */
  categorias: { code: string; name: string }[]
  /** Presencial o digital. Es lo que se cruza contra la gestión diaria. */
  tiposVenta: { code: string; name: string }[]
  centrosMedicos: { code: string; name: string }[]
  tiposId: { code: string; name: string }[]
  productos: { code: string; name: string }[]
  /**
   * Las escuelas de esta empresa (057), activas e inactivas. El formulario
   * solo ofrece las activas; las demás están para que una venta vieja siga
   * mostrando su nombre.
   */
  escuelas: { code: string; name: string; active: boolean }[]
  estados: { code: string; name: string }[]
  mediosPago: { code: string; name: string }[]
  conceptosCaja: { code: string; name: string }[]
}

/**
 * La empresa de la URL, con lo que necesita cualquier módulo.
 *
 * Devuelve null si no existe **o** si el usuario no tiene acceso: RLS no
 * distingue una cosa de la otra, y está bien que no lo haga —decir "existe pero
 * no puedes verla" ya es información—.
 */
export async function getCompanyContext(slug: string): Promise<CompanyContext | null> {
  const supabase = await createClient()

  const { data: company } = await supabase
    .from("companies")
    .select("id, name, slug, tipo, crm_label, hora_entrada, whatsapp, domain")
    .eq("slug", slug)
    .maybeSingle()

  if (!company) return null

  const [
    branches,
    staff,
    modules,
    sesion,
    superAdmin,
    puedeEditar,
    financiaciones,
    productosEmpresa,
    traficos,
    canales,
    categorias,
    tiposVenta,
    centrosMedicos,
    tiposId,
    productos,
    escuelas,
    estados,
    medios,
    conceptos,
  ] = await Promise.all([
    supabase
      .from("branches")
      .select("id, name, is_primary")
      .eq("company_id", company.id)
      .eq("status", "activa")
      .order("is_primary", { ascending: false })
      .order("name"),
    supabase
      .from("company_staff")
      .select("hora_entrada, staff(id, full_name, active)")
      .eq("company_id", company.id),
    supabase.from("company_modules").select("module_code").eq("company_id", company.id),
    supabase.rpc("can_manage_company", { target_company: company.id }),
    supabase.rpc("is_super_admin"),
    supabase.rpc("puede_editar_ventas", { target_company: company.id }),
    supabase.from("financing_types").select("code, name, es_mixta").order("sort_order"),
    supabase
      .from("company_products")
      .select("id, name, price, company_product_bonuses(id, name, amount, active, sort_order)")
      .eq("company_id", company.id)
      .eq("active", true)
      .order("sort_order")
      .order("name"),
    supabase.from("traffic_sources").select("code, name").order("sort_order"),
    supabase.from("channels").select("code, name").order("sort_order"),
    supabase.from("ad_categories").select("code, name").order("sort_order"),
    // El catálogo trae un código basura que se coló al importar; solo valen dos.
    supabase.from("sale_types").select("code, name").in("code", ["presencial", "digital"]).order("sort_order"),
    supabase.from("medical_centers").select("code, name").order("sort_order"),
    supabase.from("id_types").select("code, name").order("sort_order"),
    supabase.from("products").select("code, name").order("sort_order"),
    supabase
      .from("company_schools")
      .select("school_code, name, active")
      .eq("company_id", company.id)
      .order("name"),
    // Los estados que solo existen para un tipo de empresa (069) llevan marca:
    // una escuela ve los de siempre (sin marca) y nada más.
    supabase
      .from("sale_states")
      .select("code, name")
      .or(`solo_tipo.is.null,solo_tipo.eq.${normalizarTipo(company.tipo)}`)
      .order("sort_order"),
    supabase.from("payment_methods").select("code, name").order("sort_order"),
    supabase.from("cash_concepts").select("code, name").order("sort_order"),
  ])

  const {
    data: { user },
  } = await supabase.auth.getUser()
  const { data: yo } = user
    ? await supabase.from("staff").select("id").eq("profile_id", user.id).maybeSingle()
    : { data: null }

  // La hora de hoy: la del día de la semana si la tiene (064), si no la de
  // la persona y si no la de la empresa. El 1 es lunes, como en la base.
  const diaHoy = ((new Date(`${hoyEnBogota()}T12:00:00Z`).getUTCDay() + 6) % 7) + 1
  const { data: miDia } = yo
    ? await supabase
        .from("company_staff_horarios")
        .select("hora_entrada")
        .eq("company_id", company.id)
        .eq("staff_id", yo.id)
        .eq("dia", diaHoy)
        .maybeSingle()
    : { data: null }

  const automotriz = esAutomotriz(company.tipo)
  // Servicio automotriz usa sus cinco estados, en su orden; una escuela, el catálogo de siempre.
  // Un CDA usa solo En proceso y Anulado.
  const estadosEmpresa = esCda(company.tipo)
    ? ESTADOS_CDA.flatMap((code) => (estados.data ?? []).filter((e) => e.code === code))
    : automotriz
      ? ESTADOS_AUTOMOTRIZ.flatMap((code) => (estados.data ?? []).filter((e) => e.code === code))
      : (estados.data ?? [])

  return {
    ...company,
    tipo: normalizarTipo(company.tipo),
    branches: branches.data ?? [],
    staff: (staff.data ?? [])
      .map((r) => r.staff)
      .filter((s): s is { id: string; full_name: string; active: boolean } => !!s && s.active)
      .map((s) => ({ id: s.id, full_name: s.full_name }))
      .sort((a, b) => a.full_name.localeCompare(b.full_name)),
    modules: (modules.data ?? []).map((m) => m.module_code),
    canManage: Boolean(sesion.data),
    isSuperAdmin: Boolean(superAdmin.data),
    puedeEditarVentas: Boolean(puedeEditar.data),
    myStaffId: yo?.id ?? null,
    miHoraEntrada:
      miDia?.hora_entrada ??
      (staff.data ?? []).find((r) => r.staff?.id === yo?.id)?.hora_entrada ??
      company.hora_entrada,
    financiaciones: financiaciones.data ?? [],
    productosEmpresa: (productosEmpresa.data ?? []).map((p) => ({
      id: p.id,
      name: p.name,
      price: Number(p.price),
      bonos: (p.company_product_bonuses ?? [])
        .filter((b) => b.active)
        .sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name))
        .map((b) => ({ id: b.id, name: b.name, amount: Number(b.amount) })),
    })),
    traficos: traficos.data ?? [],
    canales: canales.data ?? [],
    categorias: categorias.data ?? [],
    tiposVenta: tiposVenta.data ?? [],
    centrosMedicos: centrosMedicos.data ?? [],
    tiposId: tiposId.data ?? [],
    productos: productos.data ?? [],
    escuelas: (escuelas.data ?? []).map((e) => ({
      code: e.school_code,
      name: e.name,
      active: e.active,
    })),
    estados: estadosEmpresa,
    mediosPago: medios.data ?? [],
    conceptosCaja: conceptos.data ?? [],
  }
}

/**
 * El nombre de un código de catálogo.
 *
 * Los registros guardan el código normalizado (`en_proceso`, `50_50`) porque es
 * estable y no cambia si alguien corrige una tilde. En pantalla eso no se
 * enseña: va el nombre del catálogo, que es como lo llama el equipo. Si el
 * código no está en el catálogo se muestra tal cual, que es más útil que dejar
 * la celda vacía.
 */
export function nombreDe(
  catalogo: { code: string; name: string }[],
  code: string | null | undefined,
): string {
  if (!code) return "—"
  return catalogo.find((c) => c.code === code)?.name ?? code
}

/** Conserva los filtros al cambiar de página. */
export function construirHref(
  base: string,
  params: Record<string, string | string[] | undefined>,
  page: number,
) {
  const next = new URLSearchParams()
  for (const [k, v] of Object.entries(params)) {
    if (typeof v === "string" && v) next.set(k, v)
  }
  if (page > 0) next.set("p", String(page))
  else next.delete("p")
  const q = next.toString()
  return q ? `${base}?${q}` : base
}
