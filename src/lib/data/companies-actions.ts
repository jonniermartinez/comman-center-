"use server"

import { revalidatePath } from "next/cache"

import { requireSession } from "@/lib/auth/session"
import { logAudit } from "@/lib/data/audit"
import { slugify } from "@/lib/format"
import { MEDIOS_PAGO_CDA, normalizarTipo, type TipoEmpresa } from "@/lib/tipo-empresa"
import { SERVICIOS_CDA } from "@/lib/cda"
import { esCodigoKpi } from "@/lib/indicadores"
import { createClient } from "@/lib/supabase/server"

export interface Result {
  ok: boolean
  error?: string
}

function refrescar() {
  revalidatePath("/", "layout")
}

/** Slug único: es la URL de la empresa, así que no puede chocar con otra. */
async function slugLibre(name: string): Promise<string> {
  const supabase = await createClient()
  const base = slugify(name) || "empresa"
  const { data } = await supabase.from("companies").select("slug").like("slug", `${base}%`)
  const usados = new Set((data ?? []).map((c) => c.slug))

  if (!usados.has(base)) return base
  let n = 2
  while (usados.has(`${base}-${n}`)) n++
  return `${base}-${n}`
}

export interface NewCompanyInput {
  name: string
  nit?: string
  city?: string
  department?: string
  accent_color: string
  crm_label?: string
  /** Escuela (por defecto), servicio automotriz o CDA. */
  tipo?: TipoEmpresa
  modules: string[]
  financing_codes: string[]
  payment_codes: string[]
  branches: { name: string; city?: string; department?: string }[]
}

/**
 * Alta de una empresa: datos, sedes, módulos y catálogos. El equipo se asigna
 * después desde la empresa, no aquí.
 *
 * No es transaccional —son varios INSERT contra PostgREST— así que si algo
 * falla a mitad se devuelve el error y la empresa queda creada pero incompleta.
 * Se puede terminar de configurar desde su pantalla de configuración.
 */
export async function createCompany(
  input: NewCompanyInput,
): Promise<Result & { slug?: string }> {
  const session = await requireSession()
  if (!session.isSuperAdmin) return { ok: false, error: "Solo el super admin crea empresas." }

  const supabase = await createClient()
  const name = input.name.trim()
  if (name.length < 2) return { ok: false, error: "El nombre es obligatorio." }

  const slug = await slugLibre(name)
  const tipo = normalizarTipo(input.tipo)

  const { data: company, error } = await supabase
    .from("companies")
    .insert({
      name,
      slug,
      nit: input.nit?.trim() || null,
      city: input.city?.trim() || null,
      department: input.department?.trim() || null,
      accent_color: input.accent_color,
      crm_label: input.crm_label?.trim() || name,
      tipo,
      created_by: session.profile.id,
    })
    .select("id, slug")
    .single()

  if (error || !company) return { ok: false, error: error?.message ?? "No se pudo crear." }

  // Una empresa nunca queda sin sede: si no se definió ninguna, se crea la principal.
  const sedes = input.branches.length
    ? input.branches
    : [{ name: "Sede principal", city: input.city, department: input.department }]

  const { error: errorSedes } = await supabase
    .from("branches")
    .insert(
      sedes.map((s, i) => ({
        company_id: company.id,
        name: s.name.trim() || `Sede ${i + 1}`,
        city: s.city?.trim() || null,
        department: s.department?.trim() || null,
        is_primary: i === 0,
        created_by: session.profile.id,
      })),
    )

  if (errorSedes) return { ok: false, error: errorSedes.message, slug: company.slug }

  const [modulos, financiaciones, medios] = await Promise.all([
    supabase.from("company_modules").insert(
      input.modules.map((module_code) => ({
        company_id: company.id,
        module_code,
        enabled_by: session.profile.id,
      })),
    ),
    supabase.from("company_financing_types").insert(
      input.financing_codes.map((financing_code, i) => ({
        company_id: company.id,
        financing_code,
        active: true,
        sort_order: i,
      })),
    ),
    supabase.from("company_payment_methods").insert(
      // Un CDA nace con sus seis medios de pago, sin que haya que elegirlos.
      (tipo === "cda" ? [...MEDIOS_PAGO_CDA] : input.payment_codes).map((method_code, i) => ({
        company_id: company.id,
        method_code,
        active: true,
        sort_order: i,
      })),
    ),
  ])

  const fallo = [modulos, financiaciones, medios].find((r) => r.error)
  if (fallo?.error) return { ok: false, error: fallo.error.message, slug: company.slug }

  // Un CDA nace con sus siete servicios, sin precio: cada sede fija el suyo.
  if (tipo === "cda") {
    const { error: errorServicios } = await supabase.from("company_products").insert(
      SERVICIOS_CDA.map((x, i) => ({
        company_id: company.id,
        name: x.nombre,
        price: 0,
        categoria: x.categoria,
        sort_order: i + 1,
        created_by: session.profile.id,
      })),
    )
    if (errorServicios) return { ok: false, error: errorServicios.message, slug: company.slug }
  }

  await logAudit({
    action: "create",
    entity: "companies",
    entity_id: company.id,
    company_id: company.id,
    after: { name, sedes: sedes.length, modulos: input.modules.length },
  })

  refrescar()
  return { ok: true, slug: company.slug }
}

