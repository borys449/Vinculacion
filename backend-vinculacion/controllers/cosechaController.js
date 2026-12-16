const { Cultivo, Cosecha, Finca, Lote, Registro } = require('../models');
const { sequelize } = require('../config/database');
const { Op } = require('sequelize');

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

    // La captura se conserva al cerrar, y cada nuevo cierre acumula costos nuevos
    // desde la captura previa. La migración inicial reconstruye el mismo acumulado
    // desde los ciclos históricos existentes.
    const cultivoIds = [...new Set(cosechas.map((cosecha) => cosecha.cultivoId))];
    const costosPorCultivo = new Map();
    for (const cultivoId of cultivoIds) {
      const cierresOrdenados = cosechas.filter((item) => item.cultivoId === cultivoId)
        .sort((a, b) => new Date(a.fechaCierreEconomico || a.fechaCulminacion || 0) - new Date(b.fechaCierreEconomico || b.fechaCulminacion || 0));
      let anterior = 0;
      for (const cierre of cierresOrdenados) {
        const costoCapturado = Number(cierre.costosAcumulados);
        if (Number.isFinite(costoCapturado)) {
          anterior = costoCapturado;
          continue;
        }
        const fechaCierre = cierre.fechaCierreEconomico || cierre.fechaCulminacion;
        const costoHastaCierre = Number(await Registro.sum('costo', {
          where: { cultivoId, fincaId: cierre.fincaId, fecha: { [Op.lte]: fechaCierre } },
        }) || 0);
        costosPorCultivo.set(cierre.id, Number(costoHastaCierre.toFixed(2)));
        anterior = costoHastaCierre;
      }
      if (!cierresOrdenados.length) costosPorCultivo.set(cultivoId, anterior);
    }

    const ultimaCosechaPorCultivo = new Map();
    for (const cosecha of cosechas) {
      const actual = ultimaCosechaPorCultivo.get(cosecha.cultivoId);
      if (!actual || new Date(cosecha.fechaCierreEconomico || cosecha.fechaCulminacion || 0) > new Date(actual.fechaCierreEconomico || actual.fechaCulminacion || 0)) {
        ultimaCosechaPorCultivo.set(cosecha.cultivoId, cosecha);
      }
    }
    const data = [...ultimaCosechaPorCultivo.values()].map((cosecha) => {
      const item = cosecha.toJSON();
      item.costos = Number(item.costosAcumulados ?? costosPorCultivo.get(item.id) ?? item.costos ?? 0);
      item.ingresos = Number(item.ingresosAcumulados ?? item.ingresos ?? 0);
      item.gananciaNeta = Number(item.gananciaNetaAcumulada ?? (item.ingresos - item.costos));
      item.rentable = item.gananciaNeta >= 0;
      return item;
    });
    const rentables = data.filter((item) => item.rentable).length;

    res.status(200).json({
      success: true,
      data: {
        nombre,
        total: data.length,
        rentables,
        noRentables: data.length - rentables,
        mensaje: data.length === 0
          ? `Aún no hay cultivos anteriores de ${nombre} con un cierre económico confirmado.`
          : data.length === 1
            ? (data[0].rentable
              ? `El único cultivo anterior de ${nombre} fue rentable; puede ser conveniente volver a sembrarlo.`
              : `El único cultivo anterior de ${nombre} no fue rentable; revisa sus resultados antes de volver a sembrarlo.`)
            : `${rentables} de ${data.length} cultivos anteriores de ${nombre} fueron rentables.`,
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

    const fechaInicio = req.body.fechaInicio;
    if (!esFechaValida(fechaInicio) || fechaInicio < String(cultivo.fechaSiembra).slice(0, 10)) {
      return res.status(400).json({ success: false, message: 'Indique una fecha válida para iniciar la cosecha' });
    }

    const existentes = await Cosecha.findAll({ where: { cultivoId: cultivo.id, fincaId: cultivo.fincaId }, attributes: ['id', 'estado'] });
    if (cultivo.tipoCosecha === 'unica' && existentes.length > 0) {
      return res.status(409).json({ success: false, message: 'Este cultivo admite una sola cosecha y ya tiene una registrada' });
    }
    if (existentes.some((item) => ['en_curso', 'pendiente_cierre'].includes(item.estado))) {
      return res.status(409).json({ success: false, message: 'Debe esperar a que el dueño confirme el cierre de la cosecha antes de registrar otra' });
    }

    const cosecha = await Cosecha.create({
      estado: 'en_curso',
      fechaInicio,
      cultivoId: cultivo.id,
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
    const cosecha = await Cosecha.findOne({ where });
    if (!cosecha) return res.status(404).json({ success: false, message: 'Cosecha no encontrada en esta finca' });
    if (cosecha.estado !== 'en_curso') return res.status(409).json({ success: false, message: 'Solo se puede actualizar una cosecha en curso' });
    if (['costos', 'ingresos', 'productos'].some((campo) => req.body[campo] !== undefined)) {
      return res.status(400).json({ success: false, message: 'Los costos se registran como movimientos del cultivo y los ingresos al confirmar el cierre económico.' });
    }
    const cultivo = await Cultivo.findOne({ where: { id: cosecha.cultivoId, fincaId: cosecha.fincaId } });
    if (!cultivo) return res.status(409).json({ success: false, message: 'La cosecha y el cultivo no pertenecen a la misma finca' });

    const cambios = {};
    for (const campo of ['rendimiento']) {
      if (req.body[campo] === undefined) continue;
      const valor = Number(req.body[campo]);
      if (!Number.isFinite(valor) || valor < 0) return res.status(400).json({ success: false, message: `${campo} debe ser igual o mayor a cero` });
      cambios[campo] = valor;
    }
    if (req.body.unidadRendimiento !== undefined) {
      const unidad = String(req.body.unidadRendimiento || '').trim();
      if (!unidad || unidad.length > 50) return res.status(400).json({ success: false, message: 'Indique una unidad de rendimiento válida' });
      cambios.unidadRendimiento = unidad;
    }
    if (req.body.observaciones !== undefined) cambios.observaciones = String(req.body.observaciones || '').trim() || null;
    await cosecha.update(cambios);
    res.status(200).json({ success: true, message: 'Datos de la cosecha actualizados', data: cosecha });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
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
      return res.status(409).json({ success: false, message: 'Solo se puede enviar al dueño una cosecha que esté en curso' });
    }

    const fechaCulminacion = req.body.fechaCulminacion;
    const rendimientoNumero = Number(req.body.rendimiento);
    if (!esFechaValida(fechaCulminacion) || fechaCulminacion < cosecha.fechaInicio) {
      return res.status(400).json({ success: false, message: 'La fecha de culminación debe ser válida y no anterior al inicio' });
    }
    if (fechaCulminacion > new Date().toISOString().slice(0, 10)) {
      return res.status(400).json({ success: false, message: 'La fecha de cosecha no puede ser posterior a hoy' });
    }
    if (req.body.rendimiento === undefined || !Number.isFinite(rendimientoNumero) || rendimientoNumero < 0) {
      return res.status(400).json({ success: false, message: 'El rendimiento debe ser un número igual o mayor a cero' });
    }
    const unidad = String(req.body.unidadRendimiento || '').trim();
    if (!unidad || unidad.length > 50) {
      return res.status(400).json({ success: false, message: 'Indique la unidad del rendimiento (máximo 50 caracteres)' });
    }
    await cosecha.update({
      estado: 'pendiente_cierre',
      fechaCulminacion,
      rendimiento: rendimientoNumero,
      unidadRendimiento: unidad,
      observaciones: String(req.body.observaciones || '').trim() || null,
    });

    res.status(200).json({ success: true, message: 'Cosecha enviada al dueño para confirmar el cierre económico', data: cosecha });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.confirmarCierreCosecha = async (req, res) => {
  if (req.usuario?.tipo !== 'administrador') {
    return res.status(403).json({ success: false, message: 'Solo el dueño de la finca puede registrar los ingresos y confirmar el cierre económico.' });
  }

  const ingresos = Number(req.body.ingresos);
  if (req.body.ingresos === undefined || !Number.isFinite(ingresos) || ingresos < 0) {
    return res.status(400).json({ success: false, message: 'Registra los ingresos de esta cosecha como un valor igual o mayor a cero.' });
  }

  const transaction = await sequelize.transaction();
  try {
    const cosecha = await Cosecha.findByPk(req.params.cosechaId, { transaction, lock: transaction.LOCK.UPDATE });
    if (!cosecha) {
      await transaction.rollback();
      return res.status(404).json({ success: false, message: 'Cosecha no encontrada en esta finca' });
    }
    if (cosecha.estado !== 'pendiente_cierre') {
      await transaction.rollback();
      return res.status(409).json({ success: false, message: 'La cosecha ya no está pendiente de confirmación económica.' });
    }
    const cultivo = await Cultivo.findOne({ where: { id: cosecha.cultivoId, fincaId: cosecha.fincaId }, transaction });
    if (!cultivo) {
      await transaction.rollback();
      return res.status(409).json({ success: false, message: 'La cosecha y el cultivo no pertenecen a la misma finca.' });
    }
    if (!Number.isInteger(Number(cultivo.loteId))) {
      await transaction.rollback();
      return res.status(409).json({ success: false, message: 'El cultivo debe conservar su lote asociado para cerrar la cosecha.' });
    }
    const propietario = await Finca.findOne({ where: { id: cultivo.fincaId, propietarioId: req.usuario.id }, transaction });
    if (!propietario) {
      await transaction.rollback();
      return res.status(403).json({ success: false, message: 'Solo el propietario de esta finca puede confirmar su cierre económico.' });
    }

    const cierreAnterior = await Cosecha.findOne({
      where: { cultivoId: cultivo.id, estado: 'culminada' },
      order: [['fechaCierreEconomico', 'DESC'], ['id', 'DESC']],
      transaction,
      lock: transaction.LOCK.UPDATE,
    });
    const costosDelCierreAnterior = Number(cierreAnterior?.costosAcumulados ?? 0);
    const fechaCierreAnterior = cierreAnterior?.fechaCierreEconomico || cierreAnterior?.fechaCulminacion;
    const nuevosCostos = Number((await Registro.sum('costo', {
      where: {
        cultivoId: cultivo.id,
        fincaId: cultivo.fincaId,
        ...(fechaCierreAnterior ? { fechaRegistro: { [Op.gt]: fechaCierreAnterior } } : {}),
      },
      transaction,
    }) || 0).toFixed(2));
    const costosAcumulados = Number((costosDelCierreAnterior + nuevosCostos).toFixed(2));
    const ingresosAcumulados = Number((Number(cierreAnterior?.ingresosAcumulados ?? 0) + ingresos).toFixed(2));
    const gananciaNetaAcumulada = Number((ingresosAcumulados - costosAcumulados).toFixed(2));
    const fechaRegistro = new Date();
    const fincaLote = await Lote.findByPk(cultivo.loteId, { transaction });

    await Registro.create({
      tipo: 'cultivo',
      categoria: 'Cierre económico de cosecha',
      descripcion: `Ingreso registrado por el dueño para la cosecha de ${cultivo.nombre}, lote ${fincaLote?.nombre || 'sin nombre'}.`,
      fecha: fechaRegistro,
      cantidad: cosecha.rendimiento,
      unidad: ['kg', 'toneladas', 'litros', 'unidades', 'metros', 'hectareas', 'otro'].includes(cosecha.unidadRendimiento) ? cosecha.unidadRendimiento : 'otro',
      costo: 0,
      ingresos,
      observaciones: `Cierre económico confirmado el ${fechaRegistro.toISOString()}`,
      cultivoId: cultivo.id,
      cosechaId: cosecha.id,
      ganadoId: null,
      loteId: cultivo.loteId,
      fincaId: cultivo.fincaId,
      registradoPorId: req.usuario.id,
    }, { transaction });

    await cosecha.update({
      estado: 'culminada',
      costos: costosAcumulados,
      ingresos: ingresosAcumulados,
      gananciaNeta: gananciaNetaAcumulada,
      costosAcumulados,
      ingresosAcumulados,
      gananciaNetaAcumulada,
      fechaCierreEconomico: fechaRegistro,
    }, { transaction });
    await transaction.commit();
    res.status(200).json({ success: true, message: 'Ingreso registrado y cierre económico confirmado', data: cosecha });
  } catch (error) {
    await transaction.rollback();
    if (error.name === 'SequelizeUniqueConstraintError') {
      return res.status(409).json({ success: false, message: 'Los ingresos de esta cosecha ya fueron registrados y confirmados.' });
    }
    res.status(400).json({ success: false, message: error.message });
  }
};

// Alias temporal para clientes antiguos: solo envía la cosecha a revisión del dueño.
exports.culminarCosecha = exports.solicitarCierreCosecha;
