const { Registro, Usuario, Cultivo, Ganado, Lote } = require('../models');
const { Op } = require('sequelize');

// Función auxiliar para construir el filtro estricto por área y multi-tenancy (fincaId)
const construirFiltroArea = (usuario, areaParam, soloFinancierosUOperativos = true) => {
  let baseFiltro = {};

  const normalizarArea = (a) => (a === 'agricultura' ? 'cultivos' : a);

  if (!usuario) {
    const areaNorm = normalizarArea(areaParam);
    if (areaNorm === 'cultivos' || areaNorm === 'ganaderia') {
      baseFiltro = obtenerReglasPorArea(areaNorm, soloFinancierosUOperativos);
    }
  } else {
    if (usuario.fincaId) {
      baseFiltro.fincaId = usuario.fincaId;
    }

    let areaTarget = null;
    if (usuario.tipo !== 'administrador') {
      // Si estamos en la bitácora completa (soloFinancierosUOperativos = false), los trabajadores
      // pueden ver las actualizaciones y actividades de su área y las generales de la finca
      areaTarget = normalizarArea(usuario.area);
    } else if (areaParam && areaParam !== 'global' && areaParam !== 'todos') {
      areaTarget = normalizarArea(areaParam);
    }

    if (areaTarget === 'cultivos' || areaTarget === 'ganaderia') {
      baseFiltro = {
        ...baseFiltro,
        ...obtenerReglasPorArea(areaTarget, soloFinancierosUOperativos)
      };
    }
  }

  // Filtrado estricto para excluir eventos de auditoría y actualizaciones automáticas solo en asientos financieros
  if (soloFinancierosUOperativos) {
    return {
      [Op.and]: [
        baseFiltro,
        {
          categoria: {
            [Op.notIn]: ['Actualización', 'Creación de Animal', 'Creación de Cultivo', 'Creación de Lote', 'Actualización de Lote', 'Eliminación de Lote', 'Actualización de Perímetro']
          }
        },
        {
          descripcion: {
            [Op.notLike]: '%Actualizó:%'
          }
        }
      ]
    };
  }

  return baseFiltro;
};

const obtenerReglasPorArea = (area, soloFinancierosUOperativos = true) => {
  if (area === 'cultivos') {
    if (!soloFinancierosUOperativos) {
      // En la bitácora: el trabajador de agricultura ve cultivos y lotes EXCLUSIVAMENTE de agricultura
      return {
        [Op.and]: [
          { ganadoId: null },
          { tipo: { [Op.notIn]: ['ganado', 'leche'] } },
          { descripcion: { [Op.notLike]: '%ganaderia%' } },
          {
            [Op.or]: [
              { cultivoId: { [Op.not]: null } },
              { tipo: 'cultivo' },
              {
                [Op.and]: [
                  { tipo: 'lote' },
                  { descripcion: { [Op.like]: '%agricultura%' } }
                ]
              },
              { categoria: { [Op.in]: ['Actualización de Perímetro', 'Creación de Cultivo', 'Actualización'] } }
            ]
          }
        ]
      };
    }
    return {
      [Op.and]: [
        { ganadoId: null },
        { tipo: { [Op.notIn]: ['ganado', 'leche'] } },
        {
          [Op.or]: [
            { cultivoId: { [Op.not]: null } },
            { tipo: 'cultivo' }
          ]
        }
      ]
    };
  }

  if (area === 'ganaderia') {
    if (!soloFinancierosUOperativos) {
      // En la bitácora: el trabajador de ganadería ve ganado y lotes EXCLUSIVAMENTE de ganadería
      return {
        [Op.and]: [
          { cultivoId: null },
          { tipo: { [Op.ne]: 'cultivo' } },
          { descripcion: { [Op.notLike]: '%agricultura%' } },
          {
            [Op.or]: [
              { ganadoId: { [Op.not]: null } },
              { tipo: { [Op.in]: ['ganado', 'leche'] } },
              {
                [Op.and]: [
                  { tipo: 'lote' },
                  { descripcion: { [Op.like]: '%ganaderia%' } }
                ]
              },
              { categoria: { [Op.in]: ['Actualización de Perímetro', 'Creación de Animal', 'Actualización'] } }
            ]
          }
        ]
      };
    }
    return {
      [Op.and]: [
        { cultivoId: null },
        { tipo: { [Op.ne]: 'cultivo' } },
        {
          [Op.or]: [
            { ganadoId: { [Op.not]: null } },
            { tipo: { [Op.in]: ['ganado', 'leche'] } }
          ]
        }
      ]
    };
  }

  return {};
};