export async function updateCompany(
  companyId: string,
  patch: {
    name?: string
    nit?: string | null
    city?: string | null
    department?: string | null
    accent_color?: string
    crm_label?: string | null
    domain?: string | null
    whatsapp?: string | null
    /** Solo el super admin lo cambia. */
    tipo?: TipoEmpresa
  },
): Promise<Result> {
  const session = await requireSession()
  const supabase = await createClient()

  if (patch.tipo !== undefined) {
    if (!session.isSuperAdmin) return { ok: false, error: "Solo el super admin cambia el tipo de empresa." }
    patch = { ...patch, tipo: normalizarTipo(patch.tipo) }
  }

  const { error } = await supabase.from("companies").update(patch).eq("id", companyId)
  if (error) return { ok: false, error: error.message }

  await logAudit({
    action: "update",
    entity: "companies",
    entity_id: companyId,
    company_id: companyId,
    after: patch,
  })

  refrescar()
  return { ok: true }
}

/** Las empresas se archivan, nunca se borran: el histórico debe sobrevivir. */
export async function archiveCompany(companyId: string, archivar: boolean): Promise<Result> {
  const session = await requireSession()
  if (!session.isSuperAdmin) return { ok: false, error: "Solo el super admin archiva empresas." }

  const supabase = await createClient()
  const { error } = await supabase
    .from("companies")
    .update(
      archivar
        ? { status: "archivada" as const, archived_at: new Date().toISOString() }
        : { status: "activa" as const, archived_at: null },
    )
    .eq("id", companyId)

  if (error) return { ok: false, error: error.message }

  await logAudit({
    action: archivar ? "archive" : "restore",
    entity: "companies",
    entity_id: companyId,
    company_id: companyId,
  })

  refrescar()
  return { ok: true }
}

export async function setCompanyModules(companyId: string, modules: string[]): Promise<Result> {
  const session = await requireSession()
  const supabase = await createClient()

  const { error: borrado } = await supabase
    .from("company_modules")
    .delete()
    .eq("company_id", companyId)
  if (borrado) return { ok: false, error: borrado.message }

  if (modules.length) {
    const { error } = await supabase.from("company_modules").insert(
      modules.map((module_code) => ({
        company_id: companyId,
        module_code,
        enabled_by: session.profile.id,
      })),
    )
    if (error) return { ok: false, error: error.message }
  }

  await logAudit({
    action: "update",
    entity: "company_modules",
    company_id: companyId,
    after: { modules },
  })

  refrescar()
  return { ok: true }
}

/**
 * Activa o desactiva financiaciones / medios de recaudo de la empresa.
 *
 * Las filas no se borran, se marcan inactivas: si un día vuelve a usarse una
 * financiación, los registros históricos que la referencian siguen teniendo
 * sentido.
 */
export async function setCompanyCatalog(
  companyId: string,
  kind: "financing" | "payment",
  activeCodes: string[],
): Promise<Result> {
  await requireSession()
  const supabase = await createClient()

  const tabla = kind === "financing" ? "company_financing_types" : "company_payment_methods"
  const catalogo = kind === "financing" ? "financing_types" : "payment_methods"
  const columna = kind === "financing" ? "financing_code" : "method_code"

  const { data: todos } = await supabase.from(catalogo).select("code, sort_order")

  const filas = (todos ?? []).map((c) => ({
    company_id: companyId,
    [columna]: c.code,
    active: activeCodes.includes(c.code),
    sort_order: c.sort_order,
  }))

  const { error } = await supabase
    .from(tabla)
    .upsert(filas as never, { onConflict: `company_id,${columna}` })
  if (error) return { ok: false, error: error.message }

  await logAudit({
    action: "update",
    entity: tabla,
    company_id: companyId,
    after: { activos: activeCodes },
  })

  refrescar()
  return { ok: true }
}

