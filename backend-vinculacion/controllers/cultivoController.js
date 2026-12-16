const { Cultivo, Usuario, Registro, Lote, Cosecha, CultivoImagen } = require('../models');
const { Op } = require('sequelize');

const normalizarNombreCultivo = (nombre) => String(nombre || '')
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .trim()
  .replace(/\s+/g, ' ')
  .toLocaleLowerCase('es');

const calcularAreaLote = (geometria) => {
  const shape = geometria?.type === 'Feature' ? geometria.geometry : geometria;
  const earthRadius = 6378137;
  const areaAnillo = (coordenadas = []) => {
    if (!Array.isArray(coordenadas) || coordenadas.length < 3) return 0;
    let suma = 0;
    for (let i = 0; i < coordenadas.length; i += 1) {
      const [longitud1, latitud1] = coordenadas[i];
      const [longitud2, latitud2] = coordenadas[(i + 1) % coordenadas.length];
      if (![longitud1, latitud1, longitud2, latitud2].every(Number.isFinite)) return 0;
      const latitud1Rad = latitud1 * Math.PI / 180;
      const latitud2Rad = latitud2 * Math.PI / 180;
      suma += (longitud2 - longitud1) * Math.PI / 180 * (2 + Math.sin(latitud1Rad) + Math.sin(latitud2Rad));
    }
    return Math.abs(suma * earthRadius * earthRadius / 2);
  };

  let areaMetros = 0;
  if (shape?.type === 'Polygon') {
    const [exterior, ...huecos] = shape.coordinates || [];
    areaMetros = Math.max(0, areaAnillo(exterior) - huecos.reduce((total, anillo) => total + areaAnillo(anillo), 0));
  } else if (shape?.type === 'MultiPolygon') {
    areaMetros = (shape.coordinates || []).reduce((total, poligono) => {
      const [exterior, ...huecos] = poligono || [];
      return total + Math.max(0, areaAnillo(exterior) - huecos.reduce((huecosTotal, anillo) => huecosTotal + areaAnillo(anillo), 0));
    }, 0);
  }

  if (!Number.isFinite(areaMetros) || areaMetros <= 0) {
    throw new Error('No se pudo calcular el área del lote seleccionado desde su polígono.');
  }

  return areaMetros < 10000
    ? { area: Number(areaMetros.toFixed(2)), unidad: 'metros' }
    : { area: Number((areaMetros / 10000).toFixed(2)), unidad: 'hectareas' };
};

exports.obtenerCultivos = async (req, res) => {
  try {
    const { search } = req.query;
    let donde = {};

    if (req.usuario && req.usuario.fincaId) {
      donde.fincaId = req.usuario.fincaId;
    }

    if (search) {
      const texto = String(search).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      donde[Op.or] = [
        { nombre: { [Op.iLike]: `%${texto}%` } },
        { '$lote.nombre$': { [Op.iLike]: `%${texto}%` } }
      ];
    }

    const cultivos = await Cultivo.findAll({
      where: donde,
      include: [
        {
          model: Usuario,
          as: 'responsable',
          attributes: ['id', 'nombre', 'email', 'area']
        },
        {
          model: Lote,
          as: 'lote',
          attributes: ['id', 'nombre', 'tipo']
        },
      ],
      order: [['fechaRegistro', 'DESC']]
    });
    
    res.status(200).json({
      success: true,
      count: cultivos.length,
      data: cultivos
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error.message
    });
  }
};

exports.obtenerCultivo = async (req, res) => {
  try {
    let donde = { id: req.params.id };
    if (req.usuario && req.usuario.fincaId) {
      donde.fincaId = req.usuario.fincaId;
    }

    const cultivo = await Cultivo.findOne({
      where: donde,
      include: [
        {
          model: Usuario,
          as: 'responsable',
          attributes: ['id', 'nombre', 'email', 'area']
        },
        {
          model: Lote,
          as: 'lote',
          attributes: ['id', 'nombre', 'tipo']
        },
        ...(req.usuario?.tipo === 'administrador' ? [{
          model: Cosecha,
          as: 'cosechas',
          required: false,
          include: [{
            model: Registro,
            as: 'registros',
            required: false,
            attributes: ['id', 'tipo', 'categoria', 'descripcion', 'fecha', 'cantidad', 'unidad', 'costo', 'ingresos', 'observaciones', 'cosechaId'],
          }],
          order: [['fechaInicio', 'DESC']]
        }] : [{ model: Cosecha, as: 'cosechas', required: false, order: [['fechaInicio', 'DESC']] }]),
        ...(req.usuario?.tipo === 'administrador' ? [{
          model: Registro,
          as: 'registros',
          required: false,
          attributes: ['id', 'tipo', 'categoria', 'descripcion', 'fecha', 'cantidad', 'unidad', 'costo', 'ingresos', 'observaciones', 'cosechaId'],
          order: [['fecha', 'DESC']]
        }] : [])
      ]
    });

    if (cultivo?.portadaImagenId) {
      const imagenPortada = await CultivoImagen.findOne({
        where: { id: cultivo.portadaImagenId, cultivoId: cultivo.id },
        attributes: ['id'],
      });
      if (!imagenPortada) cultivo.setDataValue('portadaImagenId', null);
    }

    if (!cultivo) {
      return res.status(404).json({
        success: false,
        message: 'Cultivo no encontrado'
      });
    }

    res.status(200).json({
      success: true,
      data: cultivo
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error.message
    });
  }
};

