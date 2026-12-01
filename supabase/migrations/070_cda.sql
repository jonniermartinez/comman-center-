-- ============================================================
-- Command Center · 070 · Centro de Diagnóstico Automotor (CDA)
--
-- Un CDA es un nicho propio: no es una escuela de conducción ni el servicio
-- automotriz de Clínica del Rayón (069). Vende técnico-mecánica, revisiones y
-- SOAT, solos o en combo, y cada sede maneja sus precios.
--
-- Principio de esta migración: SOLO AGREGA. Nada de lo que usan las escuelas o
-- la clínica se renombra, se borra ni cambia de significado:
--
--   * `companies.tipo` acepta un valor más: 'cda'.
--   * Las columnas nuevas (sedes, categoría del servicio, combo de la venta)
--     son opcionales: las demás empresas las dejan en null.
--   * Las tablas y la vista son nuevas y solo las lee el código de CDA.
--
-- Qué hace:
--   1. companies.tipo ('escuela' | 'servicio_automotriz' | 'cda').
--   2. Responsable, celular y dirección de cada sede.
--   3. Precio de cada servicio por sede.
--   4. Combos (solo empresas tipo cda) con sus servicios y su valor por sede.
--   5. sales.combo_id y company_products.categoria.
--   6. Vista v_cda_mensual: SOAT, técnico-mecánica, combos, facturación y
--      recaudo por sede y mes.
--   7. Datos de Cda Grupo Sport.
-- ============================================================

-- ------------------------------------------------------------
-- 1 · Tipo de empresa
-- ------------------------------------------------------------
alter table companies drop constraint if exists companies_tipo_check;
alter table companies
  add constraint companies_tipo_check check (tipo in ('escuela', 'servicio_automotriz', 'cda'));

-- ------------------------------------------------------------
-- 2 · Datos de contacto de la sede
-- ------------------------------------------------------------
alter table branches
  add column if not exists responsable text,
  add column if not exists celular text,
  add column if not exists direccion text;

-- ------------------------------------------------------------
-- 3 · Precio de cada servicio por sede
-- ------------------------------------------------------------
create table if not exists company_product_prices (
  company_product_id uuid not null references company_products(id) on delete cascade,
  branch_id uuid not null references branches(id) on delete restrict,
  company_id uuid not null references companies(id) on delete cascade,
  price numeric not null check (price >= 0),
  updated_by uuid references profiles(id),
  updated_at timestamptz not null default now(),
  primary key (company_product_id, branch_id)
);
create index if not exists company_product_prices_company_idx
  on company_product_prices (company_id, branch_id);
alter table company_product_prices enable row level security;

drop policy if exists company_product_prices_select on company_product_prices;
create policy company_product_prices_select on company_product_prices
  for select using (company_id in (select my_company_ids()));
drop policy if exists company_product_prices_write on company_product_prices;
create policy company_product_prices_write on company_product_prices
  for all using (company_id in (select empresas_que_gestiono()))
  with check (company_id in (select empresas_que_gestiono()));

drop trigger if exists company_product_prices_set_updated_at on company_product_prices;
create trigger company_product_prices_set_updated_at
  before update on company_product_prices
  for each row execute function set_updated_at();

-- ------------------------------------------------------------
-- 4 · Combos: solo existen en empresas tipo cda
-- ------------------------------------------------------------
create or replace function exigir_empresa_cda() returns trigger
language plpgsql as $$
begin
  if not exists (select 1 from companies where id = new.company_id and tipo = 'cda') then
    raise exception 'Los combos solo aplican a empresas de tipo CDA (Centro de Diagnóstico Automotor)';
  end if;
  return new;
end $$;

create table if not exists company_combos (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  name text not null,
  active boolean not null default true,
  sort_order integer not null default 0,
  created_by uuid references profiles(id),
  created_at timestamptz not null default now(),
  updated_by uuid references profiles(id),
  updated_at timestamptz not null default now()
);
create unique index if not exists company_combos_nombre_idx
  on company_combos (company_id, lower(name));

drop trigger if exists company_combos_solo_cda on company_combos;
create trigger company_combos_solo_cda
  before insert or update of company_id on company_combos
  for each row execute function exigir_empresa_cda();
drop trigger if exists company_combos_set_updated_at on company_combos;
create trigger company_combos_set_updated_at
  before update on company_combos
  for each row execute function set_updated_at();