const obtenerIncludeRegistros = () => {
  const inc = [
    { model: Usuario, as: 'registradoPor', attributes: ['id', 'nombre', 'tipo', 'area'], required: false },
    { model: Cultivo, as: 'cultivo', attributes: ['id', 'nombre'], required: false },
    { model: Cosecha, as: 'cosecha', attributes: ['id', 'estado', 'fechaInicio', 'fechaCulminacion'], required: false },
    { model: Ganado, as: 'ganado', attributes: ['id', 'identificacion'], required: false }
  ];
  if (Lote) {
    inc.push({ model: Lote, as: 'lote', attributes: ['id', 'nombre', 'tipo'], required: false });
  }
  return inc;
};

// @desc    Obtener todos los registros (Registros financieros limpios)
// @route   GET /api/registros
// @access  Private
exports.obtenerRegistros = async (req, res) => {
  try {
    const soloOperativos = req.query.operativos !== 'false';
    const donde = construirFiltroArea(req.usuario, req.query.area, soloOperativos);

    const registros = await Registro.findAll({
      where: donde,
      include: obtenerIncludeRegistros(),
      order: [['fecha', 'DESC']]
    });

    res.status(200).json({
      success: true,
      count: registros.length,
      data: registros
    });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

// @desc    Obtener un registro por ID
// @route   GET /api/registros/:id
// @access  Private
exports.obtenerRegistro = async (req, res) => {
  try {
    const registro = await Registro.findByPk(req.params.id, {
      include: obtenerIncludeRegistros()
    });

    if (!registro) {
      return res.status(404).json({ success: false, message: 'Registro no encontrado' });
    }

    res.status(200).json({ success: true, data: registro });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

// @desc    Crear un nuevo registro garantizando respuesta exitosa
// @route   POST /api/registros
// @access  Private
exports.crearRegistro = async (req, res) => {
  try {
    let datosCreacion = {
      ...req.body,
      registradoPorId: req.usuario.id,
      ...(req.usuario && req.usuario.fincaId ? { fincaId: req.usuario.fincaId } : {})
    };

    if (req.usuario && req.usuario.tipo !== 'administrador') {
      if (req.usuario.area === 'cultivos') {
        datosCreacion.ganadoId = null;
      } else if (req.usuario.area === 'ganaderia') {
        datosCreacion.cultivoId = null;
      }
    }

    if (datosCreacion.cultivoId) {
      if (!datosCreacion.fincaId) return res.status(400).json({ success: false, message: 'El cultivo debe pertenecer a una finca.' });
      const cultivo = await Cultivo.findOne({ where: { id: datosCreacion.cultivoId, fincaId: datosCreacion.fincaId } });
      if (!cultivo) return res.status(400).json({ success: false, message: 'El cultivo seleccionado no pertenece a esta finca.' });
      datosCreacion.tipo = 'cultivo';
      datosCreacion.loteId = cultivo.loteId;
      if (Number(datosCreacion.ingresos || 0) !== 0) {
        return res.status(400).json({ success: false, message: 'Los ingresos del cultivo se registran al confirmar el cierre económico de una cosecha.' });
      }
    }

    // Los asientos nuevos de gastos se asocian al cultivo, nunca a una cosecha.
    delete datosCreacion.cosechaId;

    if (!datosCreacion.costo) datosCreacion.costo = 0;
    if (!datosCreacion.ingresos) datosCreacion.ingresos = 0;
    if (!datosCreacion.cantidad) datosCreacion.cantidad = 0;

    const nuevoRegistro = await Registro.create(datosCreacion);

    res.status(201).json({ success: true, data: nuevoRegistro });
  } catch (error) {
    console.error('Error al crear registro:', error);
    res.status(400).json({ success: false, message: error.message });
  }
};

// @desc    Actualizar un registro
// @route   PUT /api/registros/:id
// @access  Private
exports.actualizarRegistro = async (req, res) => {
  try {
    const where = { id: req.params.id };
    if (req.usuario?.fincaId) where.fincaId = req.usuario.fincaId;
    const registro = await Registro.findOne({ where });

    if (!registro) {
      return res.status(404).json({ success: false, message: 'Registro no encontrado' });
    }

    if (registro.categoria === 'Cierre económico de cosecha') {
      return res.status(409).json({ success: false, message: 'El asiento del cierre económico no se puede modificar.' });
    }
    const cultivoId = req.body.cultivoId ?? registro.cultivoId;
    if (cultivoId) {
      const cultivo = await Cultivo.findOne({ where: { id: cultivoId, fincaId: registro.fincaId } });
      if (!cultivo) return res.status(400).json({ success: false, message: 'El cultivo seleccionado no pertenece a esta finca' });
    }
    const cambios = { ...req.body };
    cambios.cosechaId = null;
    if (cultivoId) {
      cambios.tipo = 'cultivo';
      const cultivo = await Cultivo.findByPk(cultivoId);
      cambios.loteId = cultivo.loteId;
      if (Number(cambios.ingresos || 0) !== 0) {
        return res.status(400).json({ success: false, message: 'Los ingresos del cultivo se registran al confirmar el cierre económico de una cosecha.' });
      }
    }
    await registro.update(cambios);
    res.status(200).json({ success: true, data: registro });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

// @desc    Eliminar un registro
// @route   DELETE /api/registros/:id
// @access  Private
exports.eliminarRegistro = async (req, res) => {
  try {
    const where = { id: req.params.id };
    if (req.usuario?.fincaId) where.fincaId = req.usuario.fincaId;
    const registro = await Registro.findOne({ where });

    if (!registro) {
      return res.status(404).json({ success: false, message: 'Registro no encontrado' });
    }

    if (registro.categoria === 'Cierre económico de cosecha') {
      return res.status(409).json({ success: false, message: 'El asiento del cierre económico no se puede eliminar.' });
    }

    await registro.destroy();
    res.status(200).json({ success: true, message: 'Registro eliminado con éxito', data: {} });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

// @desc    Obtener resumen financiero
// @route   GET /api/registros/resumen-financiero
// @access  Private
exports.obtenerResumenFinanciero = async (req, res) => {
  try {
    const donde = construirFiltroArea(req?.usuario, req?.query?.area, true);

    let ingresos = 0;
    let costos = 0;

    let consultoFindAll = false;
    if (typeof Registro.findAll === 'function') {
      try {
        const registros = await Registro.findAll({
          where: donde,
          attributes: ['ingresos', 'costo']
        });
        if (Array.isArray(registros)) {
          consultoFindAll = true;
          registros.forEach(r => {
            ingresos += Number(r.ingresos || 0);
            costos += Number(r.costo || 0);
          });
        }
      } catch (e) {
        consultoFindAll = false;
      }
    }

    if (!consultoFindAll && typeof Registro.sum === 'function') {
      const sumIngresos = await Registro.sum('ingresos', { where: donde });
      const sumCostos = await Registro.sum('costo', { where: donde });
      ingresos = Number(sumIngresos || 0);
      costos = Number(sumCostos || 0);
    }

    const balance = Number((ingresos - costos).toFixed(2));

    res.status(200).json({
      success: true,
      data: {
        ingresos,
        costos,
        balance
      }
    });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

// @desc    Obtener datos agregados para el Dashboard
// @route   GET /api/registros/dashboard-stats
// @access  Private
exports.obtenerDatosDashboard = async (req, res) => {
  try {
    const donde = construirFiltroArea(req?.usuario, req?.query?.area, false);
    const dondeFinanciero = construirFiltroArea(req?.usuario, req?.query?.area, true);

    const actividadReciente = await Registro.findAll({
      where: donde,
      include: obtenerIncludeRegistros(),
      order: [['fecha', 'DESC']],
      limit: 5
    });

    const fechaActual = new Date();
    const anioActual = fechaActual.getFullYear();
    const mesActual = fechaActual.getMonth();

    const inicioPeriodo = new Date(anioActual, mesActual - 5, 1, 0, 0, 0, 0);
    const finPeriodo = new Date(anioActual, mesActual + 1, 0, 23, 59, 59, 999);

    const registrosHistoricos = await Registro.findAll({
      where: {
        ...dondeFinanciero,
        fecha: { [Op.between]: [inicioPeriodo, finPeriodo] }
      }
    });

    const datosGraficoTendencias = [];

    for (let i = 5; i >= 0; i--) {
      const d = new Date(anioActual, mesActual - i, 1);
      const anio = d.getFullYear();
      const mes = d.getMonth();
      const nombreMes = d.toLocaleString('es-ES', { month: 'short', year: '2-digit' });

      let ingresosMes = 0;
      let costosMes = 0;

      registrosHistoricos.forEach(reg => {
        const f = new Date(reg.fecha);
        if (f.getFullYear() === anio && f.getMonth() === mes) {
          ingresosMes += Number(reg.ingresos || 0);
          costosMes += Number(reg.costo || 0);
        }
      });

      datosGraficoTendencias.push({
        mes: nombreMes,
        ingresos: ingresosMes.toFixed(2),
        costos: costosMes.toFixed(2)
      });
    }

    res.status(200).json({
      success: true,
      data: {
        actividadReciente,
        datosGraficoTendencias
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