export interface CompanyDataCounts {
  sedes: number
  usuarios: number
  comerciales: number
  actividad: number
  ventas: number
  pagos: number
  caja: number
  agendas: number
  objetivos: number
}

/**
 * Qué se va a perder si se borra la empresa. Alimenta la confirmación.
 *
 * Devuelve el motivo cuando no hay conteo: la pantalla lo dice en vez de
 * quedarse contando para siempre, que es lo que pasaba mientras la función de
 * Postgres nombraba tablas del modelo viejo.
 */
export async function companyDataCounts(
  companyId: string,
): Promise<{ counts?: CompanyDataCounts; error?: string }> {
  const session = await requireSession()
  if (!session.isSuperAdmin) return { error: "Solo el super admin puede eliminar una empresa." }

  const supabase = await createClient()
  const { data, error } = await supabase.rpc("company_data_counts", {
    target_company: companyId,
  })
  if (error) return { error: error.message }
  if (!data) return { error: "La base no devolvió el conteo." }
  return { counts: data as unknown as CompanyDataCounts }
}

/**
 * Borrado definitivo: la empresa y todos sus datos.
 *
 * Es la excepción a la regla de que acá nada se borra, y por eso pide escribir
 * el nombre: no hay papelera ni deshacer. El camino normal sigue siendo
 * archivar, que conserva el histórico y se puede revertir.
 *
 * La verificación de super admin y el borrado en orden viven en la función
 * `delete_company_cascade` de Postgres: si esta acción se llamara por fuera de
 * la interfaz, la base niega igual.
 */
export async function deleteCompanyForever(
  companyId: string,
  confirmName: string,
): Promise<Result> {
  const session = await requireSession()
  if (!session.isSuperAdmin) {
    return { ok: false, error: "Solo el super admin puede eliminar una empresa." }
  }

  const supabase = await createClient()
  const { error } = await supabase.rpc("delete_company_cascade", {
    target_company: companyId,
    confirm_name: confirmName,
  })

  if (error) return { ok: false, error: error.message }

  refrescar()
  return { ok: true }
}

/**
 * Sube (o reemplaza) el logo de una empresa.
 *
 * El archivo va a `company-logos/<company_id>/…`. La primera carpeta de la ruta
 * es la que mira la política de Storage para decidir quién puede escribir, así
 * que la ruta no es una convención cosmética: es parte del permiso.
 *
 * El nombre lleva la marca de tiempo para que el navegador no siga mostrando el
 * logo anterior desde su caché.
 */
export async function uploadCompanyLogo(
  companyId: string,
  formData: FormData,
): Promise<Result & { url?: string }> {
  await requireSession()
  const archivo = formData.get("file")

  if (!(archivo instanceof File) || archivo.size === 0) {
    return { ok: false, error: "No se recibió ninguna imagen." }
  }
  if (archivo.size > 2 * 1024 * 1024) {
    return { ok: false, error: "La imagen pesa más de 2 MB." }
  }

  const supabase = await createClient()
  const extension = archivo.name.split(".").pop()?.toLowerCase() || "png"
  const ruta = `${companyId}/logo-${Date.now()}.${extension}`

  const { error: subida } = await supabase.storage
    .from("company-logos")
    .upload(ruta, archivo, { contentType: archivo.type, upsert: true })

  if (subida) return { ok: false, error: subida.message }

  const {
    data: { publicUrl },
  } = supabase.storage.from("company-logos").getPublicUrl(ruta)

  const { error } = await supabase
    .from("companies")
    .update({ logo_url: publicUrl })
    .eq("id", companyId)
  if (error) return { ok: false, error: error.message }

  await logAudit({
    action: "update",
    entity: "companies",
    entity_id: companyId,
    company_id: companyId,
    after: { logo_url: publicUrl },
  })

  refrescar()
  return { ok: true, url: publicUrl }
}

