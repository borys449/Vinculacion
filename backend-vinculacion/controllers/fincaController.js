const { Op } = require('sequelize');
const { sequelize } = require('../config/database');
const { Finca, FincaUsuario, Usuario, Lote, Registro, Cultivo, Ganado } = require('../models');

// Resuelve qué fincaId usar y verifica acceso del usuario autenticado
async function resolverFincaConAcceso(req, fincaIdSolicitada) {
  const fincaId = Number(
    fincaIdSolicitada || req.query.fincaId || req.body?.fincaId || req.usuario.fincaId
  );

  if (!fincaId) {
    return { error: { status: 404, message: 'No hay una finca seleccionada o asignada al usuario' } };
  }

  const finca = await Finca.findByPk(fincaId);
  if (!finca) {
    return { error: { status: 404, message: 'Finca no encontrada' } };
  }

  const esPropietario = finca.propietarioId === req.usuario.id;
  const asignacion = await FincaUsuario.findOne({
    where: {
      fincaId: finca.id,
      usuarioId: req.usuario.id,
      activo: true,
    },
  });
  const esFincaDirectaLegacy = Number(req.usuario.fincaId) === Number(finca.id);

  if (!esPropietario && !asignacion && !esFincaDirectaLegacy) {
    return { error: { status: 403, message: 'No tienes acceso a esta finca' } };
  }

  return { finca, asignacion, esPropietario };
}

// Sincroniza automáticamente modoEquipo según si hay trabajadores activos en la finca
async function sincronizarModoEquipoFinca(finca) {
  const totalTrabajadoresActivos = await FincaUsuario.count({
    where: {
      fincaId: finca.id,
      rolEnFinca: 'trabajador',
      activo: true,
    },
  });

  const nuevoModo = totalTrabajadoresActivos > 0 ? 'con_trabajadores' : 'solo';
  if (finca.modoEquipo !== nuevoModo) {
    await finca.update({ modoEquipo: nuevoModo });
  }
}

// @desc    Listar tarjetas de fincas del usuario (tablero inicial estilo Lucidchart)
// @route   GET /api/fincas
// @access  Private
exports.listarFincas = async (req, res) => {
  try {
    const asignacionesActivas = await FincaUsuario.findAll({
      where: { usuarioId: req.usuario.id, activo: true },
      attributes: ['fincaId', 'rolEnFinca'],
    });

    const idsAsignados = asignacionesActivas.map((a) => a.fincaId);
    const rolPorFinca = new Map(asignacionesActivas.map((a) => [a.fincaId, a.rolEnFinca]));

    const condiciones = [{ propietarioId: req.usuario.id }];
    if (idsAsignados.length > 0) {
      condiciones.push({ id: { [Op.in]: idsAsignados } });
    }
    if (req.usuario.fincaId) {
      condiciones.push({ id: req.usuario.fincaId });
    }

    const fincas = await Finca.findAll({
      where: { [Op.or]: condiciones },
      include: [
        {
          model: Usuario,
          as: 'propietario',
          attributes: ['id', 'nombre', 'email'],
        },
      ],
      order: [['id', 'ASC']],
    });

    // Asegurar que el propietario tenga su fila en finca_usuarios si aún no existía (ej. Finca Lodana)
    for (const f of fincas) {
      if (f.propietarioId === req.usuario.id) {
        await FincaUsuario.findOrCreate({
          where: { fincaId: f.id, usuarioId: req.usuario.id },
          defaults: {
            rolEnFinca: 'administrador',
            activo: true,
          },
        });
      }
    }

    // Conteo seguro de miembros activos en memoria (evita error de comillas en GROUP BY de PostgreSQL)
    const fincaIds = fincas.map((f) => f.id);
    const miembrosActivos = fincaIds.length
      ? await FincaUsuario.findAll({
          where: { fincaId: { [Op.in]: fincaIds }, activo: true },
          attributes: ['fincaId'],
          raw: true,
        })
      : [];

    const conteoMap = new Map();
    for (const m of miembrosActivos) {
      const fId = Number(m.fincaId);
      conteoMap.set(fId, (conteoMap.get(fId) || 0) + 1);
    }

    const data = fincas.map((f) => {
      const json = f.toJSON();
      const esDueno = f.propietarioId === req.usuario.id;
      return {
        ...json,
        tienePerimetro: Boolean(f.poligonoPerimetro),
        totalMiembros: conteoMap.get(f.id) || 1,
        rolEnFinca: rolPorFinca.get(f.id) || (esDueno ? 'administrador' : 'trabajador'),
        esPropietario: esDueno,
      };
    });

    res.status(200).json({
      success: true,
      count: data.length,
      data,
    });
  } catch (error) {
    console.error('Error en listarFincas:', error);
    res.status(400).json({
      success: false,
      message: error.message,
    });
  }
};

