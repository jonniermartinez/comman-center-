/**
 * Tipo de empresa: el formato que usan sus pantallas.
 *
 * Hasta la migración 069 todas las empresas eran escuelas de conducción. Una
 * empresa de servicio automotriz vende servicios para vehículos y necesita
 * otra venta (con vehículo y orden de servicio), otro dashboard (presencial y
 * digital por separado) y otra lectura de la pauta (solo lo digital).
 *
 * Regla de oro: **escuela es el camino de siempre**. Todo lo que es propio de
 * servicio automotriz vive detrás de `esAutomotriz(...)`; si el tipo viene
 * vacío o desconocido se trata como escuela, de modo que un dato mal cargado
 * nunca cambia el formato de una escuela.
 */

export const TIPOS_EMPRESA = [
  { code: "escuela", name: "Escuela de conducción" },
  { code: "servicio_automotriz", name: "Servicio automotriz" },
  { code: "cda", name: "Centro de Diagnóstico Automotor" },
] as const

export type TipoEmpresa = (typeof TIPOS_EMPRESA)[number]["code"]

/** Lo que no es exactamente `servicio_automotriz` o `cda` es escuela. */
export function normalizarTipo(tipo: string | null | undefined): TipoEmpresa {
  if (tipo === "servicio_automotriz") return "servicio_automotriz"
  if (tipo === "cda") return "cda"
  return "escuela"
}

export function esAutomotriz(tipo: string | null | undefined): boolean {
  return normalizarTipo(tipo) === "servicio_automotriz"
}

/**
 * Centro de Diagnóstico Automotor: un nicho propio, ni escuela ni servicio
 * automotriz. La venta se digita a mano (sin Kommo ni cotizador) y el dashboard
 * muestra solo la facturación y las ventas totales. `esAutomotriz` sigue siendo
 * solo de la clínica: un CDA nunca entra por esa rama.
 */
export function esCda(tipo: string | null | undefined): boolean {
  return normalizarTipo(tipo) === "cda"
}

export function nombreDeTipo(tipo: string | null | undefined): string {
  const t = normalizarTipo(tipo)
  return TIPOS_EMPRESA.find((x) => x.code === t)!.name
}

// ---------------------------------------------------------------------------
// Catálogos fijos de la venta automotriz.
//
// Son listas cerradas del negocio, no datos de cada empresa: cambian poco y
// cuando cambian es una decisión de la operación. Por eso viven en el código y
// no en la base.
// ---------------------------------------------------------------------------

/** Cómo se cierra el negocio. Se guarda en `sales.linea_negocio`. */
export const LINEAS_NEGOCIO = [
  { code: "contado", name: "Contado" },
  { code: "separado", name: "Separado" },
  { code: "credito", name: "Crédito" },
  { code: "financiera", name: "Financiera" },
] as const

/**
 * Estados de una venta automotriz, en el orden en que se muestran.
 * Anulado y En proceso son los mismos códigos del catálogo de siempre.
 */
export const ESTADOS_AUTOMOTRIZ = [
  "en_proceso",
  "entregado",
  "reproceso",
  "garantia",
  "anulado",
] as const

/**
 * Estados que no cuentan como venta: no entran a ventas, facturación ni ROAS.
 * Debe coincidir con `estado_cuenta_como_venta` en la base (069).
 */
export const ESTADOS_QUE_NO_CUENTAN = ["anulado", "reproceso"] as const

export const SERVICIOS_OBSEQUIO = [
  "Clear Lights",
  "Aromatización",
  "Restauración partes negras",
  "Hidratación motor",
] as const

export const SERVICIOS_PREMIUM = [
  "Cristalizado MAX",
  "Cristalizado PRO",
  "Mto post curado",
  "Paquete Completo",
] as const

export const MARCAS_VEHICULO = [
  "Chevrolet",
  "Mazda",
  "Toyota",
  "Renault",
  "Kia",
  "Hyundai",
  "Honda",
  "Volkswagen",
  "Ford",
  "Suzuki",
  "Mitsubishi",
  "Citroen",
  "Nissan",
  "Ssangyong",
  "Subaru",
  "Fiat",
  "Seat",
  "Daihatsu",
  "Dodge",
  "Cupra",
  "Mercedes Benz",
  "BMW",
  "Jeep",
  "Porsche",
  "Mini Cooper",
  "Audi",
  "Volvo",
  "Lexus",
  "Jaguar",
  "Land Rover",
  "BYD",
  "Foton",
  "Changan",
  "Great Wall",
  "JAC",
  "Chery",
] as const

/** Medios de pago que usa una empresa automotriz (los activa la migración 069). */
export const MEDIOS_PAGO_AUTOMOTRIZ = [
  "datafono",
  "efectivo",
  "transferencia",
  "sistecredito",
  "addi",
] as const

/** Estados de una venta de CDA: el servicio se presta en el momento o se anula. */
export const ESTADOS_CDA = ["en_proceso", "anulado"] as const

/** Medios de pago de un CDA (los activa la migración 071). */
export const MEDIOS_PAGO_CDA = [
  "efectivo",
  "tarjeta",
  "transferencia",
  "brilla",
  "addi",
  "sistecredito",
] as const

/**
 * Servicios que vende un CDA. Cada sede fija su precio al venderlos; acá solo
 * se nombran. `categoria` agrupa el SOAT aparte de la técnico-mecánica.
 */
export const SERVICIOS_CDA = [
  { name: "Técnico-mecánica de vehículos livianos", categoria: "tecnico_mecanica" },
  { name: "Técnico-mecánica de servicio público", categoria: "tecnico_mecanica" },
  { name: "Técnico-mecánica de vehículos pesados", categoria: "tecnico_mecanica" },
  { name: "Técnico-mecánica de moto", categoria: "tecnico_mecanica" },
  { name: "Revisión de vehículos eléctricos", categoria: "tecnico_mecanica" },
  { name: "Revisión de vehículos de enseñanza", categoria: "tecnico_mecanica" },
  { name: "SOAT", categoria: "soat" },
] as const
