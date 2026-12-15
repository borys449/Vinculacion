const {
  sequelize,
  Producto,
  CicloProductivo,
  CicloAnimal,
  CategoriaFinanciera,
  MovimientoFinanciero,
  DetalleMovimiento,
  AsignacionFinanciera,
  Lote,
  Ganado,
  Usuario,
} = require('../models');

const error = (message, status = 400) => Object.assign(new Error(message), { status });
const fincaDelUsuario = (req) => {
  if (!req.usuario || !req.usuario.fincaId) throw error('El usuario no tiene una finca asignada.', 403);
  return req.usuario.fincaId;
};
const money = (value) => {
  const n = Number(value);
  return Number.isFinite(n) ? Number(n.toFixed(2)) : NaN;
};
const quantity = (value) => {
  const n = Number(value);
  return Number.isFinite(n) ? Number(n.toFixed(3)) : NaN;
};

const incluirMovimiento = [
  {
    model: DetalleMovimiento,
    as: 'detalles',
    include: [
      { model: Producto, as: 'producto', required: false },
      { model: CategoriaFinanciera, as: 'categoria', required: false },
      {
        model: AsignacionFinanciera,
        as: 'asignaciones',
        include: [
          {
            model: CicloProductivo,
            as: 'ciclo',
            include: [
              { model: Producto, as: 'producto' },
              { model: Lote, as: 'lote', required: false },
            ],
          },
          { model: Ganado, as: 'animal', required: false },
        ],
      },
    ],
  },
  { model: Usuario, as: 'registradoPor', attributes: ['id', 'nombre'], required: false },
];

const cargarMovimiento = (id, fincaId, transaction) => MovimientoFinanciero.findOne({
  where: { id, fincaId }, include: incluirMovimiento, transaction,
});

exports.obtenerCatalogos = async (req, res) => {
  try {
    const fincaId = fincaDelUsuario(req);
    const defaults = [
      ['Venta de productos', 'ingreso', null], ['Otros ingresos', 'ingreso', null],
      ['Semillas y plántulas', 'egreso', 'directo'], ['Fertilizantes', 'egreso', 'directo'],
      ['Alimento animal', 'egreso', 'directo'], ['Medicinas y veterinaria', 'egreso', 'directo'],
      ['Mano de obra', 'egreso', 'directo'], ['Combustible y transporte', 'egreso', 'directo'],
      ['Mantenimiento', 'egreso', 'indirecto'], ['Servicios y administración', 'egreso', 'indirecto'],
      ['Otros egresos', 'egreso', 'indirecto'],
    ];
    await Promise.all(defaults.map(([nombre, direccion, tipoCosto]) => CategoriaFinanciera.findOrCreate({
      where: { fincaId, nombre, direccion }, defaults: { tipoCosto, activo: true },
    })));
    const areaTipos = req.usuario.tipo === 'administrador' || req.usuario.area === 'administracion'
      ? null
      : req.usuario.area === 'ganaderia' ? ['pecuario'] : ['agricola'];
    const [productos, categorias, ciclos] = await Promise.all([
      Producto.findAll({ where: { fincaId, activo: true, ...(areaTipos ? { tipo: areaTipos } : {}) }, order: [['nombre', 'ASC']] }),
      CategoriaFinanciera.findAll({ where: { fincaId, activo: true }, order: [['direccion', 'ASC'], ['nombre', 'ASC']] }),
      CicloProductivo.findAll({
        where: { fincaId, estado: 'abierto' },
        include: [
          { model: Producto, as: 'producto', attributes: ['id', 'nombre', 'tipo', 'unidadBase'], ...(areaTipos ? { where: { tipo: areaTipos } } : {}) },
          { model: Lote, as: 'lote', attributes: ['id', 'nombre'], required: false },
        ],
        order: [['fechaInicio', 'DESC']],
      }),
    ]);
    res.json({ success: true, data: { productos, categorias, ciclos } });
  } catch (e) { res.status(e.status || 400).json({ success: false, message: e.message }); }
};