// @desc    Crear una nueva finca / proyecto desde la tarjeta de creación
// @route   POST /api/fincas
// @access  Private/Admin
exports.crearFinca = async (req, res) => {
  try {
    if (req.usuario.tipo !== 'administrador') {
      return res.status(403).json({
        success: false,
        message: 'Solo un administrador puede crear nuevos proyectos de finca.',
      });
    }

    const {
      nombre,
      ubicacion,
      descripcion,
      modoEquipo,
      trabajadoresIds,
      poligonoPerimetro,
      establecerActiva,
    } = req.body;

    if (!nombre || !nombre.trim()) {
      return res.status(400).json({
        success: false,
        message: 'El nombre de la finca es obligatorio.',
      });
    }

    const listaTrabajadores = Array.isArray(trabajadoresIds)
      ? trabajadoresIds.map(Number).filter((id) => id && id !== req.usuario.id)
      : [];

    const modoFinal =
      modoEquipo === 'con_trabajadores' || listaTrabajadores.length > 0
        ? 'con_trabajadores'
        : 'solo';

    const nuevaFinca = await Finca.create({
      nombre: nombre.trim(),
      ubicacion: typeof ubicacion === 'string' && ubicacion.trim() ? ubicacion.trim() : null,
      descripcion: typeof descripcion === 'string' && descripcion.trim() ? descripcion.trim() : null,
      modoEquipo: modoFinal,
      poligonoPerimetro: poligonoPerimetro || null,
      propietarioId: req.usuario.id,
    });

    // Registrar al creador como administrador en finca_usuarios
    await FincaUsuario.findOrCreate({
      where: { fincaId: nuevaFinca.id, usuarioId: req.usuario.id },
      defaults: {
        rolEnFinca: 'administrador',
        activo: true,
      },
    });

    // Si eligió "con_trabajadores" y envió trabajadores iniciales, vincularlos ahora
    if (modoFinal === 'con_trabajadores' && listaTrabajadores.length > 0) {
      const usuariosValidos = await Usuario.findAll({
        where: { id: { [Op.in]: listaTrabajadores } },
        attributes: ['id'],
      });

      for (const u of usuariosValidos) {
        await FincaUsuario.findOrCreate({
          where: { fincaId: nuevaFinca.id, usuarioId: u.id },
          defaults: {
            rolEnFinca: 'trabajador',
            activo: true,
          },
        });
      }
    }

    if (!req.usuario.fincaId || establecerActiva) {
      await req.usuario.update({ fincaId: nuevaFinca.id });
    }

    res.status(201).json({
      success: true,
      message: 'Finca creada exitosamente',
      data: nuevaFinca,
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error.message,
    });
  }
};

// @desc    Actualizar detalles de la tarjeta/finca (renombrar, ubicación, descripción, modoEquipo)
// @route   PATCH /api/fincas/:id
// @access  Private/Admin
exports.actualizarDetallesFinca = async (req, res) => {
  try {
    if (req.usuario.tipo !== 'administrador') {
      return res.status(403).json({
        success: false,
        message: 'Solo un administrador puede editar los detalles de la finca.',
      });
    }

    const { finca, error } = await resolverFincaConAcceso(req, req.params.id);
    if (error) {
      return res.status(error.status).json({ success: false, message: error.message });
    }

    const { nombre, ubicacion, descripcion, modoEquipo } = req.body;
    const updates = {};

    if (typeof nombre === 'string' && nombre.trim()) {
      updates.nombre = nombre.trim();
    }
    if (ubicacion !== undefined) {
      updates.ubicacion = typeof ubicacion === 'string' && ubicacion.trim() ? ubicacion.trim() : null;
    }
    if (descripcion !== undefined) {
      updates.descripcion =
        typeof descripcion === 'string' && descripcion.trim() ? descripcion.trim() : null;
    }
    if (modoEquipo === 'solo' || modoEquipo === 'con_trabajadores') {
      updates.modoEquipo = modoEquipo;
    }

    await finca.update(updates);

    res.status(200).json({
      success: true,
      message: 'Detalles de la finca actualizados correctamente',
      data: finca,
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error.message,
    });
  }
};

