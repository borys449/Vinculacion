# Contabilidad agrícola: modelo lógico

**Estado:** modelo implementado en código; falta habilitar y validar contra la base de datos  
**Depende de:** reglas de negocio de `01-reglas-de-negocio.md`  
**Alcance de esta etapa:** migración aditiva y primer flujo de captura e informes; no migra ni modifica los datos históricos.

## Criterios de diseño

- Un importe financiero se captura una vez y puede asignarse a varios ciclos mediante filas de distribución.
- El ciclo productivo permite obtener la misma operación en reportes por producto y por lote. El lote se obtiene del ciclo, no se duplica como una segunda asignación.
- Los registros operativos actuales (`Registro`) conservan la bitácora; los movimientos económicos tienen entidad propia.
- Cada tabla económica y productiva queda limitada a la `fincaId` del usuario en rutas, consultas y relaciones, no solo en la interfaz.
- Importes se guardan en `DECIMAL`, nunca en coma flotante. Los totales de cabecera se recalculan y contrastan con la suma de líneas.

## Entidades propuestas

| Entidad | Responsabilidad y campos principales |
|---|---|
| `Producto` | Catálogo propio de cada finca: `id`, `fincaId`, `nombre`, `tipo` (`agricola`/`pecuario`), `unidadBase`, `activo`. Un producto como cacao puede tener muchos ciclos; leche y huevos también pueden ser productos. Restricción única sugerida: finca + tipo + nombre normalizado. |
| `CicloProductivo` | Centro de costo productivo: `id`, `fincaId`, `loteId`, `productoId`, `nombre/codigo`, `fechaInicio`, `fechaFin`, `estado`, `area`, `unidadArea`, `observaciones`. Para cultivo representa una siembra/campaña concreta; para ganado, un periodo/grupo productivo. |
| `CicloAnimal` | Tabla puente: `cicloId`, `ganadoId`, `desde`, `hasta`. Permite seguimiento del grupo y trazabilidad individual. En una asignación o evento, `ganadoId` puede precisar un animal concreto. |
| `CategoriaFinanciera` | Catálogo de categorías con `fincaId` (o global si el negocio lo decide), `nombre`, `direccion` (`ingreso`/`egreso`), `tipoCosto` (`directo`/`indirecto`, solo egresos) y `activo`. Evita depender de texto libre. |
| `MovimientoFinanciero` | Cabecera: `id`, `fincaId`, `direccion`, `fechaOperacion`, `descripcion`, `moneda`, `estado` (`borrador`/`registrado`/`anulado`), `proveedorCliente`, `comprobante`, `registradoPorId`, `anuladoPorId`, `motivoAnulacion`. Tiene varios detalles. No guarda estado ni fecha de pago/cobro en v1. |
| `DetalleMovimiento` | Línea: `movimientoId`, `productoId` (obligatorio para venta; opcional en egreso), `categoriaId` (obligatoria para egreso), `descripcion`, `cantidad`, `unidad`, `precioUnitario`, `importeLinea`. Una venta puede mezclar productos; cada línea conserva cantidad y subtotal propios. El total de cabecera es la suma de líneas. |
| `AsignacionFinanciera` | Distribución de un detalle: `detalleMovimientoId`, `cicloId`, `ganadoId` (opcional para el nivel individual), `importeAsignado`, `cantidadAsignada` (opcional para ventas), `tipoCosto` y `criterio` (`directo`/`manual`/futura base automática). Las sumas se validan contra el importe y cantidad de esa línea. |
| `EventoProduccion` | Resultado físico: `cicloId`, tipo de evento (`cosecha`, `ordeño`, `postura`, `pérdida`, etc.), fecha, `cantidad`, `unidad`, observaciones. Si se vincula a animal específico, puede incluir `ganadoId`. |

### Relaciones

```text
Finca 1 ── N Lote
Finca 1 ── N Producto
Producto 1 ── N CicloProductivo N ── 1 Lote
CicloProductivo N ── N Ganado (por CicloAnimal)
Finca 1 ── N MovimientoFinanciero
MovimientoFinanciero 1 ── N DetalleMovimiento
DetalleMovimiento 1 ── N AsignacionFinanciera N ── 1 CicloProductivo
CicloProductivo 1 ── N EventoProduccion
Registro operativo 0..1 ── N MovimientoFinanciero (referencia opcional)
```