exports.crearCategoria = async (req, res) => {
  try {
    const fincaId = fincaDelUsuario(req);
    const { nombre, direccion, tipoCosto } = req.body;
    if (!nombre || !['ingreso', 'egreso'].includes(direccion)) throw error('Nombre y dirección válida son obligatorios.');
    if (direccion === 'egreso' && !['directo', 'indirecto'].includes(tipoCosto)) throw error('Indica si el costo es directo o indirecto.');
    const categoria = await CategoriaFinanciera.create({ fincaId, nombre: String(nombre).trim(), direccion, tipoCosto: direccion === 'egreso' ? tipoCosto : null });
    res.status(201).json({ success: true, data: categoria });
  } catch (e) { res.status(e.status || 400).json({ success: false, message: e.message }); }
};

exports.crearProducto = async (req, res) => {
  try {
    const fincaId = fincaDelUsuario(req);
    const { nombre, tipo, unidadBase } = req.body;
    if (!nombre || !['agricola', 'pecuario'].includes(tipo)) throw error('Nombre y tipo válido de producto son obligatorios.');
    if (req.usuario.tipo !== 'administrador' && req.usuario.area !== 'administracion') {
      const tipoEsperado = req.usuario.area === 'ganaderia' ? 'pecuario' : 'agricola';
      if (tipo !== tipoEsperado) throw error('Tu área no puede crear productos de esta rama.', 403);
    }
    const producto = await Producto.create({ fincaId, nombre: String(nombre).trim(), tipo, unidadBase: unidadBase || 'unidades' });
    res.status(201).json({ success: true, data: producto });
  } catch (e) { res.status(e.status || 400).json({ success: false, message: e.message }); }
};

exports.crearCiclo = async (req, res) => {
  try {
    const fincaId = fincaDelUsuario(req);
    const { productoId, loteId, nombre, fechaInicio, fechaFin, area, unidadArea, observaciones, ganadoIds = [] } = req.body;
    if (!productoId || !nombre || !fechaInicio) throw error('Producto, nombre y fecha de inicio son obligatorios.');
    const producto = await Producto.findOne({ where: { id: productoId, fincaId, activo: true } });
    if (!producto) throw error('El producto no pertenece a esta finca.', 404);
    if (req.usuario.tipo !== 'administrador' && req.usuario.area !== 'administracion') {
      const tipoEsperado = req.usuario.area === 'ganaderia' ? 'pecuario' : 'agricola';
      if (producto.tipo !== tipoEsperado) throw error('Tu área no puede crear ciclos para este tipo de producto.', 403);
    }
    if (loteId) {
      const lote = await Lote.findOne({ where: { id: loteId, fincaId } });
      if (!lote) throw error('El lote no pertenece a esta finca.', 404);
      const tipoLoteEsperado = producto.tipo === 'pecuario' ? 'ganaderia' : 'agricultura';
      if (lote.tipo !== tipoLoteEsperado) throw error('El lote no corresponde al tipo de producto.');
    }
    if (!Array.isArray(ganadoIds)) throw error('ganadoIds debe ser una lista.');
    if (ganadoIds.length && producto.tipo !== 'pecuario') throw error('Solo los ciclos pecuarios pueden vincular animales.');
    const animales = ganadoIds.length ? await Ganado.findAll({ where: { id: ganadoIds, fincaId, activo: true } }) : [];
    if (animales.length !== new Set(ganadoIds.map(Number)).size) throw error('Todos los animales deben pertenecer a esta finca y estar activos.');
    const ciclo = await sequelize.transaction(async (transaction) => {
      const nuevo = await CicloProductivo.create({ fincaId, productoId, loteId: loteId || null, nombre: String(nombre).trim(), fechaInicio, fechaFin: fechaFin || null, area: area || null, unidadArea: unidadArea || null, observaciones: observaciones || null }, { transaction });
      if (animales.length) await nuevo.setAnimales(animales, { transaction });
      return nuevo;
    });
    res.status(201).json({ success: true, data: ciclo });
  } catch (e) { res.status(e.status || 400).json({ success: false, message: e.message }); }
};

