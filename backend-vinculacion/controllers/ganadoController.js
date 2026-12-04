const { Ganado, Usuario, Registro, Lote } = require('../models');
const { Op } = require('sequelize');
const {
  saveAnimalPhoto,
  getAnimalPhotoPath,
  deleteAnimalPhoto,
} = require('../utils/animalPhoto');
const {
  validarRangosBiologicos,
  calcularProduccionLechera,
  calcularEdadEnMeses,
} = require('../utils/ganaderiaUtils');

const getRangoMesActual = (referencia = new Date()) => {
  const inicioMes = new Date(referencia.getFullYear(), referencia.getMonth(), 1, 0, 0, 0, 0);
  const finMes = new Date(referencia.getFullYear(), referencia.getMonth() + 1, 0, 23, 59, 59, 999);
  return { inicioMes, finMes };
};

exports.obtenerGanado = async (req, res) => {
  try {
    const { search, estado, tipo, proposito } = req.query;
    let donde = {};

    if (search) {
      donde[Op.or] = [
        { identificacion: { [Op.iLike]: `%${search}%` } },
        { raza: { [Op.iLike]: `%${search}%` } }
      ];
    }

    if (estado && estado !== 'todos') {
      donde.estado = estado;
    }

    if (tipo) {
      donde.tipo = tipo;
    }

    if (proposito) {
      donde.proposito = proposito;
    }

    if (req.usuario && req.usuario.fincaId) {
      donde.fincaId = req.usuario.fincaId;
    }

    const ganado = await Ganado.findAll({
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
        }
      ],
      order: [['fechaRegistro', 'DESC']]
    });

    res.status(200).json({
      success: true,
      count: ganado.length,
      data: ganado
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error.message
    });
  }
};

exports.obtenerAnimal = async (req, res) => {
  try {
    const animal = await Ganado.findByPk(req.params.id, {
      include: [{
        model: Usuario,
        as: 'responsable',
        attributes: ['id', 'nombre', 'email', 'area']
      }]
    });

    if (!animal) {
      return res.status(404).json({
        success: false,
        message: 'Animal no encontrado'
      });
    }

    const pesoEval = animal.pesoActual || animal.pesoInicial;
    const evaluacionBiologica = validarRangosBiologicos({
      tipo: animal.tipo,
      especie: animal.especie,
      sexo: animal.sexo,
      proposito: animal.proposito,
      raza: animal.raza,
      fechaNacimiento: animal.fechaNacimiento,
      peso: pesoEval
    });

    const { inicioMes, finMes } = getRangoMesActual();
    const registrosMes = await Registro.findAll({
      where: {
        ganadoId: animal.id,
        tipo: 'leche',
        fecha: {
          [Op.between]: [inicioMes, finMes]
        }
      },
      order: [['fecha', 'DESC']]
    });

    const produccionLechera = calcularProduccionLechera(animal, registrosMes);

    const data = animal.toJSON();
    data.evaluacionBiologica = evaluacionBiologica;
    data.produccionLechera = produccionLechera;

    res.status(200).json({
      success: true,
      data
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error.message
    });
  }
};

