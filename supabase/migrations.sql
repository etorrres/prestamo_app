-- Migracion base para Prestamos Keydi.
-- Ejecutar en Supabase SQL Editor con un usuario propietario del proyecto.

alter table clientes
  add column if not exists user_id uuid references auth.users(id) on delete cascade,
  add column if not exists fecha_creacion timestamptz default now(),
  add column if not exists fecha_actualizacion timestamptz default now();

alter table avales
  add column if not exists user_id uuid references auth.users(id) on delete cascade,
  add column if not exists fecha_creacion timestamptz default now(),
  add column if not exists fecha_actualizacion timestamptz default now();

alter table prestamos
  add column if not exists user_id uuid references auth.users(id) on delete cascade,
  add column if not exists cliente_id uuid references clientes(id),
  add column if not exists aval_id uuid references avales(id),
  add column if not exists monto numeric(14,2) default 0,
  add column if not exists interes_porcentaje numeric(8,2) default 0,
  add column if not exists interes_total numeric(14,2) default 0,
  add column if not exists plazo_meses integer default 1,
  add column if not exists frecuencia text default 'MENSUAL',
  add column if not exists frecuencia_pago text default 'MENSUAL',
  add column if not exists fecha_contrato date default current_date,
  add column if not exists fecha_inicio date default current_date,
  add column if not exists fecha_inicio_pago date default current_date,
  add column if not exists mora_periodo numeric(14,2) default 0,
  add column if not exists total_pagar numeric(14,2) default 0,
  add column if not exists saldo numeric(14,2) default 0,
  add column if not exists estado text default 'ACTIVO',
  add column if not exists estado_documental text default 'BORRADOR',
  add column if not exists firma_acreedora_url text,
  add column if not exists firma_acreedora_alto integer default 96,
  add column if not exists firma_deudor_url text,
  add column if not exists firma_aval_url text,
  add column if not exists fecha_creacion timestamptz default now(),
  add column if not exists fecha_actualizacion timestamptz default now();

alter table cuotas
  add column if not exists user_id uuid references auth.users(id) on delete cascade,
  add column if not exists prestamo_id uuid references prestamos(id) on delete cascade,
  add column if not exists numero integer default 1,
  add column if not exists fecha_vencimiento date,
  add column if not exists capital numeric(14,2) default 0,
  add column if not exists interes numeric(14,2) default 0,
  add column if not exists total numeric(14,2) default 0,
  add column if not exists pagado numeric(14,2) default 0,
  add column if not exists estado text default 'PENDIENTE',
  add column if not exists fecha_pago date,
  add column if not exists fecha_creacion timestamptz default now(),
  add column if not exists fecha_actualizacion timestamptz default now();

alter table pagos
  add column if not exists user_id uuid references auth.users(id) on delete cascade,
  add column if not exists prestamo_id uuid references prestamos(id) on delete cascade,
  add column if not exists cuota_id uuid references cuotas(id) on delete set null,
  add column if not exists fecha date default current_date,
  add column if not exists monto numeric(14,2) default 0,
  add column if not exists metodo text default 'EFECTIVO',
  add column if not exists observacion text,
  add column if not exists estado text default 'APLICADO',
  add column if not exists revertido_en timestamptz,
  add column if not exists motivo_reversion text,
  add column if not exists pago_origen_id uuid references pagos(id) on delete set null,
  add column if not exists fecha_creacion timestamptz default now(),
  add column if not exists fecha_actualizacion timestamptz default now();

update pagos set estado = 'APLICADO' where estado is null;
alter table pagos alter column estado set default 'APLICADO';
alter table pagos alter column estado set not null;
alter table pagos drop constraint if exists pagos_estado_check;
alter table pagos add constraint pagos_estado_check
  check (estado in ('APLICADO', 'CORREGIDO', 'ANULADO'));

create table if not exists configuracion (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  nombre text not null default 'KEYDI SIOMARA IRIAS GARCÍA',
  identidad text not null default '0801199215516',
  direccion text,
  telefono text,
  ciudad text,
  correo text,
  cuenta_bancaria text,
  logo_url text,
  firma_url text,
  firma_alto integer default 96,
  mostrar_firma_acreedora boolean default true,
  fecha_creacion timestamptz default now(),
  fecha_actualizacion timestamptz default now()
);

alter table configuracion
  add column if not exists firma_alto integer default 96,
  add column if not exists mostrar_firma_acreedora boolean default true;