exports.crearCultivo = async (req, res) => {
  try {
    let datosCultivo = { ...req.body };

    if (datosCultivo.cantidadPlantas === undefined || datosCultivo.cantidadPlantas === null || datosCultivo.cantidadPlantas === '' || !Number.isInteger(Number(datosCultivo.cantidadPlantas)) || Number(datosCultivo.cantidadPlantas) < 1) {
      return res.status(400).json({ success: false, message: 'La cantidad de plantas sembradas debe ser un número entero mayor que cero.' });
    }
    datosCultivo.cantidadPlantas = Number(datosCultivo.cantidadPlantas);

    // Regla de negocio estricta: Cultivo amarrado obligatoriamente a un loteId existente
    if (!datosCultivo.loteId) {
      return res.status(400).json({
        success: false,
        message: 'Orden estricto: Debe seleccionar obligatoriamente un lote agrícola existente.'
      });
    }

    const lote = await Lote.findOne({
      where: {
        id: datosCultivo.loteId,
        ...(req.usuario && req.usuario.fincaId ? { fincaId: req.usuario.fincaId } : {}),
        tipo: 'agricultura'
      }
    });

    if (!lote) {
      return res.status(400).json({
        success: false,
        message: 'El lote seleccionado no existe en su finca o no pertenece a la rama agrícola.'
      });
    }
    const cultivoExistenteEnLote = await Cultivo.findOne({ where: { loteId: lote.id } });
    if (cultivoExistenteEnLote) {
      return res.status(409).json({ success: false, message: 'El lote seleccionado ya tiene un cultivo registrado. Elige otro lote agrícola disponible.' });
    }
    if (req.usuario?.fincaId && lote.fincaId !== req.usuario.fincaId) {
      return res.status(400).json({ success: false, message: 'El lote seleccionado no pertenece a esta finca.' });
    }

    const nombreVisible = String(datosCultivo.nombre || '').trim().replace(/\s+/g, ' ');
    if (!nombreVisible) return res.status(400).json({ success: false, message: 'Seleccione un cultivo válido del catálogo' });
    datosCultivo.nombre = nombreVisible;
    datosCultivo.nombreNormalizado = normalizarNombreCultivo(nombreVisible);
    if (String(datosCultivo.tipo || '').toLowerCase() !== 'otro' && !['vegetal', 'frutal', 'cereal', 'hortaliza', 'leguminosa'].includes(datosCultivo.tipo)) {
      return res.status(400).json({ success: false, message: 'Tipo de cultivo inválido' });
    }
    if (!['unica', 'multiple'].includes(datosCultivo.tipoCosecha || 'unica')) {
      return res.status(400).json({ success: false, message: 'Tipo de cosecha inválido' });
    }
    datosCultivo.ubicacion = lote.nombre;
    Object.assign(datosCultivo, calcularAreaLote(lote.geometria));

    if (!datosCultivo.fechaCosechaEstimada && datosCultivo.fechaSiembra) {
      const fechaSiembra = new Date(datosCultivo.fechaSiembra);
      let mesesMaduracion = 3;
      if (datosCultivo.tipo === 'frutal') mesesMaduracion = 12;
      if (datosCultivo.tipo === 'cereal') mesesMaduracion = 6;
      if (datosCultivo.tipo === 'leguminosa') mesesMaduracion = 4;

      fechaSiembra.setMonth(fechaSiembra.getMonth() + mesesMaduracion);
      datosCultivo.fechaCosechaEstimada = fechaSiembra.toISOString().split('T')[0];
      datosCultivo.observaciones = `[CÓMPUTO AUTOMÁTICO]: Fecha de cosecha estimada proyectada a ${mesesMaduracion} meses. ` + (datosCultivo.observaciones || '');
    }

    const cultivo = await Cultivo.create({
      ...datosCultivo,
      nombreNormalizado: normalizarNombreCultivo(datosCultivo.nombre),
      tipoCosecha: datosCultivo.tipoCosecha || 'unica',
      fincaId: req.usuario ? req.usuario.fincaId : lote.fincaId,
      loteId: lote.id,
      responsableId: req.usuario.id
    });

    await Registro.create({
      tipo: 'cultivo',
      categoria: 'Creación de Cultivo',
      descripcion: `Se creó el cultivo de ${cultivo.nombre} (${cultivo.tipo}) en el lote ${lote.nombre}`,
      fecha: new Date(),
      cultivoId: cultivo.id,
      fincaId: req.usuario ? req.usuario.fincaId : null,
      loteId: lote.id,
      registradoPorId: req.usuario.id
    });

    res.status(201).json({
      success: true,
      message: 'Cultivo registrado y proyectado cronológicamente con éxito',
      data: cultivo
    });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.actualizarCultivo = async (req, res) => {
  try {
    let donde = { id: req.params.id };
    if (req.usuario && req.usuario.fincaId) {
      donde.fincaId = req.usuario.fincaId;
    }

    const cultivo = await Cultivo.findOne({ where: donde });

    if (!cultivo) {
      return res.status(404).json({
        success: false,
        message: 'Cultivo no encontrado'
      });
    }

    const camposPermitidos = ['cantidadPlantas', 'estado', 'fechaCosechaEstimada', 'observaciones'];
    const cambiosSolicitados = Object.fromEntries(camposPermitidos
      .filter((campo) => req.body[campo] !== undefined)
      .map((campo) => [campo, req.body[campo]]));
    if (cambiosSolicitados.cantidadPlantas !== undefined) {
      const cantidadPlantas = Number(cambiosSolicitados.cantidadPlantas);
      if (!Number.isInteger(cantidadPlantas) || cantidadPlantas < 0) {
        return res.status(400).json({ success: false, message: 'La cantidad de plantas debe ser un número entero igual o mayor que cero.' });
      }
      cambiosSolicitados.cantidadPlantas = cantidadPlantas;
    }
    if (cambiosSolicitados.estado !== undefined && !['siembra', 'crecimiento', 'floracion', 'cosecha', 'completado'].includes(cambiosSolicitados.estado)) {
      return res.status(400).json({ success: false, message: 'Estado del cultivo inválido.' });
    }
    if (cambiosSolicitados.fechaCosechaEstimada !== undefined && cambiosSolicitados.fechaCosechaEstimada !== null && cambiosSolicitados.fechaCosechaEstimada !== '') {
      const fechaEstimada = String(cambiosSolicitados.fechaCosechaEstimada);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(fechaEstimada) || fechaEstimada <= String(cultivo.fechaSiembra).slice(0, 10)) {
        return res.status(400).json({ success: false, message: 'La fecha estimada debe ser válida y posterior a la fecha de siembra.' });
      }
    } else if (cambiosSolicitados.fechaCosechaEstimada !== undefined) {
      cambiosSolicitados.fechaCosechaEstimada = null;
    }
    if (cambiosSolicitados.observaciones !== undefined) {
      cambiosSolicitados.observaciones = String(cambiosSolicitados.observaciones || '').trim() || null;
      if (cambiosSolicitados.observaciones?.length > 10000) return res.status(400).json({ success: false, message: 'Las observaciones no pueden exceder 10000 caracteres.' });
    }

    let cambiosCultivo = [];
    const camposAuditados = ['cantidadPlantas', 'estado', 'fechaCosechaEstimada', 'observaciones'];

    camposAuditados.forEach(campo => {
      if (cambiosSolicitados[campo] !== undefined) {
        const valorAntiguo = cultivo[campo] !== null ? String(cultivo[campo]) : '';
        const valorNuevo = cambiosSolicitados[campo] === null ? '' : String(cambiosSolicitados[campo]);

        if (valorAntiguo !== valorNuevo) {
          cambiosCultivo.push(`${campo}: '${valorNuevo}'`);
        }
      }
    });

    await cultivo.update(cambiosSolicitados);
    await cultivo.reload();

    const detalleCultivo = cambiosCultivo.length > 0 
      ? `Actualizó: ${cambiosCultivo.join(', ')}` 
      : 'No se detectaron cambios en los campos editables';

    await Registro.create({
      tipo: 'cultivo',
      categoria: 'Actualización',
      descripcion: `Cultivo ${cultivo.nombre}: ${detalleCultivo}`,
      fecha: new Date(),
      cultivoId: cultivo.id,
      fincaId: cultivo.fincaId,
      loteId: cultivo.loteId,
      registradoPorId: req.usuario.id
    });

    res.status(200).json({
      success: true,
      message: 'Cultivo actualizado exitosamente',
      data: cultivo
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error.message
    });
  }
};

exports.eliminarCultivo = async (req, res) => {
  try {
    let donde = { id: req.params.id };
    if (req.usuario && req.usuario.fincaId) {
      donde.fincaId = req.usuario.fincaId;
    }

    const cultivo = await Cultivo.findOne({ where: donde });

    if (!cultivo) {
      return res.status(404).json({
        success: false,
        message: 'Cultivo no encontrado'
      });
    }

    const nombreCultivo = cultivo.nombre;
    const fincaId = cultivo.fincaId;
    await cultivo.destroy();

    await Registro.create({
      tipo: 'cultivo',
      categoria: 'Eliminación',
      descripcion: `Se eliminó el cultivo ${nombreCultivo}`,
      fecha: new Date(),
      fincaId: fincaId,
      registradoPorId: req.usuario.id
    });

    res.status(200).json({
      success: true,
      message: 'Cultivo eliminado exitosamente',
      data: {}
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error.message
    });
  }
};
