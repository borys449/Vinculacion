const { Ganado, Usuario, Registro, Lote } = require('../models');
const { sequelize } = require('../config/database');
const { Op } = require('sequelize');
const {
  saveAnimalPhoto,
  getAnimalPhotoPath,
  deleteAnimalPhoto,
} = require('../utils/animalPhoto');
const { validarRangosBiologicos } = require('../utils/ganaderiaUtils');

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

const evaluarBiologiaAnimal = ({ sexo, ...datos }) => {
  const sexos = sexo ? [sexo] : ['macho', 'hembra'];
  const evaluaciones = sexos.map((sexoEvaluado) =>
    validarRangosBiologicos({ ...datos, sexo: sexoEvaluado })
  );
  return {
    errorCritico: evaluaciones.some((evaluacion) => evaluacion.errorCritico),
    advertencias: [...new Set(evaluaciones.flatMap((evaluacion) => evaluacion.advertencias))],
  };
};

exports.obtenerGanado = async (req, res) => {
  try {
    const { search, estado, tipo, proposito } = req.query;
    const fincaId = resolverFincaId(req);
    let donde = {};

    if (search) {
      donde[Op.or] = [
        { identificacion: { [Op.iLike]: `%${search}%` } },
        { raza: { [Op.iLike]: `%${search}%` } },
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

    if (fincaId) {
      donde.fincaId = fincaId;
    }

    const ganado = await Ganado.findAll({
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
          attributes: ['id', 'nombre', 'tipo', 'area', 'unidad'],
        },
      ],
      order: [['fechaRegistro', 'DESC']],
    });

    res.status(200).json({
      success: true,
      count: ganado.length,
      data: ganado,
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error.message,
    });
  }
};

exports.obtenerAnimal = async (req, res) => {
  try {
    const fincaId = resolverFincaId(req);
    const donde = { id: req.params.id };
    if (fincaId) {
      donde.fincaId = fincaId;
    }

    const animal = await Ganado.findOne({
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
          attributes: ['id', 'nombre', 'tipo', 'area', 'unidad'],
        },
      ],
    });

    if (!animal) {
      return res.status(404).json({
        success: false,
        message: 'Grupo no encontrado',
      });
    }

    const pesoEval = animal.pesoActual || animal.pesoInicial;
    const evaluacionBiologica = evaluarBiologiaAnimal({
      tipo: animal.tipo,
      especie: animal.especie,
      sexo: animal.sexo,
      proposito: animal.proposito,
      raza: animal.raza,
      fechaNacimiento: animal.fechaNacimiento,
      peso: pesoEval,
    });

    const data = animal.toJSON();
    data.evaluacionBiologica = evaluacionBiologica;

    res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error.message,
    });
  }
};

