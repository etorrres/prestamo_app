import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { PGlite } from '@electric-sql/pglite'
import { calculateLoan } from '../src/utils/loanCalculator.js'

const userId = '00000000-0000-0000-0000-000000000001'
const clientId = '00000000-0000-0000-0000-000000000002'
const migration = readFileSync(new URL('../supabase/migrations.sql', import.meta.url), 'utf8')

// Esquema mínimo previo a la migración. La sesión usa el rol y las políticas de la app.
async function prepare(db) {
  await db.exec(`
    create role authenticated;
    create role anon;
    create schema auth;
    create table auth.users(id uuid primary key);
    insert into auth.users values ('${userId}');
    create function auth.uid() returns uuid language sql stable as $$select '${userId}'::uuid$$;
    create schema storage;
    create table storage.objects(name text, bucket_id text);
    create table storage.buckets(id text primary key, name text, public boolean);
    create function storage.foldername(text) returns text[] language sql as $$select string_to_array($1,'/')$$;
    ${['clientes','avales','prestamos','cuotas','pagos'].map((table) =>
      `create table ${table}(id uuid primary key default gen_random_uuid());`).join('\n')}
  `)
  await db.exec(migration)
  await db.exec(migration)
  await db.exec(`
    grant usage on schema auth to authenticated;
    grant all on all tables in schema public to authenticated;
    set role authenticated;
    insert into clientes (id, user_id) values ('${clientId}', auth.uid());
  `)
}

