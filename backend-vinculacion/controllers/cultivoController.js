const { Cultivo, Usuario, Registro, Lote, Cosecha, CultivoImagen } = require('../models');
const { Op } = require('sequelize');
const {
  calculatePolygonAreaSquareMeters,
  convertSquareMetersToArea,
  convertAreaToSquareMeters,
} = require('../utils/geoSpatial');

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

const normalizarNombreCultivo = (nombre) => String(nombre || '')
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .trim()
  .replace(/\s+/g, ' ')
  .toLocaleLowerCase('es');

const obtenerAreaLoteM2 = (lote) => {
  const polyM2 = lote?.geometria ? calculatePolygonAreaSquareMeters(lote.geometria) : 0;
  if (polyM2 > 0) return polyM2;
  const areaNum = Number(lote?.area);
  if (Number.isFinite(areaNum) && areaNum > 0) {
    return convertAreaToSquareMeters(areaNum, lote.unidad || 'hectareas');
  }
  return 0;
};

exports.obtenerCultivos = async (req, res) => {
  try {
    const { search } = req.query;
    const fincaId = resolverFincaId(req);
    const donde = {};

    if (fincaId) {
      donde.fincaId = fincaId;
    }

    if (search) {
      const texto = String(search).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      donde[Op.or] = [
        { nombre: { [Op.iLike]: `%${texto}%` } },
        { ubicacion: { [Op.iLike]: `%${texto}%` } },
        { '$lote.nombre$': { [Op.iLike]: `%${texto}%` } },
      ];
    }

    const cultivos = await Cultivo.findAll({
      where: donde,
      include: [
        {
          model: Usuario,
          as: 'responsable',
          attributes: ['id', 'nombre', 'email', 'area'],
        },
        {
          model: Lote,
          as: 'lote',
          attributes: ['id', 'nombre', 'tipo'],
        },
      ],
      order: [['fechaRegistro', 'DESC']],
    });

    res.status(200).json({
      success: true,
      count: cultivos.length,
      data: cultivos,
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error.message,
    });
  }
};

exports.obtenerCultivo = async (req, res) => {
  try {
    const fincaId = resolverFincaId(req);
    const donde = { id: req.params.id };
    if (fincaId) {
      donde.fincaId = fincaId;
    }

    const includes = [
      {
        model: Usuario,
        as: 'responsable',
        attributes: ['id', 'nombre', 'email', 'area'],
      },
      {
        model: Lote,
        as: 'lote',
        attributes: ['id', 'nombre', 'tipo'],
      },
    ];

    if (Cosecha) {
      includes.push({
        model: Cosecha,
        as: 'cosechas',
        required: false,
        include: [{
          model: Registro,
          as: 'registros',
          required: false,
          where: { categoria: { [Op.in]: ['Aporte de cosecha', 'Seguimiento de cosecha'] } },
          attributes: ['id', 'categoria', 'descripcion', 'fecha', 'cantidad', 'unidad', 'observaciones', 'cosechaId'],
        }],
        order: [['fechaInicio', 'DESC']],
      });
    }

    if (req.usuario?.tipo === 'administrador' && Registro) {
      includes.push({
        model: Registro,
        as: 'registros',
        required: false,
        attributes: ['id', 'tipo', 'categoria', 'descripcion', 'fecha', 'cantidad', 'unidad', 'costo', 'observaciones', 'cosechaId'],
        order: [['fecha', 'DESC']],
      });
    }

    const cultivo = await Cultivo.findOne({
      where: donde,
      include: includes,
    });

    if (!cultivo) {
      return res.status(404).json({
        success: false,
        message: 'Cultivo no encontrado',
      });
    }

    if (cultivo.portadaImagenId && CultivoImagen) {
      const imagenPortada = await CultivoImagen.findOne({
        where: { id: cultivo.portadaImagenId, cultivoId: cultivo.id },
        attributes: ['id'],
      });
      if (!imagenPortada) cultivo.setDataValue('portadaImagenId', null);
    }

    res.status(200).json({
      success: true,
      data: cultivo,
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error.message,
    });
  }
};