// @desc    Duplicar una finca existente (estilo Lucidchart: copia estructura, perímetro y opcionalmente lotes)
// @route   POST /api/fincas/:id/duplicar
// @access  Private/Admin
exports.duplicarFinca = async (req, res) => {
  try {
    if (req.usuario.tipo !== 'administrador') {
      return res.status(403).json({
        success: false,
        message: 'Solo un administrador puede duplicar una finca.',
      });
    }

    const { finca, error } = await resolverFincaConAcceso(req, req.params.id);
    if (error) {
      return res.status(error.status).json({ success: false, message: error.message });
    }

    const {
      nombre,
      copiarLotes = true,
      copiarEquipo = false,
    } = req.body || {};

    const nombreCopia =
      typeof nombre === 'string' && nombre.trim() ? nombre.trim() : `${finca.nombre} (Copia)`;

    const fincaCopia = await Finca.create({
      nombre: nombreCopia,
      ubicacion: finca.ubicacion,
      descripcion: finca.descripcion,
      modoEquipo: copiarEquipo ? finca.modoEquipo : 'solo',
      poligonoPerimetro: finca.poligonoPerimetro,
      propietarioId: req.usuario.id,
    });

    await FincaUsuario.create({
      fincaId: fincaCopia.id,
      usuarioId: req.usuario.id,
      rolEnFinca: 'administrador',
      activo: true,
    });

    if (copiarLotes) {
      const lotesOriginales = await Lote.findAll({ where: { fincaId: finca.id } });
      for (const lote of lotesOriginales) {
        await Lote.create({
          nombre: lote.nombre,
          tipo: lote.tipo,
          geometria: lote.geometria,
          fincaId: fincaCopia.id,
          creadoPorId: req.usuario.id,
        });
      }
    }

    if (copiarEquipo) {
      const miembros = await FincaUsuario.findAll({
        where: {
          fincaId: finca.id,
          activo: true,
          usuarioId: { [Op.ne]: req.usuario.id },
        },
      });

      for (const m of miembros) {
        await FincaUsuario.findOrCreate({
          where: { fincaId: fincaCopia.id, usuarioId: m.usuarioId },
          defaults: {
            rolEnFinca: m.rolEnFinca,
            activo: true,
          },
        });
      }
      await sincronizarModoEquipoFinca(fincaCopia);
    }

    res.status(201).json({
      success: true,
      message: 'Copia de la finca creada exitosamente',
      data: fincaCopia,
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error.message,
    });
  }
};

// @desc    Eliminar una finca/tarjeta por completo (solo propietario administrador)
// @route   DELETE /api/fincas/:id
// @access  Private/Admin
exports.eliminarFinca = async (req, res) => {
  try {
    if (req.usuario.tipo !== 'administrador') {
      return res.status(403).json({
        success: false,
        message: 'Solo un administrador puede eliminar una finca.',
      });
    }

    const { finca, esPropietario, error } = await resolverFincaConAcceso(req, req.params.id);
    if (error) {
      return res.status(error.status).json({ success: false, message: error.message });
    }

    if (!esPropietario && Number(req.usuario.fincaId) !== Number(finca.id)) {
      return res.status(403).json({
        success: false,
        message: 'Solo el propietario de la finca puede eliminarla.',
      });
    }

    const fincaEliminadaId = finca.id;
    await finca.destroy();

    // Si era la fincaId legacy del usuario, reasignar a otra finca disponible o dejar en null
    if (Number(req.usuario.fincaId) === Number(fincaEliminadaId)) {
      const otraFinca = await Finca.findOne({
        where: { propietarioId: req.usuario.id },
        order: [['id', 'ASC']],
      });
      await req.usuario.update({ fincaId: otraFinca ? otraFinca.id : null });
    }

    res.status(200).json({
      success: true,
      message: 'Finca eliminada exitosamente',
      data: { id: fincaEliminadaId },
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error.message,
    });
  }
};

