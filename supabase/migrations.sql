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
  add column if not exists anulado_en timestamptz,
  add column if not exists motivo_anulacion text,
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

-- Solo la función de anulación puede pasar a ANULADO. El historial queda en lectura.
drop policy if exists proteger_prestamo_anulado on prestamos;
create policy proteger_prestamo_anulado on prestamos as restrictive for update to authenticated
  using (estado is distinct from 'ANULADO')
  with check (estado is distinct from 'ANULADO');

drop policy if exists cuotas_por_usuario on cuotas;
create policy cuotas_por_usuario on cuotas
  for all to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists proteger_edicion_cuota_anulada on cuotas;
create policy proteger_edicion_cuota_anulada on cuotas as restrictive for update to authenticated
  using (not exists (select 1 from public.prestamos pr where pr.id = cuotas.prestamo_id and pr.estado = 'ANULADO'));

drop policy if exists proteger_insercion_cuota_anulada on cuotas;
create policy proteger_insercion_cuota_anulada on cuotas as restrictive for insert to authenticated
  with check (not exists (select 1 from public.prestamos pr where pr.id = cuotas.prestamo_id and pr.estado = 'ANULADO'));

drop policy if exists pagos_por_usuario on pagos;
drop policy if exists pagos_lectura_por_usuario on pagos;
drop policy if exists pagos_insercion_por_usuario on pagos;
create policy pagos_lectura_por_usuario on pagos
  for select to authenticated
  using (auth.uid() = user_id);
create policy pagos_insercion_por_usuario on pagos
  for insert to authenticated
  with check (auth.uid() = user_id and not exists (
    select 1 from public.prestamos pr where pr.id = pagos.prestamo_id and pr.estado = 'ANULADO'
  ));

-- Evita que un cliente antiguo elimine el historial mediante las cascadas del préstamo.
drop policy if exists proteger_historial_prestamo on prestamos;
create policy proteger_historial_prestamo on prestamos as restrictive for delete to authenticated
  using (
    coalesce(estado, 'ACTIVO') = 'ACTIVO' and coalesce(estado_documental, 'BORRADOR') = 'BORRADOR'
    and not exists (select 1 from public.pagos p where p.prestamo_id = prestamos.id)
    and not exists (select 1 from public.cuotas c where c.prestamo_id = prestamos.id
      and (c.pagado > 0 or c.estado in ('PAGADA', 'PARCIAL')))
  );

drop policy if exists proteger_cuota_pagada on cuotas;
create policy proteger_cuota_pagada on cuotas as restrictive for delete to authenticated
  using (
    coalesce(pagado, 0) = 0 and coalesce(estado, 'PENDIENTE') not in ('PAGADA','PARCIAL')
    and not exists (select 1 from public.pagos p where p.cuota_id = cuotas.id and p.estado = 'APLICADO')
    and not exists (select 1 from public.prestamos pr where pr.id = cuotas.prestamo_id and pr.estado in ('CERRADO', 'ANULADO'))
  );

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

-- Serializa los cambios de un contrato antes de bloquear sus cuotas o pagos.
create or replace function public.bloquear_prestamo_abierto(p_id uuid)
returns void language plpgsql security invoker set search_path = public, pg_temp
as $$
declare
  v_estado text;
begin
  select estado into v_estado from public.prestamos
  where id = p_id and user_id = auth.uid() for update;
  if not found then raise exception 'Contrato no encontrado.'; end if;
  if v_estado = 'CERRADO' then raise exception 'El contrato ya está cerrado.'; end if;
  if v_estado = 'ANULADO' then raise exception 'El contrato ya está anulado.'; end if;
end;
$$;

-- La anulación retira el saldo de cobro sin registrar ingresos ni borrar movimientos.
create or replace function public.anular_prestamo(p_prestamo_id uuid, p_motivo text)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  v_estado text;
  v_motivo text := nullif(btrim(p_motivo), '');
begin
  if v_motivo is null or char_length(v_motivo) < 5 then
    raise exception 'Indica un motivo de anulación de al menos 5 caracteres.';
  end if;

  select estado into v_estado from public.prestamos
  where id = p_prestamo_id and user_id = auth.uid() for update;
  if not found then raise exception 'Contrato no encontrado.'; end if;
  if v_estado = 'ANULADO' then raise exception 'El contrato ya está anulado.'; end if;
  if coalesce(v_estado, 'ACTIVO') <> 'ACTIVO' then
    raise exception 'Solo se pueden anular contratos activos.';
  end if;
  if exists (
    select 1 from public.pagos
    where prestamo_id = p_prestamo_id and user_id = auth.uid() and coalesce(estado, 'APLICADO') = 'APLICADO'
  ) or exists (
    select 1 from public.cuotas
    where prestamo_id = p_prestamo_id and user_id = auth.uid()
      and (pagado > 0 or estado in ('PAGADA', 'PARCIAL'))
  ) then
    raise exception 'Anula todos los pagos aplicados antes de anular el contrato.';
  end if;

  update public.prestamos
  set estado = 'ANULADO', saldo = 0, motivo_anulacion = v_motivo,
      anulado_en = now(), fecha_actualizacion = now()
  where id = p_prestamo_id and user_id = auth.uid();