/** Quita el logo. La empresa vuelve a mostrarse con sus iniciales. */
export async function removeCompanyLogo(companyId: string): Promise<Result> {
  await requireSession()
  const supabase = await createClient()

  const { error } = await supabase
    .from("companies")
    .update({ logo_url: null })
    .eq("id", companyId)
  if (error) return { ok: false, error: error.message }

  // El archivo se deja en Storage: pesa poco y así se puede recuperar si alguien
  // lo quitó por error.
  await logAudit({
    action: "update",
    entity: "companies",
    entity_id: companyId,
    company_id: companyId,
    after: { logo_url: null },
  })

  refrescar()
  return { ok: true }
}

/**
 * Fija a mano los días hábiles de un mes: cuántos tiene y cuántos van.
 *
 * Contra los del mes se mide el absentismo —en julio fueron 21 y en un mes
 * con festivos pueden ser 19—, y con los dos se proyecta el cierre en
 * Objetivos. Solo se toca lo que venga en `cambios`; `null` borra ese número
 * y vuelve a contarse del calendario. Si no queda ninguno fijado, la fila se
 * va.
 */
export async function setBusinessDays(
  companyId: string,
  periodMonth: string,
  cambios: { dias?: number | null; transcurridos?: number | null },
): Promise<Result> {
  const session = await requireSession()
  const supabase = await createClient()

  for (const [campo, minimo] of [["dias", 1], ["transcurridos", 0]] as const) {
    const n = cambios[campo]
    if (n != null && (!Number.isInteger(n) || n < minimo || n > 31)) {
      return { ok: false, error: `Los días van de ${minimo} a 31.` }
    }
  }

  const { data: actual } = await supabase
    .from("company_business_days")
    .select("dias, transcurridos")
    .eq("company_id", companyId)
    .eq("period_month", periodMonth)
    .maybeSingle()

  const fila = {
    dias: cambios.dias !== undefined ? cambios.dias : (actual?.dias ?? null),
    transcurridos:
      cambios.transcurridos !== undefined ? cambios.transcurridos : (actual?.transcurridos ?? null),
  }

  if (fila.dias === null && fila.transcurridos === null) {
    const { error } = await supabase
      .from("company_business_days")
      .delete()
      .eq("company_id", companyId)
      .eq("period_month", periodMonth)
    if (error) return { ok: false, error: error.message }
  } else {
    const { data, error } = await supabase
      .from("company_business_days")
      .upsert(
        {
          company_id: companyId,
          period_month: periodMonth,
          ...fila,
          updated_by: session.profile.id,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "company_id,period_month" },
      )
      .select("company_id")
    if (error) {
      return {
        ok: false,
        error: /row-level security/.test(error.message)
          ? "Fijar los días hábiles requiere administrar la empresa."
          : error.message,
      }
    }
    if (!data?.length) return { ok: false, error: "Fijar los días hábiles requiere administrar la empresa." }
  }

  await logAudit({
    action: "update",
    entity: "company_business_days",
    entity_id: `${companyId}:${periodMonth}`,
    company_id: companyId,
    before: actual ?? undefined,
    after: fila,
  })

  refrescar()
  return { ok: true }
}

/**
 * La meta de un indicador del tablero para esta empresa.
 *
 * `meta` en 0 (o vacío) borra la fila y el indicador vuelve a la meta por
 * defecto del código. Los ratios llegan en fracción (0,7), las cantidades tal
 * cual (45); la tarjeta se encarga de la conversión.
 */
export async function setKpiTarget(
  companyId: string,
  kpiCode: string,
  meta: number,
): Promise<Result> {
  const session = await requireSession()
  const supabase = await createClient()

  if (!esCodigoKpi(kpiCode)) return { ok: false, error: "Ese indicador no existe." }
  if (!Number.isFinite(meta) || meta < 0) return { ok: false, error: "La meta no es un número válido." }

  if (meta === 0) {
    const { error } = await supabase
      .from("company_kpi_targets")
      .delete()
      .eq("company_id", companyId)
      .eq("kpi_code", kpiCode)
    if (error) return { ok: false, error: error.message }
  } else {
    const { error } = await supabase.from("company_kpi_targets").upsert(
      { company_id: companyId, kpi_code: kpiCode, meta, updated_by: session.profile.id },
      { onConflict: "company_id,kpi_code" },
    )
    if (error) return { ok: false, error: error.message }
  }

  await logAudit({
    action: "update",
    entity: "company_kpi_targets",
    entity_id: `${companyId}:${kpiCode}`,
    company_id: companyId,
    after: { meta },
  })

  refrescar()
  return { ok: true }
}

