const { Op } = require('sequelize');
const {
  sequelize, ProductoInventario, MovimientoInventario, DetalleInventario,
  Registro, Cultivo, Ganado, Lote, Usuario, CategoriaFinanciera, MovimientoFinanciero, DetalleMovimiento,
  CicloProductivo, AsignacionFinanciera, Producto, Cosecha,
} = require('../models');

const fail = (message, status = 400) => Object.assign(new Error(message), { status });
const fincaIdDe = (req) => {
  const solicitada = Number(req.query?.fincaId || req.body?.fincaId || req.headers?.['x-finca-id']);
  const fincaId = req.usuario?.tipo === 'administrador' && solicitada > 0 ? solicitada : req.usuario?.fincaId;
  if (!fincaId) throw fail('El usuario no tiene una finca asignada.', 403);
  return fincaId;
};
const num = (v) => Number(v);
const redondear = (v, n = 2) => Number(num(v).toFixed(n));

async function saldosInsumos(fincaId) {
  const [productos, detalles] = await Promise.all([
    ProductoInventario.findAll({ where: { fincaId, activo: true }, order: [['nombre', 'ASC']] }),
    DetalleInventario.findAll({ include: [{ model: MovimientoInventario, as: 'movimiento', where: { fincaId, tipo: { [Op.in]: ['compra', 'consumo'] } }, attributes: ['tipo'] }] }),
  ]);
  return productos.map((p) => {
    let cantidad = 0; let valor = 0;
    for (const d of detalles) if (Number(d.productoInventarioId) === p.id) {
      const signo = d.movimiento?.tipo === 'consumo' ? -1 : 1;
      cantidad += signo * num(d.cantidad); valor += signo * num(d.importeLinea);
    }
    return { ...p.toJSON(), existencia: redondear(Math.max(0, cantidad), 3), valorEstimado: redondear(Math.max(0, valor)) };
  });
}

async function fuentesProduccion(fincaId) {
  const registros = await Registro.findAll({
    where: { fincaId, cantidad: { [Op.gt]: 0 }, [Op.or]: [{ cultivoId: { [Op.ne]: null } }, { ganadoId: { [Op.ne]: null } }] },
    include: [
      { model: Cultivo, as: 'cultivo', attributes: ['id', 'nombre', 'loteId'], required: false, include: [{ model: Lote, as: 'lote', attributes: ['id', 'nombre'], required: false }] },
      { model: Ganado, as: 'ganado', attributes: ['id', 'identificacion', 'proposito', 'tipo', 'loteId'], required: false, include: [{ model: Lote, as: 'lote', attributes: ['id', 'nombre'], required: false }] },
    ], order: [['fecha', 'ASC'], ['id', 'ASC']],
  });
  const vendidos = await DetalleInventario.findAll({
    attributes: ['registroProduccionId', [sequelize.fn('SUM', sequelize.col('cantidad')), 'cantidadVendida']],
    include: [{ model: MovimientoInventario, as: 'movimiento', attributes: [], where: { fincaId, tipo: 'venta' } }],
    where: { registroProduccionId: { [Op.ne]: null } }, group: ['registroProduccionId'], raw: true,
  });
  const mapa = new Map(vendidos.map((v) => [Number(v.registroProduccionId), num(v.cantidadVendida)]));
  return registros.filter((r) => ['cosecha', 'produccion', 'producción', 'leche', 'huevos', 'carne'].includes(String(r.tipo).toLowerCase()))
    .map((r) => ({ id: `registro-${r.id}`, fuente: 'registro', registroId: r.id, nombre: r.descripcion || r.categoria || r.cultivo?.nombre || r.ganado?.proposito || 'Producto producido', categoria: r.cultivo ? 'cosecha' : (r.ganado?.proposito || r.tipo), cantidadDisponible: redondear(Math.max(0, num(r.cantidad) - (mapa.get(r.id) || 0)), 3), unidad: r.unidad || 'unidades', fecha: r.fecha, lote: r.cultivo?.lote?.nombre || r.ganado?.lote?.nombre || null, origen: r.cultivo?.nombre || r.ganado?.identificacion || 'Producción registrada' }))
    .filter((f) => f.cantidadDisponible > 0);
}

