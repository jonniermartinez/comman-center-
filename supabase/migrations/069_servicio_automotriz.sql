-- ============================================================
-- Command Center · 069 · Empresas de servicio automotriz
--
-- Hasta hoy todas las empresas eran escuelas de conducción. Clínica del Rayón
-- vende servicios para vehículos (polarizado, PPF, cristalizado…) y necesita
-- otro formato: la venta lleva vehículo y orden de servicio, no licencias; el
-- dashboard separa lo presencial de lo digital; y la pauta se mide solo con lo
-- digital.
--
-- Principio de esta migración: SOLO AGREGA. Nada de lo que usan las escuelas se
-- renombra, se borra ni cambia de significado:
--
--   * `companies.tipo` nace en 'escuela' para todas las que ya existen.
--   * Las columnas nuevas de `sales` son opcionales: las ventas de las escuelas
--     las dejan en null.
--   * Los estados y las métricas nuevas llevan marca de tipo; las escuelas no
--     los ven.
--   * Las vistas existentes no se tocan. Las nuevas se llaman `*_tipo` / `*_auto`.
--
-- Qué hace:
--   1. companies.tipo ('escuela' | 'servicio_automotriz').
--   2. Campos nuevos de la venta automotriz.
--   3. Estados de venta propios de la clínica (sale_states.solo_tipo).
--   4. Metas propias: ventas, facturación y recaudo por presencial / digital.
--   5. Vistas: totales por tipo de venta, ventas por línea de negocio y
--      avance de objetivos.
--   6. Datos de Clínica del Rayón: tipo, catálogo de servicios y medios de pago.
-- ============================================================

-- ------------------------------------------------------------
-- 1 · Tipo de empresa
-- ------------------------------------------------------------
alter table companies add column if not exists tipo text not null default 'escuela';

alter table companies drop constraint if exists companies_tipo_check;
alter table companies
  add constraint companies_tipo_check check (tipo in ('escuela', 'servicio_automotriz'));

comment on column companies.tipo is
  'Formato de la empresa: escuela (conducción) o servicio_automotriz. Decide qué pantallas y cálculos usa. Solo lo cambia el super admin (companies_update).';

-- ------------------------------------------------------------
-- 2 · La venta automotriz
--
-- Lo que ya existe se reutiliza: el cliente va en licencia_* (tipo, documento,
-- nombre, celular), el responsable en staff_id, presencial/digital en
-- sale_type_code, el estado en state_code, los valores en valor_inicial /
-- adicion / descuento / valor_final, y id_asociado / id_referido / observacion.
-- Lo que no existe se agrega, siempre opcional.
-- ------------------------------------------------------------
alter table sales
  add column if not exists fecha_entrega date,
  add column if not exists orden_servicio text,
  add column if not exists marca text,
  add column if not exists modelo text,
  add column if not exists placa text,
  add column if not exists color text,
  add column if not exists servicio_detalle text,
  add column if not exists linea_negocio text,
  add column if not exists servicios_obsequio text[],
  add column if not exists servicios_premium text[],
  add column if not exists posible_adicion text;

alter table sales drop constraint if exists sales_linea_negocio_check;
alter table sales
  add constraint sales_linea_negocio_check
  check (linea_negocio is null or linea_negocio in ('contado', 'separado', 'credito', 'financiera'));

comment on column sales.linea_negocio is 'Solo servicio automotriz: contado, separado, credito o financiera.';
comment on column sales.orden_servicio is 'Solo servicio automotriz: número de la orden de servicio.';

-- ------------------------------------------------------------
-- 3 · Estados de venta de la clínica
--
-- sale_states es un catálogo global. `solo_tipo` marca los estados que solo
-- existen para un tipo de empresa; null = valen para todas (los de hoy).
-- Anulado y En Proceso ya existen y los comparten.
-- ------------------------------------------------------------
alter table sale_states add column if not exists solo_tipo text;

insert into sale_states (code, name, sort_order, solo_tipo)
values
  ('entregado', 'Entregado', 10, 'servicio_automotriz'),
  ('reproceso', 'Reproceso', 11, 'servicio_automotriz'),
  ('garantia',  'Garantía',  12, 'servicio_automotriz')
on conflict (code) do nothing;

-- ------------------------------------------------------------
-- 4 · Metas por canal de venta
--
-- Las escuelas siguen con sus cuatro métricas. La clínica fija meta de ventas,
-- facturación y recaudo por separado para presencial y digital.
-- ------------------------------------------------------------
insert into metrics (code, name, unit, sort_order)
values
  ('ventas_presencial',      'Ventas mensuales · punto físico',      'cantidad', 21),
  ('ventas_digital',         'Ventas mensuales · digital',           'cantidad', 22),
  ('facturacion_presencial', 'Facturación mensual · punto físico', 'moneda',   23),
  ('facturacion_digital',    'Facturación mensual · digital',      'moneda',   24),
  ('recaudo_presencial',     'Recaudo · punto físico',     'moneda',   25),
  ('recaudo_digital',        'Recaudo · digital',          'moneda',   26)
on conflict (code) do nothing;

-- ------------------------------------------------------------
-- 5 · Vistas
-- ------------------------------------------------------------

-- Lo que NO cuenta como venta en una empresa automotriz: las anuladas y las
-- que se rehacen (reproceso). Una sola definición, para que todas las cifras
-- coincidan. Si mañana la garantía también deja de contar, se cambia acá.
create or replace function estado_cuenta_como_venta(estado text)
returns boolean
language sql
immutable
as $$ select coalesce(estado, '') not in ('anulado', 'reproceso') $$;

