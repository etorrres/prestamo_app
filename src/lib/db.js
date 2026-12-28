export function friendlyError(error) {
  if (!error) return ''
  const message = String(error.message || '')
  const code = String(error.code || '')
  const financialMessages = [
    'El abono debe ser mayor que cero.',
    'La cuota ya está pagada.',
    'El abono no puede superar el saldo de la cuota.',
    'El pago corregido no puede superar el saldo disponible de la cuota.',
    'Los pagos aplicados superan el total de la cuota.',
    'Contrato no encontrado.',
    'Solo se permiten cambios en borradores sin historial de pagos.',
    'Solo se pueden editar borradores activos sin pagos aplicados.',
    'Solo se pueden eliminar borradores sin historial de pagos.',
    'No se pudo conservar el historial de pagos.',
    'Revisa los datos del contrato.',
    'Las cuotas no coinciden con el contrato.',
    'El total de la cuota debe ser mayor que cero.',
    'Cuota no encontrada.',
    'Pago no encontrado.',
    'El pago ya fue revertido.',
    'El pago no tiene una cuota asociada.',
    'Indica un motivo de anulación de al menos 5 caracteres.',
    'Indica un motivo de corrección de al menos 5 caracteres.',
    'No se puede corregir una cuota que tiene pagos aplicados.',
    'No se puede eliminar una cuota que tiene pagos aplicados.',
    'El contrato debe conservar al menos una cuota.',
    'Ya existe otra cuota con ese número.',
    'Solo se puede cerrar un contrato pagado en su totalidad.',
    'El contrato ya está cerrado.',
    'El contrato ya está anulado.',
    'Solo se pueden anular contratos activos.',
    'Anula todos los pagos aplicados antes de anular el contrato.',
    'El contrato no tiene saldo pendiente.',
    'No fue posible completar la liquidación del contrato.',
  ]
  const financialMessage = financialMessages.find((candidate) => message.includes(candidate))
  if (financialMessage) return financialMessage
  if (
    code === '42703' ||
    code === 'PGRST202' ||
    message.includes('Could not find the function') ||
    message.includes('schema cache') ||
    (message.includes('column') && message.includes('does not exist'))
  ) {
    return 'La migración financiera está pendiente o incompleta. Ejecuta el archivo actualizado supabase/migrations.sql en el SQL Editor de Supabase y recarga la aplicación.'
  }
  if (code === '42501' || message.includes('permission denied') || message.includes('row-level security')) {
    return 'Supabase rechazó la operación por permisos. Ejecuta nuevamente la migración financiera con un usuario propietario del proyecto.'
  }
  return 'No se pudo completar la operacion. Verifica la conexion y las migraciones SQL.'
}

export function auditFields(userId, includeCreation = false) {
  const now = new Date().toISOString()
  return {
    ...(includeCreation ? { fecha_creacion: now } : {}),
    fecha_actualizacion: now,
    user_id: userId,
  }
}

export async function selectUserRows(supabase, table, userId, options = {}) {
  const { ascending = false, order = 'fecha_creacion', select = '*' } = options
  if (!supabase || !userId) return { data: [], error: null }

  // El servidor puede limitar la respuesta incluso si se pide una página mayor.
  const rows = []
  let total
  do {
    let query = supabase.from(table).select(select, rows.length ? {} : { count: 'exact' }).eq('user_id', userId)
    if (order) query = query.order(order, { ascending })
    if (order !== 'id') query = query.order('id', { ascending: true })
    const { data, error, count } = await query.range(rows.length, rows.length + 999)
    if (error) return { data: null, error }
    total ??= count
    if (!data?.length && rows.length < total) {
      return { data: null, error: new Error('Consulta incompleta') }
    }
    rows.push(...(data ?? []))
  } while (rows.length < total)
  return { data: rows, error: null }
}

export async function insertUserRow(supabase, table, userId, payload) {
  return supabase
    .from(table)
    .insert({ ...payload, ...auditFields(userId, true) })
    .select()
    .single()
}

export async function updateUserRow(supabase, table, userId, id, payload) {
  return supabase
    .from(table)
    .update({ ...payload, ...auditFields(userId) })
    .eq('id', id)
    .eq('user_id', userId)
    .select()
    .single()
}

export async function deleteUserRow(supabase, table, userId, id) {
  return supabase.from(table).delete().eq('id', id).eq('user_id', userId)
}