test('operaciones de préstamos en PostgreSQL local', async (t) => {
  const db = new PGlite()
  t.after(() => db.close())
  await prepare(db)
  const query = async (sql, ...args) => (await db.query(sql, args)).rows
  const one = async (...args) => (await query(...args))[0]
  const terms = {
    cliente_id: clientId, fecha_contrato: '2026-01-01', fecha_inicio_pago: '2026-02-01',
    plazo_meses: 2, frecuencia: 'MENSUAL', monto: 1000, interes_porcentaje: 10,
  }
  const { cuotas } = calculateLoan({
    monto: terms.monto, interesPorcentaje: terms.interes_porcentaje, plazoMeses: terms.plazo_meses,
    fechaInicioPago: terms.fecha_inicio_pago, frecuencia: terms.frecuencia,
  })
  const save = async (id, schedule, values = terms) =>
    (await one('select guardar_prestamo($1,$2,$3) as id', id, JSON.stringify(values), JSON.stringify(schedule))).id
  const getLoan = (id) => one('select * from prestamos where id=$1', id)
  const installments = (id) => query('select * from cuotas where prestamo_id=$1 order by numero', id)
  const remove = (id) => query('select eliminar_prestamo_borrador($1)', id)
  const pay = (id, amount, date) => one('select * from registrar_abono($1,$2,$3)', id, amount, date)
  const close = (id) => query('select cerrar_prestamo_pagado($1)', id)
  const voidLoan = (id, reason = 'Contrato duplicado') => query('select anular_prestamo($1,$2)', id, reason)
  const reverse = (id) => query("select anular_pago($1,'Anulación de prueba')", id)
  const correct = (id) => query("select corregir_pago($1,150.01,'2026-01-25','EFECTIVO',null,'Monto incorrecto')", id)

  await t.test('un calendario inválido revierte la creación y la edición completa', async () => {
    await assert.rejects(save(null, []), /no coinciden/)
    assert.deepEqual(await query('select id from prestamos'), [])
    const id = await save(null, cuotas)
    const original = await installments(id)
    await assert.rejects(save(id, cuotas.slice(1), { ...terms, monto: 2000 }), /no coinciden/)
    assert.deepEqual(await installments(id), original)
    assert.equal(Number((await getLoan(id)).monto), 1000)
    assert.equal(await save(id, cuotas), id)
    await remove(id)
    assert.equal(await getLoan(id), undefined)
    assert.deepEqual(await installments(id), [])
  })

  await t.test('el interés a medio centavo coincide con el calculado en JavaScript', async () => {
    const plan = calculateLoan({ monto: 1050, interesPorcentaje: 1.13, plazoMeses: 2, fechaInicioPago: terms.fecha_inicio_pago })
    const id = await save(null, plan.cuotas, { ...terms, monto: 1050, interes_porcentaje: 1.13 })
    assert.equal(Number((await getLoan(id)).interes_total), 11.87)
  })

  await t.test('los abonos, correcciones y anulaciones solo cuentan movimientos aplicados', async () => {
    const id = await save(null, cuotas)
    const [first] = await installments(id)
    const partial = await pay(first.id, 149.99, '2026-01-25')
    assert.equal(Number(partial.prestamo_saldo), 950.01)
    await assert.rejects(pay(first.id, 400.02, '2026-01-26'), /superar/)
    await assert.rejects(close(id), /pagado en su totalidad/)
    await assert.rejects(remove(id), /sin pagos aplicados/)
    await assert.rejects(save(id, cuotas), /sin pagos aplicados/)
    const applied = () => one("select id from pagos where prestamo_id=$1 and estado='APLICADO'", id)
    await correct((await applied()).id)
    assert.equal(Number((await getLoan(id)).saldo), 949.99)
    await assert.rejects(save(id, cuotas), /sin pagos aplicados/)
    await reverse((await applied()).id)
    assert.equal(Number((await getLoan(id)).saldo), 1100)
    const history = () => query('select * from pagos where prestamo_id=$1 order by id', id)
    const reversed = await history()
    const revised = calculateLoan({ monto: 1200, interesPorcentaje: 10, plazoMeses: 3, fechaInicioPago: terms.fecha_inicio_pago })
    await save(id, revised.cuotas, { ...terms, monto: 1200, plazo_meses: 3 })
    assert.equal(Number((await getLoan(id)).saldo), 1320)
    assert.equal((await installments(id)).length, 3)
    assert.equal((await installments(id))[0].id, first.id)
    assert.deepEqual(await history(), reversed)
    await assert.rejects(remove(id), /sin historial/)
  })

  await t.test('exige anular todos los pagos antes de reducir el plazo y conserva los movimientos', async () => {
    const id = await save(null, cuotas)
    const [first, last] = await installments(id)
    await pay(first.id, 550, '2026-02-01')
    await pay(last.id, 550, '2026-03-01')
    const payments = await query('select id from pagos where prestamo_id=$1 order by fecha', id)
    await reverse(payments[0].id)
    await assert.rejects(save(id, cuotas), /sin pagos aplicados/)
    await reverse(payments[1].id)
    const reduced = calculateLoan({ monto: 1000, interesPorcentaje: 10, plazoMeses: 1, fechaInicioPago: terms.fecha_inicio_pago })
    await save(id, reduced.cuotas, { ...terms, plazo_meses: 1 })
    const updated = await installments(id)
    assert.equal(updated.length, 1)
    assert.equal(updated[0].id, first.id)
    assert.equal(Number(updated[0].total), 1100)
    assert.equal(Number(updated[0].pagado), 0)
    assert.equal((await getLoan(id)).estado, 'ACTIVO')
    const history = await query('select id,estado,cuota_id from pagos where prestamo_id=$1 order by fecha', id)
    assert.deepEqual(history, [
      { id: payments[0].id, estado: 'ANULADO', cuota_id: first.id },
      { id: payments[1].id, estado: 'ANULADO', cuota_id: null },
    ])
    await assert.rejects(remove(id), /sin historial/)
    await pay(first.id, 10, '2026-03-02')
    await assert.rejects(save(id, cuotas), /sin pagos aplicados/)
  })

  await t.test('anular un contrato exige revertir todos los pagos y conserva el historial y las cuotas', async () => {
    const id = await save(null, cuotas)
    const [first, second] = await installments(id)
    await assert.rejects(voidLoan(id, '    abc   '), /5 caracteres/)
    await pay(first.id, 550, '2026-02-01')
    await pay(second.id, 75, '2026-03-01')
    const history = () => query('select * from pagos where prestamo_id=$1 order by fecha, id', id)
    const payments = await history()
    await reverse(payments[0].id)
    await assert.rejects(voidLoan(id), /pagos aplicados/)
    assert.equal(Number((await getLoan(id)).saldo), 1025)
    await reverse(payments[1].id)
    const originalPayments = await history()
    const originalSchedule = await installments(id)
    await voidLoan(id, '  Registro duplicado  ')
    const loan = await getLoan(id)
    assert.equal(loan.estado, 'ANULADO')
    assert.equal(loan.motivo_anulacion, 'Registro duplicado')
    assert.ok(loan.anulado_en)
    assert.equal(Number(loan.saldo), 0)
    assert.equal(Number(loan.total_pagar), 1100)
    assert.equal(Number(loan.monto), 1000)
    await assert.rejects(voidLoan(id), /ya está anulado/)
    await assert.rejects(pay(second.id, 10, '2026-03-02'))
    await assert.rejects(query('select liquidar_prestamo($1)', id))
    await assert.rejects(query('select recalcular_prestamo_finanzas($1)', id))
    await assert.rejects(query('select eliminar_cuota($1)', first.id))
    await assert.rejects(query("select actualizar_cuota($1,1,'2026-02-01',1,1)", first.id))
    await assert.rejects(save(id, cuotas))
    await assert.rejects(close(id))
    await assert.rejects(remove(id))
    await query("update prestamos set estado='ACTIVO' where id=$1", id)
    await query('delete from cuotas where prestamo_id=$1', id)
    await query('delete from prestamos where id=$1', id)
    assert.deepEqual(await getLoan(id), loan)
    assert.deepEqual(await history(), originalPayments)
    assert.deepEqual(await installments(id), originalSchedule)
  })

  await t.test('la anulación no permite operar sobre contratos de otro usuario', async () => {
    const id = await save(null, cuotas)
    await db.exec('reset role')
    const other = await one('insert into auth.users (id) values (gen_random_uuid()) returning id')
    await query('update prestamos set user_id=$1 where id=$2', other.id, id)
    await db.exec('set role authenticated')
    await assert.rejects(voidLoan(id), /Contrato no encontrado/)
  })

  await t.test('editar y eliminar cuotas recalcula los importes y protege el último vencimiento', async () => {
    const id = await save(null, cuotas)
    const [first, last] = await installments(id)
    const update = () => query("select actualizar_cuota($1,1,'2026-02-01',500,100)", first.id)
    const drop = (cuotaId) => query('select eliminar_cuota($1)', cuotaId)
    await update()
    assert.equal(Number((await getLoan(id)).saldo), 1150)
    await pay(first.id, 5, '2026-02-01')
    await assert.rejects(update(), /pagos aplicados/)
    await assert.rejects(drop(first.id), /pagos aplicados/)
    const payment = await one('select id from pagos where prestamo_id=$1', id)
    await reverse(payment.id)
    await drop(first.id)
    assert.equal((await installments(id))[0].numero, 1)
    assert.equal(Number((await getLoan(id)).saldo), 550)
    await assert.rejects(drop(last.id), /al menos una cuota/)
    assert.equal((await one('select estado from pagos where id=$1', payment.id)).estado, 'ANULADO')
  })

  await t.test('la liquidación respeta la fecha del último pago y el cierre protege todo el historial', async () => {
    const id = await save(null, cuotas)
    const [, last] = await installments(id)
    await pay(last.id, 10, '2026-03-05')
    const result = await one("select * from liquidar_prestamo($1,'2026-02-27')", id)
    assert.equal(Number(result.monto_aplicado), 1090)
    assert.equal(result.cuotas_pagadas, 2)
    assert.equal(result.prestamo_estado, 'PAGADO')
    await assert.rejects(voidLoan(id), /contratos activos/)
    assert.equal(Number(result.prestamo_saldo), 0)
    assert.equal((await one('select fecha_pago::text as fecha from cuotas where id=$1', last.id)).fecha, '2026-03-05')
    await close(id)
    await assert.rejects(voidLoan(id), /contratos activos/)
    const history = () => query('select * from pagos where prestamo_id=$1 order by id', id)
    const payments = await history()
    await assert.rejects(reverse(payments[0].id), /cerrado/)
    await assert.rejects(correct(payments[0].id), /cerrado/)
    await assert.rejects(remove(id), /cerrado/)
    await query('delete from cuotas where prestamo_id=$1', id)
    await query('delete from prestamos where id=$1', id)
    assert.equal((await getLoan(id)).estado, 'CERRADO')
    assert.equal((await installments(id)).length, 2)
    assert.deepEqual(await history(), payments)
  })
})