async function guardarAsignaciones(detalle, asignaciones, movimiento, fincaId, transaction) {
  if (!Array.isArray(asignaciones)) throw error('Las asignaciones deben enviarse como una lista.');
  let totalImporte = 0;
  let totalCantidad = 0;
  const detalleCantidad = detalle.cantidad === null ? null : quantity(detalle.cantidad);
  for (const a of asignaciones) {
    const importe = money(a.importeAsignado);
    if (!(importe > 0)) throw error('Cada asignación debe tener un importe mayor a cero.');
    const ciclo = await CicloProductivo.findOne({ where: { id: a.cicloId, fincaId }, transaction });
    if (!ciclo || ciclo.estado !== 'abierto') throw error('Selecciona un ciclo abierto de esta finca.');
    if (movimiento.direccion === 'ingreso' && Number(ciclo.productoId) !== Number(detalle.productoId)) {
      throw error('El ciclo asignado debe corresponder al producto de la línea de venta.');
    }
    if (a.ganadoId) {
      const animal = await Ganado.findOne({ where: { id: a.ganadoId, fincaId, activo: true }, transaction });
      if (!animal) throw error('El animal no pertenece a esta finca.');
      const miembro = await CicloAnimal.findOne({ where: { cicloId: ciclo.id, ganadoId: animal.id }, transaction });
      if (!miembro) throw error('El animal seleccionado no está asociado al ciclo.');
    }
    let cantidadAsignada = null;
    if (movimiento.direccion === 'ingreso' && detalleCantidad !== null) {
      cantidadAsignada = a.cantidadAsignada === undefined
        ? quantity(detalleCantidad * importe / money(detalle.importeLinea))
        : quantity(a.cantidadAsignada);
      if (!(cantidadAsignada > 0)) throw error('La cantidad asignada a una venta debe ser mayor a cero.');
      totalCantidad += cantidadAsignada;
    }
    totalImporte += importe;
    await AsignacionFinanciera.create({
      detalleMovimientoId: detalle.id,
      cicloId: ciclo.id,
      ganadoId: a.ganadoId || null,
      importeAsignado: importe,
      cantidadAsignada,
      tipoCosto: movimiento.direccion === 'egreso' ? detalle.tipoCostoLinea || detalle.categoria?.tipoCosto || null : null,
    }, { transaction });
  }
  if (totalImporte - money(detalle.importeLinea) > 0.001) throw error('Las asignaciones superan el importe de la línea.');
  if (detalleCantidad !== null && totalCantidad - detalleCantidad > 0.001) throw error('Las cantidades asignadas superan la cantidad de la venta.');
}