async function animalesDisponibles(fincaId) {
  return Ganado.findAll({ where: { fincaId, activo: true, estado: { [Op.notIn]: ['vendido', 'fallecido'] } }, include: [{ model: Lote, as: 'lote', attributes: ['id', 'nombre'], required: false }], order: [['identificacion', 'ASC']] });
}

exports.obtenerInventarios = async (req, res) => {
  try {
    const fincaId = fincaIdDe(req);
    const [insumos, produccion, animales] = await Promise.all([saldosInsumos(fincaId), fuentesProduccion(fincaId), animalesDisponibles(fincaId)]);
    const ganadoDisponible = animales.map((a) => ({ id: `ganado-${a.id}`, fuente: 'ganado', ganadoId: a.id, nombre: a.identificacion, categoria: a.proposito || a.tipo, cantidadDisponible: Math.max(1, Number(a.get('cantidad') || 1)), unidad: 'animal', lote: a.lote?.nombre || null, origen: `${a.tipo}${a.raza ? ` · ${a.raza}` : ''}` }));
    res.json({ success: true, data: { insumos, produccion: [...produccion, ...ganadoDisponible] } });
  } catch (e) { res.status(e.status || 400).json({ success: false, message: e.message }); }
};

exports.consumirInsumoEnCultivo = async (req, res) => {
  try {
    const fincaId = fincaIdDe(req);
    const cultivoId = Number(req.body.cultivoId);
    const cosechaId = req.body.cosechaId ? Number(req.body.cosechaId) : null;
    const productoId = Number(req.body.productoInventarioId);
    const cantidad = Number(req.body.cantidad);
    const fecha = String(req.body.fecha || new Date().toISOString().slice(0, 10));
    if (!Number.isSafeInteger(cultivoId) || cultivoId <= 0 || !Number.isSafeInteger(productoId) || productoId <= 0 || !Number.isFinite(cantidad) || cantidad <= 0) {
      throw fail('Selecciona un cultivo, un producto y una cantidad válida mayor a cero.');
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha) || Number.isNaN(Date.parse(`${fecha}T00:00:00Z`))) throw fail('La fecha del consumo no es válida.');

    const movimiento = await sequelize.transaction(async (transaction) => {
      const cultivo = await Cultivo.findOne({
        where: { id: cultivoId, fincaId },
        include: [{ model: Lote, as: 'lote', where: { tipo: 'agricultura' }, required: true }],
        transaction,
        lock: transaction.LOCK.UPDATE,
      });
      if (!cultivo) throw fail('El cultivo no existe en la finca seleccionada o no es agrícola.', 404);
      if (cultivo.estado === 'completado') throw fail('El cultivo está completado y solo se permite consultar su información.', 409);
      let cosecha = null;
      if (cosechaId) {
        if (cultivo.estado !== 'cosecha') throw fail('Solo puedes asociar un gasto a una cosecha mientras el cultivo está en etapa cosecha.', 409);
        cosecha = await Cosecha.findOne({ where: { id: cosechaId, cultivoId: cultivo.id, fincaId, estado: 'en_curso' }, transaction, lock: transaction.LOCK.UPDATE });
        if (!cosecha) throw fail('La cosecha seleccionada no está en curso o no pertenece a este cultivo.');
      }

      const producto = await ProductoInventario.findOne({ where: { id: productoId, fincaId, activo: true }, transaction, lock: transaction.LOCK.UPDATE });
      if (!producto) throw fail('El producto no existe en el inventario activo de esta finca.', 404);

      const detalles = await DetalleInventario.findAll({
        where: { productoInventarioId: producto.id },
        include: [{ model: MovimientoInventario, as: 'movimiento', where: { fincaId, tipo: { [Op.in]: ['compra', 'consumo'] } }, attributes: ['tipo'], required: true }],
        transaction,
      });
      let existencia = 0;
      let valorInventario = 0;
      for (const detalle of detalles) {
        const signo = detalle.movimiento.tipo === 'consumo' ? -1 : 1;
        existencia += signo * num(detalle.cantidad);
        valorInventario += signo * num(detalle.importeLinea);
      }
      existencia = redondear(Math.max(0, existencia), 3);
      valorInventario = redondear(Math.max(0, valorInventario), 2);
      if (cantidad > existencia + 0.0001) throw fail(`Existencia insuficiente de ${producto.nombre}: hay ${existencia} ${producto.unidad}.`);
      if (String(req.body.unidad || producto.unidad) !== producto.unidad) throw fail(`La unidad debe coincidir con el inventario: ${producto.unidad}.`);

      const costoUnitarioPromedio = existencia > 0 ? valorInventario / existencia : 0;
      const costo = redondear(cantidad * costoUnitarioPromedio, 2);
      const cabecera = await MovimientoInventario.create({
        fincaId, tipo: 'consumo', fecha, descripcion: `Uso de ${producto.nombre} en ${cultivo.nombre}`,
        importeTotal: costo, registradoPorId: req.usuario.id,
      }, { transaction });
      const detalle = await DetalleInventario.create({
        movimientoId: cabecera.id, productoInventarioId: producto.id, cultivoDestinoId: cultivo.id, cosechaDestinoId: cosecha?.id || null,
        nombreSnapshot: producto.nombre, categoriaSnapshot: producto.categoria, cantidad,
        unidad: producto.unidad, precioUnitario: redondear(costoUnitarioPromedio, 4), importeLinea: costo,
      }, { transaction });
      await Registro.create({
        tipo: 'cultivo', categoria: `Uso de inventario: ${producto.nombre}`,
        descripcion: `Consumo de ${cantidad} ${producto.unidad} de ${producto.nombre} en el cultivo ${cultivo.nombre}${cosecha ? `, cosecha iniciada el ${cosecha.fechaInicio}` : ''}.`,
        fecha, cantidad, unidad: ['kg', 'toneladas', 'litros', 'unidades', 'metros', 'hectareas'].includes(producto.unidad) ? producto.unidad : 'otro',
        costo, ingresos: 0, observaciones: req.body.observaciones || null,
        cultivoId: cultivo.id, cosechaId: cosecha?.id || null, loteId: cultivo.loteId, fincaId, registradoPorId: req.usuario.id,
      }, { transaction });
      await cabecera.update({ importeTotal: costo }, { transaction });
      return { movimiento: cabecera, detalle, existenciaRestante: redondear(existencia - cantidad, 3), costoUnitarioPromedio: redondear(costoUnitarioPromedio, 4), costo };
    });
    res.status(201).json({ success: true, message: 'Consumo registrado, descontado del inventario y asignado al lote.', data: movimiento });
  } catch (e) { res.status(e.status || 400).json({ success: false, message: e.message }); }
};