El enlace con bitácora es opcional: una compra puede existir sin evento operativo asociado; una aplicación de fertilizante puede enlazar al evento de aplicación. La bitácora no es la fuente del importe.

## Reglas de integridad del backend

1. La dirección de la categoría debe coincidir con la dirección del movimiento.
2. `importeLinea > 0`; ingreso y egreso no se guardan en columnas paralelas.
3. La suma de `importeLinea` es el total de cabecera; no se acepta una cifra de cabecera que no coincida.
4. El detalle y el producto/categoría pertenecen a la misma finca del movimiento.
5. Una asignación pertenece a una finca igual a la del movimiento, el ciclo, el lote, el producto y, si se captura, el animal.
6. `SUM(asignaciones.importeAsignado) <= detalle.importeLinea`; al marcar la distribución completa, debe ser igual con precisión de centavos. La cantidad asignada de una venta sigue la misma regla respecto de la cantidad de línea.
7. Un costo indirecto puede quedar sin asignar y aparece como pendiente; no entra al margen por ciclo/lote hasta asignarse.
8. Un movimiento anulado no suma en informes; se conserva para auditoría. No se elimina físicamente.
9. `EventoProduccion.cantidad >= 0`; su unidad debe corresponder al catálogo/unidad base o convertirse antes de agregar.
10. Un ciclo cerrado no acepta movimientos nuevos sin reapertura autorizada; los reportes conservan el estado y periodo del ciclo.

## Ejemplo sin duplicación

Compra de fertilizante por USD 100 para dos ciclos: una cabecera con una línea de egreso de USD 100 y dos asignaciones (USD 60 al ciclo de cacao del lote A y USD 40 al ciclo de maíz del lote B). El informe de cacao muestra USD 60; el de maíz muestra USD 40; el total de la finca cuenta USD 100 una sola vez.

Venta por USD 150 con dos líneas: 10 kg de cacao por USD 100 y 5 kg de maíz por USD 50. Cada línea selecciona su producto y ciclo de origen; si mezcla producción de varios ciclos del mismo producto, se reparte el subtotal y la cantidad entre ellos. Los informes por producto/lote agregan detalles asignados y el total de cabecera se cuenta una sola vez.

## Flujo de frontend propuesto

La página actual `/registros` muestra registros con un solo `costo` o `ingresos`. La propuesta es evolucionar esa experiencia a un formulario guiado:

1. **Iniciar operación:** elegir `Ingreso` o `Egreso`, fecha de operación y datos opcionales de proveedor/cliente, referencia o comprobante. No se muestran campos de pagos/cobros en esta versión.
2. **Agregar detalles:** una tabla editable permite añadir/quitar líneas y muestra el subtotal de cada una y el total. Para ingresos, cada línea pide producto del catálogo de esa finca, cantidad, unidad, precio unitario y subtotal calculado. Para egresos, cada línea pide categoría, descripción/concepto y monto; cantidad y unidad pueden ser opcionales. Las categorías de egreso indican costo directo o indirecto.
3. **Asignar líneas:** cada detalle muestra cuánto falta asignar. En costo directo, se elige ciclo productivo (y opcionalmente animal) y por defecto se asigna el 100%; puede dividirse entre ciclos si el gasto benefició a varios. En costo indirecto, se agregan varios ciclos y se captura importe o porcentaje por ciclo. Para ingresos, cada línea se vincula al ciclo que produjo el producto; una línea puede repartirse entre ciclos del mismo producto, asignando también cantidad.
4. **Revisar antes de guardar:** resumen de ingreso/egreso, total de líneas, suma asignada, saldo pendiente y distribución por ciclo/lote. El frontend no permite exceder importes/cantidades; el backend vuelve a validar todo dentro de una transacción.
5. **Guardar una operación:** cabecera, detalles y asignaciones se guardan atómicamente. Si una parte falla, no queda una venta con líneas incompletas. El listado muestra total de cabecera, cantidad de líneas, fecha y estado de asignación (completa/pendiente).
6. **Consultar resultados:** filtros por finca, fechas, producto, ciclo y lote; el detalle de una operación deja ver sus líneas y asignaciones. Ingresos/costos sin ciclo asignado quedan visibles en la bandeja de pendientes y se excluyen del margen por ciclo hasta clasificarlos.