exports.crearAnimal = async (req, res) => {
  const fotosGuardadas = [];
  let transaction;
  let transactionCommitted = false;
  try {
    const { tipo, fechaNacimiento } = req.body;
    const fincaId = resolverFincaId(req);
    const cantidad = req.body.cantidad === undefined ? 1 : Number(req.body.cantidad);
    if (!Number.isSafeInteger(cantidad) || cantidad < 1 || cantidad > 1000) {
      return res.status(400).json({
        success: false,
        message: 'La cantidad debe ser un número entero entre 1 y 1000',
      });
    }

    const sexo = req.body.sexo || null;
    if (sexo && !['macho', 'hembra'].includes(sexo)) {
      return res.status(400).json({
        success: false,
        message: 'Sexo inválido',
      });
    }

    const evalBiologica = evaluarBiologiaAnimal({
      tipo,
      especie: req.body.especie,
      sexo,
      proposito: req.body.proposito,
      raza: req.body.raza,
      fechaNacimiento,
      peso: undefined,
    });

    if (evalBiologica.errorCritico) {
      return res.status(400).json({
        success: false,
        message: evalBiologica.advertencias.join(', '),
      });
    }

    if (!req.body.loteId) {
      return res.status(400).json({
        success: false,
        message: 'Debe asociar el grupo a un lote ganadero existente.',
      });
    }

    const lote = await Lote.findOne({
      where: {
        id: req.body.loteId,
        ...(fincaId ? { fincaId } : {}),
        tipo: 'ganaderia',
      },
    });

    if (!lote) {
      return res.status(400).json({
        success: false,
        message: 'El lote seleccionado no existe en su finca o no pertenece a la rama ganadera.',
      });
    }

    const fincaFinal = fincaId || lote.fincaId;

    transaction = await sequelize.transaction();
    const identificacion = String(req.body.identificacion || '').trim();
    const grupoExistente = await Ganado.findOne({
      where: {
        identificacion,
        ...(fincaFinal ? { fincaId: fincaFinal } : {}),
      },
      attributes: ['identificacion'],
      transaction,
    });
    if (grupoExistente) {
      await transaction.rollback();
      return res.status(400).json({
        success: false,
        message: `Ya existe un grupo con la identificación ${grupoExistente.identificacion} en esta finca`,
      });
    }

    const fotoGuardada = req.file ? await saveAnimalPhoto(req.file) : null;
    if (fotoGuardada) fotosGuardadas.push(fotoGuardada);

    const grupo = await Ganado.create(
      {
        ...req.body,
        identificacion,
        cantidad,
        sexo,
        pesoInicial: null,
        pesoActual: null,
        ...(fotoGuardada ? { foto: fotoGuardada } : {}),
        fincaId: fincaFinal,
        loteId: lote.id,
        responsableId: req.usuario.id,
      },
      { transaction }
    );

    await Registro.create(
      {
        tipo: 'ganado',
        categoria: 'Creación de lote ganadero',
        descripcion: `Se registró un grupo de ${cantidad} ${tipo} (${grupo.raza || 'sin raza'}) en el lote ${lote.nombre}`,
        fecha: new Date(),
        ganadoId: grupo.id,
        fincaId: fincaFinal,
        loteId: lote.id,
        registradoPorId: req.usuario.id,
      },
      { transaction }
    );

    await transaction.commit();
    transactionCommitted = true;

    res.status(201).json({
      success: true,
      message: `Grupo de ${cantidad} ${tipo} registrado exitosamente`,
      advertenciasBiologicas: evalBiologica.advertencias,
      cantidadRegistrada: cantidad,
      data: grupo.toJSON(),
    });
  } catch (error) {
    if (transaction && !transaction.finished) {
      await transaction.rollback();
    }
    if (!transactionCommitted) {
      for (const foto of fotosGuardadas) {
        await deleteAnimalPhoto(foto);
      }
    }
    res.status(400).json({
      success: false,
      message: error.message,
    });
  }
};