// @desc    Obtener datos completos al ingresar a una finca (?fincaId=)
// @route   GET /api/fincas/mi-finca
// @access  Private
exports.obtenerMiFinca = async (req, res) => {
  try {
    const { finca, error } = await resolverFincaConAcceso(req, req.query.fincaId);
    if (error) {
      return res.status(error.status).json({ success: false, message: error.message });
    }

    const fincaCompleta = await Finca.findByPk(finca.id, {
      include: [
        {
          model: Usuario,
          as: 'propietario',
          attributes: ['id', 'nombre', 'email'],
        },
        {
          model: Lote,
          as: 'lotes',
          include: [
            {
              model: Cultivo,
              as: 'cultivos',
              attributes: ['id', 'nombre', 'tipo', 'area', 'unidad', 'estado'],
            },
            {
              model: Ganado,
              as: 'ganado',
              attributes: ['id', 'identificacion', 'tipo', 'raza', 'especie', 'proposito'],
            },
          ],
        },
      ],
    });

    res.status(200).json({
      success: true,
      data: fincaCompleta,
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error.message,
    });
  }
};

// @desc    Actualizar el perímetro GeoJSON de la finca
// @route   PUT /api/fincas/mi-finca/perimetro
// @access  Private/Admin
exports.actualizarPerimetro = async (req, res) => {
  try {
    if (req.usuario.tipo !== 'administrador') {
      return res.status(403).json({
        success: false,
        message: 'Solo el Administrador tiene autorización para modificar el perímetro general de la finca.',
      });
    }

    const { poligonoPerimetro, nombre, fincaId } = req.body;

    if (!poligonoPerimetro) {
      return res.status(400).json({
        success: false,
        message: 'Debe proporcionar la geometría del polígono GeoJSON',
      });
    }

    const { finca, error } = await resolverFincaConAcceso(req, fincaId);
    if (error) {
      return res.status(error.status).json({ success: false, message: error.message });
    }

    await finca.update({
      poligonoPerimetro,
      ...(nombre ? { nombre } : {}),
    });

    await Registro.create({
      tipo: 'mantenimiento',
      categoria: 'Actualización de Perímetro',
      descripcion: `El administrador ${req.usuario.nombre} actualizó el perímetro general de la finca '${finca.nombre}'.`,
      fecha: new Date(),
      fincaId: finca.id,
      registradoPorId: req.usuario.id,
    });

    res.status(200).json({
      success: true,
      message: 'Perímetro general de la finca actualizado con éxito',
      data: finca,
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error.message,
    });
  }
};

// @desc    Eliminar mapa completo de la finca (perímetro y todos los lotes)
// @route   DELETE /api/fincas/mi-finca/mapa
// @access  Private/Admin
exports.eliminarMapaCompleto = async (req, res) => {
  try {
    if (req.usuario.tipo !== 'administrador') {
      return res.status(403).json({
        success: false,
        message: 'Solo el Administrador tiene autorización para reiniciar el mapa de la finca.',
      });
    }

    const { finca, error } = await resolverFincaConAcceso(
      req,
      req.query.fincaId || req.body?.fincaId
    );
    if (error) {
      return res.status(error.status).json({ success: false, message: error.message });
    }

    const lotes = await Lote.findAll({ where: { fincaId: finca.id } });
    const loteIds = lotes.map((l) => l.id);

    if (loteIds.length > 0) {
      await Cultivo.update({ loteId: null }, { where: { loteId: loteIds } });
      await Ganado.update({ loteId: null }, { where: { loteId: loteIds } });
      await Lote.destroy({ where: { fincaId: finca.id } });
    }

    await finca.update({ poligonoPerimetro: null });

    await Registro.create({
      tipo: 'mantenimiento',
      categoria: 'Reinicio de Mapa',
      descripcion: `El administrador ${req.usuario.nombre} eliminó el mapa completo (perímetro y ${loteIds.length} lotes) de la finca '${finca.nombre}' para empezar desde cero.`,
      fecha: new Date(),
      fincaId: finca.id,
      registradoPorId: req.usuario.id,
    });

    res.status(200).json({
      success: true,
      message: 'Mapa completo y lotes eliminados con éxito. Ahora puedes trazar desde cero.',
      data: finca,
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error.message,
    });
  }
};