create table if not exists company_combo_items (
  combo_id uuid not null references company_combos(id) on delete cascade,
  company_product_id uuid not null references company_products(id) on delete restrict,
  primary key (combo_id, company_product_id)
);

create table if not exists company_combo_prices (
  combo_id uuid not null references company_combos(id) on delete cascade,
  branch_id uuid not null references branches(id) on delete restrict,
  company_id uuid not null references companies(id) on delete cascade,
  price numeric not null check (price >= 0),
  updated_by uuid references profiles(id),
  updated_at timestamptz not null default now(),
  primary key (combo_id, branch_id)
);

alter table company_combos enable row level security;
alter table company_combo_items enable row level security;
alter table company_combo_prices enable row level security;

drop policy if exists company_combos_select on company_combos;
create policy company_combos_select on company_combos
  for select using (company_id in (select my_company_ids()));
drop policy if exists company_combos_write on company_combos;
create policy company_combos_write on company_combos
  for all using (company_id in (select empresas_que_gestiono()))
  with check (company_id in (select empresas_que_gestiono()));

drop policy if exists company_combo_items_select on company_combo_items;
create policy company_combo_items_select on company_combo_items
  for select using (combo_id in (select id from company_combos));
drop policy if exists company_combo_items_write on company_combo_items;
create policy company_combo_items_write on company_combo_items
  for all using (combo_id in (select id from company_combos where company_id in (select empresas_que_gestiono())))
  with check (combo_id in (select id from company_combos where company_id in (select empresas_que_gestiono())));

drop policy if exists company_combo_prices_select on company_combo_prices;
create policy company_combo_prices_select on company_combo_prices
  for select using (company_id in (select my_company_ids()));
drop policy if exists company_combo_prices_write on company_combo_prices;
create policy company_combo_prices_write on company_combo_prices
  for all using (company_id in (select empresas_que_gestiono()))
  with check (company_id in (select empresas_que_gestiono()));

-- ------------------------------------------------------------
-- 5 · La venta identifica el combo; el servicio, su categoría
-- ------------------------------------------------------------
alter table sales add column if not exists combo_id uuid references company_combos(id);
create index if not exists sales_combo_idx on sales (combo_id) where combo_id is not null;

alter table company_products add column if not exists categoria text;
alter table company_products drop constraint if exists company_products_categoria_check;
alter table company_products
  add constraint company_products_categoria_check
  check (categoria is null or categoria in ('soat', 'tecnico_mecanica'));
comment on column company_products.categoria is
  'Solo CDA: soat o tecnico_mecanica (las revisiones cuentan como técnico-mecánica). Alimenta v_cda_mensual.';

-- ------------------------------------------------------------
-- 6 · Vista del dashboard de CDA
--
-- Una fila por sede y mes. La cantidad y la facturación de SOAT, técnico-
-- mecánica y combos, la facturación total y el recaudo. El consolidado de la
-- empresa es la suma de las sedes: no se calcula aparte. Una venta anulada o
-- en reproceso no cuenta (estado_cuenta_como_venta, 069).
-- ------------------------------------------------------------
create or replace view v_cda_mensual with (security_invoker = true) as
with v as (
  select s.company_id, s.branch_id, s.period_month,
         count(*) filter (where s.combo_id is null and cp.categoria = 'soat') as soat_cant,
         coalesce(sum(s.valor_final) filter (where s.combo_id is null and cp.categoria = 'soat'), 0) as soat_fact,
         count(*) filter (where s.combo_id is null and cp.categoria = 'tecnico_mecanica') as tm_cant,
         coalesce(sum(s.valor_final) filter (where s.combo_id is null and cp.categoria = 'tecnico_mecanica'), 0) as tm_fact,
         count(*) filter (where s.combo_id is not null) as combo_cant,
         coalesce(sum(s.valor_final) filter (where s.combo_id is not null), 0) as combo_fact,
         count(*) as ventas,
         coalesce(sum(s.valor_final), 0) as facturacion
    from sales s
    left join company_products cp on cp.id = s.company_product_id
   where s.archived_at is null and estado_cuenta_como_venta(s.state_code)
   group by 1, 2, 3
), r as (
  select p.company_id, p.branch_id, p.period_month, coalesce(sum(p.amount), 0) as recaudo
    from payments p where p.archived_at is null group by 1, 2, 3
)
select coalesce(v.company_id, r.company_id) as company_id,
       coalesce(v.branch_id, r.branch_id) as branch_id,
       coalesce(v.period_month, r.period_month) as period_month,
       coalesce(v.soat_cant, 0)::bigint as soat_cant, coalesce(v.soat_fact, 0)::numeric as soat_fact,
       coalesce(v.tm_cant, 0)::bigint as tm_cant, coalesce(v.tm_fact, 0)::numeric as tm_fact,
       coalesce(v.combo_cant, 0)::bigint as combo_cant, coalesce(v.combo_fact, 0)::numeric as combo_fact,
       coalesce(v.ventas, 0)::bigint as ventas, coalesce(v.facturacion, 0)::numeric as facturacion,
       coalesce(r.recaudo, 0)::numeric as recaudo
  from v full join r
    on r.company_id = v.company_id and r.branch_id = v.branch_id and r.period_month = v.period_month;