exports.actualizarAnimal = async (req, res) => {
  let fotoGuardada;
  let fotoPersistida = false;
  try {
    const fincaId = resolverFincaId(req);
    let dondeAnimal = { id: req.params.id };
    if (fincaId) {
      dondeAnimal.fincaId = fincaId;
    }
    const animal = await Ganado.findOne({ where: dondeAnimal });

    if (!animal) {
      return res.status(404).json({ success: false, message: 'Grupo no encontrado' });
    }

    const fincaScope = animal.fincaId || fincaId;

    if (req.body.loteId && Number(req.body.loteId) !== Number(animal.loteId)) {
      const lote = await Lote.findOne({
        where: {
          id: req.body.loteId,
          ...(fincaScope ? { fincaId: fincaScope } : {}),
          tipo: 'ganaderia',
        },
      });
      if (!lote) {
        return res.status(400).json({
          success: false,
          message: 'El nuevo lote seleccionado no existe o no es de tipo ganadería.',
        });
      }
    }

    if (req.body.estadoSalud) {
      const saludMapeo = {
        sano: 'sano',
        enfermo: 'enfermo',
        'en recuperacion': 'en_recuperacion',
        'en recuperación': 'en_recuperacion',
        en_recuperacion: 'en_recuperacion',
        critico: 'enfermo',
        crítico: 'enfermo',
      };
      const normalizado = req.body.estadoSalud.toLowerCase().trim();
      req.body.estadoSalud = saludMapeo[normalizado] || 'sano';
    }

    let cambiosRealizados = [];
    const camposActualizables = [
      'identificacion',
      'cantidad',
      'tipo',
      'especie',
      'raza',
      'fechaNacimiento',
      'sexo',
      'proposito',
      'estado',
      'estadoSalud',
      'observaciones',
      'activo',
      'loteId',
    ];

    camposActualizables.forEach((campo) => {
      if (req.body[campo] !== undefined && req.body[campo] !== null) {
        const valorAntiguo = animal[campo] !== null ? String(animal[campo]) : '';
        const valorNuevo = String(req.body[campo]);

        if (valorAntiguo !== valorNuevo) {
          cambiosRealizados.push(`${campo}: '${valorNuevo}'`);
        }
      }
    });

    const datosActualizar = camposActualizables.reduce((datos, campo) => {
      if (req.body[campo] !== undefined) datos[campo] = req.body[campo];
      return datos;
    }, {});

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

    const sexoAnimal = req.body.sexo !== undefined ? req.body.sexo : animal.sexo;
    const camposBiologicos = ['tipo', 'especie', 'sexo', 'proposito', 'raza', 'fechaNacimiento'];
    const hayCambiosBiologicos = camposBiologicos.some((campo) => {
      if (req.body[campo] === undefined) return false;
      if (campo === 'fechaNacimiento') {
        const fechaSolicitada = new Date(req.body[campo]).toISOString().slice(0, 10);
        const fechaActual = new Date(animal[campo]).toISOString().slice(0, 10);
        return fechaSolicitada !== fechaActual;
      }
      return String(req.body[campo] || '') !== String(animal[campo] || '');
    });

    let advertenciasBiologicas = [];
    if (hayCambiosBiologicos) {
      const evalBiologica = evaluarBiologiaAnimal({
        tipo: tipoAnimal,
        especie: req.body.especie || animal.especie,
        sexo: sexoAnimal,
        proposito: req.body.proposito || animal.proposito,
        raza: req.body.raza || animal.raza,
        fechaNacimiento,
        peso: pesoParaValidar,
      });

      if (evalBiologica.errorCritico) {
        return res.status(400).json({
          success: false,
          message: evalBiologica.advertencias.join(', '),
        });
      }
      advertenciasBiologicas = evalBiologica.advertencias;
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

    const detalleCambio =
      cambiosRealizados.length > 0
        ? `Actualizó: ${cambiosRealizados.join(', ')}`
        : 'Se actualizó información general del grupo';

    await Registro.create({
      tipo: 'ganado',
      categoria: 'Actualización',
      descripcion: `Grupo ${animal.identificacion}: ${detalleCambio}`,
      fecha: new Date(),
      ganadoId: animal.id,
      fincaId: animal.fincaId,
      loteId: animal.loteId,
      registradoPorId: req.usuario.id,
    });

    res.status(200).json({
      success: true,
      message: 'Datos del grupo actualizados exitosamente',
      advertenciasBiologicas,
      data: animal,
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
    const fincaId = resolverFincaId(req);
    const donde = { id: req.params.id };
    if (fincaId) {
      donde.fincaId = fincaId;
    }
    const animal = await Ganado.findOne({ where: donde, attributes: ['id', 'foto'] });
    const fotoPath = animal && getAnimalPhotoPath(animal.foto);

    if (!fotoPath) {
      return res.status(404).json({ success: false, message: 'El animal no tiene foto registrada' });
    }

    res.sendFile(fotoPath, (error) => {
      if (error && !res.headersSent) {
        res.status(error.statusCode || 404).json({
          success: false,
          message:
            error.statusCode === 404
              ? 'La foto del animal no está disponible'
              : 'No se pudo cargar la foto',
        });
      }
    });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.eliminarAnimal = async (req, res) => {
  try {
    const fincaId = resolverFincaId(req);
    let dondeAnimal = { id: req.params.id };
    if (fincaId) {
      dondeAnimal.fincaId = fincaId;
    }
    const animal = await Ganado.findOne({ where: dondeAnimal });

    if (!animal) {
      return res.status(404).json({
        success: false,
        message: 'Grupo no encontrado',
      });
    }

    const ident = animal.identificacion;
    const foto = animal.foto;
    const fincaRegistro = animal.fincaId;
    await animal.destroy();
    if (foto) {
      await deleteAnimalPhoto(foto);
    }

    await Registro.create({
      tipo: 'ganado',
      categoria: 'Eliminación',
      descripcion: `Se eliminó el grupo ${ident}`,
      fecha: new Date(),
      fincaId: fincaRegistro,
      registradoPorId: req.usuario.id,
    });

    res.status(200).json({
      success: true,
      message: 'Grupo eliminado exitosamente',
      data: {},
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error.message,
    });
  }
};