// @desc    Listar usuarios asignados a una finca (solo visible al entrar a la finca)
// @route   GET /api/fincas/:id/usuarios
// @access  Private/Admin
exports.obtenerUsuariosFinca = async (req, res) => {
  try {
    const { finca, error } = await resolverFincaConAcceso(req, req.params.id);
    if (error) {
      return res.status(error.status).json({ success: false, message: error.message });
    }

    const asignaciones = await FincaUsuario.findAll({
      where: { fincaId: finca.id },
      include: [
        {
          model: Usuario,
          as: 'usuario',
          attributes: { exclude: ['password'] },
        },
      ],
      order: [['fechaAsignacion', 'DESC']],
    });

    res.status(200).json({
      success: true,
      count: asignaciones.length,
      data: asignaciones,
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error.message,
    });
  }
};

// @desc    Asignar o reactivar un trabajador en una finca (cambia automáticamente de 'solo' a 'con_trabajadores')
// @route   POST /api/fincas/:id/usuarios
// @access  Private/Admin
exports.asignarUsuarioFinca = async (req, res) => {
  try {
    if (req.usuario.tipo !== 'administrador') {
      return res.status(403).json({
        success: false,
        message: 'Solo el administrador puede asignar usuarios a una finca.',
      });
    }

    const { finca, error } = await resolverFincaConAcceso(req, req.params.id);
    if (error) {
      return res.status(error.status).json({ success: false, message: error.message });
    }

    const { usuarioId, rolEnFinca } = req.body;
    if (!usuarioId) {
      return res.status(400).json({
        success: false,
        message: 'Debe proporcionar usuarioId',
      });
    }

    const usuario = await Usuario.findByPk(usuarioId, {
      attributes: { exclude: ['password'] },
    });
    if (!usuario) {
      return res.status(404).json({
        success: false,
        message: 'Usuario no encontrado',
      });
    }

    const rolFinal = rolEnFinca === 'administrador' ? 'administrador' : 'trabajador';

    const [asignacion, creada] = await FincaUsuario.findOrCreate({
      where: { fincaId: finca.id, usuarioId: usuario.id },
      defaults: {
        rolEnFinca: rolFinal,
        activo: true,
      },
    });

    if (!creada) {
      await asignacion.update({
        rolEnFinca: rolFinal,
        activo: true,
      });
    }

    await sincronizarModoEquipoFinca(finca);

    res.status(creada ? 201 : 200).json({
      success: true,
      message: creada
        ? 'Usuario asignado a la finca exitosamente'
        : 'Asignación de usuario en la finca actualizada',
      data: {
        asignacion,
        usuario,
        modoEquipo: finca.modoEquipo,
      },
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error.message,
    });
  }
};

// @desc    Actualizar estado/rol o desasignar un trabajador de la finca
// @route   PATCH /api/fincas/:id/usuarios/:usuarioId
// @access  Private/Admin
exports.actualizarAsignacionFinca = async (req, res) => {
  try {
    if (req.usuario.tipo !== 'administrador') {
      return res.status(403).json({
        success: false,
        message: 'Solo el administrador puede modificar asignaciones de finca.',
      });
    }

    const { finca, error } = await resolverFincaConAcceso(req, req.params.id);
    if (error) {
      return res.status(error.status).json({ success: false, message: error.message });
    }

    const asignacion = await FincaUsuario.findOne({
      where: {
        fincaId: finca.id,
        usuarioId: req.params.usuarioId,
      },
    });

    if (!asignacion) {
      return res.status(404).json({
        success: false,
        message: 'Asignación no encontrada en esta finca',
      });
    }

    const updates = {};
    if (typeof req.body.activo === 'boolean') {
      updates.activo = req.body.activo;
    }
    if (req.body.rolEnFinca === 'administrador' || req.body.rolEnFinca === 'trabajador') {
      updates.rolEnFinca = req.body.rolEnFinca;
    }

    await asignacion.update(updates);
    await sincronizarModoEquipoFinca(finca);

    res.status(200).json({
      success: true,
      message: 'Asignación actualizada correctamente',
      data: {
        asignacion,
        modoEquipo: finca.modoEquipo,
      },
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error.message,
    });
  }
};