create index if not exists clientes_user_id_idx on clientes(user_id);
create index if not exists avales_user_id_idx on avales(user_id);
create index if not exists prestamos_user_id_idx on prestamos(user_id);
create index if not exists cuotas_user_id_idx on cuotas(user_id);
create index if not exists pagos_user_id_idx on pagos(user_id);
create index if not exists cuotas_prestamo_id_idx on cuotas(prestamo_id);
create index if not exists pagos_prestamo_id_idx on pagos(prestamo_id);
create index if not exists pagos_cuota_estado_idx on pagos(cuota_id, estado);
create index if not exists pagos_origen_id_idx on pagos(pago_origen_id);

alter table clientes enable row level security;
alter table avales enable row level security;
alter table prestamos enable row level security;
alter table cuotas enable row level security;
alter table pagos enable row level security;
alter table configuracion enable row level security;

drop policy if exists clientes_por_usuario on clientes;
create policy clientes_por_usuario on clientes
  for all to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists avales_por_usuario on avales;
create policy avales_por_usuario on avales
  for all to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists prestamos_por_usuario on prestamos;
create policy prestamos_por_usuario on prestamos
  for all to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists cuotas_por_usuario on cuotas;
create policy cuotas_por_usuario on cuotas
  for all to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists pagos_por_usuario on pagos;
drop policy if exists pagos_lectura_por_usuario on pagos;
drop policy if exists pagos_insercion_por_usuario on pagos;
create policy pagos_lectura_por_usuario on pagos
  for select to authenticated
  using (auth.uid() = user_id);
create policy pagos_insercion_por_usuario on pagos
  for insert to authenticated
  with check (auth.uid() = user_id);

drop policy if exists configuracion_por_usuario on configuracion;
create policy configuracion_por_usuario on configuracion
  for all to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

insert into storage.buckets (id, name, public)
values ('firmas', 'firmas', true)
on conflict (id) do nothing;

insert into storage.buckets (id, name, public)
values ('documentos', 'documentos', true)
on conflict (id) do nothing;

drop policy if exists firmas_por_usuario on storage.objects;
create policy firmas_por_usuario on storage.objects
  for all to authenticated
  using (bucket_id = 'firmas' and auth.uid()::text = (storage.foldername(name))[1])
  with check (bucket_id = 'firmas' and auth.uid()::text = (storage.foldername(name))[1]);

drop policy if exists documentos_por_usuario on storage.objects;
create policy documentos_por_usuario on storage.objects
  for all to authenticated
  using (bucket_id = 'documentos' and auth.uid()::text = (storage.foldername(name))[1])
  with check (bucket_id = 'documentos' and auth.uid()::text = (storage.foldername(name))[1]);

-- Recalcula el contrato desde sus cuotas. Todas las sumas usan numeric(14,2).
create or replace function public.recalcular_prestamo_finanzas(p_prestamo_id uuid)
returns void
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_capital numeric(14,2);
  v_interes numeric(14,2);
  v_total numeric(14,2);
  v_saldo numeric(14,2);
  v_cantidad integer;
  v_estado_actual text;
  v_estado_siguiente text;
begin
  select estado
    into v_estado_actual
  from public.prestamos
  where id = p_prestamo_id and user_id = auth.uid()
  for update;

  if not found then
    raise exception 'Contrato no encontrado.';
  end if;

  select
    coalesce(sum(capital), 0),
    coalesce(sum(interes), 0),
    coalesce(sum(total), 0),
    coalesce(sum(greatest(coalesce(total, 0) - coalesce(pagado, 0), 0)), 0),
    count(*)
  into v_capital, v_interes, v_total, v_saldo, v_cantidad
  from public.cuotas
  where prestamo_id = p_prestamo_id and user_id = auth.uid();

  v_estado_siguiente := case
    when v_estado_actual = 'CERRADO' and v_saldo = 0 then 'CERRADO'
    when v_cantidad > 0 and v_saldo = 0 then 'PAGADO'
    else 'ACTIVO'
  end;

  update public.prestamos
  set
    monto = round(v_capital, 2),
    interes_total = round(v_interes, 2),
    total_pagar = round(v_total, 2),
    saldo = round(v_saldo, 2),
    estado = v_estado_siguiente,
    fecha_actualizacion = now()
  where id = p_prestamo_id and user_id = auth.uid();