/**
 * Los dos datos de pauta que se digitan por mes: el presupuesto autorizado
 * (`presupuesto`) y lo que va realmente invertido (`monto`). La facturación y
 * las ventas ya están en la base. Cero borra el dato; si la fila se queda sin
 * ninguno de los dos, se borra entera y los indicadores vuelven a quedar vacíos.
 */
export async function setAdSpend(
  companyId: string,
  periodMonth: string,
  campo: "monto" | "presupuesto",
  valor: number,
): Promise<Result> {
  const session = await requireSession()
  const supabase = await createClient()

  if (campo !== "monto" && campo !== "presupuesto") return { ok: false, error: "El dato no es válido." }
  if (!Number.isFinite(valor) || valor < 0) return { ok: false, error: "El valor no es un número válido." }
  if (!/^\d{4}-\d{2}-01$/.test(periodMonth)) return { ok: false, error: "El mes no es válido." }

  const actual = await supabase
    .from("company_ad_spend")
    .select("monto, presupuesto")
    .eq("company_id", companyId)
    .eq("period_month", periodMonth)
    .maybeSingle()
  if (actual.error) return { ok: false, error: actual.error.message }

  const fila = {
    monto: actual.data?.monto ?? null,
    presupuesto: actual.data?.presupuesto ?? null,
    [campo]: valor === 0 ? null : valor,
  }

  if (fila.monto === null && fila.presupuesto === null) {
    const { error } = await supabase
      .from("company_ad_spend")
      .delete()
      .eq("company_id", companyId)
      .eq("period_month", periodMonth)
    if (error) return { ok: false, error: error.message }
  } else {
    const { error } = await supabase.from("company_ad_spend").upsert(
      { company_id: companyId, period_month: periodMonth, ...fila, updated_by: session.profile.id },
      { onConflict: "company_id,period_month" },
    )
    if (error) return { ok: false, error: error.message }
  }

  await logAudit({
    action: "update",
    entity: "company_ad_spend",
    entity_id: `${companyId}:${periodMonth}`,
    company_id: companyId,
    after: fila,
  })

  refrescar()
  return { ok: true }
}

/** Las escuelas de una empresa, para administrarlas en Configuración. */
export async function listCompanySchools(
  companyId: string,
): Promise<{ code: string; name: string; active: boolean }[]> {
  await requireSession()
  const supabase = await createClient()
  const { data } = await supabase
    .from("company_schools")
    .select("school_code, name, active")
    .eq("company_id", companyId)
    .order("name")
  return (data ?? []).map((e) => ({ code: e.school_code, name: e.name, active: e.active }))
}

/**
 * Agrega una escuela a la lista de la empresa.
 *
 * Entra por una función de la base porque son dos escrituras que van juntas:
 * el código en el catálogo global, que es al que apuntan las ventas, y la
 * fila de la empresa. Si la escuela ya estaba apagada, la vuelve a encender.
 */
export async function addCompanySchool(companyId: string, name: string): Promise<Result> {
  await requireSession()
  const supabase = await createClient()

  const { error } = await supabase.rpc("company_school_add", {
    p_company: companyId,
    p_name: name,
  })
  if (error) return { ok: false, error: error.message }

  await logAudit({
    action: "create",
    entity: "company_schools",
    entity_id: `${companyId}:${name.trim()}`,
    company_id: companyId,
    after: { name: name.trim() },
  })

  refrescar()
  return { ok: true }
}

/**
 * Enciende o apaga una escuela de la empresa. No se borra: las ventas que ya
 * la tienen la siguen nombrando, solo deja de ofrecerse en las nuevas.
 */
export async function setCompanySchoolActive(
  companyId: string,
  code: string,
  active: boolean,
): Promise<Result> {
  const session = await requireSession()
  const supabase = await createClient()

  const { data, error } = await supabase
    .from("company_schools")
    .update({ active, updated_by: session.profile.id })
    .eq("company_id", companyId)
    .eq("school_code", code)
    .select("school_code")
  if (error) return { ok: false, error: error.message }
  if (!data?.length) return { ok: false, error: "No tienes permiso para cambiar las escuelas." }

  await logAudit({
    action: "update",
    entity: "company_schools",
    entity_id: `${companyId}:${code}`,
    company_id: companyId,
    after: { active },
  })

  refrescar()
  return { ok: true }
}