exports.crearMovimiento = async (req, res) => {
  try {
    const fincaId = fincaDelUsuario(req);
    const { direccion, fechaOperacion, descripcion, contraparte, comprobante, detalles } = req.body;
    if (!['ingreso', 'egreso'].includes(direccion) || !fechaOperacion || !Array.isArray(detalles) || !detalles.length || detalles.length > 50) {
      throw error('Indica ingreso o egreso, fecha y al menos una línea (máximo 50).');
    }
    const movimiento = await sequelize.transaction(async (transaction) => {
      const cabecera = await MovimientoFinanciero.create({
        fincaId, direccion, fechaOperacion, descripcion: descripcion || null,
        contraparte: contraparte || null, comprobante: comprobante || null,
        moneda: 'USD', importeTotal: 0, registradoPorId: req.usuario.id,
      }, { transaction });
      let importeTotal = 0;
      for (const linea of detalles) {
        let producto = null;
        let categoria = null;
        let cantidadLinea = null;
        let precioUnitario = null;
        let importeLinea;
        if (direccion === 'ingreso') {
          producto = await Producto.findOne({ where: { id: linea.productoId, fincaId, activo: true }, transaction });
          if (!producto) throw error('Cada línea de ingreso requiere un producto activo de esta finca.');
          if (linea.categoriaId) {
            categoria = await CategoriaFinanciera.findOne({ where: { id: linea.categoriaId, fincaId, direccion: 'ingreso', activo: true }, transaction });
            if (!categoria) throw error('La categoría de ingreso no pertenece a esta finca.');
          }
          cantidadLinea = quantity(linea.cantidad);
          precioUnitario = Number(linea.precioUnitario);
          if (!(cantidadLinea > 0) || !Number.isFinite(precioUnitario) || precioUnitario < 0 || !linea.unidad) {
            throw error('Cada línea de ingreso requiere cantidad, unidad y precio unitario válidos.');
          }
          importeLinea = money(cantidadLinea * precioUnitario);
          if (!(importeLinea > 0)) throw error('El subtotal de cada línea de ingreso debe ser mayor a cero.');
        } else {
          categoria = await CategoriaFinanciera.findOne({ where: { id: linea.categoriaId, fincaId, direccion: 'egreso', activo: true }, transaction });
          if (!categoria) throw error('Cada línea de egreso requiere una categoría activa de esta finca.');
          importeLinea = money(linea.importeLinea);
          if (!(importeLinea > 0)) throw error('El importe de cada línea de egreso debe ser mayor a cero.');
          if (linea.productoId) {
            producto = await Producto.findOne({ where: { id: linea.productoId, fincaId, activo: true }, transaction });
            if (!producto) throw error('El producto del detalle no pertenece a esta finca.');
          }
          if (linea.cantidad !== undefined && linea.cantidad !== null && linea.cantidad !== '') {
            cantidadLinea = quantity(linea.cantidad);
            if (!(cantidadLinea > 0) || !linea.unidad) throw error('La cantidad del egreso debe ser positiva e incluir unidad.');
            precioUnitario = money(importeLinea / cantidadLinea);
          }
        }
        const detalle = await DetalleMovimiento.create({
          movimientoId: cabecera.id,
          productoId: producto?.id || null,
          categoriaId: categoria?.id || null,
          descripcion: String(linea.descripcion || producto?.nombre || categoria?.nombre || '').trim().slice(0, 250),
          cantidad: cantidadLinea,
          unidad: linea.unidad || producto?.unidadBase || null,
          precioUnitario,
          importeLinea,
        }, { transaction });
        if (!detalle.descripcion) throw error('Cada línea debe tener una descripción.');
        detalle.tipoCostoLinea = categoria?.tipoCosto || null;
        await guardarAsignaciones(detalle, linea.asignaciones || [], { direccion }, fincaId, transaction);
        importeTotal += importeLinea;
      }
      await cabecera.update({ importeTotal: money(importeTotal) }, { transaction });
      return cabecera;
    });
    res.status(201).json({ success: true, data: await cargarMovimiento(movimiento.id, fincaId) });
  } catch (e) { res.status(e.status || 400).json({ success: false, message: e.message }); }
};

exports.obtenerMovimientos = async (req, res) => {
  try {
    const fincaId = fincaDelUsuario(req);
    const where = { fincaId };
    if (req.query.direccion && ['ingreso', 'egreso'].includes(req.query.direccion)) where.direccion = req.query.direccion;
    if (req.query.estado !== 'todos') where.estado = req.query.estado || 'registrado';
    if (req.query.fechaDesde || req.query.fechaHasta) {
      const { Op } = require('sequelize');
      where.fechaOperacion = {};
      if (req.query.fechaDesde) where.fechaOperacion[Op.gte] = req.query.fechaDesde;
      if (req.query.fechaHasta) where.fechaOperacion[Op.lte] = req.query.fechaHasta;
    }
    const movimientos = await MovimientoFinanciero.findAll({ where, include: incluirMovimiento, order: [['fechaOperacion', 'DESC'], ['id', 'DESC']], limit: 500 });
    res.json({ success: true, count: movimientos.length, data: movimientos });
  } catch (e) { res.status(e.status || 400).json({ success: false, message: e.message }); }
};

exports.obtenerMovimiento = async (req, res) => {
  try {
    const movimiento = await cargarMovimiento(req.params.id, fincaDelUsuario(req));
    if (!movimiento) throw error('Movimiento no encontrado.', 404);
    res.json({ success: true, data: movimiento });
  } catch (e) { res.status(e.status || 400).json({ success: false, message: e.message }); }
};

