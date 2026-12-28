# Préstamos Keydi

Aplicación web para administrar una cartera de préstamos personales: clientes, avales, contratos, cuotas, abonos, vencimientos, documentos y cierres de préstamos pagados.

La interfaz está construida con React y Vite. La autenticación, los datos y los archivos se gestionan con Supabase.

## Funciones principales

- Registro e inicio de sesión con Supabase Auth.
- Rutas privadas y datos aislados por usuario mediante Row Level Security.
- Administración de clientes y avales.
- Creación de préstamos con frecuencia mensual o quincenal.
- Interés total pactado para todo el plazo, sin interés compuesto.
- Generación de cuotas con distribución exacta de centavos.
- Abonos parciales o totales sin permitir sobrepagos.
- Corrección y anulación de pagos conservando el registro original para auditoría.
- Corrección y eliminación de cuotas que todavía no tienen pagos asociados.
- Recálculo automático de capital, intereses, total pagado y saldo.
- Cierre de contratos totalmente pagados conservando su historial.
- Dashboard y alertas de cuotas próximas, vencidas o pagadas parcialmente.
- Clasificación de clientes de mejor a peor según su historial verificable de puntualidad.
- Recibos y recordatorios mediante enlaces de WhatsApp.
- Configuración de acreedora, logo y firmas.
- Contrato y pagaré preparados para impresión.
- Tema claro y oscuro, navegación adaptable y menú lateral plegable.

## Tecnologías

- React 19
- Vite 8
- React Router 7
- React Hook Form
- Tailwind CSS 4
- Lucide React
- Supabase Auth, PostgreSQL y Storage
- Node.js Test Runner

## Requisitos

- Node.js `20.19+` dentro de la rama 20, o Node.js `22.12+`.
- npm.
- Un proyecto de Supabase.
- Las tablas principales `clientes`, `avales`, `prestamos`, `cuotas` y `pagos` creadas en Supabase.

> La migración incluida amplía y protege las tablas principales existentes. También crea la tabla `configuracion`, las políticas de seguridad, los buckets y las funciones financieras.

## Instalación local

1. Instala las dependencias:

   ```bash
   npm install
   ```

2. Crea un archivo `.env.local` en la raíz:

   ```env
   VITE_SUPABASE_URL=https://TU_PROYECTO.supabase.co
   VITE_SUPABASE_ANON_KEY=TU_CLAVE_PUBLICA
   ```

   `VITE_SUPABASE_URL` debe ser la URL base del proyecto. No agregues `/rest/v1/` al final.

3. Ejecuta [supabase/migrations.sql](./supabase/migrations.sql) desde **Supabase Dashboard → SQL Editor** con un usuario propietario del proyecto.

4. Inicia el servidor local:

   ```bash
   npm run dev
   ```

5. Abre la dirección que Vite muestre en la terminal, normalmente:

   ```text
   http://localhost:5173
   ```

## Configuración de Supabase

### Autenticación

La pantalla de acceso permite iniciar sesión y crear una cuenta. Si Supabase exige confirmación de correo, el usuario debe abrir el mensaje recibido antes de iniciar sesión.

Revisa en **Authentication → Providers → Email**:

- Que el proveedor Email esté activo.
- Que el registro de nuevos usuarios esté permitido si se usará el botón `Crear una cuenta nueva`.
- La configuración de confirmación de correo según el flujo deseado.

También puedes crear usuarios desde **Authentication → Users** en el panel de Supabase. No insertes contraseñas directamente en las tablas de `auth` mediante SQL.

### Migración de base de datos

El archivo [supabase/migrations.sql](./supabase/migrations.sql) instala:

- Columnas financieras, documentales y de auditoría.
- Índices para consultas por usuario y préstamo.
- Row Level Security para todas las tablas de la aplicación.
- Tabla `configuracion`.
- Buckets públicos `firmas` y `documentos`, con escritura restringida a la carpeta de cada usuario.
- Funciones RPC para operaciones financieras atómicas.

Funciones financieras incluidas:

