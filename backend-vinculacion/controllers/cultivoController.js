const { Cultivo, Usuario, Registro, Lote, Cosecha } = require('../models');
const { Op } = require('sequelize');

const normalizarNombreCultivo = (nombre) => String(nombre || '')
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .trim()
  .replace(/\s+/g, ' ')
  .toLocaleLowerCase('es');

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
        {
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
        },
        {
          model: Registro,
          as: 'registros',
          required: false,
          attributes: ['id', 'tipo', 'categoria', 'descripcion', 'fecha', 'cantidad', 'unidad', 'costo', 'ingresos', 'observaciones', 'cosechaId'],
          order: [['fecha', 'DESC']]
        }
      ]
    });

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

    const cambiosSolicitados = { ...req.body };
    delete cambiosSolicitados.ubicacion;
    if (cambiosSolicitados.tipo !== undefined && !['vegetal', 'frutal', 'cereal', 'hortaliza', 'leguminosa', 'otro'].includes(cambiosSolicitados.tipo)) {
      return res.status(400).json({ success: false, message: 'Tipo de cultivo inválido' });
    }
    if (cambiosSolicitados.tipoCosecha !== undefined && !['unica', 'multiple'].includes(cambiosSolicitados.tipoCosecha)) {
      return res.status(400).json({ success: false, message: 'Tipo de cosecha inválido' });
    }
    if (cambiosSolicitados.area !== undefined && (!Number.isFinite(Number(cambiosSolicitados.area)) || Number(cambiosSolicitados.area) <= 0)) {
      return res.status(400).json({ success: false, message: 'El área debe ser un número mayor que cero' });
    }
    if (cambiosSolicitados.fechaSiembra !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(String(cambiosSolicitados.fechaSiembra))) {
      return res.status(400).json({ success: false, message: 'La fecha de siembra no es válida' });
    }
    if (cambiosSolicitados.unidad !== undefined && !['metros', 'hectareas'].includes(cambiosSolicitados.unidad)) {
      return res.status(400).json({ success: false, message: 'Unidad de área inválida' });
    }
    if (cambiosSolicitados.nombre !== undefined) {
      cambiosSolicitados.nombre = String(cambiosSolicitados.nombre).trim().replace(/\s+/g, ' ');
      cambiosSolicitados.nombreNormalizado = normalizarNombreCultivo(cambiosSolicitados.nombre);
    }
    if (cambiosSolicitados.ubicacion !== undefined) delete cambiosSolicitados.ubicacion;

    if (cambiosSolicitados.tipoCosecha && cambiosSolicitados.tipoCosecha !== cultivo.tipoCosecha) {
      const cosechasExistentes = await Cosecha.count({ where: { cultivoId: cultivo.id } });
      if (cosechasExistentes > 0) {
        return res.status(400).json({ success: false, message: 'No se puede cambiar el tipo de cosecha después de registrar una cosecha' });
      }
    }

    if (cambiosSolicitados.loteId && cambiosSolicitados.loteId !== cultivo.loteId) {
      const lote = await Lote.findOne({
        where: {
          id: cambiosSolicitados.loteId,
          ...(req.usuario && req.usuario.fincaId ? { fincaId: req.usuario.fincaId } : {}),
          tipo: 'agricultura'
        }
      });
      if (!lote) {
        return res.status(400).json({
          success: false,
          message: 'El nuevo lote seleccionado no existe o no es de tipo agricultura.'
        });
      }
      if (lote.fincaId !== cultivo.fincaId) {
        return res.status(400).json({ success: false, message: 'El cultivo debe permanecer en un lote de la misma finca.' });
      }
    }

    let cambiosCultivo = [];
    const camposPermitidosCultivo = [
      'nombre', 'nombreNormalizado', 'tipo', 'area', 'unidad',
      'estado', 'fechaSiembra', 'fechaCosechaEstimada', 'observaciones', 'loteId', 'tipoCosecha', 'variedad'
    ];

    camposPermitidosCultivo.forEach(campo => {
      if (cambiosSolicitados[campo] !== undefined && cambiosSolicitados[campo] !== null) {
        const valorAntiguo = cultivo[campo] !== null ? String(cultivo[campo]) : '';
        const valorNuevo = String(cambiosSolicitados[campo]);

        if (valorAntiguo !== valorNuevo) {
          cambiosCultivo.push(`${campo}: '${valorNuevo}'`);
        }
      }
    });

    await cultivo.update(cambiosSolicitados);
    await cultivo.reload();

    const detalleCultivo = cambiosCultivo.length > 0 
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