end;
$$;

-- Reconstruye una cuota únicamente con pagos vigentes y luego actualiza el contrato.
create or replace function public.recalcular_cuota_desde_pagos(p_cuota_id uuid)
returns void
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_cuota public.cuotas%rowtype;
  v_pagado numeric(14,2);
  v_ultima_fecha date;
begin
  select *
    into v_cuota
  from public.cuotas
  where id = p_cuota_id and user_id = auth.uid()
  for update;

  if not found then
    raise exception 'Cuota no encontrada.';
  end if;

  select
    round(coalesce(sum(monto), 0), 2),
    max(fecha)
  into v_pagado, v_ultima_fecha
  from public.pagos
  where cuota_id = p_cuota_id
    and user_id = auth.uid()
    and estado = 'APLICADO';

  if v_pagado > round(coalesce(v_cuota.total, 0), 2) then
    raise exception 'Los pagos aplicados superan el total de la cuota.';
  end if;

  update public.cuotas
  set
    pagado = v_pagado,
    estado = case
      when v_pagado = 0 then 'PENDIENTE'
      when v_pagado = round(coalesce(total, 0), 2) then 'PAGADA'
      else 'PARCIAL'
    end,
    fecha_pago = case
      when v_pagado = round(coalesce(total, 0), 2) then v_ultima_fecha
      else null
    end,
    fecha_actualizacion = now()
  where id = p_cuota_id and user_id = auth.uid();

  perform public.recalcular_prestamo_finanzas(v_cuota.prestamo_id);
end;
$$;

create or replace function public.registrar_abono(
  p_cuota_id uuid,
  p_monto numeric,
  p_fecha date default current_date,
  p_metodo text default 'EFECTIVO',
  p_observacion text default null
)
returns table (
  cuota_estado text,
  cuota_pagado numeric,
  cuota_saldo numeric,
  prestamo_saldo numeric,
  prestamo_estado text
)
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_cuota public.cuotas%rowtype;
  v_monto numeric(14,2);
  v_saldo_cuota numeric(14,2);
  v_cuota_estado text;
  v_cuota_pagado numeric(14,2);
  v_cuota_saldo numeric(14,2);
  v_prestamo_saldo numeric(14,2);
  v_prestamo_estado text;
begin
  v_monto := round(coalesce(p_monto, 0), 2);
  if v_monto <= 0 then
    raise exception 'El abono debe ser mayor que cero.';
  end if;

  select *
    into v_cuota
  from public.cuotas
  where id = p_cuota_id and user_id = auth.uid()
  for update;

  if not found then
    raise exception 'Cuota no encontrada.';
  end if;

  v_saldo_cuota := greatest(round(coalesce(v_cuota.total, 0) - coalesce(v_cuota.pagado, 0), 2), 0);
  if v_saldo_cuota <= 0 then
    raise exception 'La cuota ya está pagada.';
  end if;
  if v_monto > v_saldo_cuota then
    raise exception 'El abono no puede superar el saldo de la cuota.';
  end if;

  insert into public.pagos (
    user_id, prestamo_id, cuota_id, fecha, monto, metodo, observacion, estado,
    fecha_creacion, fecha_actualizacion
  ) values (
    auth.uid(), v_cuota.prestamo_id, v_cuota.id, coalesce(p_fecha, current_date),
    v_monto, coalesce(nullif(trim(p_metodo), ''), 'EFECTIVO'), nullif(trim(p_observacion), ''),
    'APLICADO', now(), now()
  );

  perform public.recalcular_cuota_desde_pagos(v_cuota.id);

  select estado, pagado, greatest(total - pagado, 0)
    into v_cuota_estado, v_cuota_pagado, v_cuota_saldo
  from public.cuotas
  where id = v_cuota.id and user_id = auth.uid();

  select saldo, estado
    into v_prestamo_saldo, v_prestamo_estado
  from public.prestamos
  where id = v_cuota.prestamo_id and user_id = auth.uid();

  return query select
    v_cuota_estado,
    v_cuota_pagado,
    v_cuota_saldo,
    v_prestamo_saldo,
    v_prestamo_estado;
end;
$$;