| Función | Propósito |
| --- | --- |
| `guardar_prestamo` | Guarda el préstamo y las cuotas en una transacción y valida los importes contra el interés pactado. |
| `eliminar_prestamo_borrador` | Elimina un borrador activo sin historial de pagos junto con sus cuotas. |
| `recalcular_prestamo_finanzas` | Recalcula capital, interés, total, saldo y estado desde las cuotas. |
| `recalcular_cuota_desde_pagos` | Reconstruye el total pagado usando únicamente movimientos aplicados. |
| `registrar_abono` | Registra un abono parcial o total y actualiza cuota y préstamo en una sola operación. |
| `liquidar_prestamo` | Aplica el saldo contractual completo a todas las cuotas pendientes y deja el préstamo `PAGADO`. |
| `corregir_pago` | Marca el pago original como corregido, crea su reemplazo y recalcula saldos. |
| `anular_pago` | Anula un pago sin borrarlo y devuelve su importe al saldo pendiente. |
| `anular_prestamo` | Retira un contrato activo sin pagos aplicados de la cartera y registra el motivo y la fecha. |
| `actualizar_cuota` | Corrige una cuota sin pagos asociados. |
| `eliminar_cuota` | Elimina una cuota válida, renumera el calendario y recalcula el préstamo. |
| `cerrar_prestamo_pagado` | Cambia a `CERRADO` un contrato cuyo saldo recalculado sea cero. |

**Antes de desplegar el frontend**, ejecuta la versión actualizada de `migrations.sql` en el SQL Editor. La creación y edición de préstamos requieren `guardar_prestamo`. La migración conserva las fechas e importes de los calendarios existentes. Al final se solicita a PostgREST recargar el esquema para que las funciones RPC queden disponibles.

## Reglas financieras

- El interés se calcula sobre el capital en centavos con dos decimales de porcentaje y se redondea al centavo más cercano. Medio centavo se redondea hacia arriba.
- Las cuotas quincenales vencen los días 1 y 16. Cada cuota debe sumar al menos un centavo.
- El contrato y el pagaré detallan los importes del calendario agrupando cuotas consecutivas del mismo valor. Si se ajustan las cuotas, los documentos muestran el importe de interés vigente y el último vencimiento cuando ya no corresponden la tasa o el plazo originales.
- Un abono debe ser mayor que cero y no puede superar el saldo de la cuota.
- Un abono exacto cambia la cuota a `PAGADA`; uno menor la cambia a `PARCIAL`.
- Un pago corregido conserva el movimiento original como `CORREGIDO` y crea un reemplazo `APLICADO`.
- Un pago anulado permanece en el historial como `ANULADO`, pero deja de afectar el saldo.
- Un préstamo activo en borrador se puede editar al anular el último pago aplicado. Los movimientos anulados y corregidos se conservan. Si se acorta el plazo, los movimientos de cuotas retiradas quedan en el historial del préstamo sin cuota asociada. La eliminación sigue reservada a borradores sin historial.
- Una liquidación anticipada cubre en una sola transacción el saldo contractual de todas las cuotas pendientes, registra un movimiento por cuota y deja el préstamo `PAGADO`.
- Las cuotas con pagos `APLICADO` no pueden corregirse ni eliminarse. Primero debe corregirse o anularse el pago asociado.
- Un préstamo queda `PAGADO` cuando todas sus cuotas tienen saldo cero.
- La baja administrativa cambia el préstamo de `PAGADO` a `CERRADO` sin eliminar pagos, cuotas ni documentos.
- Un contrato con saldo pendiente no puede cerrarse. Después del cierre se puede consultar el historial y reenviar comprobantes, pero ya no se permiten correcciones ni anulaciones.
- El comprobante de WhatsApp usa el saldo devuelto al registrar el pago. Al reenviar un movimiento desde Pagadas se informa el saldo actual del préstamo.
- Las operaciones críticas se ejecutan dentro de funciones PostgreSQL para evitar escrituras parciales o saldos inconsistentes.

