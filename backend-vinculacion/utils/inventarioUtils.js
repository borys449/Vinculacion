const { Op } = require('sequelize');
const {
  ProductoInventario,
  MovimientoInventario,
  DetalleInventario,
  Finca,
  FincaUsuario,
} = require('../models');

const fail = (message, status = 400) => Object.assign(new Error(message), { status });
const num = (v) => Number(v);
const redondear = (v, n = 2) => {
  const x = num(v);
  if (!Number.isFinite(x)) return NaN;
  const factor = 10 ** n;
  return Math.round((x + Math.sign(x) * 1e-12) * factor) / factor;
};

/**
 * Resuelve la finca activa verificando pertenencia del usuario cuando se envía explícitamente.
 */
async function resolverFincaIdConAcceso(req) {
  const desdeReq =
    req?.query?.fincaId ??
    req?.body?.fincaId ??
    req?.headers?.['x-finca-id'];

  if (desdeReq !== undefined && desdeReq !== null && String(desdeReq).trim() !== '') {
    const fincaId = Number(desdeReq);
    if (!Number.isInteger(fincaId) || fincaId <= 0) {
      throw fail('La finca seleccionada no es válida.', 400);
    }

    if (Number(req.usuario?.fincaId) === fincaId) {
      return fincaId;
    }

    const finca = await Finca.findByPk(fincaId);
    if (!finca) {
      throw fail('Finca no encontrada.', 404);
    }

    const esPropietario = Number(finca.propietarioId) === Number(req.usuario?.id);
    const asignacion = esPropietario
      ? null
      : await FincaUsuario.findOne({
          where: { fincaId, usuarioId: req.usuario?.id, activo: true },
        });

    if (!esPropietario && !asignacion) {
      throw fail('No tienes acceso a esta finca.', 403);
    }

    return fincaId;
  }

  if (!req.usuario?.fincaId) {
    throw fail('El usuario no tiene una finca asignada.', 403);
  }
  return Number(req.usuario.fincaId);
}

/**
 * Calcula existencias, valor estimado y costo unitario promedio de insumos de una finca
 * descontando consumos registrados del inventario compartido.
 */
async function calcularSaldosInsumos(fincaId, { transaction, productoInventarioId } = {}) {
  const whereProductos = { fincaId, activo: true };
  if (productoInventarioId) {
    whereProductos.id = productoInventarioId;
  }

  const whereDetalles = productoInventarioId ? { productoInventarioId } : undefined;

  const [productos, detalles] = await Promise.all([
    ProductoInventario.findAll({
      where: whereProductos,
      order: [['nombre', 'ASC']],
      ...(transaction ? { transaction } : {}),
    }),
    DetalleInventario.findAll({
      ...(whereDetalles ? { where: whereDetalles } : {}),
      include: [
        {
          model: MovimientoInventario,
          as: 'movimiento',
          where: { fincaId, tipo: { [Op.in]: ['compra', 'consumo'] } },
          attributes: ['tipo'],
        },
      ],
      ...(transaction ? { transaction } : {}),
    }),
  ]);

  return productos.map((p) => {
    let cantidad = 0;
    let valor = 0;
    let ultimaCompraPrecio = null;
    let ultimoDetalleCompraId = 0;

    for (const d of detalles) {
      if (Number(d.productoInventarioId) !== Number(p.id)) continue;
      const q = num(d.cantidad);
      const importe = num(d.importeLinea);
      if (d.movimiento?.tipo === 'consumo') {
        cantidad -= q;
        valor -= importe;
      } else {
        cantidad += q;
        valor += importe;
        const detId = Number(d.id || 0);
        if (detId >= ultimoDetalleCompraId && num(d.precioUnitario) > 0) {
          ultimoDetalleCompraId = detId;
          ultimaCompraPrecio = num(d.precioUnitario);
        }
      }
    }

    const existencia = redondear(Math.max(0, cantidad), 3);
    const valorEstimado = redondear(Math.max(0, valor), 2);
    const costoUnitario =
      existencia > 0
        ? redondear(valorEstimado / existencia, 4)
        : ultimaCompraPrecio !== null
          ? redondear(ultimaCompraPrecio, 4)
          : 0;

    return {
      ...p.toJSON(),
      existencia,
      valorEstimado,
      costoUnitario,
    };
  });
}

module.exports = {
  fail,
  num,
  redondear,
  resolverFincaIdConAcceso,
  calcularSaldosInsumos,
};