-- Aplica el saldo contractual completo a todas las cuotas pendientes en una sola transacción.
create or replace function public.liquidar_prestamo(
  p_prestamo_id uuid,
  p_fecha date default current_date,
  p_metodo text default 'EFECTIVO',
  p_observacion text default 'Liquidación anticipada'
)
returns table (
  monto_aplicado numeric,
  cuotas_pagadas integer,
  prestamo_saldo numeric,
  prestamo_estado text
)
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_prestamo public.prestamos%rowtype;
  v_cuota public.cuotas%rowtype;
  v_saldo_cuota numeric(14,2);
  v_monto_aplicado numeric(14,2) := 0;
  v_cuotas_pagadas integer := 0;
  v_prestamo_saldo numeric(14,2);
  v_prestamo_estado text;
begin
  select *
    into v_prestamo
  from public.prestamos
  where id = p_prestamo_id and user_id = auth.uid()
  for update;

  if not found then raise exception 'Contrato no encontrado.'; end if;
  if v_prestamo.estado = 'CERRADO' then raise exception 'El contrato ya está cerrado.'; end if;

  for v_cuota in
    select *
    from public.cuotas
    where prestamo_id = p_prestamo_id
      and user_id = auth.uid()
      and round(greatest(coalesce(total, 0) - coalesce(pagado, 0), 0), 2) > 0
    order by fecha_vencimiento, numero, id
    for update
  loop
    v_saldo_cuota := round(greatest(coalesce(v_cuota.total, 0) - coalesce(v_cuota.pagado, 0), 0), 2);

    insert into public.pagos (
      user_id, prestamo_id, cuota_id, fecha, monto, metodo, observacion, estado,
      fecha_creacion, fecha_actualizacion
    ) values (
      auth.uid(), p_prestamo_id, v_cuota.id, coalesce(p_fecha, current_date),
      v_saldo_cuota, coalesce(nullif(trim(p_metodo), ''), 'EFECTIVO'),
      coalesce(nullif(trim(p_observacion), ''), 'Liquidación anticipada'),
      'APLICADO', now(), now()
    );

    update public.cuotas
    set
      pagado = round(coalesce(total, 0), 2),
      estado = 'PAGADA',
      fecha_pago = coalesce(p_fecha, current_date),
      fecha_actualizacion = now()
    where id = v_cuota.id and user_id = auth.uid();

    v_monto_aplicado := round(v_monto_aplicado + v_saldo_cuota, 2);
    v_cuotas_pagadas := v_cuotas_pagadas + 1;
  end loop;

  if v_cuotas_pagadas = 0 then
    raise exception 'El contrato no tiene saldo pendiente.';
  end if;

  perform public.recalcular_prestamo_finanzas(p_prestamo_id);

  select saldo, estado
    into v_prestamo_saldo, v_prestamo_estado
  from public.prestamos
  where id = p_prestamo_id and user_id = auth.uid();

  if v_prestamo_saldo <> 0 or v_prestamo_estado <> 'PAGADO' then
    raise exception 'No fue posible completar la liquidación del contrato.';
  end if;

  return query select
    v_monto_aplicado,
    v_cuotas_pagadas,
    v_prestamo_saldo,
    v_prestamo_estado;
end;
$$;

create or replace function public.actualizar_cuota(
  p_cuota_id uuid,
  p_numero integer,
  p_fecha_vencimiento date,
  p_capital numeric,
  p_interes numeric
)
returns void
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_cuota public.cuotas%rowtype;
  v_total numeric(14,2);
begin
  select * into v_cuota
  from public.cuotas
  where id = p_cuota_id and user_id = auth.uid()
  for update;

  if not found then raise exception 'Cuota no encontrada.'; end if;
  if exists (
    select 1 from public.pagos
    where cuota_id = p_cuota_id and user_id = auth.uid() and estado = 'APLICADO'
  ) then
    raise exception 'No se puede corregir una cuota que tiene pagos aplicados.';
  end if;
  if p_numero is null or p_numero < 1 then raise exception 'El número de cuota debe ser mayor que cero.'; end if;
  if p_fecha_vencimiento is null then raise exception 'La fecha de vencimiento es obligatoria.'; end if;
  if coalesce(p_capital, 0) < 0 or coalesce(p_interes, 0) < 0 then
    raise exception 'Capital e interés no pueden ser negativos.';
  end if;

  v_total := round(coalesce(p_capital, 0) + coalesce(p_interes, 0), 2);
  if v_total <= 0 then raise exception 'El total de la cuota debe ser mayor que cero.'; end if;
  if exists (
    select 1 from public.cuotas
    where prestamo_id = v_cuota.prestamo_id
      and user_id = auth.uid()
      and numero = p_numero
      and id <> p_cuota_id
  ) then
    raise exception 'Ya existe otra cuota con ese número.';
  end if;

  update public.cuotas
  set
    numero = p_numero,
    fecha_vencimiento = p_fecha_vencimiento,
    capital = round(coalesce(p_capital, 0), 2),
    interes = round(coalesce(p_interes, 0), 2),
    total = v_total,
    pagado = 0,
    estado = 'PENDIENTE',
    fecha_pago = null,
    fecha_actualizacion = now()
  where id = p_cuota_id and user_id = auth.uid();

  perform public.recalcular_prestamo_finanzas(v_cuota.prestamo_id);