-- ------------------------------------------------------------
-- 7 · Cda Grupo Sport
-- ------------------------------------------------------------
update companies set tipo = 'cda' where slug = 'cda-grupo-sport';

-- Medio de pago nuevo: Tarjeta.
insert into payment_methods (code, name, sort_order) values ('tarjeta', 'Tarjeta', 6)
on conflict (code) do nothing;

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

-- Sedes: las siete, con su nombre, responsable, celular y dirección. Las que no
-- pertenecen al grupo se archivan, no se borran. La principal pasa a CDA 1 A.
do $$
declare cid uuid;
begin
  select id into cid from companies where slug = 'cda-grupo-sport';
  if cid is null then return; end if;

  update branches set is_primary = false where company_id = cid and is_primary;
  update branches set status = 'archivada'
   where company_id = cid and name in ('Sede principal', 'La Pradera', 'Cda Gorgona');

  update branches b
     set name = v.nuevo, city = 'Cali', department = 'Valle del Cauca',
         responsable = v.resp, celular = v.cel, direccion = v.dir, is_primary = v.prim
    from (values
      ('Cda 1 A', 'CDA 1 A', 'Leidy Arboleda', '324 4055573', 'Cra. 1 #45A-80, La Alianza', true),
      ('Cda Tecnicentro', 'CDA Tecnicentro', 'Alejandra', '318 2609984', 'Cra. 8 #34-29, Comuna 3', false),
      ('Cda Motos Certiya', 'CDA Motos Certiya', 'Stefania', '318 7773767', 'Cl. 28 #29-42, Centro', false),
      ('Cda Moto Sport', 'CDA Moto Sport', 'Franci Viafara', '318 3402068', 'Cl. 44 #11-50, Comuna 8', false),
      ('Generacion Sport', 'Generación Sport', 'Carlos', '350 6280452', 'Cra. 39 #40-63, Antonio Nariño', false),
      ('Cda Tecnicenter Unicentro', 'CDA Tecnicenter Unicentro', 'Angie', '316 8774209', 'Cra. 100 #5-169, EC 167, Las Vegas', false),
      ('Cda La estacion Plus', 'CDA La Estación Plus', 'Betty', '304 4360200', 'Carrera 1B #39-02, Manzanares', false)
    ) as v(viejo, nuevo, resp, cel, dir, prim)
   where b.company_id = cid and b.name in (v.viejo, v.nuevo);
end $$;

-- Servicios: sin precio, cada sede fija el suyo.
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

-- Combos de partida.
insert into company_combos (company_id, name, sort_order)
select c.id, k.nombre, k.orden
  from companies c
 cross join (values
   ('Combo SOAT + técnico-mecánica carro', 1),
   ('Combo SOAT + técnico-mecánica moto', 2)
 ) as k(nombre, orden)
 where c.slug = 'cda-grupo-sport'
on conflict do nothing;

insert into company_combo_items (combo_id, company_product_id)
select k.id, p.id
  from company_combos k
  join companies c on c.id = k.company_id and c.slug = 'cda-grupo-sport'
  join company_products p on p.company_id = c.id
 where (k.name = 'Combo SOAT + técnico-mecánica carro' and p.name in ('SOAT', 'Técnico-mecánica de vehículos livianos'))
    or (k.name = 'Combo SOAT + técnico-mecánica moto' and p.name in ('SOAT', 'Técnico-mecánica de moto'))
on conflict do nothing;
