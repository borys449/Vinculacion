const { Cultivo, Usuario, Registro, Lote } = require('../models');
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

exports.obtenerCultivos = async (req, res) => {
  try {
    const { search } = req.query;
    const fincaId = resolverFincaId(req);
    let donde = {};

    if (fincaId) {
      donde.fincaId = fincaId;
    }

    if (search) {
      donde[Op.or] = [
        { nombre: { [Op.iLike]: `%${search}%` } },
        { ubicacion: { [Op.iLike]: `%${search}%` } },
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
    let donde = { id: req.params.id };
    if (fincaId) {
      donde.fincaId = fincaId;
    }

    const cultivo = await Cultivo.findOne({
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
    });

    if (!cultivo) {
      return res.status(404).json({
        success: false,
        message: 'Cultivo no encontrado',
      });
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
    let datosCultivo = { ...req.body };
    const fincaId = resolverFincaId(req);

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

    const fincaFinal = fincaId || lote.fincaId;

    if (!datosCultivo.ubicacion) {
      datosCultivo.ubicacion = lote.nombre;
    }

    const unidadElegida = datosCultivo.unidad || lote.unidad || 'hectareas';
    const polyM2 = lote.geometria ? calculatePolygonAreaSquareMeters(lote.geometria) : 0;
    const loteAreaM2 =
      polyM2 > 0
        ? polyM2
        : Number(lote.area) > 0
          ? convertAreaToSquareMeters(lote.area, lote.unidad || 'hectareas')
          : 0;
    if (loteAreaM2 > 0) {
      datosCultivo.area = convertSquareMetersToArea(loteAreaM2, unidadElegida);
      datosCultivo.unidad = unidadElegida;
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
      fincaId: fincaFinal,
      loteId: lote.id,
      responsableId: req.usuario.id,
    });

    await Registro.create({
      tipo: 'cultivo',
      categoria: 'Creación de Cultivo',
      descripcion: `Se creó el cultivo de ${cultivo.nombre} (${cultivo.tipo}) en el lote ${lote.nombre}`,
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
    let donde = { id: req.params.id };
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

    const fincaScope = cultivo.fincaId || fincaId;
    let loteObjetivo = null;
    const loteIdObjetivo = req.body.loteId || cultivo.loteId;

    if (req.body.loteId && Number(req.body.loteId) !== Number(cultivo.loteId)) {
      loteObjetivo = await Lote.findOne({
        where: {
          id: req.body.loteId,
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
    } else if (loteIdObjetivo) {
      loteObjetivo = await Lote.findOne({
        where: {
          id: loteIdObjetivo,
          ...(fincaScope ? { fincaId: fincaScope } : {}),
        },
      });
    }

    const unidadDestino = req.body.unidad || cultivo.unidad;
    const loteCambiado =
      req.body.loteId !== undefined && Number(req.body.loteId) !== Number(cultivo.loteId);
    const unidadCambiada = req.body.unidad !== undefined && req.body.unidad !== cultivo.unidad;
    const areaCambiada =
      req.body.area !== undefined && Number(req.body.area) !== Number(cultivo.area);
    const polyObjetivoM2 = loteObjetivo?.geometria
      ? calculatePolygonAreaSquareMeters(loteObjetivo.geometria)
      : 0;
    const loteAreaM2 =
      polyObjetivoM2 > 0
        ? polyObjetivoM2
        : Number(loteObjetivo?.area) > 0
          ? convertAreaToSquareMeters(loteObjetivo.area, loteObjetivo.unidad || 'hectareas')
          : 0;

    if (loteAreaM2 > 0 && (loteCambiado || unidadCambiada || areaCambiada)) {
      req.body.area = convertSquareMetersToArea(loteAreaM2, unidadDestino);
    } else if (unidadCambiada && !loteCambiado) {
      const areaActualM2 = convertAreaToSquareMeters(cultivo.area, cultivo.unidad);
      if (areaActualM2 > 0) {
        req.body.area = convertSquareMetersToArea(areaActualM2, unidadDestino);
      }
    }

    let cambiosCultivo = [];
    const camposPermitidosCultivo = [
      'nombre',
      'tipo',
      'variedad',
      'area',
      'unidad',
      'ubicacion',
      'estado',
      'fechaSiembra',
      'fechaCosechaEstimada',
      'observaciones',
      'loteId',
    ];

    camposPermitidosCultivo.forEach((campo) => {
      if (req.body[campo] !== undefined && req.body[campo] !== null) {
        const valorAntiguo = cultivo[campo] !== null ? String(cultivo[campo]) : '';
        const valorNuevo = String(req.body[campo]);

        if (valorAntiguo !== valorNuevo) {
          if (campo === 'loteId' && loteObjetivo?.nombre) {
            cambiosCultivo.push(`lote: '${loteObjetivo.nombre}'`);
          } else {
            cambiosCultivo.push(`${campo}: '${valorNuevo}'`);
          }
        }
      }
    });

    await cultivo.update(req.body);
    await cultivo.reload();

    const detalleCultivo =
      cambiosCultivo.length > 0
        ? `Actualizó: ${cambiosCultivo.join(', ')}`
        : 'Se actualizó información general del cultivo';

    await Registro.create({
      tipo: 'cultivo',
      categoria: 'Actualización',
      descripcion: `Cultivo ${cultivo.nombre}: ${detalleCultivo}`,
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
    let donde = { id: req.params.id };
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