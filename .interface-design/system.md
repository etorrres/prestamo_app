# Sistema de interfaz — Préstamos Keydi

## Dirección y sensación

- **Persona:** administradora de una cartera de préstamos personales que necesita revisar saldos, vencimientos y movimientos con rapidez y sin ambigüedad.
- **Tarea principal:** identificar qué requiere atención y registrar operaciones financieras con confianza.
- **Sensación:** libro contable contemporáneo; sobrio, preciso, calmado y cercano. La interfaz debe sentirse como una herramienta financiera de trabajo, no como una plantilla SaaS genérica.
- **Firma:** el resumen de cartera combina saldo dominante, progreso de recuperación y estados financieros explícitos. Los importes usan cifras tabulares en toda la aplicación.
- **Vocabulario visual:** papel, tinta, libro mayor, billete, saldo, vencimiento y cartera.

## Paleta semántica

Usar siempre los tokens existentes en `src/index.css`; evitar hexadecimales nuevos en componentes.

| Token | Claro | Oscuro | Uso |
| --- | --- | --- | --- |
| `--ledger-canvas` | `#f5f7f5` | `#0d1412` | Fondo general |
| `--ledger-paper` | `#ffffff` | `#121c19` | Superficies elevadas |
| `--ledger-inset` | `#f0f3f1` | `#0f1715` | Entradas y superficies hundidas |
| `--ledger-ink` | `#15211d` | `#edf4f1` | Texto principal |
| `--ledger-muted` | `#66736e` | `#95a39e` | Texto secundario y metadatos |
| `--ledger-line` | tinta al 9% | blanco al 7.5% | Separaciones silenciosas |
| `--ledger-line-strong` | tinta al 15% | blanco al 13% | Controles y foco estructural |
| `--banknote` | `#087a55` | `#35c28a` | Acción principal y progreso positivo |
| `--banknote-strong` | `#066444` | `#56d7a4` | Hover y énfasis |
| `--banknote-soft` | `#e8f5ef` | verde al 10% | Selección y foco suave |
| `--overdue` | `#c83c3c` | semántico equivalente | Vencido, error o riesgo |
| `--due-soon` | `#b7791f` | semántico equivalente | Atención próxima |

Mantener una distribución aproximada 60/30/10: lienzo neutro, superficies de papel y verde billete reservado para acciones, selección y progreso.

## Profundidad, forma y espaciado

- **Estrategia:** sombras muy sutiles más bordes de baja opacidad. En modo oscuro, la jerarquía depende principalmente de bordes y cambios pequeños de superficie.
- **Unidad base:** 4 px.
- **Densidad:** controles de trabajo compactos con 12–16 px internos; tarjetas principales con 18–30 px según jerarquía.
- **Radios:** 11–12 px para controles, 14–16 px para tarjetas y tablas, 18–22 px para héroes y modales.
- **Separación de página:** `gap: 24px`; contenido centrado hasta 1440 px con 16/24/32 px de margen responsivo.
- **Movimiento:** 150–220 ms, `ease-out` o `cubic-bezier(0.23, 1, 0.32, 1)`. Animar solo opacidad y transform cuando sea posible. Presión de botón `scale(0.97)` y respeto a `prefers-reduced-motion`.

## Jerarquía tipográfica

- Familia actual: `Inter`, seguida de la pila del sistema. No introducir otra fuente sin revisar todo el producto.
- Escala aproximada 1.25 y jerarquía reforzada mediante peso y color:
  - Etiqueta/eyebrow: 10–11 px, 700, mayúsculas, tracking 0.10–0.16 em.
  - Metadato: 11–12 px, 400–600, color apagado.
  - Cuerpo/control: 14 px, 400–600.
  - Título de sección: 18–21 px, 700.
  - Título de página: 28 px, 700, tracking `-0.025em`.
  - Importe protagonista: `clamp(1.85rem, 7vw, 3.5rem)`, 750, tracking `-0.045em`.