En móvil, cada detalle se presenta como tarjeta expandible; en escritorio, como tabla con panel lateral para asignación. La primera versión usa asignación manual, sin reparto automático por hectáreas ni pagos parciales.

## Impacto sobre el esquema actual

- `Cultivo` ya tiene nombre, tipo, superficie, fechas, estado y `loteId`, pero actualmente no tiene vínculo con `Producto` ni `CicloProductivo`. El ciclo contable guarda producto y lote por separado; por eso hoy se puede crear cacao en un lote cuyo cultivo operativo dice maíz. El reporte de costos seguirá el ciclo contable, mientras la pantalla de cultivos seguirá mostrando el maíz: los datos no se sincronizan y pueden contradecirse.
- Para agricultura, la siguiente decisión de modelo es enlazar el ciclo contable con el registro `Cultivo` existente y hacer que producto/lote se deriven de ese registro. Como `Cultivo.tipo` solo expresa familias generales (por ejemplo `cereal`), hará falta asociar el cultivo concreto por nombre a un `Producto` o agregar `productoId` al modelo `Cultivo`; no basta comparar `tipo`.
- `Ganado` representa animales individuales; se conserva y se enlaza opcionalmente a ciclos/grupos mediante `CicloAnimal`. Hoy se valida que los animales estén activos y en la misma finca, pero no se exige que el lote de cada animal coincida con el lote del ciclo.
- `Registro` contiene importes históricos en `costo` e `ingresos` y también eventos de bitácora. No se recomienda borrarlo ni cambiarlo de significado en la primera migración.
- Antes de migrar datos históricos, definir cómo tratar filas con ambos importes, filas automáticas sin importe y filas sin `cultivoId`/`ganadoId`/`loteId`.

## Secuencia técnica restante

1. Revisar en la app que los filtros por producto y lote oculten grupos ajenos y ajusten también los totales.
2. Acordar el vínculo obligatorio entre ciclos agrícolas y cultivos operativos, y la validación de lote para grupos de ganado.
3. Añadir una bandeja/edición para completar asignaciones pendientes después de guardar, además de permisos explícitos de cierre y anulación.
4. Decidir unidades, inventario físico/valoración, ciclo y alcance formal/tributario.
5. Añadir captura de eventos de producción para poder informar cantidades producidas y costo unitario.
6. Diseñar importación de registros históricos con reporte de filas sin clasificar y validar totales antes de cambiar dashboards.

## Implementación presente

- Migración `20261204130000-create-accounting-core.js` crea productos, ciclos, categorías, movimientos, detalles, asignaciones y eventos de producción.
- Rutas `/api/contabilidad` aíslan lecturas/escrituras por finca y validan que asignaciones y productos pertenezcan al mismo contexto.
- La pantalla `/contabilidad` separa captura/listado de movimientos y reportes. Admite múltiples líneas; ventas calculan subtotal desde cantidad y precio, mientras egresos se capturan por categoría e importe.
- Los reportes usan fecha de operación y excluyen movimientos anulados. Los filtros de producto/lote limitan grupos y KPI desde backend; al filtrar lote, solo se cuentan ingresos/costos asignados a ciclos de ese lote. Sin filtros productivos, el resumen de finca muestra saldos sin asignar.
- La reasignación tiene endpoint backend pero aún no control visible en la pantalla. `EventoProduccion` ya tiene modelo/tabla, pero todavía no existe captura ni se usa para costo unitario.

## Decisiones acordadas y pendientes

- **Acordado:** cada finca administra su catálogo de productos.
- **Acordado:** manejo ganadero híbrido, por grupo/ciclo con vínculo individual opcional.
- **Acordado:** pagos/cobros parciales se posponen; el informe inicial usa fecha de operación.
- **Acordado:** una operación puede contener varias líneas de productos; por eso `DetalleMovimiento` es necesario.
- **Pendiente:** confirmar que la primera versión es de gestión y no requiere partida doble/libros oficiales.
- **Pendiente:** definir reglas de unidades y conversiones, inventario físico/valoración y cierre/reapertura de ciclos.
- **Pendiente:** decidir si las categorías financieras también serán configurables por finca o si habrá catálogo común.
