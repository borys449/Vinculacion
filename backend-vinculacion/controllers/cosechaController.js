const { Cultivo, Cosecha, Lote, Registro } = require('../models');

const normalizarNombreCultivo = (nombre) => String(nombre || '')
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .trim()
  .replace(/\s+/g, ' ')
  .toLocaleLowerCase('es');

const buscarCultivoPermitido = async (req, cultivoId) => {
  const where = { id: cultivoId };
  if (req.usuario?.fincaId) where.fincaId = req.usuario.fincaId;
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
    if (req.usuario?.fincaId) dondeCultivo.fincaId = req.usuario.fincaId;
    else if (req.usuario?.tipo === 'administrador' && req.query.fincaId) dondeCultivo.fincaId = Number(req.query.fincaId);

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

    const data = cosechas.map((cosecha) => {
      const item = cosecha.toJSON();
      item.gananciaNeta = Number(item.ingresos || 0) - Number(item.costos || 0);
      item.rentable = item.gananciaNeta > 0;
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
          ? `Aún no hay cosechas culminadas de ${nombre} para comparar.`
          : `${rentables} de ${data.length} cosechas culminadas de ${nombre} fueron rentables.`,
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
      include: [{ model: Registro, as: 'registros', required: false, attributes: ['id', 'tipo', 'categoria', 'descripcion', 'fecha', 'cantidad', 'unidad', 'costo', 'ingresos', 'observaciones'] }],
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
    if (req.usuario?.fincaId) where.fincaId = req.usuario.fincaId;
    const cosecha = await Cosecha.findOne({ where });
    if (!cosecha) return res.status(404).json({ success: false, message: 'Cosecha no encontrada en esta finca' });
    if (cosecha.estado !== 'en_curso') return res.status(409).json({ success: false, message: 'Solo se puede actualizar una cosecha en curso' });
    const cultivo = await Cultivo.findOne({ where: { id: cosecha.cultivoId, fincaId: cosecha.fincaId } });
    if (!cultivo) return res.status(409).json({ success: false, message: 'La cosecha y el cultivo no pertenecen a la misma finca' });

    const cambios = {};
    for (const campo of ['rendimiento', 'ingresos', 'costos']) {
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
    if (req.body.productos !== undefined) {
      if (!Array.isArray(req.body.productos)) return res.status(400).json({ success: false, message: 'Los productos deben enviarse como una lista' });
      for (const producto of req.body.productos) {
        if (!producto.nombre?.trim() || producto.nombre.trim().length > 150 || !Number.isFinite(Number(producto.costo)) || Number(producto.costo) < 0 || !Number.isFinite(Number(producto.cantidad)) || Number(producto.cantidad) < 0 || !esFechaValida(producto.fecha) || !['semilla', 'fertilizante', 'insecticida', 'fungicida', 'herbicida', 'otro'].includes(producto.tipo)) {
          return res.status(400).json({ success: false, message: 'Cada producto requiere nombre, cantidad y costo válidos' });
        }
      }
      cambios.productos = req.body.productos.map((producto) => ({ ...producto, nombre: String(producto.nombre).trim(), tipo: String(producto.tipo || 'otro').trim(), unidad: String(producto.unidad || '').trim() }));
      const costosProductos = cambios.productos.reduce((total, producto) => total + Number(producto.costo || 0), 0);
      const costosPreviosProductos = (cosecha.productos || []).reduce((total, producto) => total + Number(producto.costo || 0), 0);
      const costosBase = Math.max(0, Number(cosecha.costos || 0) - costosPreviosProductos);
      cambios.costos = costosBase + costosProductos;
    }
    await cosecha.update(cambios);
    res.status(200).json({ success: true, message: 'Datos de la cosecha actualizados', data: cosecha });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.culminarCosecha = async (req, res) => {
  try {
    const where = { id: req.params.cosechaId };
    if (req.usuario?.fincaId) where.fincaId = req.usuario.fincaId;
    const cosecha = await Cosecha.findOne({ where, include: [{ model: Cultivo, as: 'cultivo', required: true }] });
    if (!cosecha) return res.status(404).json({ success: false, message: 'Cosecha no encontrada en esta finca' });
    if (cosecha.cultivo?.fincaId !== cosecha.fincaId) {
      return res.status(409).json({ success: false, message: 'La cosecha y el cultivo no pertenecen a la misma finca' });
    }
    if (cosecha.estado !== 'en_curso') {
      return res.status(409).json({ success: false, message: 'Esta cosecha ya fue culminada y sus resultados no se pueden cambiar' });
    }

    const fechaCulminacion = req.body.fechaCulminacion;
    const rendimiento = req.body.rendimiento ?? cosecha.rendimiento ?? 0;
    const unidadRendimiento = req.body.unidadRendimiento ?? cosecha.unidadRendimiento ?? 'kg';
    const ingresos = req.body.ingresos ?? cosecha.ingresos ?? 0;
    const costos = req.body.costos ?? cosecha.costos ?? 0;
    const observaciones = req.body.observaciones ?? cosecha.observaciones;
    const rendimientoNumero = Number(rendimiento);
    const ingresosNumero = Number(ingresos);
    const costosNumero = Number(costos);
    if (!esFechaValida(fechaCulminacion) || fechaCulminacion < cosecha.fechaInicio) {
      return res.status(400).json({ success: false, message: 'La fecha de culminación debe ser válida y no anterior al inicio' });
    }
    if (!Number.isFinite(rendimientoNumero) || rendimientoNumero < 0) {
      return res.status(400).json({ success: false, message: 'El rendimiento debe ser un número igual o mayor a cero' });
    }
    if (!Number.isFinite(ingresosNumero) || ingresosNumero < 0 || !Number.isFinite(costosNumero) || costosNumero < 0) {
      return res.status(400).json({ success: false, message: 'Ingresos y costos deben ser números iguales o mayores a cero' });
    }
    const unidad = String(unidadRendimiento || '').trim();
    if (!unidad || unidad.length > 50) {
      return res.status(400).json({ success: false, message: 'Indique la unidad del rendimiento (máximo 50 caracteres)' });
    }

    const productos = Array.isArray(req.body.productos) ? req.body.productos : cosecha.productos || [];
    for (const producto of productos) {
      if (!producto.nombre?.trim() || producto.nombre.trim().length > 150 || !Number.isFinite(Number(producto.costo)) || Number(producto.costo) < 0 || !Number.isFinite(Number(producto.cantidad)) || Number(producto.cantidad) < 0 || !esFechaValida(producto.fecha) || !['semilla', 'fertilizante', 'insecticida', 'fungicida', 'herbicida', 'otro'].includes(producto.tipo)) {
        return res.status(400).json({ success: false, message: 'Cada producto requiere nombre, tipo, cantidad, costo y fecha válidos' });
      }
    }
    const costosProductos = productos.reduce((total, producto) => total + Number(producto.costo || 0), 0);
    const costosPreviosProductos = (cosecha.productos || []).reduce((total, producto) => total + Number(producto.costo || 0), 0);
    const costosBase = Math.max(0, Number(cosecha.costos || 0) - costosPreviosProductos);
    const costosFinales = costosBase + costosProductos;
    if (!Number.isFinite(costosFinales)) {
      return res.status(400).json({ success: false, message: 'Los costos totales no pueden ser menores que los productos registrados' });
    }
    const gananciaNeta = Number((ingresosNumero - costosFinales).toFixed(2));
    await cosecha.update({
      estado: 'culminada',
      fechaCulminacion,
      rendimiento: rendimientoNumero,
      unidadRendimiento: unidad,
      ingresos: ingresosNumero,
      costos: costosFinales,
      gananciaNeta,
      observaciones: String(observaciones || '').trim() || null,
      productos,
    });

    res.status(200).json({
      success: true,
      message: 'Cosecha culminada y resultados guardados',
      data: { ...cosecha.toJSON(), rentable: gananciaNeta > 0 },
    });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};