- Todo importe, saldo, cuota, fecha numérica o métrica dinámica debe usar `font-variant-numeric: tabular-nums`.
- Usar `--ledger-ink` para valores, `--ledger-muted` para contexto y color semántico solo cuando comunique un estado.

## Patrones de componentes

### Botones

- **Primario:** altura mínima 44 px; padding 8 × 16 px; radio 12 px; texto 14/600; fondo `--banknote`; foco visible y estado deshabilitado.
- **Secundario:** mismas medidas; `--ledger-paper`, borde `--ledger-line-strong`, texto `--ledger-ink`.
- **Icono:** 40 × 40 px; radio 12 px; borde silencioso; `aria-label` obligatorio.
- Las acciones destructivas usan rojo únicamente en el control y confirmación, no como decoración.

### Campos

- Altura mínima 44 px; padding 10 × 14 px; radio 12 px.
- Fondo hundido `--ledger-inset`; al enfocar cambia a `--ledger-paper` y anillo `--banknote-soft`.
- Etiqueta de 12 px/600 sobre el campo; error de 12 px/500 debajo.
- Cada formulario debe incluir estados de envío, error y éxito, y bloquear envíos repetidos.
- En Pagos, el formulario de registro no ocupa una columna permanente: se abre desde el botón principal en un modal. Cliente y contrato comparten fila; fecha, método y monto comparten una segunda fila; saldo de cuota y liquidación usan resúmenes financieros visibles antes de confirmar.

### Superficies y métricas

- **Surface:** radio 16 px; borde `--ledger-line`; sombra `0 1px 2px rgba(21,33,29,.025), 0 8px 24px rgba(21,33,29,.035)`.
- **Metric card:** padding 18 px; radio 15 px. Etiqueta pequeña y valor de 21 px/700; el icono es secundario, nunca el foco.
- **Portfolio hero:** es el foco del dashboard. Saldo grande, progreso de recuperación y métricas de vencimiento; padding 24–30 px y radio 18 px.
- Evitar cuadrículas de tarjetas idénticas cuando una cifra tenga mayor importancia. El saldo de cartera debe dominar.
- El dashboard usa tres niveles: saldo por recuperar como héroe, total prestado y recuperado como importes financieros permanentes, una franja compacta de alertas y la reputación de pago.
- No mostrar próximas cuotas en el dashboard. Esa agenda pertenece a Cuotas/Alertas; el inicio prioriza posición financiera y calidad de clientes.
- La reputación de clientes es una lista ordenada con posición, porcentaje, muestra evaluada y barra delgada. El primer lugar recibe un tratamiento verde suave; los demás conservan superficies neutrales.

### Navegación

- Sidebar de escritorio: 268 px expandido y 84 px colapsado; comparte el fondo del lienzo y se separa con un borde tenue.
- En escritorio hay un único control para contraer/expandir. En móvil ese espacio se usa para abrir el drawer.
- Navegación móvil inferior con cinco destinos principales; drawer para el conjunto completo.
- La selección usa `--banknote-soft`, texto verde y un punto de estado; no usar bloques saturados.

### Tablas, modales y estados

- Tabla dentro de contenedor con radio 14 px; encabezado `--ledger-inset`; fila mínima visual cercana a 56 px y hover verde al 3.5%.
- Acciones de fila con botón semántico, tooltip/título y estado deshabilitado cuando la operación no sea válida.
- No mostrar botones muertos para registros financieros protegidos: sustituir las acciones por una etiqueta `Protegida` con el motivo disponible. Los errores de una acción modal deben aparecer dentro del propio modal.
- Modal responsivo: hoja inferior en móvil y panel centrado en escritorio; radio superior/marco de 20 px; cabecera fija y cierre accesible.
- Badges: píldora, 12 px/600, anillo interno de 1 px. Estados oficiales: `ACTIVO`, `PENDIENTE`, `PARCIAL`, `PAGADA`, `PAGADO`, `CERRADO`, `VENCIDA`, `HOY`, `PROXIMA`, `CANCELADO`, `APLICADO`, `CORREGIDO`, `ANULADO`.
- El historial de Pagos se divide en tres filtros segmentados con conteo: `Pendientes` muestra cuotas con saldo y acceso directo a pagar; `Pagadas` muestra movimientos `APLICADO`; `Anuladas` conserva `ANULADO` y `CORREGIDO` para auditoría.

