# Contabilidad agrícola: reglas de negocio

**Estado:** reglas iniciales acordadas; implementación de gestión en curso  
**Paso:** 2 — base funcional de movimientos, asignaciones y reportes.

## Objetivo propuesto

Conocer ingresos, costos y margen por producto/ciclo productivo y por lote, conservando una sola captura por operación. El alcance inicial se plantea como **contabilidad de gestión** para decisiones de la finca; queda pendiente confirmar que no se requieren libros oficiales ni cálculo tributario en esta etapa.

## Situación actual del proyecto

La tabla `registros` ya guarda fecha, categoría, descripción, cantidad, unidad, `costo`, `ingresos` y referencias opcionales a finca, cultivo, animal y lote. El backend agrega ingresos y costos para el dashboard. La misma tabla también contiene eventos automáticos de bitácora. No hay todavía ciclo productivo, asignaciones de costos, cosechas/inventario ni reglas que obliguen a asociar un importe con un objeto productivo.

## Reglas propuestas para la primera versión

1. **Una operación económica se registra una sola vez.** Informes por producto y por lote consultan el mismo movimiento; cambiar de informe no duplica el importe.
2. **La unidad de análisis agrícola es el ciclo productivo.** Un ciclo identifica producto, finca, lote, fechas y superficie o grupo animal. El lote identifica dónde ocurre la producción; el producto identifica qué se produce. Así, un ciclo puede aparecer en el análisis del producto y del lote.
3. **Cada movimiento es ingreso o egreso, nunca ambos.** La cabecera tiene una sola dirección; sus detalles contienen conceptos y valores positivos. El total se calcula sumando detalles.
4. **Una operación puede tener varios detalles.** Una venta puede incluir distintos productos; cada línea guarda producto, cantidad, unidad, precio unitario y subtotal. Un egreso puede tener distintos conceptos y categorías en el mismo comprobante.
5. **Los costos se clasifican en directos o indirectos por detalle.** Los directos se asocian al ciclo que los consumió. Los indirectos pueden quedar sin asignar temporalmente y luego repartirse entre ciclos con importes explícitos.
6. **Las asignaciones conservan el total de cada detalle.** La suma asignada no puede superar el valor de la línea; si se marca completa, debe igualarlo. Las líneas sin asignar aparecen en una bandeja y no se distribuyen silenciosamente.
7. **Las líneas de ingreso se vinculan con producto y ciclo de origen.** Las ventas registran cantidad y unidad. La producción obtenida se captura como evento separado para calcular costo por kg/litro/unidad; el ingreso por sí solo no prueba cuánto se produjo.
8. **La primera versión no controla pagos ni cobros parciales.** Cada operación guarda su fecha de operación. El seguimiento de pagos queda para una etapa posterior.
9. **La moneda inicial propuesta es USD.** Se conserva la moneda explícita en el movimiento o se documenta USD como configuración invariable del módulo.
10. **La bitácora operativa queda separada de los movimientos financieros.** Si una siembra o una vacunación generan un costo, se enlazan el evento y el movimiento; no se infiere el importe desde texto libre.
11. **La edición queda trazada.** Un movimiento registrado se corrige mediante anulación/reverso con motivo, en vez de borrarlo sin historial.

## Modelo conceptual sugerido

- **Producto:** catálogo administrado por cada finca para lo producido o vendido (p. ej., cacao, maíz, leche, huevos, animales).
- **Ciclo productivo:** instancia de producción de un producto en un lote durante un periodo. En cultivos puede partir del modelo actual `Cultivo`; para ganado permite grupos con vínculos opcionales a animales individuales.
- **Movimiento financiero:** cabecera de ingreso o egreso con fecha, contraparte/comprobante opcionales, estado y autor; contiene una o más líneas.
- **Detalle de movimiento:** línea con producto o categoría, cantidad/unidad si aplica y subtotal. Una venta puede contener varios productos.
- **Asignación del detalle:** distribución de una línea de ingreso/egreso a uno o más ciclos. El lote se obtiene del ciclo para que el mismo importe no se contabilice dos veces.
- **Evento de producción:** cosecha, ordeño, postura u otra salida cuantificada asociada al ciclo.

La recomendación de código es mantener `Registro` para trazabilidad operativa y crear entidades financieras propias; el puente entre evento y movimiento debe ser explícito. Si el negocio requiere partida doble, plan de cuentas o reportes oficiales, se amplía el alcance con asientos y partidas, sin fingir que el balance simple actual cumple esa función.

## Informes que debe soportar el alcance inicial

- Por producto/ciclo: ingresos, costos directos, costos indirectos asignados, margen, cantidad producida y costo unitario cuando haya producción registrada.
- Por lote y periodo: los mismos importes agregados desde sus ciclos, sin repetir movimientos.
- Por finca: resumen de sus lotes/ciclos y lista de detalles sin asignar.
- Filtros por fecha, producto, ciclo, lote, categoría, dirección y estado del movimiento.

## Decisiones acordadas y pendientes

| Decisión | Estado |
|---|---|
| Catálogo de productos | Acordado: cada finca administra el suyo. |
| Ciclo ganadero | Acordado: híbrido, por grupo/ciclo con vínculo opcional a animales individuales. |
| Pagos/cobros | Acordado: no incluir estados ni parciales en la primera versión; se verá después. |
| Líneas de venta | Acordado: una operación puede incluir varias líneas de productos. |
| Fecha de informes | Propuesta aceptada para el diseño inicial: fecha de operación; no habrá fechas de pago en v1. |
| Alcance contable | Pendiente confirmar si el módulo es de gestión o si también debe producir libros oficiales/tributarios. |
| Costos indirectos | Propuesta: reparto manual explícito en v1; definir bases automáticas posteriores (hectáreas, horas, producción, etc.). |
| Inventario | Pendiente decidir si en v1 solo se registran cantidades producidas/vendidas o si se requiere saldo físico y método de valoración. |
| Cierre | Pendiente definir quién puede cerrar/reabrir un ciclo o anular un movimiento. |

## Criterio de aceptación del paso 1

Para empezar una primera entrega se acordaron: catálogo por finca, ciclo ganadero híbrido, pagos/cobros fuera de v1, fecha de operación y ventas con varias líneas. Siguen pendientes el alcance formal/tributario, reglas de unidad e inventario y cierre/reapertura de ciclos; las funciones actuales no deben interpretarse como libros oficiales.

## Estado de implementación

Ya existe una migración aditiva y una primera pantalla para alta de movimientos de varias líneas, productos y ciclos por finca, asignaciones manuales y resúmenes por producto/ciclo/lote. La migración todavía debe aplicarse al entorno para habilitar las tablas. Esta entrega no migra los importes históricos de `registros`, no guarda pagos/cobros parciales, no calcula existencias ni costo unitario de producción y no ofrece todavía el flujo de reasignación desde un movimiento ya guardado.
