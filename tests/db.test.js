import test from 'node:test'
import assert from 'node:assert/strict'
import { friendlyError } from '../src/lib/db.js'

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
