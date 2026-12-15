const { Usuario, Finca } = require('../models');
const { Op } = require('sequelize');

const resolverFincaObjetivo = async (req) => {
  const desdeReq =
    req?.query?.fincaId ??
    req?.body?.fincaId ??
    req?.headers?.['x-finca-id'];

  if (desdeReq !== undefined && desdeReq !== null && String(desdeReq).trim() !== '') {
    const parsed = Number(desdeReq);
    if (!Number.isNaN(parsed) && parsed > 0) {
      if (Finca && typeof Finca.findByPk === 'function') {
        const finca = await Finca.findByPk(parsed);
        if (!finca) {
          return { error: 'La finca especificada no existe', status: 404 };
        }
        if (
          req.usuario.tipo === 'administrador' &&
          finca.propietarioId &&
          Number(finca.propietarioId) !== Number(req.usuario.id) &&
          Number(req.usuario.fincaId) !== Number(parsed)
        ) {
          return { error: 'No tienes permiso para gestionar usuarios de esta finca', status: 403 };
        }
      }
      return { fincaId: parsed };
    }
  }

  return { fincaId: req.usuario.fincaId ? Number(req.usuario.fincaId) : null };
};

// @desc    Obtener todos los usuarios de la finca activa
// @route   GET /api/usuarios
// @access  Private/Admin
exports.obtenerUsuarios = async (req, res) => {
  try {
    const resuelta = await resolverFincaObjetivo(req);
    if (resuelta.error) {
      return res.status(resuelta.status).json({ success: false, message: resuelta.error });
    }

    const whereClause = resuelta.fincaId ? { fincaId: resuelta.fincaId } : {};

    const usuarios = await Usuario.findAll({
      where: whereClause,
      attributes: { exclude: ['password'] },
      order: [['fechaRegistro', 'DESC']],
    });

    res.status(200).json({
      success: true,
      count: usuarios.length,
      data: usuarios,
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error.message,
    });
  }
};

// @desc    Crear un nuevo usuario interno vinculado a la finca activa
// @route   POST /api/usuarios
// @access  Private/Admin
exports.crearOperador = async (req, res) => {
  try {
    const resuelta = await resolverFincaObjetivo(req);
    if (resuelta.error) {
      return res.status(resuelta.status).json({ success: false, message: resuelta.error });
    }

    let { nombre, cedula, email, telefono, area, tipo, password, confirmPassword } = req.body;

    if (!nombre || !cedula || !email || !telefono || !area || !password) {
      return res.status(400).json({
        success: false,
        message: 'Todos los campos son obligatorios: nombre, cédula, email, teléfono, área y contraseña.',
      });
    }

    if (confirmPassword && password !== confirmPassword) {
      return res.status(400).json({
        success: false,
        message: 'Las contraseñas no coinciden',
      });
    }

    if (password.length < 6) {
      return res.status(400).json({
        success: false,
        message: 'La contraseña debe tener al menos 6 caracteres',
      });
    }

    if (area === 'agricultura') area = 'cultivos';
    if (area === 'administrador') area = 'administracion';

    const tipoFinal = tipo === 'administrador' ? 'administrador' : 'trabajador';

    const usuarioExiste = await Usuario.findOne({
      where: {
        [Op.or]: [{ email }, { cedula }],
      },
    });

    if (usuarioExiste) {
      return res.status(400).json({
        success: false,
        message: 'Ya existe un usuario con este email o cédula',
      });
    }

    const nuevoOperador = await Usuario.create({
      nombre,
      cedula,
      email,
      telefono,
      area,
      tipo: tipoFinal,
      password,
      activo: true,
      fincaId: resuelta.fincaId ?? req.usuario.fincaId,
    });

    const operadorSinPassword = nuevoOperador.toJSON();
    delete operadorSinPassword.password;

    res.status(201).json({
      success: true,
      message: 'Usuario creado exitosamente y vinculado a la finca activa',
      data: operadorSinPassword,
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error.message,
    });
  }
};