end;
$$;

create or replace function public.eliminar_cuota(p_cuota_id uuid)
returns void
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_cuota public.cuotas%rowtype;
  v_cantidad integer;
begin
  select * into v_cuota
  from public.cuotas
  where id = p_cuota_id and user_id = auth.uid()
  for update;

  if not found then raise exception 'Cuota no encontrada.'; end if;
  if exists (
    select 1 from public.pagos
    where cuota_id = p_cuota_id and user_id = auth.uid() and estado = 'APLICADO'
  ) then
    raise exception 'No se puede eliminar una cuota que tiene pagos aplicados.';
  end if;

  select count(*) into v_cantidad
  from public.cuotas
  where prestamo_id = v_cuota.prestamo_id and user_id = auth.uid();
  if v_cantidad <= 1 then raise exception 'El contrato debe conservar al menos una cuota.'; end if;

  delete from public.cuotas
  where id = p_cuota_id and user_id = auth.uid();

  with ordenadas as (
    select id, row_number() over (order by fecha_vencimiento, numero, id)::integer as nuevo_numero
    from public.cuotas
    where prestamo_id = v_cuota.prestamo_id and user_id = auth.uid()
  )
  update public.cuotas as cuota
  set numero = ordenadas.nuevo_numero, fecha_actualizacion = now()
  from ordenadas
  where cuota.id = ordenadas.id;

  perform public.recalcular_prestamo_finanzas(v_cuota.prestamo_id);
end;
$$;

