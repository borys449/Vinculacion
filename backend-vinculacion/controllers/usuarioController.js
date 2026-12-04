const { Usuario } = require('../models');
const { Op } = require('sequelize');

// @desc    Obtener todos los usuarios de la finca del administrador
// @route   GET /api/usuarios
// @access  Private/Admin
exports.obtenerUsuarios = async (req, res) => {
  try {
    const usuarios = await Usuario.findAll({
      where: { fincaId: req.usuario.fincaId },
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

// @desc    Crear un nuevo usuario interno (hereda fincaId)
// @route   POST /api/usuarios
// @access  Private/Admin
exports.crearOperador = async (req, res) => {
  try {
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

    // Normalizar equivalencias comunes de área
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
      fincaId: req.usuario.fincaId,
    });

    const operadorSinPassword = nuevoOperador.toJSON();
    delete operadorSinPassword.password;

    res.status(201).json({
      success: true,
      message: 'Usuario creado exitosamente y vinculado a la finca',
      data: operadorSinPassword,
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error.message,
    });
  }
};

// @desc    Obtener un usuario
// @route   GET /api/usuarios/:id
// @access  Private/Admin
exports.obtenerUsuario = async (req, res) => {
  try {
    const usuario = await Usuario.findOne({
      where: {
        id: req.params.id,
        fincaId: req.usuario.fincaId,
      },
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

// @desc    Actualizar usuario
// @route   PUT /api/usuarios/:id
// @access  Private/Admin
exports.actualizarUsuario = async (req, res) => {
  try {
    const usuario = await Usuario.findOne({
      where: {
        id: req.params.id,
        fincaId: req.usuario.fincaId,
      },
    });

    if (!usuario) {
      return res.status(404).json({
        success: false,
        message: 'Usuario no encontrado',
      });
    }

    // No permitir actualizar la contraseña desde aquí
    delete req.body.password;
    delete req.body.fincaId; // No transferir finca arbitrariamente

    await usuario.update(req.body);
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

// @desc    Eliminar usuario (desactivar)
// @route   DELETE /api/usuarios/:id
// @access  Private/Admin
exports.eliminarUsuario = async (req, res) => {
  try {
    const usuario = await Usuario.findOne({
      where: {
        id: req.params.id,
        fincaId: req.usuario.fincaId,
      },
    });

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

// @desc    Cambiar contraseña de usuario
// @route   PUT /api/usuarios/:id/password
// @access  Private/Admin
exports.cambiarPassword = async (req, res) => {
  try {
    const { newPassword } = req.body;

    if (!newPassword || newPassword.length < 6) {
      return res.status(400).json({
        success: false,
        message: 'La nueva contraseña debe tener al menos 6 caracteres',
      });
    }

    const usuario = await Usuario.findOne({
      where: {
        id: req.params.id,
        fincaId: req.usuario.fincaId,
      },
    });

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