// @desc    Obtener un usuario de la finca activa
// @route   GET /api/usuarios/:id
// @access  Private/Admin
exports.obtenerUsuario = async (req, res) => {
  try {
    const resuelta = await resolverFincaObjetivo(req);
    if (resuelta.error) {
      return res.status(resuelta.status).json({ success: false, message: resuelta.error });
    }

    const whereClause = { id: req.params.id };
    if (resuelta.fincaId) {
      whereClause.fincaId = resuelta.fincaId;
    }

    const usuario = await Usuario.findOne({
      where: whereClause,
      attributes: { exclude: ['password'] },
    });

    if (!usuario) {
      return res.status(404).json({
        success: false,
        message: 'Usuario no encontrado',
      });
    }

    res.status(200).json({
      success: true,
      data: usuario,
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error.message,
    });
  }
};

// @desc    Actualizar usuario de la finca activa
// @route   PUT /api/usuarios/:id
// @access  Private/Admin
exports.actualizarUsuario = async (req, res) => {
  try {
    const resuelta = await resolverFincaObjetivo(req);
    if (resuelta.error) {
      return res.status(resuelta.status).json({ success: false, message: resuelta.error });
    }

    const whereClause = { id: req.params.id };
    if (resuelta.fincaId) {
      whereClause.fincaId = resuelta.fincaId;
    }

    const usuario = await Usuario.findOne({ where: whereClause });

    if (!usuario) {
      return res.status(404).json({
        success: false,
        message: 'Usuario no encontrado',
      });
    }

    const payload = { ...req.body };
    delete payload.password;
    delete payload.fincaId;

    await usuario.update(payload);
    await usuario.reload();

    const usuarioSinPassword = usuario.toJSON();
    delete usuarioSinPassword.password;

    res.status(200).json({
      success: true,
      message: 'Usuario actualizado exitosamente',
      data: usuarioSinPassword,
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error.message,
    });
  }
};

// @desc    Eliminar usuario (desactivar) de la finca activa
// @route   DELETE /api/usuarios/:id
// @access  Private/Admin
exports.eliminarUsuario = async (req, res) => {
  try {
    const resuelta = await resolverFincaObjetivo(req);
    if (resuelta.error) {
      return res.status(resuelta.status).json({ success: false, message: resuelta.error });
    }

    const whereClause = { id: req.params.id };
    if (resuelta.fincaId) {
      whereClause.fincaId = resuelta.fincaId;
    }

    const usuario = await Usuario.findOne({ where: whereClause });

    if (!usuario) {
      return res.status(404).json({
        success: false,
        message: 'Usuario no encontrado',
      });
    }

    if (usuario.id === req.usuario.id) {
      return res.status(400).json({
        success: false,
        message: 'No puedes desactivar tu propia cuenta',
      });
    }

    await usuario.update({ activo: false });

    res.status(200).json({
      success: true,
      message: 'Usuario desactivado exitosamente',
      data: {},
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error.message,
    });
  }
};

// @desc    Cambiar contraseña de usuario de la finca activa
// @route   PUT /api/usuarios/:id/password
// @access  Private/Admin
exports.cambiarPassword = async (req, res) => {
  try {
    const resuelta = await resolverFincaObjetivo(req);
    if (resuelta.error) {
      return res.status(resuelta.status).json({ success: false, message: resuelta.error });
    }

    const { newPassword } = req.body;

    if (!newPassword || newPassword.length < 6) {
      return res.status(400).json({
        success: false,
        message: 'La nueva contraseña debe tener al menos 6 caracteres',
      });
    }

    const whereClause = { id: req.params.id };
    if (resuelta.fincaId) {
      whereClause.fincaId = resuelta.fincaId;
    }

    const usuario = await Usuario.findOne({ where: whereClause });

    if (!usuario) {
      return res.status(404).json({
        success: false,
        message: 'Usuario no encontrado',
      });
    }

    await usuario.update({ password: newPassword });

    res.status(200).json({
      success: true,
      message: 'Contraseña actualizada exitosamente',
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error.message,
    });
  }
};