-- Ventas, facturación y recaudo del mes por tipo de venta (presencial /
-- digital / sin_tipo). Facturación = valor final, igual que v_monthly_totals.
-- El recaudo es el de los pagos del mes, atribuido al tipo de la venta a la
-- que pertenece cada pago.
create or replace view v_monthly_totals_tipo
with (security_invoker = true) as
with ventas as (
  select s.company_id,
         s.period_month,
         coalesce(s.sale_type_code, 'sin_tipo') as tipo_venta,
         count(*) as ventas_mes,
         sum(s.valor_final) as facturacion_mes
    from sales s
   where s.archived_at is null
     and estado_cuenta_como_venta(s.state_code)
   group by 1, 2, 3
), recaudo as (
  select p.company_id,
         p.period_month,
         coalesce(s.sale_type_code, 'sin_tipo') as tipo_venta,
         sum(p.amount) as recaudo_mes
    from payments p
    left join sales s on s.id = p.sale_id
   where p.archived_at is null
   group by 1, 2, 3
)
select coalesce(v.company_id, r.company_id) as company_id,
       coalesce(v.period_month, r.period_month) as period_month,
       coalesce(v.tipo_venta, r.tipo_venta) as tipo_venta,
       coalesce(v.ventas_mes, 0)::bigint as ventas_mes,
       coalesce(v.facturacion_mes, 0)::numeric as facturacion_mes,
       coalesce(r.recaudo_mes, 0)::numeric as recaudo_mes
  from ventas v
  full join recaudo r
    on r.company_id = v.company_id
   and r.period_month = v.period_month
   and r.tipo_venta = v.tipo_venta;

-- Ventas del mes por línea de negocio (contado, separado, crédito, financiera).
create or replace view v_monthly_sales_by_linea
with (security_invoker = true) as
select s.company_id,
       s.period_month,
       s.linea_negocio,
       count(*) as ventas,
       sum(s.valor_final) as facturacion
  from sales s
 where s.archived_at is null
   and estado_cuenta_como_venta(s.state_code)
 group by 1, 2, 3;

-- Avance de objetivos de una empresa automotriz: lo mismo que
-- v_objective_progress más las seis metas por canal. v_objective_progress no
-- se toca: acá se le suman las filas nuevas.
create or replace view v_objective_progress_auto
with (security_invoker = true) as
select * from v_objective_progress
 where metric_code not in (
   'ventas_presencial', 'ventas_digital',
   'facturacion_presencial', 'facturacion_digital',
   'recaudo_presencial', 'recaudo_digital'
 )
union all
select o.company_id,
       o.period_month,
       o.metric_code,
       m.name as metric_name,
       m.unit,
       o.user_id,
       o.target_value,
       coalesce(r.real_value, 0::numeric) as real_value,
       safe_ratio(coalesce(r.real_value, 0::numeric), o.target_value) as cumplimiento
  from objectives o
  join metrics m on m.code = o.metric_code
  left join (
    select company_id, period_month, 'ventas_' || tipo_venta as metric_code, ventas_mes::numeric as real_value
      from v_monthly_totals_tipo where tipo_venta in ('presencial', 'digital')
    union all
    select company_id, period_month, 'facturacion_' || tipo_venta, facturacion_mes
      from v_monthly_totals_tipo where tipo_venta in ('presencial', 'digital')
    union all
    select company_id, period_month, 'recaudo_' || tipo_venta, recaudo_mes
      from v_monthly_totals_tipo where tipo_venta in ('presencial', 'digital')
  ) r
    on r.company_id = o.company_id
   and r.period_month = o.period_month
   and r.metric_code = o.metric_code
 where o.metric_code in (
   'ventas_presencial', 'ventas_digital',
   'facturacion_presencial', 'facturacion_digital',
   'recaudo_presencial', 'recaudo_digital'
 );

-- ------------------------------------------------------------
-- 6 · Clínica del Rayón
-- ------------------------------------------------------------
update companies set tipo = 'servicio_automotriz' where slug = 'clinica-del-rayon';

-- Catálogo de servicios. El precio queda en 0: sale de la orden de servicio o
-- del cotizador, y mientras sea 0 el valor de cada venta se digita.
insert into company_products (company_id, name, price, sort_order)
select c.id, s.nombre, 0, s.orden
  from companies c
 cross join (values
   ('Ajuste de Ruidos', 1),
   ('Cojinería', 2),
   ('Completo', 3),
   ('Cristalizado', 4),
   ('Dents', 5),
   ('Difuminado', 6),
   ('Película de seguridad', 7),
   ('Polarizado', 8),
   ('PPF', 9),
   ('Tungsten Ceramic', 10),
   ('Lámina y Pintura', 11),
   ('Otros Servicios', 12),
   ('Mantenimiento', 13),
   ('Mto Tungsten', 14),
   ('Mto Comp', 15),
   ('Mto Ext', 16)
 ) as s(nombre, orden)
 where c.slug = 'clinica-del-rayon'
   and not exists (
     select 1 from company_products p where p.company_id = c.id and p.name = s.nombre
   );

-- Medios de pago de la clínica: solo los cinco que usa. Los demás se apagan,
-- no se borran. Los que falten en el catálogo de la empresa se agregan.
update company_payment_methods cpm
   set active = false
  from companies c
 where c.id = cpm.company_id
   and c.slug = 'clinica-del-rayon'
   and cpm.method_code not in ('datafono', 'efectivo', 'transferencia', 'sistecredito', 'addi');

insert into company_payment_methods (company_id, method_code, active, sort_order)
select c.id, m.code, true, m.orden
  from companies c
 cross join (values
   ('datafono', 1), ('efectivo', 2), ('transferencia', 3), ('sistecredito', 4), ('addi', 5)
 ) as m(code, orden)
 where c.slug = 'clinica-del-rayon'
on conflict (company_id, method_code) do update
   set active = true, sort_order = excluded.sort_order;