## Patrones de interacción financiera

- Mostrar siempre **pagado** y **saldo restante**, no solo el total original.
- Un abono puede ser parcial o cubrir exactamente el saldo. Ofrecer “Usar saldo total” como atajo visible.
- Nunca permitir sobrepagos, importes no positivos ni pagos sobre cuotas ya saldadas.
- Una cuota con pagos `APLICADO` no se corrige ni elimina desde la interfaz. Debe corregirse o anularse el pago primero; después la acción de cuota se habilita automáticamente.
- Los pagos nunca se borran físicamente: una corrección conserva el original como `CORREGIDO` y crea un reemplazo `APLICADO`; una anulación conserva el registro como `ANULADO`. El motivo es obligatorio y aparece en el historial.
- Las acciones de historial “Corregir” y “Anular” deben mostrar texto además del icono para evitar ambigüedad. Anular siempre requiere confirmación y motivo.
- La liquidación anticipada muestra antes de confirmar el saldo contractual exacto y el número de cuotas afectadas. Aplica un movimiento por cuota pendiente en una única transacción y deja el préstamo `PAGADO`; no descuenta el interés contractual futuro.
- Corregir una cuota muestra número, vencimiento, capital, interés y total resultante antes de confirmar.
- Eliminar una cuota requiere confirmación y recalcula/renumera el calendario de forma atómica.
- Un contrato solo puede darse de baja cuando su saldo recalculado sea cero. El estado final es `CERRADO` y se conserva todo el historial.
- Flujo de estados del préstamo: `ACTIVO → PAGADO → CERRADO`. `CERRADO` es histórico, no equivale a eliminar.
- Todas las mutaciones financieras críticas deben ejecutarse mediante RPC/transacción en Supabase y devolver el saldo actualizado. La UI no debe encadenar escrituras independientes.
- Después de cada operación, mostrar resultado concreto: monto aplicado, saldo de cuota y estado del préstamo.
- El total recuperado del dashboard suma únicamente pagos `APLICADO`; los movimientos `ANULADO` y `CORREGIDO` nunca cuentan como dinero recuperado.
- La puntualidad se calcula con cuotas completamente pagadas en o antes del vencimiento. Pagos tardíos y cuotas vencidas reducen el porcentaje; cuotas futuras pendientes no afectan la calificación.

## Accesibilidad y estados obligatorios

- Área táctil mínima de 44 × 44 px para acciones principales y 40 × 40 px para iconos.
- Todo control tiene hover, active, focus-visible y disabled.
- Toda vista de datos contempla carga, vacío, error y éxito.
- Mantener contraste legible en claro y oscuro; nunca usar texto claro codificado directamente sobre `--ledger-paper`.
- Los modales requieren `role="dialog"`, `aria-modal="true"`, cierre visible y retorno de foco cuando se mejore el componente base.

## Reglas para futuras pantallas

1. Reutilizar clases y componentes existentes antes de crear variantes nuevas.
2. Una vista tiene un único foco: la acción o cifra por la que la persona abrió esa pantalla.
3. El color comunica estado o acción; el espacio y el peso construyen la jerarquía.
4. No mezclar sombras dramáticas, degradados decorativos, radios aleatorios ni colores fuera de los tokens.
5. Verificar escritorio y móvil, modo claro y oscuro, estados vacíos y operaciones deshabilitadas.
6. Probar cálculos monetarios en centavos y validar la misma regla tanto en cliente como en base de datos.