exports.actualizarAsignaciones = async (req, res) => {
  try {
    const fincaId = fincaDelUsuario(req);
    const { detalles } = req.body;
    if (!Array.isArray(detalles)) throw error('Envía las asignaciones por detalle.');
    await sequelize.transaction(async (transaction) => {
      const movimiento = await MovimientoFinanciero.findOne({ where: { id: req.params.id, fincaId }, include: [{ model: DetalleMovimiento, as: 'detalles', include: [{ model: CategoriaFinanciera, as: 'categoria', required: false }] }], transaction });
      if (!movimiento) throw error('Movimiento no encontrado.', 404);
      if (movimiento.estado !== 'registrado') throw error('No se puede editar un movimiento anulado.');
      const detalleIds = new Set(movimiento.detalles.map((d) => d.id));
      for (const item of detalles) {
        if (!detalleIds.has(Number(item.detalleId))) throw error('Una línea enviada no pertenece a este movimiento.');
        const detalle = movimiento.detalles.find((d) => d.id === Number(item.detalleId));
        await AsignacionFinanciera.destroy({ where: { detalleMovimientoId: detalle.id }, transaction });
        await guardarAsignaciones(detalle, item.asignaciones || [], movimiento, fincaId, transaction);
      }
      await movimiento.update({ fechaActualizacion: new Date() }, { transaction });
    });
    res.json({ success: true, data: await cargarMovimiento(req.params.id, fincaId) });
  } catch (e) { res.status(e.status || 400).json({ success: false, message: e.message }); }
};

exports.anularMovimiento = async (req, res) => {
  try {
    const fincaId = fincaDelUsuario(req);
    const movimiento = await MovimientoFinanciero.findOne({ where: { id: req.params.id, fincaId } });
    if (!movimiento) throw error('Movimiento no encontrado.', 404);
    if (movimiento.estado === 'anulado') throw error('El movimiento ya está anulado.');
    const motivo = String(req.body.motivo || '').trim();
    if (motivo.length < 5) throw error('Indica un motivo de anulación de al menos 5 caracteres.');
    await movimiento.update({ estado: 'anulado', anuladoPorId: req.usuario.id, motivoAnulacion: motivo });
    res.json({ success: true, data: await cargarMovimiento(movimiento.id, fincaId) });
  } catch (e) { res.status(e.status || 400).json({ success: false, message: e.message }); }
};

