import test from 'node:test'
import assert from 'node:assert/strict'
import { rankCustomersByPunctuality } from '../src/utils/customerRanking.js'

const clients = [
  { id: 'a', nombre: 'ANA' },
  { id: 'b', nombre: 'BEATRIZ' },
  { id: 'c', nombre: 'CARLA' },
]

const loans = [
  { id: 'pa', cliente_id: 'a' },
  { id: 'pb', cliente_id: 'b' },
  { id: 'pc', cliente_id: 'c' },
]

test('ordena clientes por puntualidad y usa el volumen de historial para desempatar', () => {
  const ranking = rankCustomersByPunctuality({
    clients,
    loans,
    today: '2026-12-02',
    installments: [
      { prestamo_id: 'pa', total: 100, pagado: 100, fecha_vencimiento: '2026-10-01', fecha_pago: '2026-10-01' },
      { prestamo_id: 'pa', total: 100, pagado: 100, fecha_vencimiento: '2026-11-01', fecha_pago: '2026-10-30' },
      { prestamo_id: 'pb', total: 100, pagado: 100, fecha_vencimiento: '2026-10-01', fecha_pago: '2026-10-01' },
    ],
  })

  assert.deepEqual(ranking.map((row) => row.id), ['a', 'b', 'c'])
  assert.equal(ranking[0].puntualidad, 100)
  assert.equal(ranking[0].evaluadas, 2)
  assert.equal(ranking[2].puntualidad, null)
})

test('penaliza pagos tardíos y cuotas vencidas, pero ignora cuotas futuras pendientes', () => {
  const ranking = rankCustomersByPunctuality({
    clients,
    loans,
    today: '2026-12-02',
    installments: [
      { prestamo_id: 'pa', total: 100, pagado: 100, fecha_vencimiento: '2026-10-01', fecha_pago: '2026-10-03' },
      { prestamo_id: 'pa', total: 100, pagado: 25, fecha_vencimiento: '2026-11-01', fecha_pago: null },
      { prestamo_id: 'pb', total: 100, pagado: 0, fecha_vencimiento: '2027-01-01', fecha_pago: null },
    ],
  })

  const ana = ranking.find((row) => row.id === 'a')
  const beatriz = ranking.find((row) => row.id === 'b')
  assert.equal(ana.puntualidad, 0)
  assert.equal(ana.atrasadas, 1)
  assert.equal(ana.vencidas, 1)
  assert.equal(beatriz.evaluadas, 0)
  assert.equal(beatriz.calificacion, 'Sin historial')
})

test('una cuota reabierta tras anular su pago deja de contar como puntual y aparece vencida', () => {
  const ranking = rankCustomersByPunctuality({
    clients: [clients[0]],
    loans: [loans[0]],
    today: '2026-12-02',
    installments: [
      { prestamo_id: 'pa', total: 100, pagado: 0, fecha_vencimiento: '2026-11-01', fecha_pago: null },
    ],
  })

  assert.equal(ranking[0].puntualidad, 0)
  assert.equal(ranking[0].puntuales, 0)
  assert.equal(ranking[0].vencidas, 1)
})

test('una cuota antigua de valor cero no penaliza la puntualidad del cliente', () => {
  const [row] = rankCustomersByPunctuality({
    clients: [clients[0]], loans: [loans[0]], today: '2026-12-28',
    installments: [{ prestamo_id: 'pa', total: 0, pagado: 0, fecha_vencimiento: '2026-12-01' }],
  })
  assert.equal(row.evaluadas, 0)
  assert.equal(row.vencidas, 0)
})