exports.crearCultivo = async (req, res) => {
  try {
    const datosCultivo = { ...req.body };
    const fincaId = resolverFincaId(req);

    if (datosCultivo.cantidadPlantas !== undefined) {
      if (
        datosCultivo.cantidadPlantas === null ||
        datosCultivo.cantidadPlantas === '' ||
        !Number.isInteger(Number(datosCultivo.cantidadPlantas)) ||
        Number(datosCultivo.cantidadPlantas) < 1
      ) {
        return res.status(400).json({
          success: false,
          message: 'La cantidad de plantas sembradas debe ser un número entero mayor que cero.',
        });
      }
      datosCultivo.cantidadPlantas = Number(datosCultivo.cantidadPlantas);
    }

    // Regla de negocio estricta: Cultivo amarrado obligatoriamente a un loteId existente
    if (!datosCultivo.loteId) {
      return res.status(400).json({
        success: false,
        message: 'Orden estricto: Debe seleccionar obligatoriamente un lote agrícola existente.',
      });
    }

    const lote = await Lote.findOne({
      where: {
        id: datosCultivo.loteId,
        ...(fincaId ? { fincaId } : {}),
        tipo: 'agricultura',
      },
    });

    if (!lote) {
      return res.status(400).json({
        success: false,
        message: 'El lote seleccionado no existe en su finca o no pertenece a la rama agrícola.',
      });
    }

    const cultivoExistenteEnLote = await Cultivo.findOne({ where: { loteId: lote.id } });
    if (cultivoExistenteEnLote) {
      return res.status(409).json({
        success: false,
        message: 'El lote seleccionado ya tiene un cultivo registrado. Elige otro lote agrícola disponible.',
      });
    }

    const fincaFinal = fincaId || lote.fincaId;

    const nombreVisible = String(datosCultivo.nombre || '').trim().replace(/\s+/g, ' ');
    if (!nombreVisible) {
      return res.status(400).json({ success: false, message: 'Seleccione un cultivo válido del catálogo' });
    }
    datosCultivo.nombre = nombreVisible;
    datosCultivo.nombreNormalizado = normalizarNombreCultivo(nombreVisible);

    if (
      String(datosCultivo.tipo || '').toLowerCase() !== 'otro' &&
      !['vegetal', 'frutal', 'cereal', 'hortaliza', 'leguminosa'].includes(datosCultivo.tipo)
    ) {
      return res.status(400).json({ success: false, message: 'Tipo de cultivo inválido' });
    }
    if (!['unica', 'multiple'].includes(datosCultivo.tipoCosecha || 'unica')) {
      return res.status(400).json({ success: false, message: 'Tipo de cosecha inválido' });
    }
    const estadoInicial = String(datosCultivo.estado || 'siembra');
    if (!['siembra', 'crecimiento', 'floracion', 'cosecha'].includes(estadoInicial)) {
      return res.status(400).json({ success: false, message: 'El estado inicial debe ser Siembra, Crecimiento, Floración o Cosecha.' });
    }

    datosCultivo.ubicacion = datosCultivo.ubicacion || lote.nombre;

    const unidadElegida = datosCultivo.unidad || lote.unidad || 'hectareas';
    const loteAreaM2 = obtenerAreaLoteM2(lote);
    if (loteAreaM2 > 0) {
      datosCultivo.area = convertSquareMetersToArea(loteAreaM2, unidadElegida);
      datosCultivo.unidad = unidadElegida;
    } else if (!(Number(datosCultivo.area) > 0)) {
      return res.status(400).json({
        success: false,
        message: 'No se pudo calcular el área del lote seleccionado.',
      });
    }

    if (!datosCultivo.fechaCosechaEstimada && datosCultivo.fechaSiembra) {
      const fechaSiembra = new Date(datosCultivo.fechaSiembra);
      let mesesMaduracion = 3;
      if (datosCultivo.tipo === 'frutal') mesesMaduracion = 12;
      if (datosCultivo.tipo === 'cereal') mesesMaduracion = 6;
      if (datosCultivo.tipo === 'leguminosa') mesesMaduracion = 4;

      fechaSiembra.setMonth(fechaSiembra.getMonth() + mesesMaduracion);
      datosCultivo.fechaCosechaEstimada = fechaSiembra.toISOString().split('T')[0];
      datosCultivo.observaciones =
        `[CÓMPUTO AUTOMÁTICO]: Fecha de cosecha estimada proyectada a ${mesesMaduracion} meses. ` +
        (datosCultivo.observaciones || '');
    }

    const cultivo = await Cultivo.create({
      ...datosCultivo,
      estado: estadoInicial,
      nombreNormalizado: normalizarNombreCultivo(datosCultivo.nombre),
      tipoCosecha: datosCultivo.tipoCosecha || 'unica',
      fincaId: fincaFinal,
      loteId: lote.id,
      responsableId: req.usuario.id,
    });

    await Registro.create({
      tipo: 'cultivo',
      categoria: 'Creación de Cultivo',
      descripcion: `Se creó el cultivo de ${cultivo.nombre} (${cultivo.tipo}) en el lote ${lote.nombre}, en estado ${cultivo.estado}.`,
      fecha: new Date(),
      cultivoId: cultivo.id,
      fincaId: fincaFinal,
      loteId: lote.id,
      registradoPorId: req.usuario.id,
    });

    res.status(201).json({
      success: true,
      message: 'Cultivo registrado y proyectado cronológicamente con éxito',
      data: cultivo,
    });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.actualizarCultivo = async (req, res) => {
  try {
    const fincaId = resolverFincaId(req);
    const donde = { id: req.params.id };
    if (fincaId) {
      donde.fincaId = fincaId;
    }

    const cultivo = await Cultivo.findOne({ where: donde });

    if (!cultivo) {
      return res.status(404).json({
        success: false,
        message: 'Cultivo no encontrado',
      });
    }

    if (cultivo.estado === 'completado') {
      return res.status(409).json({ success: false, message: 'El cultivo está completado y solo se permite consultar su información.' });
    }

    const camposPermitidos = [
      'nombre',
      'tipo',
      'tipoCosecha',
      'variedad',
      'area',
      'unidad',
      'ubicacion',
      'cantidadPlantas',
      'estado',
      'fechaSiembra',
      'fechaCosechaEstimada',
      'observaciones',
      'loteId',
    ];
    const cambiosSolicitados = Object.fromEntries(
      camposPermitidos
        .filter((campo) => req.body[campo] !== undefined)
        .map((campo) => [campo, req.body[campo]])
    );

    if (cambiosSolicitados.cantidadPlantas !== undefined) {
      const cantidadPlantas = Number(cambiosSolicitados.cantidadPlantas);
      if (!Number.isInteger(cantidadPlantas) || cantidadPlantas < 0) {
        return res.status(400).json({
          success: false,
          message: 'La cantidad de plantas debe ser un número entero igual o mayor que cero.',
        });
      }
      cambiosSolicitados.cantidadPlantas = cantidadPlantas;
    }

    if (
      cambiosSolicitados.estado !== undefined &&
      !['siembra', 'crecimiento', 'floracion', 'cosecha', 'completado'].includes(cambiosSolicitados.estado)
    ) {
      return res.status(400).json({ success: false, message: 'Estado del cultivo inválido.' });
    }

    if (cambiosSolicitados.estado && cambiosSolicitados.estado !== cultivo.estado) {
      const transiciones = cultivo.tipoCosecha === 'multiple'
        ? { siembra: ['crecimiento'], crecimiento: ['floracion'], floracion: ['cosecha'], cosecha: ['floracion', 'completado'] }
        : { siembra: ['crecimiento'], crecimiento: ['floracion'], floracion: ['cosecha'], cosecha: ['completado'] };
      if (!(transiciones[cultivo.estado] || []).includes(cambiosSolicitados.estado)) {
        return res.status(409).json({ success: false, message: `No se puede cambiar el cultivo de “${cultivo.estado}” a “${cambiosSolicitados.estado}”.` });
      }
      const cosechaAbierta = cultivo.estado === 'cosecha'
        ? await Cosecha.findOne({ where: { cultivoId: cultivo.id, fincaId: cultivo.fincaId, estado: 'en_curso' } })
        : null;
      if (cosechaAbierta) {
        return res.status(409).json({ success: false, message: 'Finaliza la cosecha en curso antes de cambiar la etapa del cultivo.' });
      }
    }

    if (
      cambiosSolicitados.fechaCosechaEstimada !== undefined &&
      cambiosSolicitados.fechaCosechaEstimada !== null &&
      cambiosSolicitados.fechaCosechaEstimada !== ''
    ) {
      const fechaEstimada = String(cambiosSolicitados.fechaCosechaEstimada);
      const fechaSiembraBase = String(cambiosSolicitados.fechaSiembra || cultivo.fechaSiembra || '').slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(fechaEstimada) || (fechaSiembraBase && fechaEstimada <= fechaSiembraBase)) {
        return res.status(400).json({
          success: false,
          message: 'La fecha estimada debe ser válida y posterior a la fecha de siembra.',
        });
      }
    } else if (cambiosSolicitados.fechaCosechaEstimada !== undefined) {
      cambiosSolicitados.fechaCosechaEstimada = null;
    }

    if (cambiosSolicitados.observaciones !== undefined) {
      cambiosSolicitados.observaciones = String(cambiosSolicitados.observaciones || '').trim() || null;
      if (cambiosSolicitados.observaciones?.length > 10000) {
        return res.status(400).json({
          success: false,
          message: 'Las observaciones no pueden exceder 10000 caracteres.',
        });
      }
    }

    if (cambiosSolicitados.nombre !== undefined) {
      const nombreVisible = String(cambiosSolicitados.nombre || '').trim().replace(/\s+/g, ' ');
      if (!nombreVisible) {
        return res.status(400).json({ success: false, message: 'El nombre del cultivo no puede estar vacío.' });
      }
      cambiosSolicitados.nombre = nombreVisible;
      cambiosSolicitados.nombreNormalizado = normalizarNombreCultivo(nombreVisible);
    }

    const fincaScope = cultivo.fincaId || fincaId;
    let loteObjetivo = null;
    const loteIdObjetivo = cambiosSolicitados.loteId || cultivo.loteId;
    const loteCambiado =
      cambiosSolicitados.loteId !== undefined && Number(cambiosSolicitados.loteId) !== Number(cultivo.loteId);

    if (loteCambiado) {
      loteObjetivo = await Lote.findOne({
        where: {
          id: cambiosSolicitados.loteId,
          ...(fincaScope ? { fincaId: fincaScope } : {}),
          tipo: 'agricultura',
        },
      });
      if (!loteObjetivo) {
        return res.status(400).json({
          success: false,
          message: 'El nuevo lote seleccionado no existe o no es de tipo agricultura.',
        });
      }
    } else if (
      loteIdObjetivo &&
      (cambiosSolicitados.unidad !== undefined || cambiosSolicitados.area !== undefined)
    ) {
      loteObjetivo = await Lote.findOne({
        where: {
          id: loteIdObjetivo,
          ...(fincaScope ? { fincaId: fincaScope } : {}),
        },
      });
    }

    const unidadDestino = cambiosSolicitados.unidad || cultivo.unidad;
    const unidadCambiada =
      cambiosSolicitados.unidad !== undefined && cambiosSolicitados.unidad !== cultivo.unidad;
    const areaCambiada =
      cambiosSolicitados.area !== undefined && Number(cambiosSolicitados.area) !== Number(cultivo.area);
    const loteAreaM2 = loteObjetivo ? obtenerAreaLoteM2(loteObjetivo) : 0;

    if (loteAreaM2 > 0 && (loteCambiado || unidadCambiada || areaCambiada)) {
      cambiosSolicitados.area = convertSquareMetersToArea(loteAreaM2, unidadDestino);
    } else if (unidadCambiada && !loteCambiado) {
      const areaActualM2 = convertAreaToSquareMeters(cultivo.area, cultivo.unidad);
      if (areaActualM2 > 0) {
        cambiosSolicitados.area = convertSquareMetersToArea(areaActualM2, unidadDestino);
      }
    }

    const cambiosCultivo = [];
    const estadosCambiados = [];
    camposPermitidos.forEach((campo) => {
      if (cambiosSolicitados[campo] !== undefined) {
        const valorAntiguo = cultivo[campo] !== null && cultivo[campo] !== undefined ? String(cultivo[campo]) : '';
        const valorNuevo = cambiosSolicitados[campo] === null ? '' : String(cambiosSolicitados[campo]);

        if (valorAntiguo !== valorNuevo) {
          if (campo === 'estado') {
            estadosCambiados.push({ anterior: valorAntiguo, nuevo: valorNuevo });
          }
          if (campo === 'loteId' && loteObjetivo?.nombre) {
            cambiosCultivo.push(`lote: '${loteObjetivo.nombre}'`);
          } else {
            cambiosCultivo.push(`${campo}: '${valorNuevo}'`);
          }
        }
      }
    });

    await cultivo.update(cambiosSolicitados);
    await cultivo.reload();

    const estadoCambiado = estadosCambiados[0];
    if (cambiosCultivo.length > 0) await Registro.create({
      tipo: 'cultivo',
      categoria: estadoCambiado?.nuevo === 'completado' ? 'Cultivo completado' : estadoCambiado ? 'Cambio de etapa' : 'Actualización',
      descripcion: estadoCambiado
        ? `Cultivo ${cultivo.nombre}: etapa ${estadoCambiado.anterior || 'sin estado'} → ${estadoCambiado.nuevo}. Cambios: ${cambiosCultivo.join(', ')}.`
        : `Cultivo ${cultivo.nombre}: Actualizó ${cambiosCultivo.join(', ')}.`,
      fecha: new Date(),
      cultivoId: cultivo.id,
      fincaId: cultivo.fincaId,
      loteId: cultivo.loteId,
      registradoPorId: req.usuario.id,
    });

    res.status(200).json({
      success: true,
      message: 'Cultivo actualizado exitosamente',
      data: cultivo,
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error.message,
    });
  }
};

exports.eliminarCultivo = async (req, res) => {
  try {
    const fincaId = resolverFincaId(req);
    const donde = { id: req.params.id };
    if (fincaId) {
      donde.fincaId = fincaId;
    }

    const cultivo = await Cultivo.findOne({ where: donde });

    if (!cultivo) {
      return res.status(404).json({
        success: false,
        message: 'Cultivo no encontrado',
      });
    }

    const nombreCultivo = cultivo.nombre;
    const fincaRegistro = cultivo.fincaId;
    await cultivo.destroy();

    await Registro.create({
      tipo: 'cultivo',
      categoria: 'Eliminación',
      descripcion: `Se eliminó el cultivo ${nombreCultivo}`,
      fecha: new Date(),
      fincaId: fincaRegistro,
      registradoPorId: req.usuario.id,
    });

    res.status(200).json({
      success: true,
      message: 'Cultivo eliminado exitosamente',
      data: {},
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error.message,
    });
  }
};