exports.obtenerReportes = async (req, res) => {
  try {
    const fincaId = fincaDelUsuario(req);
    const { Op } = require('sequelize');
    const productoId = req.query.productoId ? Number(req.query.productoId) : null;
    const loteId = req.query.loteId ? Number(req.query.loteId) : null;
    if (productoId !== null && (!Number.isInteger(productoId) || productoId <= 0)) throw error('El filtro de producto no es válido.');
    if (loteId !== null && (!Number.isInteger(loteId) || loteId <= 0)) throw error('El filtro de lote no es válido.');
    const hayFiltroDeProduccion = productoId !== null || loteId !== null;
    const where = { fincaId, estado: 'registrado' };
    if (req.query.fechaDesde || req.query.fechaHasta) {
      where.fechaOperacion = {};
      if (req.query.fechaDesde) where.fechaOperacion[Op.gte] = req.query.fechaDesde;
      if (req.query.fechaHasta) where.fechaOperacion[Op.lte] = req.query.fechaHasta;
    }
    const movimientos = await MovimientoFinanciero.findAll({ where, include: incluirMovimiento, order: [['fechaOperacion', 'ASC']] });
    const resumen = { ingresos: 0, egresos: 0, costosDirectos: 0, costosIndirectos: 0, ingresosSinAsignar: 0, egresosSinAsignar: 0 };
    const ciclos = new Map();
    const productos = new Map();
    const lotes = new Map();
    const addSummary = (map, key, base) => {
      if (!map.has(key)) map.set(key, { ...base, ingresos: 0, costosDirectos: 0, costosIndirectos: 0 });
      return map.get(key);
    };
    for (const movimiento of movimientos) {
      for (const detalle of movimiento.detalles || []) {
        const importe = money(detalle.importeLinea) || 0;
        const asignaciones = detalle.asignaciones || [];
        const asignado = asignaciones.reduce((sum, a) => sum + (money(a.importeAsignado) || 0), 0);
        const asignacionesFiltradas = asignaciones.filter((a) => {
          if (productoId !== null && Number(a.ciclo?.productoId || a.ciclo?.producto?.id) !== productoId) return false;
          if (loteId !== null && Number(a.ciclo?.loteId || a.ciclo?.lote?.id) !== loteId) return false;
          return true;
        });
        if (movimiento.direccion === 'ingreso') {
          const coincideProducto = productoId === null || Number(detalle.productoId || detalle.producto?.id) === productoId;
          if (!coincideProducto) continue;
          if (loteId === null) {
            // Sin filtro de lote, la venta pertenece al producto de su línea aunque aún no esté asignada a un ciclo.
            resumen.ingresos += importe;
            if (detalle.producto) addSummary(productos, detalle.producto.id, { id: detalle.producto.id, nombre: detalle.producto.nombre, tipo: detalle.producto.tipo }).ingresos += importe;
            const asignadoDelProducto = asignacionesFiltradas.reduce((sum, a) => sum + (money(a.importeAsignado) || 0), 0);
            resumen.ingresosSinAsignar += Math.max(0, importe - asignadoDelProducto);
          }
        } else if (!hayFiltroDeProduccion) {
          // El total de finca cuenta el egreso una vez, sin multiplicarlo por sus asignaciones.
          resumen.egresos += importe;
          resumen.egresosSinAsignar += Math.max(0, importe - asignado);
        }
        for (const a of asignacionesFiltradas) {
          const amount = money(a.importeAsignado) || 0;
          const field = movimiento.direccion === 'ingreso' ? 'ingresos' : a.tipoCosto === 'indirecto' ? 'costosIndirectos' : 'costosDirectos';
          if (movimiento.direccion === 'ingreso' && loteId !== null) {
            // Un lote solo recibe ingresos vinculados a ciclos de ese lote.
            resumen.ingresos += amount;
            if (a.ciclo.producto) addSummary(productos, a.ciclo.producto.id, { id: a.ciclo.producto.id, nombre: a.ciclo.producto.nombre, tipo: a.ciclo.producto.tipo }).ingresos += amount;
          } else if (movimiento.direccion === 'egreso' && hayFiltroDeProduccion) {
            // Un reporte filtrado suma solo costos asignados a esa producción.
            resumen.egresos += amount;
          }
          if (movimiento.direccion === 'egreso') {
            if (field === 'costosIndirectos') resumen.costosIndirectos += amount;
            else resumen.costosDirectos += amount;
          }
          addSummary(ciclos, a.ciclo.id, { id: a.ciclo.id, nombre: a.ciclo.nombre, productoId: a.ciclo.producto?.id, loteId: a.ciclo.lote?.id || null, producto: a.ciclo.producto?.nombre || '', lote: a.ciclo.lote?.nombre || 'Sin lote' })[field] += amount;
          if (movimiento.direccion === 'egreso') {
            addSummary(productos, a.ciclo.producto.id, { id: a.ciclo.producto.id, nombre: a.ciclo.producto.nombre, tipo: a.ciclo.producto.tipo })[field] += amount;
          }
          if (a.ciclo.lote) addSummary(lotes, a.ciclo.lote.id, { id: a.ciclo.lote.id, nombre: a.ciclo.lote.nombre, tipo: a.ciclo.lote.tipo })[field] += amount;
        }
      }
    }
    resumen.balance = money(resumen.ingresos - resumen.egresos);
    res.json({ success: true, data: { resumen, porCiclo: [...ciclos.values()], porProducto: [...productos.values()], porLote: [...lotes.values()] } });
  } catch (e) { res.status(e.status || 400).json({ success: false, message: e.message }); }
};
