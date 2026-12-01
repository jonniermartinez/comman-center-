-- ============================================================
-- Command Center · 071 · Centro de Diagnóstico Automotor (CDA)
--
-- Un CDA es un tipo de empresa propio: no es una escuela de conducción ni el
-- servicio automotriz de Clínica del Rayón (069). Vende técnico-mecánica,
-- revisiones y SOAT, y los comerciales digitan la venta a mano: sin Kommo, sin
-- cotizador, sin integraciones.
--
-- Esta migración SOLO AGREGA y es idempotente: se puede correr de nuevo sin
-- cambiar nada de lo que usan las escuelas o la clínica.
--
--   1. companies.tipo acepta 'cda'.
--   2. company_products.categoria (soat | tecnico_mecanica), solo para CDA.
--   3. Medio de pago Tarjeta.
--   4. Vista v_cda_totales: ventas y facturación por sede y mes, para el
--      dashboard de CDA (facturación total y ventas total).
--   5. Datos de Cda Grupo Sport: tipo, siete servicios y seis medios de pago.
--      Las sedes ya están registradas.
-- ============================================================

-- 1 · Tipo de empresa
alter table companies drop constraint if exists companies_tipo_check;
alter table companies
  add constraint companies_tipo_check check (tipo in ('escuela', 'servicio_automotriz', 'cda'));

-- 2 · Categoría del servicio
alter table company_products add column if not exists categoria text;
alter table company_products drop constraint if exists company_products_categoria_check;
alter table company_products
  add constraint company_products_categoria_check
  check (categoria is null or categoria in ('soat', 'tecnico_mecanica'));
comment on column company_products.categoria is
  'Solo CDA: soat o tecnico_mecanica (las revisiones cuentan como técnico-mecánica).';

-- 3 · Medio de pago nuevo: Tarjeta
insert into payment_methods (code, name, sort_order) values ('tarjeta', 'Tarjeta', 6)
on conflict (code) do nothing;

-- 4 · Vista del dashboard de CDA
--
-- Una fila por sede y mes. El consolidado de la empresa es la suma de las
-- sedes: no se calcula aparte. Una venta anulada no cuenta
-- (estado_cuenta_como_venta, 069).
create or replace view v_cda_totales with (security_invoker = true) as
select s.company_id, s.branch_id, s.period_month,
       count(*)::bigint as ventas,
       coalesce(sum(s.valor_final), 0)::numeric as facturacion
  from sales s
 where s.archived_at is null and estado_cuenta_como_venta(s.state_code)
 group by s.company_id, s.branch_id, s.period_month;

-- 5 · Cda Grupo Sport
update companies set tipo = 'cda' where slug = 'cda-grupo-sport';

-- Medios de pago: solo los seis autorizados. Los demás se apagan, no se borran.
insert into company_payment_methods (company_id, method_code, active, sort_order)
select c.id, 'tarjeta', true, 2 from companies c where c.slug = 'cda-grupo-sport'
on conflict (company_id, method_code) do nothing;

update company_payment_methods cpm
   set active = cpm.method_code in ('efectivo', 'tarjeta', 'transferencia', 'brilla', 'addi', 'sistecredito'),
       sort_order = case cpm.method_code
         when 'efectivo' then 1 when 'tarjeta' then 2 when 'transferencia' then 3
         when 'brilla' then 4 when 'addi' then 5 when 'sistecredito' then 6 else cpm.sort_order end
  from companies c
 where c.id = cpm.company_id and c.slug = 'cda-grupo-sport';

-- Servicios: sin precio, cada sede fija el suyo al vender.
insert into company_products (company_id, name, price, is_renovacion, sort_order, categoria)
select c.id, s.nombre, 0, false, s.orden, s.categoria
  from companies c
 cross join (values
   ('Técnico-mecánica de vehículos livianos', 1, 'tecnico_mecanica'),
   ('Técnico-mecánica de servicio público', 2, 'tecnico_mecanica'),
   ('Técnico-mecánica de vehículos pesados', 3, 'tecnico_mecanica'),
   ('Técnico-mecánica de moto', 4, 'tecnico_mecanica'),
   ('Revisión de vehículos eléctricos', 5, 'tecnico_mecanica'),
   ('Revisión de vehículos de enseñanza', 6, 'tecnico_mecanica'),
   ('SOAT', 7, 'soat')
 ) as s(nombre, orden, categoria)
 where c.slug = 'cda-grupo-sport'
   and not exists (select 1 from company_products p where p.company_id = c.id and lower(p.name) = lower(s.nombre));