end;
$$;

revoke all on function public.anular_prestamo(uuid, text) from public, anon;
grant execute on function public.anular_prestamo(uuid, text) to authenticated;

create or replace function public.validar_borrador(p_id uuid)
returns void language plpgsql security invoker set search_path = public, pg_temp
as $$
begin
  perform public.bloquear_prestamo_abierto(p_id);
  if not exists (
    select 1 from public.prestamos where id = p_id and user_id = auth.uid()
      and coalesce(estado_documental, 'BORRADOR') = 'BORRADOR' and coalesce(estado, 'ACTIVO') = 'ACTIVO'
  ) or exists (
    select 1 from public.pagos where prestamo_id = p_id and user_id = auth.uid()
      and coalesce(estado, 'APLICADO') = 'APLICADO'
  ) or exists (
    select 1 from public.cuotas where prestamo_id = p_id and user_id = auth.uid()
      and (pagado > 0 or estado in ('PAGADA', 'PARCIAL'))
  ) then
    raise exception 'Solo se pueden editar borradores activos sin pagos aplicados.';
  end if;
end;
$$;

create or replace function public.eliminar_prestamo_borrador(p_prestamo_id uuid)
returns void language plpgsql security invoker set search_path = public, pg_temp
as $$
begin
  perform public.validar_borrador(p_prestamo_id);
  if exists (
    select 1 from public.pagos where prestamo_id = p_prestamo_id and user_id = auth.uid()
  ) then
    raise exception 'Solo se pueden eliminar borradores sin historial de pagos.';
  end if;
  delete from public.cuotas where prestamo_id = p_prestamo_id and user_id = auth.uid();
  delete from public.prestamos where id = p_prestamo_id and user_id = auth.uid();
  if not found then raise exception 'Contrato no encontrado.'; end if;
end;
$$;

-- El contrato y su calendario se guardan juntos. Una cuota inválida revierte toda la operación.
create or replace function public.guardar_prestamo(p_prestamo_id uuid, p_datos jsonb, p_cuotas jsonb)
returns uuid language plpgsql security invoker set search_path = public, pg_temp
as $$
declare
  v public.prestamos%rowtype;
  v_id uuid := p_prestamo_id;
  v_cantidad integer;
  v_movimientos bigint;
  v_capital numeric;
  v_interes numeric;
begin
  v := jsonb_populate_record(null::public.prestamos, p_datos);
  if v.monto is null or v.monto <= 0 or v.interes_porcentaje is null or v.interes_porcentaje < 0
    or v.plazo_meses is null or v.plazo_meses < 1 or v.frecuencia is null or v.frecuencia not in ('MENSUAL','QUINCENAL')
    or v.fecha_contrato is null or v.fecha_inicio_pago is null or coalesce(v.mora_periodo,0) < 0
    or not exists (select 1 from public.clientes where id = v.cliente_id and user_id = auth.uid())
    or (v.aval_id is not null and not exists (select 1 from public.avales where id = v.aval_id and user_id = auth.uid()))
  then raise exception 'Revisa los datos del contrato.'; end if;

  v.interes_total := round(v.monto * v.interes_porcentaje / 100, 2);
  v.total_pagar := v.monto + v.interes_total;
  v_cantidad := v.plazo_meses * case when v.frecuencia = 'QUINCENAL' then 2 else 1 end;

  if v_id is null then
    insert into public.prestamos (
      user_id, cliente_id, aval_id, estado, estado_documental, fecha_inicio, fecha_contrato, fecha_inicio_pago,
      frecuencia, frecuencia_pago, interes_porcentaje, interes_total, monto, mora_periodo, plazo_meses,
      saldo, total_pagar, fecha_creacion, fecha_actualizacion
    ) values (
      auth.uid(), v.cliente_id, v.aval_id, 'ACTIVO', 'BORRADOR', v.fecha_contrato, v.fecha_contrato, v.fecha_inicio_pago,
      v.frecuencia, v.frecuencia, v.interes_porcentaje, v.interes_total, v.monto, coalesce(v.mora_periodo, 0), v.plazo_meses,
      v.total_pagar, v.total_pagar, now(), now()
    ) returning id into v_id;
  else
    perform public.validar_borrador(v_id);
    select count(*) into v_movimientos from public.pagos where prestamo_id = v_id and user_id = auth.uid();
    update public.prestamos set
      cliente_id = v.cliente_id, aval_id = v.aval_id, fecha_inicio = v.fecha_contrato,
      fecha_contrato = v.fecha_contrato, fecha_inicio_pago = v.fecha_inicio_pago,
      frecuencia = v.frecuencia, frecuencia_pago = v.frecuencia,
      interes_porcentaje = v.interes_porcentaje, interes_total = v.interes_total,
      monto = v.monto, mora_periodo = coalesce(v.mora_periodo, 0), plazo_meses = v.plazo_meses,
      saldo = v.total_pagar, total_pagar = v.total_pagar, fecha_actualizacion = now()
    where id = v_id and user_id = auth.uid();
    if not found then raise exception 'Contrato no encontrado.'; end if;
    -- Conservar los identificadores de las cuotas que siguen en el calendario.
    delete from public.cuotas where prestamo_id = v_id and user_id = auth.uid()
      and (numero is null or numero not between 1 and v_cantidad);
    if (select count(*) from public.pagos where prestamo_id = v_id and user_id = auth.uid()) <> v_movimientos then
      raise exception 'No se pudo conservar el historial de pagos.';
    end if;
  end if;

  with calendario as (
    select n::integer as numero, (c->>'fecha_vencimiento')::date as vencimiento,
      (c->>'capital')::numeric as capital, (c->>'interes')::numeric as interes, (c->>'total')::numeric as total
    from jsonb_array_elements(p_cuotas) with ordinality as filas(c,n)
  ), actualizadas as (
    update public.cuotas q set
      fecha_vencimiento = c.vencimiento, capital = c.capital, interes = c.interes, total = c.total,
      pagado = 0, estado = 'PENDIENTE', fecha_pago = null, fecha_actualizacion = now()
    from calendario c
    where q.prestamo_id = v_id and q.user_id = auth.uid() and q.numero = c.numero
    returning q.numero
  )
  insert into public.cuotas (
    user_id, prestamo_id, numero, fecha_vencimiento, capital, interes, total, pagado, estado, fecha_creacion, fecha_actualizacion
  )
  select auth.uid(), v_id, c.numero, c.vencimiento, c.capital, c.interes, c.total, 0, 'PENDIENTE', now(), now()
  from calendario c where not exists (select 1 from actualizadas a where a.numero = c.numero);

  select sum(capital), sum(interes) into v_capital, v_interes
  from public.cuotas where prestamo_id = v_id and user_id = auth.uid()
  having count(*) = v_cantidad and count(distinct numero) = v_cantidad
    and jsonb_array_length(p_cuotas) = v_cantidad and bool_and(coalesce(
    fecha_vencimiento is not null and capital >= 0 and interes >= 0 and total > 0 and total = capital + interes, false
  ));
  if not found or v_capital <> v.monto or v_interes <> v.interes_total then
    raise exception 'Las cuotas no coinciden con el contrato.';
  end if;
  return v_id;
