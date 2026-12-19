const { Cultivo, Cosecha, Lote, Registro } = require('../models');
const { sequelize } = require('../config/database');

const normalizarNombreCultivo = (nombre) => String(nombre || '')
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .trim()
  .replace(/\s+/g, ' ')
  .toLocaleLowerCase('es');

const resolverFincaId = (req) => {
  const desdeReq =
    req.query?.fincaId ??
    req.body?.fincaId ??
    req.headers?.['x-finca-id'];
  if (desdeReq !== undefined && desdeReq !== null && String(desdeReq).trim() !== '') {
    const parsed = Number(desdeReq);
    if (!Number.isNaN(parsed) && parsed > 0) return parsed;
  }
  return req.usuario && req.usuario.fincaId ? Number(req.usuario.fincaId) : null;
};

const buscarCultivoPermitido = async (req, cultivoId) => {
  const where = { id: cultivoId };
  const fincaId = resolverFincaId(req);
  if (fincaId) where.fincaId = fincaId;
  return Cultivo.findOne({ where });
};

const esFechaValida = (value) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value || ''))) return false;
  const fecha = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(fecha.getTime()) && fecha.toISOString().slice(0, 10) === value;
};

exports.obtenerHistorialCosechas = async (req, res) => {
  try {
    const nombre = String(req.query.nombre || '').trim();
    if (!nombre) return res.status(400).json({ success: false, message: 'Debe indicar el nombre de la planta' });

    const nombreNormalizado = normalizarNombreCultivo(nombre);
    const dondeCultivo = { nombreNormalizado };
    const fincaId = resolverFincaId(req);
    if (fincaId) dondeCultivo.fincaId = fincaId;

    const cosechas = await Cosecha.findAll({
      where: { estado: 'culminada', ...(dondeCultivo.fincaId !== undefined ? { fincaId: dondeCultivo.fincaId } : {}) },
      include: [{
        model: Cultivo,
        as: 'cultivo',
        required: true,
        where: dondeCultivo,
        attributes: ['id', 'nombre', 'tipo', 'tipoCosecha', 'fechaSiembra', 'loteId'],
        include: [{ model: Lote, as: 'lote', attributes: ['id', 'nombre'], required: false }],
      }],
      order: [['fechaCulminacion', 'DESC'], ['fechaRegistro', 'DESC']],
    });

    const ultimaCosechaPorCultivo = new Map();
    for (const cosecha of cosechas) {
      const actual = ultimaCosechaPorCultivo.get(cosecha.cultivoId);
      if (!actual || new Date(cosecha.fechaCulminacion || 0) > new Date(actual.fechaCulminacion || 0)) {
        ultimaCosechaPorCultivo.set(cosecha.cultivoId, cosecha);
      }
    }
    const data = [...ultimaCosechaPorCultivo.values()].map((cosecha) => {
      const item = cosecha.toJSON();
      item.costos = Number(item.costos ?? 0);
      return item;
    });

    res.status(200).json({
      success: true,
      data: {
        nombre,
        total: data.length,
        mensaje: data.length === 0
          ? `Aún no hay cosechas culminadas de ${nombre} registradas.`
          : `${data.length} cultivo(s) anterior(es) de ${nombre} tienen cosechas culminadas. Revisa su rendimiento y los gastos registrados.`,
        cosechas: data,
      },
    });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.obtenerCosechasCultivo = async (req, res) => {
  try {
    const cultivo = await buscarCultivoPermitido(req, req.params.id);
    if (!cultivo) return res.status(404).json({ success: false, message: 'Cultivo no encontrado en esta finca' });
    const cosechas = await Cosecha.findAll({
      where: { cultivoId: cultivo.id, fincaId: cultivo.fincaId },
      ...(req.usuario?.tipo === 'administrador' ? { include: [{ model: Registro, as: 'registros', required: false, attributes: ['id', 'tipo', 'categoria', 'descripcion', 'fecha', 'cantidad', 'unidad', 'costo', 'ingresos', 'observaciones'] }] } : {}),
      order: [['fechaInicio', 'DESC'], ['fechaRegistro', 'DESC']],
    });
    res.status(200).json({ success: true, data: cosechas });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.registrarCosecha = async (req, res) => {
  try {
    const cultivo = await buscarCultivoPermitido(req, req.params.id);
    if (!cultivo) return res.status(404).json({ success: false, message: 'Cultivo no encontrado en esta finca' });
    if (cultivo.estado === 'completado') return res.status(409).json({ success: false, message: 'El cultivo está completado y solo se permite consultar su información.' });
    if (cultivo.estado !== 'cosecha') return res.status(409).json({ success: false, message: 'Solo se puede registrar una cosecha cuando el cultivo está en estado cosecha.' });

    const fechaInicio = req.body.fechaInicio;
    if (!esFechaValida(fechaInicio) || fechaInicio < String(cultivo.fechaSiembra).slice(0, 10)) {
      return res.status(400).json({ success: false, message: 'Indique una fecha válida para iniciar la cosecha' });
    }
    if (fechaInicio > new Date().toISOString().slice(0, 10)) {
      return res.status(400).json({ success: false, message: 'La fecha de inicio de cosecha no puede ser posterior a hoy.' });
    }

    const existentes = await Cosecha.findAll({ where: { cultivoId: cultivo.id, fincaId: cultivo.fincaId }, attributes: ['id', 'estado'] });
    if (cultivo.tipoCosecha === 'unica' && existentes.length > 0) {
      return res.status(409).json({ success: false, message: 'Este cultivo admite una sola cosecha y ya tiene una registrada' });
    }
    if (existentes.some((item) => item.estado === 'en_curso')) {
      return res.status(409).json({ success: false, message: 'Debe culminar la cosecha en curso antes de registrar otra' });
    }

    const cosecha = await Cosecha.create({
      estado: 'en_curso',
      fechaInicio,
      cultivoId: cultivo.id,
      fincaId: cultivo.fincaId,
      registradoPorId: req.usuario.id,
    });
    await Registro.create({
      tipo: 'cultivo',
      categoria: 'Inicio de cosecha',
      descripcion: `Se inició la cosecha del cultivo ${cultivo.nombre}.`,
      fecha: new Date(`${fechaInicio}T12:00:00`),
      observaciones: `Fecha de inicio: ${fechaInicio}`,
      cultivoId: cultivo.id,
      cosechaId: cosecha.id,
      loteId: cultivo.loteId,
      fincaId: cultivo.fincaId,
      registradoPorId: req.usuario.id,
    });
    res.status(201).json({ success: true, message: 'Cosecha registrada', data: cosecha });
  } catch (error) {
    if (error.name === 'SequelizeUniqueConstraintError') {
      return res.status(409).json({ success: false, message: 'Ya hay una cosecha en curso para este cultivo' });
    }
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.actualizarCosecha = async (req, res) => {
  try {
    const where = { id: req.params.cosechaId };
    const fincaId = resolverFincaId(req);
    if (fincaId) where.fincaId = fincaId;
    if (['costos', 'ingresos', 'productos'].some((campo) => req.body[campo] !== undefined)) {
      return res.status(400).json({ success: false, message: 'Los gastos se registran desde el módulo de gastos del cultivo.' });
    }
    if (req.body.rendimiento === undefined) {
      return res.status(400).json({ success: false, message: 'Indica la cantidad cosechada en este seguimiento.' });
    }
    const cantidadIngresada = Number(req.body.rendimiento);
    if (!Number.isFinite(cantidadIngresada) || cantidadIngresada < 0) {
      return res.status(400).json({ success: false, message: 'La cantidad de este seguimiento debe ser igual o mayor a cero.' });
    }
    const cantidadAportada = Number(cantidadIngresada.toFixed(2));
    const unidad = String(req.body.unidadRendimiento || '').trim();
    if (!unidad || unidad.length > 50) return res.status(400).json({ success: false, message: 'Indica una unidad de rendimiento válida.' });
    const observaciones = String(req.body.observaciones || '').trim() || null;

    const cosechaActualizada = await sequelize.transaction(async (transaction) => {
      const cosecha = await Cosecha.findOne({ where, transaction, lock: transaction.LOCK.UPDATE });
      if (!cosecha) {
        const error = new Error('Cosecha no encontrada en esta finca');
        error.status = 404;
        throw error;
      }
      if (cosecha.estado !== 'en_curso') {
        const error = new Error('Solo se puede registrar seguimiento en una cosecha en curso');
        error.status = 409;
        throw error;
      }
      const cultivo = await Cultivo.findOne({ where: { id: cosecha.cultivoId, fincaId: cosecha.fincaId }, transaction });
      if (!cultivo) {
        const error = new Error('La cosecha y el cultivo no pertenecen a la misma finca');
        error.status = 409;
        throw error;
      }
      if (cultivo.estado !== 'cosecha') {
        const error = new Error('Solo se puede registrar seguimiento mientras el cultivo está en estado cosecha.');
        error.status = 409;
        throw error;
      }

      const rendimientoPrevio = Number(cosecha.rendimiento || 0);
      if (rendimientoPrevio > 0 && cosecha.unidadRendimiento && cosecha.unidadRendimiento !== unidad) {
        const error = new Error(`La unidad debe mantenerse como ${cosecha.unidadRendimiento} durante esta cosecha.`);
        error.status = 400;
        throw error;
      }
      const rendimientoTotal = Number((rendimientoPrevio + cantidadAportada).toFixed(2));
      await cosecha.update({
        rendimiento: rendimientoTotal,
        unidadRendimiento: unidad,
        observaciones,
      }, { transaction });
      await Registro.create({
        tipo: 'cultivo',
        categoria: 'Aporte de cosecha',
        descripcion: `Se agregaron ${cantidadAportada} ${unidad} a la cosecha del cultivo ${cultivo.nombre}. Total acumulado: ${rendimientoTotal} ${unidad}.${observaciones ? ` Observaciones: ${observaciones}` : ''}`,
        fecha: new Date(),
        cantidad: cantidadAportada,
        unidad: ['kg', 'toneladas', 'litros', 'unidades', 'metros', 'hectareas', 'otro'].includes(unidad) ? unidad : 'otro',
        observaciones,
        cultivoId: cultivo.id,
        cosechaId: cosecha.id,
        loteId: cultivo.loteId,
        fincaId: cultivo.fincaId,
        registradoPorId: req.usuario.id,
      }, { transaction });
      return cosecha;
    });
    res.status(200).json({ success: true, message: `Seguimiento guardado. Total acumulado: ${cosechaActualizada.rendimiento} ${cosechaActualizada.unidadRendimiento}.`, data: cosechaActualizada });
  } catch (error) {
    res.status(error.status || 400).json({ success: false, message: error.message });
  }
};

exports.solicitarCierreCosecha = async (req, res) => {
  try {
    const where = { id: req.params.cosechaId };
    const fincaId = resolverFincaId(req);
    if (fincaId) where.fincaId = fincaId;
    const cosecha = await Cosecha.findOne({ where });
    if (!cosecha) return res.status(404).json({ success: false, message: 'Cosecha no encontrada en esta finca' });
    if (cosecha.estado !== 'en_curso') {
      return res.status(409).json({ success: false, message: 'Solo se puede culminar una cosecha que esté en curso' });
    }

    const fechaCulminacion = req.body.fechaCulminacion;
    if (!esFechaValida(fechaCulminacion) || fechaCulminacion < cosecha.fechaInicio) {
      return res.status(400).json({ success: false, message: 'La fecha de culminación debe ser válida y no anterior al inicio' });
    }
    if (fechaCulminacion > new Date().toISOString().slice(0, 10)) {
      return res.status(400).json({ success: false, message: 'La fecha de cosecha no puede ser posterior a hoy' });
    }
    const rendimientoNumero = Number(cosecha.rendimiento || 0);
    const unidad = String(cosecha.unidadRendimiento || req.body.unidadRendimiento || '').trim();
    if (!unidad || unidad.length > 50) {
      return res.status(400).json({ success: false, message: 'Indique la unidad del rendimiento (máximo 50 caracteres)' });
    }
    const cultivo = await Cultivo.findOne({ where: { id: cosecha.cultivoId, fincaId: cosecha.fincaId } });
    if (!cultivo) return res.status(409).json({ success: false, message: 'No se encontró el cultivo asociado a esta cosecha.' });
    if (cultivo.estado !== 'cosecha') return res.status(409).json({ success: false, message: 'Solo se puede culminar una cosecha mientras el cultivo está en estado cosecha.' });
    const costosCosecha = Number((await Registro.sum('costo', {
      where: { cultivoId: cultivo.id, fincaId: cultivo.fincaId, cosechaId: cosecha.id },
    }) || 0).toFixed(2));
    const observacionesCierre = req.body.observaciones === undefined
      ? cosecha.observaciones
      : String(req.body.observaciones || '').trim() || null;
    await cosecha.update({
      estado: 'culminada',
      fechaCulminacion,
      rendimiento: rendimientoNumero,
      unidadRendimiento: unidad,
      costos: costosCosecha,
      costosAcumulados: null,
      observaciones: observacionesCierre,
    });
    await Registro.create({
      tipo: 'cultivo',
      categoria: 'Cosecha culminada',
      descripcion: `Se culminó una cosecha del cultivo ${cultivo.nombre}. Rendimiento: ${rendimientoNumero} ${unidad}.`,
      fecha: new Date(`${fechaCulminacion}T12:00:00`),
      cantidad: rendimientoNumero,
      unidad: ['kg', 'toneladas', 'litros', 'unidades', 'metros', 'hectareas', 'otro'].includes(unidad) ? unidad : 'otro',
      observaciones: observacionesCierre,
      cultivoId: cultivo.id,
      cosechaId: cosecha.id,
      loteId: cultivo.loteId,
      fincaId: cultivo.fincaId,
      registradoPorId: req.usuario.id,
    });

    if (cultivo.tipoCosecha !== 'multiple') {
      await cultivo.update({ estado: 'completado' });
      await Registro.create({
        tipo: 'cultivo',
        categoria: 'Cultivo completado',
        descripcion: `El cultivo ${cultivo.nombre} completó su cosecha y pasó a estado completado.`,
        fecha: new Date(`${fechaCulminacion}T12:00:00`),
        cultivoId: cultivo.id,
        fincaId: cultivo.fincaId,
        loteId: cultivo.loteId,
        registradoPorId: req.usuario.id,
      });
    }

    res.status(200).json({
      success: true,
      message: cultivo.tipoCosecha === 'multiple'
        ? 'Cosecha culminada. El cultivo sigue en etapa cosecha; puedes volver a floración o completarlo.'
        : 'Cosecha culminada y cultivo completado.',
      data: cosecha,
    });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.culminarCosecha = exports.solicitarCierreCosecha;