exports.crearAnimal = async (req, res) => {
  let fotoGuardada;
  let animalCreado = false;
  try {
    const { tipo, fechaNacimiento, pesoInicial, pesoActual } = req.body;
    const pesoParaValidar = pesoActual !== undefined && pesoActual !== null ? pesoActual : pesoInicial;

    const evalBiologica = validarRangosBiologicos({
      tipo,
      especie: req.body.especie,
      sexo: req.body.sexo,
      proposito: req.body.proposito,
      raza: req.body.raza,
      fechaNacimiento,
      peso: pesoParaValidar
    });

    if (evalBiologica.errorCritico) {
      return res.status(400).json({
        success: false,
        message: evalBiologica.advertencias.join(', ')
      });
    }

    // Regla de negocio estricta: Animal amarrado obligatoriamente a un lote ganadero existente
    if (!req.body.loteId) {
      return res.status(400).json({
        success: false,
        message: 'Orden estricto: Debe asociar obligatoriamente el animal a un lote ganadero existente.'
      });
    }

    const lote = await Lote.findOne({
      where: {
        id: req.body.loteId,
        ...(req.usuario && req.usuario.fincaId ? { fincaId: req.usuario.fincaId } : {}),
        tipo: 'ganaderia'
      }
    });

    if (!lote) {
      return res.status(400).json({
        success: false,
        message: 'El lote seleccionado no existe en su finca o no pertenece a la rama ganadera.'
      });
    }

    if (req.file) {
      fotoGuardada = await saveAnimalPhoto(req.file);
    }

    const animal = await Ganado.create({
      ...req.body,
      ...(fotoGuardada ? { foto: fotoGuardada } : {}),
      fincaId: req.usuario ? req.usuario.fincaId : lote.fincaId,
      loteId: lote.id,
      responsableId: req.usuario.id
    });
    animalCreado = true;

    await Registro.create({
      tipo: 'ganado',
      categoria: 'Creación de Animal',
      descripcion: `Se registró el animal ${animal.identificacion} (${animal.tipo} - ${animal.raza}) en el lote ${lote.nombre}`,
      fecha: new Date(),
      ganadoId: animal.id,
      fincaId: req.usuario ? req.usuario.fincaId : null,
      loteId: lote.id,
      registradoPorId: req.usuario.id
    });

    res.status(201).json({
      success: true,
      message: 'Animal registrado exitosamente',
      advertenciasBiologicas: evalBiologica.advertencias,
      data: animal
    });
  } catch (error) {
    if (fotoGuardada && !animalCreado) {
      await deleteAnimalPhoto(fotoGuardada);
    }
    res.status(400).json({
      success: false,
      message: error.message
    });
  }
};