-- Anula un pago sin borrarlo. El registro permanece disponible para auditoría.
create or replace function public.anular_pago(
  p_pago_id uuid,
  p_motivo text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_pago public.pagos%rowtype;
  v_motivo text;
begin
  v_motivo := nullif(trim(p_motivo), '');
  if v_motivo is null or char_length(v_motivo) < 5 then
    raise exception 'Indica un motivo de anulación de al menos 5 caracteres.';
  end if;

  select *
    into v_pago
  from public.pagos
  where id = p_pago_id and user_id = auth.uid()
  for update;

  if not found then raise exception 'Pago no encontrado.'; end if;
  if v_pago.estado <> 'APLICADO' then raise exception 'El pago ya fue revertido.'; end if;
  if v_pago.cuota_id is null then raise exception 'El pago no tiene una cuota asociada.'; end if;

  update public.pagos
  set
    estado = 'ANULADO',
    revertido_en = now(),
    motivo_reversion = v_motivo,
    fecha_actualizacion = now()
  where id = v_pago.id and user_id = auth.uid();

  perform public.recalcular_cuota_desde_pagos(v_pago.cuota_id);
end;
$$;

-- Conserva el pago original como CORREGIDO y crea un reemplazo APLICADO.
create or replace function public.corregir_pago(
  p_pago_id uuid,
  p_monto numeric,
  p_fecha date,
  p_metodo text,
  p_observacion text,
  p_motivo text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_pago public.pagos%rowtype;
  v_cuota public.cuotas%rowtype;
  v_monto numeric(14,2);
  v_otros_pagos numeric(14,2);
  v_disponible numeric(14,2);
  v_motivo text;
begin
  v_monto := round(coalesce(p_monto, 0), 2);
  v_motivo := nullif(trim(p_motivo), '');
  if v_monto <= 0 then raise exception 'El abono debe ser mayor que cero.'; end if;
  if v_motivo is null or char_length(v_motivo) < 5 then
    raise exception 'Indica un motivo de corrección de al menos 5 caracteres.';
  end if;

  select *
    into v_pago
  from public.pagos
  where id = p_pago_id and user_id = auth.uid()
  for update;

  if not found then raise exception 'Pago no encontrado.'; end if;
  if v_pago.estado <> 'APLICADO' then raise exception 'El pago ya fue revertido.'; end if;
  if v_pago.cuota_id is null then raise exception 'El pago no tiene una cuota asociada.'; end if;

  select *
    into v_cuota
  from public.cuotas
  where id = v_pago.cuota_id and user_id = auth.uid()
  for update;

  if not found then raise exception 'Cuota no encontrada.'; end if;

  select round(coalesce(sum(monto), 0), 2)
    into v_otros_pagos
  from public.pagos
  where cuota_id = v_cuota.id
    and user_id = auth.uid()
    and estado = 'APLICADO'
    and id <> v_pago.id;

  v_disponible := round(coalesce(v_cuota.total, 0) - v_otros_pagos, 2);
  if v_monto > v_disponible then
    raise exception 'El pago corregido no puede superar el saldo disponible de la cuota.';
  end if;

  update public.pagos
  set
    estado = 'CORREGIDO',
    revertido_en = now(),
    motivo_reversion = v_motivo,
    fecha_actualizacion = now()
  where id = v_pago.id and user_id = auth.uid();

  insert into public.pagos (
    user_id, prestamo_id, cuota_id, fecha, monto, metodo, observacion,
    estado, pago_origen_id, fecha_creacion, fecha_actualizacion
  ) values (
    auth.uid(), v_pago.prestamo_id, v_pago.cuota_id, coalesce(p_fecha, current_date),
    v_monto, coalesce(nullif(trim(p_metodo), ''), 'EFECTIVO'), nullif(trim(p_observacion), ''),
    'APLICADO', v_pago.id, now(), now()
  );

  perform public.recalcular_cuota_desde_pagos(v_pago.cuota_id);
end;
$$;

create or replace function public.cerrar_prestamo_pagado(p_prestamo_id uuid)
returns void
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_saldo numeric(14,2);
  v_cantidad integer;
begin
  perform public.recalcular_prestamo_finanzas(p_prestamo_id);

  select saldo into v_saldo
  from public.prestamos
  where id = p_prestamo_id and user_id = auth.uid()
  for update;

  if not found then raise exception 'Contrato no encontrado.'; end if;

  select count(*) into v_cantidad
  from public.cuotas
  where prestamo_id = p_prestamo_id and user_id = auth.uid();

  if v_cantidad = 0 or v_saldo <> 0 then
    raise exception 'Solo se puede cerrar un contrato pagado en su totalidad.';
  end if;

  update public.prestamos
  set estado = 'CERRADO', saldo = 0, fecha_actualizacion = now()
  where id = p_prestamo_id and user_id = auth.uid();
end;
$$;

revoke all on function public.recalcular_prestamo_finanzas(uuid) from public, anon;
revoke all on function public.recalcular_cuota_desde_pagos(uuid) from public, anon;
revoke all on function public.registrar_abono(uuid, numeric, date, text, text) from public, anon;
revoke all on function public.liquidar_prestamo(uuid, date, text, text) from public, anon;
revoke all on function public.actualizar_cuota(uuid, integer, date, numeric, numeric) from public, anon;
revoke all on function public.eliminar_cuota(uuid) from public, anon;
revoke all on function public.anular_pago(uuid, text) from public, anon;
revoke all on function public.corregir_pago(uuid, numeric, date, text, text, text) from public, anon;
revoke all on function public.cerrar_prestamo_pagado(uuid) from public, anon;

grant execute on function public.recalcular_prestamo_finanzas(uuid) to authenticated;
grant execute on function public.recalcular_cuota_desde_pagos(uuid) to authenticated;
grant execute on function public.registrar_abono(uuid, numeric, date, text, text) to authenticated;
grant execute on function public.liquidar_prestamo(uuid, date, text, text) to authenticated;
grant execute on function public.actualizar_cuota(uuid, integer, date, numeric, numeric) to authenticated;
grant execute on function public.eliminar_cuota(uuid) to authenticated;
grant execute on function public.anular_pago(uuid, text) to authenticated;
grant execute on function public.corregir_pago(uuid, numeric, date, text, text, text) to authenticated;
grant execute on function public.cerrar_prestamo_pagado(uuid) to authenticated;

notify pgrst, 'reload schema';
