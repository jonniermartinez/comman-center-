/**
 * Centro de Diagnóstico Automotor (CDA): constantes compartidas.
 *
 * Un CDA es un nicho propio, separado de las escuelas y del servicio
 * automotriz de Clínica del Rayón. Todo lo que vive acá solo lo usan las
 * empresas con `tipo = 'cda'`.
 */

export type CategoriaCda = "soat" | "tecnico_mecanica"

/**
 * Los servicios con los que nace un CDA. No llevan precio: cada sede maneja el
 * suyo (`company_product_prices`). La categoría decide en qué fila del tablero
 * cuenta cada venta; las revisiones cuentan como técnico-mecánica.
 */
export const SERVICIOS_CDA: { nombre: string; categoria: CategoriaCda }[] = [
  { nombre: "Técnico-mecánica de vehículos livianos", categoria: "tecnico_mecanica" },
  { nombre: "Técnico-mecánica de servicio público", categoria: "tecnico_mecanica" },
  { nombre: "Técnico-mecánica de vehículos pesados", categoria: "tecnico_mecanica" },
  { nombre: "Técnico-mecánica de moto", categoria: "tecnico_mecanica" },
  { nombre: "Revisión de vehículos eléctricos", categoria: "tecnico_mecanica" },
  { nombre: "Revisión de vehículos de enseñanza", categoria: "tecnico_mecanica" },
  { nombre: "SOAT", categoria: "soat" },
]

export const NOMBRE_CATEGORIA_CDA: Record<CategoriaCda, string> = {
  soat: "SOAT",
  tecnico_mecanica: "Técnico-mecánica",
}

/** Un servicio del catálogo de un CDA con el precio que tiene en cada sede. */
export interface ServicioCda {
  id: string
  name: string
  categoria: CategoriaCda | null
  active: boolean
  /** branch_id → precio. Una sede sin entrada no tiene precio todavía. */
  precios: Record<string, number>
}

/** Un combo: los servicios que lo componen y su valor de venta en cada sede. */
export interface ComboCda {
  id: string
  name: string
  active: boolean
  servicios: { id: string; name: string }[]
  precios: Record<string, number>
}

export interface CatalogoCda {
  servicios: ServicioCda[]
  combos: ComboCda[]
}