exports.actualizarAnimal = async (req, res) => {
  let fotoGuardada;
  let fotoPersistida = false;
  try {
    let dondeAnimal = { id: req.params.id };
    if (req.usuario && req.usuario.fincaId) {
      dondeAnimal.fincaId = req.usuario.fincaId;
    }
    const animal = await Ganado.findOne({ where: dondeAnimal });

    if (!animal) {
      return res.status(404).json({ success: false, message: 'Animal no encontrado' });
    }

    if (req.body.loteId && req.body.loteId !== animal.loteId) {
      const lote = await Lote.findOne({
        where: {
          id: req.body.loteId,
          ...(req.usuario && req.usuario.fincaId ? { fincaId: req.usuario.fincaId } : {}),
          tipo: 'ganaderia'
        }
      });
      if (!lote) {
        return res.status(400).json({
          success: false,
          message: 'El nuevo lote seleccionado no existe o no es de tipo ganadería.'
        });
      }
    }

    // 🚀 Normalizar estado de salud al formato exacto del ENUM de la base de datos ('en_recuperacion')
    if (req.body.estadoSalud) {
      const saludMapeo = {
        'sano': 'sano',
        'enfermo': 'enfermo',
        'en recuperacion': 'en_recuperacion',
        'en recuperación': 'en_recuperacion',
        'en_recuperacion': 'en_recuperacion',
        'critico': 'enfermo',
        'crítico': 'enfermo'
      };
      const normalizado = req.body.estadoSalud.toLowerCase().trim();
      req.body.estadoSalud = saludMapeo[normalizado] || 'sano';
    }

    // Detección dinámica general de cambios en animales
    let cambiosRealizados = [];
    const camposPermitidos = [
      'identificacion', 'tipo', 'raza', 'genero', 'fechaNacimiento', 
      'pesoInicial', 'pesoActual', 'proposito', 'estado', 'estadoSalud', 'observaciones'
    ];

    camposPermitidos.forEach(campo => {
      if (req.body[campo] !== undefined && req.body[campo] !== null) {
        const valorAntiguo = animal[campo] !== null ? String(animal[campo]) : '';
        const valorNuevo = String(req.body[campo]);

        if (valorAntiguo !== valorNuevo) {
          cambiosRealizados.push(`${campo}: '${valorNuevo}'`);
        }
      }
    });

    let datosActualizar = { ...req.body };
    delete datosActualizar.foto;

    if (req.body.estado) {
      datosActualizar.estado = req.body.estado;
    }

    if (req.body.pesoActual && animal.pesoInicial) {
      const pesoActualNum = Number.parseFloat(req.body.pesoActual);
      const pesoInicialNum = Number.parseFloat(animal.pesoInicial);

      if (pesoActualNum < pesoInicialNum * 0.9) {
        datosActualizar.estadoSalud = 'enfermo';
        datosActualizar.observaciones = `[ALERTA AUTOMÁTICA DEL BACKEND]: El animal ha bajado drásticamente de peso. Estado de salud degradado a enfermo. ` + (req.body.observaciones || '');
      }
    }

    const fotoAnterior = animal.foto;
    const tipoAnimal = req.body.tipo || animal.tipo;
    const fechaNacimiento = req.body.fechaNacimiento || animal.fechaNacimiento;
    let pesoParaValidar = animal.pesoActual;
    if (req.body.pesoInicial !== undefined) {
      pesoParaValidar = req.body.pesoInicial;
    }
    if (req.body.pesoActual !== undefined) {
      pesoParaValidar = req.body.pesoActual;
    }

    const evalBiologica = validarRangosBiologicos({
      tipo: tipoAnimal,
      especie: req.body.especie || animal.especie,
      sexo: req.body.sexo || animal.sexo,
      proposito: req.body.proposito || animal.proposito,
      raza: req.body.raza || animal.raza,
      fechaNacimiento,
      peso: pesoParaValidar
    });

    if (evalBiologica.errorCritico) {
      return res.status(400).json({
        success: false,
        message: evalBiologica.advertencias.join(', ')
      });
    }

    if (req.file) {
      fotoGuardada = await saveAnimalPhoto(req.file);
      datosActualizar.foto = fotoGuardada;
    }

    await animal.update(datosActualizar);
    fotoPersistida = Boolean(fotoGuardada);
    await animal.reload();
    if (fotoGuardada && fotoAnterior) {
      await deleteAnimalPhoto(fotoAnterior);
    }

    const detalleCambio = cambiosRealizados.length > 0 
      ? `Actualizó: ${cambiosRealizados.join(', ')}` 
      : 'Se actualizó información general del animal';

    await Registro.create({
      tipo: 'ganado',
      categoria: 'Actualización',
      descripcion: `Animal ${animal.identificacion}: ${detalleCambio}`,
      fecha: new Date(),
      ganadoId: animal.id,
      registradoPorId: req.usuario.id
    });

    res.status(200).json({
      success: true,
      message: 'Datos del animal actualizados exitosamente',
      advertenciasBiologicas: evalBiologica.advertencias,
      data: animal
    });
  } catch (error) {
    if (fotoGuardada && !fotoPersistida) {
      await deleteAnimalPhoto(fotoGuardada);
    }
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.obtenerFotoAnimal = async (req, res) => {
  try {
    const animal = await Ganado.findByPk(req.params.id, { attributes: ['id', 'foto'] });
    const fotoPath = animal && getAnimalPhotoPath(animal.foto);

    if (!fotoPath) {
      return res.status(404).json({ success: false, message: 'El animal no tiene foto registrada' });
    }

    res.sendFile(fotoPath, (error) => {
      if (error && !res.headersSent) {
        res.status(error.statusCode || 404).json({
          success: false,
          message: error.statusCode === 404 ? 'La foto del animal no está disponible' : 'No se pudo cargar la foto',
        });
      }
    });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.eliminarAnimal = async (req, res) => {
  try {
    let dondeAnimal = { id: req.params.id };
    if (req.usuario && req.usuario.fincaId) {
      dondeAnimal.fincaId = req.usuario.fincaId;
    }
    const animal = await Ganado.findOne({ where: dondeAnimal });

    if (!animal) {
      return res.status(404).json({
        success: false,
        message: 'Animal no encontrado'
      });
    }

    const ident = animal.identificacion;
    const foto = animal.foto;
    const fincaId = animal.fincaId;
    await animal.destroy();
    if (foto) {
      await deleteAnimalPhoto(foto);
    }

    await Registro.create({
      tipo: 'ganado',
      categoria: 'Eliminación',
      descripcion: `Se eliminó el registro del animal ${ident}`,
      fecha: new Date(),
      fincaId: fincaId,
      registradoPorId: req.usuario.id
    });

    res.status(200).json({
      success: true,
      message: 'Animal eliminado exitosamente',
      data: {}
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error.message
    });
  }
};

exports.obtenerControlLechero = async (req, res) => {
  try {
    const animal = await Ganado.findByPk(req.params.id, {
      include: [{
        model: Usuario,
        as: 'responsable',
        attributes: ['id', 'nombre', 'email']
      }]
    });

    if (!animal) {
      return res.status(404).json({
        success: false,
        message: 'Animal no encontrado'
      });
    }

    const { inicioMes, finMes } = getRangoMesActual();

    const registrosMes = await Registro.findAll({
      where: {
        ganadoId: animal.id,
        tipo: 'leche',
        fecha: {
          [Op.between]: [inicioMes, finMes]
        }
      },
      order: [['fecha', 'DESC']]
    });

    const metricas = calcularProduccionLechera(animal, registrosMes);

    res.status(200).json({
      success: true,
      data: {
        ...metricas,
        registrosMes
      }
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error.message
    });
  }
};

exports.obtenerResumenControlLechero = async (req, res) => {
  try {
    const { inicioMes, finMes } = getRangoMesActual();

    const bovinos = await Ganado.findAll({
      where: {
        tipo: 'bovino',
        estado: { [Op.ne]: 'fallecido' }
      },
      order: [['identificacion', 'ASC']]
    });

    const registrosLecheMes = await Registro.findAll({
      where: {
        tipo: 'leche',
        fecha: {
          [Op.between]: [inicioMes, finMes]
        }
      },
      include: [{
        model: Ganado,
        as: 'ganado',
        attributes: ['id', 'identificacion', 'raza', 'proposito']
      }],
      order: [['fecha', 'DESC']]
    });

    const registrosPorAnimal = {};
    for (const reg of registrosLecheMes) {
      if (reg.ganadoId) {
        if (!registrosPorAnimal[reg.ganadoId]) {
          registrosPorAnimal[reg.ganadoId] = [];
        }
        registrosPorAnimal[reg.ganadoId].push(reg);
      }
    }

    let produccionTotalHoy = 0;
    let totalAcumuladoMes = 0;
    let sumaPromediosDiarios = 0;
    const statsPorAnimal = [];

    for (const animal of bovinos) {
      const regAnimal = registrosPorAnimal[animal.id] || [];
      const stats = calcularProduccionLechera(animal, regAnimal);
      produccionTotalHoy += stats.produccionHoy;
      totalAcumuladoMes += stats.totalMensualReal;
      sumaPromediosDiarios += stats.promedioDiarioCalculado;
      statsPorAnimal.push(stats);
    }

    const promedioDiarioHato = bovinos.length > 0 
      ? Number.parseFloat((sumaPromediosDiarios / bovinos.length).toFixed(2))
      : 0;

    res.status(200).json({
      success: true,
      data: {
        produccionHoy: Number.parseFloat(produccionTotalHoy.toFixed(2)),
        promedioDiario: promedioDiarioHato,
        totalMes: Number.parseFloat(totalAcumuladoMes.toFixed(2)),
        totalBovinos: bovinos.length,
        bovinosConRegistros: Object.keys(registrosPorAnimal).length,
        ultimosRegistros: registrosLecheMes.slice(0, 15),
        detallesPorAnimal: statsPorAnimal
      }
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error.message
    });
  }
};

exports.registrarOrdenio = async (req, res) => {
  try {
    const animal = await Ganado.findByPk(req.params.id);

    if (!animal) {
      return res.status(404).json({
        success: false,
        message: 'Animal no encontrado'
      });
    }

    const { cantidad, fecha, observaciones, sesion } = req.body;

    const litros = Number.parseFloat(cantidad);
    if (Number.isNaN(litros) || litros <= 0) {
      return res.status(400).json({
        success: false,
        message: 'La cantidad de leche en litros debe ser un número mayor a cero'
      });
    }

    const fechaRegistro = fecha ? new Date(fecha) : new Date();
    const turnoTexto = sesion ? ` (Turno: ${sesion})` : '';

    const nuevoRegistro = await Registro.create({
      tipo: 'leche',
      categoria: 'Ordeño Diario',
      descripcion: `Ordeño diario registrado para ${animal.identificacion}${turnoTexto}: ${litros} litros`,
      fecha: fechaRegistro,
      cantidad: litros,
      unidad: 'litros',
      observaciones: observaciones || '',
      ganadoId: animal.id,
      registradoPorId: req.usuario.id
    });

    const { inicioMes, finMes } = getRangoMesActual(fechaRegistro);
    const registrosMes = await Registro.findAll({
      where: {
        ganadoId: animal.id,
        tipo: 'leche',
        fecha: {
          [Op.between]: [inicioMes, finMes]
        }
      }
    });

    const estadisticasActualizadas = calcularProduccionLechera(animal, registrosMes, fechaRegistro);

    res.status(201).json({
      success: true,
      message: 'Ordeño registrado exitosamente',
      data: nuevoRegistro,
      estadisticas: estadisticasActualizadas
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error.message
    });
  }
};