exports.obtenerMovimientosInventario = async (req, res) => {
  try {
    const movimientos = await MovimientoInventario.findAll({ where: { fincaId: fincaIdDe(req) }, include: [{ model: DetalleInventario, as: 'detalles' }, { model: Usuario, as: 'registradoPor', attributes: ['id', 'nombre'], required: false }], order: [['fecha', 'DESC'], ['id', 'DESC']], limit: 300 });
    res.json({ success: true, data: movimientos });
  } catch (e) { res.status(e.status || 400).json({ success: false, message: e.message }); }
};

exports.crearMovimientoInventario = async (req, res) => {
  try {
    const fincaId = fincaIdDe(req);
    const { tipo, fecha, contraparte, comprobante, descripcion, detalles } = req.body;
    if (!['compra', 'venta'].includes(tipo) || !fecha || !Array.isArray(detalles) || !detalles.length || detalles.length > 50) throw fail('Indica compra o venta, fecha y al menos una línea (máximo 50).');
    const movimiento = await sequelize.transaction(async (transaction) => {
      const cabecera = await MovimientoInventario.create({ fincaId, tipo, fecha, contraparte: contraparte || null, comprobante: comprobante || null, descripcion: descripcion || null, importeTotal: 0, registradoPorId: req.usuario.id }, { transaction });
      let total = 0;
      const detalleFinanciero = [];
      for (const linea of detalles) {
        const cantidad = redondear(linea.cantidad, 3); const precioUnitario = redondear(linea.precioUnitario, 4);
        if (!(cantidad > 0) || !(precioUnitario > 0) || !linea.unidad) throw fail('Cada línea requiere cantidad, unidad y precio unitario mayores a cero.');
        const importeLinea = redondear(cantidad * precioUnitario);
        if (tipo === 'compra') {
          const nombre = String(linea.nombre || '').trim(); const categoria = linea.categoria;
          const categorias = ['semillas', 'fertilizantes', 'plaguicidas', 'alimento', 'veterinaria', 'herramientas', 'otro'];
          if (!nombre || !categorias.includes(categoria)) throw fail('Cada insumo requiere nombre y una categoría válida.');
          const [producto] = await ProductoInventario.findOrCreate({ where: { fincaId, nombre, categoria }, defaults: { fincaId, nombre, categoria, unidad: linea.unidad }, transaction });
          if (producto.unidad !== linea.unidad) throw fail(`La unidad de ${nombre} debe ser ${producto.unidad}; registra otra presentación como producto separado.`);
          await DetalleInventario.create({ movimientoId: cabecera.id, productoInventarioId: producto.id, nombreSnapshot: nombre, categoriaSnapshot: categoria, cantidad, unidad: linea.unidad, precioUnitario, importeLinea }, { transaction });
          const categoriaNombre = ({ semillas: 'Semillas y plántulas', fertilizantes: 'Fertilizantes', plaguicidas: 'Plaguicidas', alimento: 'Alimento animal', veterinaria: 'Medicinas y veterinaria', herramientas: 'Mantenimiento', otro: 'Otros egresos' })[categoria];
          const [categoriaFinanciera] = await CategoriaFinanciera.findOrCreate({ where: { fincaId, nombre: categoriaNombre, direccion: 'egreso' }, defaults: { fincaId, nombre: categoriaNombre, direccion: 'egreso', tipoCosto: categoria === 'herramientas' ? 'indirecto' : 'directo', activo: true }, transaction });
          detalleFinanciero.push({ categoria: categoriaFinanciera, nombre, cantidad, unidad: linea.unidad, precioUnitario, importeLinea });
        } else {
          if (linea.fuente === 'registro') {
            const registro = await Registro.findOne({ where: { id: linea.registroId, fincaId }, transaction, lock: transaction.LOCK.UPDATE });
            if (!registro || !['cosecha', 'produccion', 'producción', 'leche', 'huevos', 'carne'].includes(String(registro.tipo).toLowerCase())) throw fail('El origen de producción seleccionado no está disponible.');
            if (registro.unidad !== linea.unidad) throw fail('La unidad de venta debe coincidir con la unidad registrada en producción.');
            const prev = await DetalleInventario.sum('cantidad', { where: { registroProduccionId: registro.id }, include: [{ model: MovimientoInventario, as: 'movimiento', where: { fincaId, tipo: 'venta' } }], transaction });
            if (cantidad > num(registro.cantidad) - num(prev || 0) + 0.0001) throw fail(`No hay suficiente existencia de ${linea.nombreSnapshot || registro.descripcion}.`);
            await DetalleInventario.create({ movimientoId: cabecera.id, registroProduccionId: registro.id, nombreSnapshot: linea.nombreSnapshot || registro.descripcion || registro.categoria, categoriaSnapshot: registro.tipo, cantidad, unidad: linea.unidad, precioUnitario, importeLinea }, { transaction });
            let ciclo = null;
            if (registro.cultivoId) {
              const cultivo = await Cultivo.findOne({ where: { id: registro.cultivoId, fincaId }, transaction });
              const ciclos = cultivo ? await CicloProductivo.findAll({ where: { fincaId, estado: 'abierto', loteId: cultivo.loteId }, include: [{ model: Producto, as: 'producto' }], transaction }) : [];
              ciclo = ciclos.find((c) => c.producto?.nombre?.trim().toLowerCase() === cultivo?.nombre?.trim().toLowerCase()) || null;
            } else if (registro.ganadoId) {
              const animalRegistrado = await Ganado.findOne({ where: { id: registro.ganadoId, fincaId }, transaction });
              const ciclos = animalRegistrado ? await animalRegistrado.getCiclosProductivos({ where: { fincaId, estado: 'abierto' }, include: [{ model: Producto, as: 'producto' }], transaction }) : [];
              ciclo = ciclos[0] || null;
            }
            detalleFinanciero.push({ nombre: linea.nombreSnapshot || registro.descripcion || registro.categoria, cantidad, unidad: linea.unidad, precioUnitario, importeLinea, ciclo });
          } else if (linea.fuente === 'ganado') {
            if (!Number.isSafeInteger(cantidad) || linea.unidad !== 'animal') throw fail('La cantidad de ganado debe ser un número entero de animales.');
            const animal = await Ganado.findOne({ where: { id: linea.ganadoId, fincaId, activo: true, estado: { [Op.notIn]: ['vendido', 'fallecido'] } }, transaction, lock: transaction.LOCK.UPDATE });
            if (!animal) throw fail('El animal seleccionado ya no está disponible.');
            const cantidadDisponible = Math.max(1, Number(animal.get('cantidad') || 1));
            if (cantidad > cantidadDisponible) throw fail(`Solo hay ${cantidadDisponible} animales disponibles en ese grupo.`);
            await DetalleInventario.create({ movimientoId: cabecera.id, ganadoId: animal.id, nombreSnapshot: animal.identificacion, categoriaSnapshot: animal.proposito || animal.tipo, cantidad, unidad: 'animal', precioUnitario, importeLinea }, { transaction });
            const ciclos = await animal.getCiclosProductivos({ where: { fincaId, estado: 'abierto' }, include: [{ model: Producto, as: 'producto' }], transaction });
            detalleFinanciero.push({ nombre: animal.identificacion, cantidad, unidad: 'animal', precioUnitario, importeLinea, ciclo: ciclos[0] || null });
            const cantidadRestante = cantidadDisponible - cantidad;
            // El modelo antiguo representa animales individuales; el actual representa grupos por lote.
            if (Object.prototype.hasOwnProperty.call(Ganado.rawAttributes, 'cantidad') && cantidadRestante > 0) {
              await animal.update({ cantidad: cantidadRestante }, { transaction });
            } else {
              await animal.update({ estado: 'vendido', activo: false }, { transaction });
            }
          } else throw fail('Selecciona una producción o animal disponible.');
        }
        total += importeLinea;
      }
      await cabecera.update({ importeTotal: redondear(total) }, { transaction });
      // Las compras y ventas se reflejan en reportes financieros.
      {
        const direccion = tipo === 'compra' ? 'egreso' : 'ingreso';
        const nombreCategoria = 'Venta de productos';
        const [categoriaIngreso] = tipo === 'venta' ? await CategoriaFinanciera.findOrCreate({ where: { fincaId, nombre: nombreCategoria, direccion }, defaults: { fincaId, nombre: nombreCategoria, direccion, tipoCosto: null, activo: true }, transaction }) : [null];
        const financiero = await MovimientoFinanciero.create({ fincaId, direccion, fechaOperacion: fecha, descripcion: descripcion || (tipo === 'compra' ? 'Compra para inventario' : 'Venta de producción / ganado'), contraparte: contraparte || null, comprobante: comprobante || null, moneda: 'USD', importeTotal: redondear(total), registradoPorId: req.usuario.id }, { transaction });
        for (const d of detalleFinanciero) {
          const detalleContable = await DetalleMovimiento.create({ movimientoId: financiero.id, categoriaId: d.categoria?.id || categoriaIngreso?.id || null, productoId: d.ciclo?.productoId || null, descripcion: d.nombre.slice(0, 250), cantidad: d.cantidad, unidad: d.unidad, precioUnitario: d.precioUnitario, importeLinea: d.importeLinea }, { transaction });
          if (d.ciclo) await AsignacionFinanciera.create({ detalleMovimientoId: detalleContable.id, cicloId: d.ciclo.id, importeAsignado: d.importeLinea, cantidadAsignada: d.cantidad, tipoCosto: null }, { transaction });
        }
      }
      return cabecera;
    });
    const data = await MovimientoInventario.findByPk(movimiento.id, { include: [{ model: DetalleInventario, as: 'detalles' }] });
    res.status(201).json({ success: true, data });
  } catch (e) { res.status(e.status || 400).json({ success: false, message: e.message }); }
};
