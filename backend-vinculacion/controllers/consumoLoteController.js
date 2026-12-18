const {
  sequelize,
  ConsumoLote,
  Lote,
  Ganado,
  ProductoInventario,
  MovimientoInventario,
  DetalleInventario,
  Usuario,
} = require('../models');
const {
  fail,
  num,
  redondear,
  resolverFincaIdConAcceso,
  calcularSaldosInsumos,
} = require('../utils/inventarioUtils');

function esFechaValida(valor) {
  if (typeof valor !== 'string') return false;
  const trimmed = valor.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return false;
  const [y, m, d] = trimmed.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

function parsePositiveInt(val, label) {
  const n = Number(val);
  if (!Number.isInteger(n) || n <= 0) {
    throw fail(`${label} no es válido.`, 400);
  }
  return n;
}

function parseOptionalPositiveInt(val, label) {
  if (val === undefined || val === null || String(val).trim() === '') {
    return null;
  }
  return parsePositiveInt(val, label);
}

function agruparProductosConsumidos(consumos) {
  const mapa = new Map();
  for (const c of consumos) {
    const pid = Number(c.productoInventarioId);
    const unidad = c.productoInventario?.unidad || c.unidadSnapshot;
    const nombre = c.productoInventario?.nombre || c.productoNombreSnapshot;
    const categoria = c.productoInventario?.categoria || c.categoriaSnapshot || 'otro';
    const prev = mapa.get(pid) || {
      productoInventarioId: pid,
      nombre,
      categoria,
      unidad,
      cantidadTotal: 0,
      costoTotal: 0,
      costoUnitarioPromedio: 0,
      cantidadRegistros: 0,
    };
    prev.cantidadTotal = redondear(prev.cantidadTotal + num(c.cantidad), 3);
    prev.costoTotal = redondear(prev.costoTotal + num(c.costoTotal), 2);
    prev.cantidadRegistros += 1;
    prev.costoUnitarioPromedio =
      prev.cantidadTotal > 0 ? redondear(prev.costoTotal / prev.cantidadTotal, 4) : 0;
    mapa.set(pid, prev);
  }
  return Array.from(mapa.values()).sort((a, b) => b.costoTotal - a.costoTotal);
}

const INCLUDE_CONSUMO = [
  { model: Lote, as: 'lote', attributes: ['id', 'nombre', 'tipo'], required: false },
  { model: Ganado, as: 'ganado', attributes: ['id', 'identificacion', 'tipo', 'cantidad'], required: false },
  { model: ProductoInventario, as: 'productoInventario', attributes: ['id', 'nombre', 'categoria', 'unidad'], required: false },
  { model: Usuario, as: 'registradoPor', attributes: ['id', 'nombre'], required: false },
];

exports.obtenerConsumosLote = async (req, res) => {
  try {
    const fincaId = await resolverFincaIdConAcceso(req);
    const loteIdFiltro = parseOptionalPositiveInt(
      req.params?.loteId ?? req.query?.loteId,
      'El lote'
    );
    const ganadoIdFiltro = parseOptionalPositiveInt(req.query?.ganadoId, 'El grupo de ganado');
    const productoIdFiltro = parseOptionalPositiveInt(
      req.query?.productoInventarioId,
      'El producto de inventario'
    );

    const [insumos, consumosFinca] = await Promise.all([
      calcularSaldosInsumos(fincaId),
      ConsumoLote.findAll({
        where: { fincaId },
        include: INCLUDE_CONSUMO,
        order: [['fecha', 'DESC'], ['id', 'DESC']],
        limit: 500,
      }),
    ]);

    const mapaPorLote = new Map();
    for (const c of consumosFinca) {
      if (!c.loteId) continue;
      const key = Number(c.loteId);
      const prev = mapaPorLote.get(key) || {
        loteId: key,
        loteNombre: c.lote?.nombre || c.loteNombreSnapshot,
        gastoAcumulado: 0,
        cantidadRegistros: 0,
        ultimaFecha: c.fecha,
        _items: [],
      };
      prev.gastoAcumulado = redondear(prev.gastoAcumulado + num(c.costoTotal), 2);
      prev.cantidadRegistros += 1;
      if (String(c.fecha) > String(prev.ultimaFecha)) {
        prev.ultimaFecha = c.fecha;
      }
      prev._items.push(c);
      mapaPorLote.set(key, prev);
    }

    const porLote = Array.from(mapaPorLote.values()).map(({ _items, ...loteResumen }) => ({
      ...loteResumen,
      productosResumen: agruparProductosConsumidos(_items),
    }));

    const consumosFiltrados = consumosFinca.filter((c) => {
      if (loteIdFiltro && Number(c.loteId) !== loteIdFiltro) return false;
      if (ganadoIdFiltro && Number(c.ganadoId) !== ganadoIdFiltro) return false;
      if (productoIdFiltro && Number(c.productoInventarioId) !== productoIdFiltro) return false;
      return true;
    });

    const gastoAcumulado = redondear(
      consumosFiltrados.reduce((acc, c) => acc + num(c.costoTotal), 0),
      2
    );
    const productosResumen = agruparProductosConsumidos(consumosFiltrados);

    res.status(200).json({
      success: true,
      data: {
        consumos: consumosFiltrados,
        productosInventario: insumos,
        resumen: {
          gastoAcumulado,
          totalRegistros: consumosFiltrados.length,
          productosUtilizados: productosResumen.length,
          productosResumen,
          porLote,
        },
      },
    });
  } catch (error) {
    res.status(error.status || 400).json({
      success: false,
      message: error.message,
    });
  }
};

exports.registrarConsumoLote = async (req, res) => {
  try {
    const fincaId = await resolverFincaIdConAcceso(req);
    const loteId = parsePositiveInt(req.params?.loteId ?? req.body?.loteId, 'El lote ganadero');
    const ganadoId = parseOptionalPositiveInt(req.body?.ganadoId, 'El grupo de ganado');
    const productoInventarioId = parsePositiveInt(
      req.body?.productoInventarioId,
      'El producto del inventario'
    );

    const fechaStr = typeof req.body?.fecha === 'string' ? req.body.fecha.trim() : '';
    if (!esFechaValida(fechaStr)) {
      throw fail('Indica una fecha de consumo válida en formato YYYY-MM-DD.', 400);
    }

    const rawCantidad = req.body?.cantidad;
    if (
      rawCantidad === undefined ||
      rawCantidad === null ||
      rawCantidad === '' ||
      typeof rawCantidad === 'boolean'
    ) {
      throw fail('Indica la cantidad utilizada por el lote.', 400);
    }
    const cantidadNum = Number(rawCantidad);
    if (!Number.isFinite(cantidadNum) || cantidadNum <= 0) {
      throw fail('La cantidad consumida debe ser mayor a cero.', 400);
    }
    const cantidad = redondear(cantidadNum, 3);
    if (!(cantidad > 0)) {
      throw fail('La cantidad consumida debe ser mayor a cero.', 400);
    }

    const observaciones =
      typeof req.body?.observaciones === 'string' && req.body.observaciones.trim()
        ? req.body.observaciones.trim().slice(0, 500)
        : null;

    const operacionId =
      typeof req.body?.operacionId === 'string' && req.body.operacionId.trim()
        ? req.body.operacionId.trim().slice(0, 100)
        : null;

    const resultado = await sequelize.transaction(async (transaction) => {
      const lote = await Lote.findOne({
        where: { id: loteId, fincaId },
        transaction,
      });
      if (!lote) {
        throw fail('El lote seleccionado no existe en esta finca.', 404);
      }
      if (lote.tipo !== 'ganaderia') {
        throw fail('Solo los lotes de ganadería pueden registrar consumos de lote.', 400);
      }

      let ganado = null;
      if (ganadoId) {
        ganado = await Ganado.findOne({
          where: { id: ganadoId, fincaId },
          transaction,
        });
        if (!ganado) {
          throw fail('El grupo de ganado seleccionado no pertenece a esta finca.', 404);
        }
        if (Number(ganado.loteId) !== Number(lote.id)) {
          throw fail('El grupo de ganado no pertenece al lote seleccionado.', 400);
        }
      }

      if (operacionId) {
        const yaRegistrado = await ConsumoLote.findOne({
          where: { fincaId, operacionId },
          transaction,
        });
        if (yaRegistrado) {
          throw fail(
            'Este consumo ya fue registrado; no se descontó nuevamente del inventario.',
            409
          );
        }
      }

      const productoBloqueado = await ProductoInventario.findOne({
        where: { id: productoInventarioId, fincaId, activo: true },
        transaction,
        lock: transaction.LOCK.UPDATE,
      });
      if (!productoBloqueado) {
        throw fail('El producto seleccionado no existe en el inventario de esta finca.', 404);
      }

      const [saldoProducto] = await calcularSaldosInsumos(fincaId, {
        transaction,
        productoInventarioId: productoBloqueado.id,
      });

      const disponible = saldoProducto ? redondear(saldoProducto.existencia, 3) : 0;
      if (disponible <= 0 || cantidad - disponible > 1e-6) {
        throw fail(
          `Stock insuficiente de ${productoBloqueado.nombre}. Disponible: ${disponible} ${productoBloqueado.unidad}, solicitado: ${cantidad} ${productoBloqueado.unidad}.`,
          400
        );
      }

      const valorDisponible = saldoProducto ? Math.max(0, num(saldoProducto.valorEstimado)) : 0;
      const consumeTodo = Math.abs(cantidad - disponible) <= 1e-6;
      const costoTotal = consumeTodo
        ? redondear(valorDisponible, 2)
        : redondear(cantidad * (disponible > 0 ? valorDisponible / disponible : 0), 2);
      const costoUnitario =
        consumeTodo && cantidad > 0
          ? redondear(costoTotal / cantidad, 4)
          : disponible > 0
            ? redondear(valorDisponible / disponible, 4)
            : 0;

      const movimiento = await MovimientoInventario.create(
        {
          fincaId,
          tipo: 'consumo',
          fecha: fechaStr,
          contraparte: lote.nombre,
          comprobante: null,
          descripcion: `Consumo en lote ${lote.nombre} — ${productoBloqueado.nombre}${
            ganado ? ` (${ganado.identificacion})` : ''
          }`,
          importeTotal: costoTotal,
          registradoPorId: req.usuario.id,
        },
        { transaction }
      );

      await DetalleInventario.create(
        {
          movimientoId: movimiento.id,
          productoInventarioId: productoBloqueado.id,
          ganadoDestinoId: ganado ? ganado.id : null,
          nombreSnapshot: productoBloqueado.nombre,
          categoriaSnapshot: productoBloqueado.categoria,
          cantidad,
          unidad: productoBloqueado.unidad,
          precioUnitario: costoUnitario,
          importeLinea: costoTotal,
        },
        { transaction }
      );

      const consumo = await ConsumoLote.create(
        {
          fincaId,
          loteId: lote.id,
          loteNombreSnapshot: lote.nombre,
          ganadoId: ganado ? ganado.id : null,
          productoInventarioId: productoBloqueado.id,
          productoNombreSnapshot: productoBloqueado.nombre,
          categoriaSnapshot: productoBloqueado.categoria,
          unidadSnapshot: productoBloqueado.unidad,
          movimientoInventarioId: movimiento.id,
          operacionId,
          fecha: fechaStr,
          cantidad,
          costoUnitario,
          costoTotal,
          observaciones,
          registradoPorId: req.usuario.id,
        },
        { transaction }
      );

      const [productoActualizado] = await calcularSaldosInsumos(fincaId, {
        transaction,
        productoInventarioId: productoBloqueado.id,
      });

      return { consumoId: consumo.id, productoActualizado };
    });

    const consumoCompleto = await ConsumoLote.findByPk(resultado.consumoId, {
      include: INCLUDE_CONSUMO,
    });

    res.status(201).json({
      success: true,
      message: 'Consumo del lote registrado y descontado del inventario general.',
      data: consumoCompleto,
      productoActualizado: resultado.productoActualizado || null,
    });
  } catch (error) {
    if (error.name === 'SequelizeUniqueConstraintError') {
      return res.status(409).json({
        success: false,
        message: 'Este consumo ya fue registrado; no se descontó nuevamente del inventario.',
      });
    }
    res.status(error.status || 400).json({
      success: false,
      message: error.message,
    });
  }
};
