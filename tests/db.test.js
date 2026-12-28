import test from 'node:test'
import assert from 'node:assert/strict'
import { friendlyError, selectUserRows } from '../src/lib/db.js'

test('identifica columnas pendientes de la migración financiera', () => {
  assert.match(
    friendlyError({ code: '42703', message: 'column pagos.estado does not exist' }),
    /migración financiera está pendiente/i,
  )
})

test('identifica funciones que todavía no están en el esquema de Supabase', () => {
  assert.match(
    friendlyError({ code: 'PGRST202', message: 'Could not find the function public.anular_pago in the schema cache' }),
    /migración financiera está pendiente/i,
  )
})

test('recupera todas las páginas aunque el servidor limite las filas por consulta', async () => {
  const rows = Array.from({ length: 1003 }, (_, id) => ({ id }))
  const orders = []
  const query = {
    from() { return this },
    select() { return this },
    eq() { return this },
    order(key) { orders.push(key); return this },
    range(from, to) {
      return { data: rows.slice(from, Math.min(from + 500, to + 1)), count: from === 0 ? rows.length : null }
    },
  }
  const result = await selectUserRows(query, 'pagos', 'cliente', { order: 'fecha' })
  assert.deepEqual(result.data, rows)
  assert.deepEqual(orders, ['fecha', 'id', 'fecha', 'id', 'fecha', 'id'])
  query.range = (start) => start ? { data: [] } : { data: [rows[0]], count: 2 }
  const incomplete = await selectUserRows(query, 'pagos', 'cliente')
  assert.ok(incomplete.error)
  assert.equal(incomplete.data, null)
})