Flujo normal de estados:

```text
ACTIVO → PAGADO → CERRADO
ACTIVO → ANULADO
```

### Anular un contrato

En **Préstamos**, localiza el contrato por cliente y número. Si aún tiene abonos aplicados, anúlalos primero en **Pagos → Pagadas**. Selecciona **Anular**, comprueba el contrato y el total, escribe un motivo de al menos cinco caracteres y confirma con **Anular contrato**.

La anulación es definitiva en la aplicación. El saldo por cobrar queda en cero sin registrar un ingreso. El contrato deja de aparecer en los totales de cartera, la puntuación del cliente, las cuotas, las alertas y la generación de documentos. Se conservan los importes originales, el calendario y los movimientos. Consulta el motivo y la fecha en **Préstamos → Anulados** y los pagos revertidos en **Pagos → Anuladas**.

## Comandos disponibles

| Comando | Descripción |
| --- | --- |
| `npm run dev` | Inicia el servidor de desarrollo. |
| `npm run build` | Genera la compilación de producción en `dist/`. |
| `npm run preview` | Sirve localmente la compilación de producción. |
| `npm run lint` | Ejecuta ESLint sobre el proyecto. |
| `npm test` | Comprueba cálculos, documentos, WhatsApp y operaciones SQL en PostgreSQL en memoria con PGlite y datos ficticios. |

Antes de desplegar una versión nueva se recomienda ejecutar:

```bash
npm test
npm run lint
npm run build
```

## Estructura principal

```text
src/
├── components/        Componentes compartidos de interfaz y navegación
├── context/           Sesión y cliente de Supabase
├── lib/               Configuración, consultas y utilidades de datos
├── pages/             Dashboard, clientes, préstamos, cuotas y pagos
├── styles/            Estilos de impresión
└── utils/             Cálculos, formatos, validaciones y WhatsApp
supabase/
└── migrations.sql     Seguridad, almacenamiento y funciones financieras
tests/
├── contractSchedule.test.js
├── customerRanking.test.js
├── db.test.js
├── financialRpc.test.js
├── loanCalculator.test.js
├── paymentCalculator.test.js
├── paymentHistory.test.js
├── portfolio.test.js
└── whatsapp.test.js
```

Las decisiones visuales y los patrones reutilizables están documentados en [.interface-design/system.md](./.interface-design/system.md).

## Despliegue en Vercel

1. Importa el repositorio en Vercel.
2. Configura estas variables para los ambientes necesarios:

   ```text
   VITE_SUPABASE_URL
   VITE_SUPABASE_ANON_KEY
   ```

3. Usa `npm run build` como comando de compilación y `dist` como directorio de salida si Vercel no los detecta automáticamente.
4. Agrega el dominio desplegado a las URL permitidas de Supabase Auth cuando corresponda.

Nunca expongas la `service_role` key en el frontend ni la guardes en archivos `.env` que se suban al repositorio.

## Solución de problemas

### No permite iniciar sesión

- Confirma que el correo y la contraseña sean correctos.
- Comprueba si el correo requiere confirmación.
- Verifica que `.env.local` contenga la URL base y la clave pública correctas.
- Reinicia `npm run dev` después de modificar variables de entorno.

### No permite registrar usuarios

- Confirma que el registro esté habilitado en Supabase Auth.
- Revisa los límites de envío de correo y la configuración del proveedor Email.
- Si el usuario ya existe, inicia sesión o adminístralo desde **Authentication → Users**.

### Supabase no encuentra una función financiera

Ejecuta nuevamente [supabase/migrations.sql](./supabase/migrations.sql) en el SQL Editor y recarga la aplicación.

### Los datos no aparecen

- Comprueba que la sesión esté activa.
- Verifica que los registros tengan el `user_id` del usuario autenticado.
- Revisa las políticas RLS y la consola del navegador.

### El modo claro u oscuro se ve incorrectamente

Limpia la preferencia `theme` de `localStorage` o usa el botón de tema de la barra superior. La preferencia se guarda por navegador.