end;
$$;

revoke all on function public.bloquear_prestamo_abierto(uuid), public.validar_borrador(uuid),
  public.eliminar_prestamo_borrador(uuid), public.guardar_prestamo(uuid,jsonb,jsonb) from public, anon;
grant execute on function public.bloquear_prestamo_abierto(uuid), public.validar_borrador(uuid),
  public.eliminar_prestamo_borrador(uuid), public.guardar_prestamo(uuid,jsonb,jsonb) to authenticated;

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

  if v_estado_actual = 'ANULADO' then raise exception 'El contrato ya está anulado.'; end if;
  if v_estado_actual = 'CERRADO' then
    if v_saldo <> 0 then raise exception 'El contrato ya está cerrado.'; end if;
    return;
  end if;
  v_estado_siguiente := case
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
  perform public.bloquear_prestamo_abierto(prestamo_id) from public.cuotas
  where id = p_cuota_id and user_id = auth.uid();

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
  if v_prestamo.estado = 'ANULADO' then raise exception 'El contrato ya está anulado.'; end if;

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
      fecha_pago = (
        select max(fecha) from public.pagos
        where cuota_id = v_cuota.id and user_id = auth.uid() and estado = 'APLICADO'
      ),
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
  perform public.bloquear_prestamo_abierto(prestamo_id) from public.cuotas
  where id = p_cuota_id and user_id = auth.uid();

  select * into v_cuota
  from public.cuotas
  where id = p_cuota_id and user_id = auth.uid()
  for update;

  if not found then raise exception 'Cuota no encontrada.'; end if;
  if coalesce(v_cuota.pagado, 0) > 0 or coalesce(v_cuota.estado, 'PENDIENTE') in ('PAGADA','PARCIAL') or exists (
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

  v_total := round(coalesce(p_capital, 0), 2) + round(coalesce(p_interes, 0), 2);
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
  perform public.bloquear_prestamo_abierto(prestamo_id) from public.cuotas
  where id = p_cuota_id and user_id = auth.uid();

  select * into v_cuota
  from public.cuotas
  where id = p_cuota_id and user_id = auth.uid()
  for update;

  if not found then raise exception 'Cuota no encontrada.'; end if;
  if coalesce(v_cuota.pagado, 0) > 0 or coalesce(v_cuota.estado, 'PENDIENTE') in ('PAGADA','PARCIAL') or exists (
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
  if not found then raise exception 'Cuota no encontrada.'; end if;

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
  perform public.bloquear_prestamo_abierto(prestamo_id) from public.pagos
  where id = p_pago_id and user_id = auth.uid();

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
  perform public.bloquear_prestamo_abierto(prestamo_id) from public.pagos
  where id = p_pago_id and user_id = auth.uid();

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
