const { Op } = require('sequelize');
const { sequelize } = require('../config/database');
const { Finca, FincaUsuario, Usuario, Lote, Registro, Cultivo, Ganado } = require('../models');
const {
  calculatePolygonAreaSquareMeters,
  convertSquareMetersToArea,
  convertAreaToSquareMeters,
} = require('../utils/geoSpatial');

const UNIDADES_AREA_VALIDAS = ['metros', 'hectareas', 'kilometros'];
const MODOS_GESTION_VALIDOS = ['basico', 'avanzado'];
const normalizarUnidadArea = (unidad) =>
  UNIDADES_AREA_VALIDAS.includes(unidad) ? unidad : 'hectareas';

async function resolverFincaConAcceso(req, fincaIdSolicitada) {
  const rawId =
    fincaIdSolicitada ?? req.query?.fincaId ?? req.body?.fincaId ?? req.usuario?.fincaId;
  const fincaId = Number(rawId);

  if (!Number.isInteger(fincaId) || fincaId <= 0) {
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

async function sincronizarModoEquipoFinca(finca, transaction = null) {
  const totalTrabajadoresActivos = await FincaUsuario.count({
    where: {
      fincaId: finca.id,
      rolEnFinca: 'trabajador',
      activo: true,
    },
    ...(transaction ? { transaction } : {}),
  });

  const nuevoModo = totalTrabajadoresActivos > 0 ? 'con_trabajadores' : 'solo';
  if (finca.modoEquipo !== nuevoModo) {
    await finca.update({ modoEquipo: nuevoModo }, transaction ? { transaction } : {});
  }
}

exports.listarFincas = async (req, res) => {
  try {
    const asignacionesActivas = await FincaUsuario.findAll({
      where: { usuarioId: req.usuario.id, activo: true },
      attributes: ['fincaId', 'rolEnFinca', 'favorita'],
    });

    const idsAsignados = asignacionesActivas.map((a) => a.fincaId);
    const rolPorFinca = new Map(asignacionesActivas.map((a) => [a.fincaId, a.rolEnFinca]));
    const favoritaPorFinca = new Map(
      asignacionesActivas.map((a) => [Number(a.fincaId), Boolean(a.favorita)])
    );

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

    const data = fincas
      .map((f) => {
        const json = f.toJSON();
        const esDueno = f.propietarioId === req.usuario.id;
        return {
          ...json,
          tienePerimetro: Boolean(f.poligonoPerimetro),
          totalMiembros: conteoMap.get(f.id) || 1,
          rolEnFinca: rolPorFinca.get(f.id) || (esDueno ? 'administrador' : 'trabajador'),
          esPropietario: esDueno,
          favorita: Boolean(favoritaPorFinca.get(Number(f.id))),
        };
      })
      .sort((a, b) => {
        const diffFav = Number(Boolean(b.favorita)) - Number(Boolean(a.favorita));
        if (diffFav !== 0) return diffFav;
        return Number(a.id) - Number(b.id);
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

exports.crearFinca = async (req, res) => {
  const transaction = await sequelize.transaction();
  try {
    if (req.usuario.tipo !== 'administrador') {
      await transaction.rollback();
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
      modoGestion,
      areaTotal,
      unidadArea,
      loteInicial,
      lotesIniciales,
    } = req.body;

    if (!nombre || !nombre.trim()) {
      await transaction.rollback();
      return res.status(400).json({
        success: false,
        message: 'El nombre de la finca es obligatorio.',
      });
    }

    if (modoGestion !== undefined && !MODOS_GESTION_VALIDOS.includes(modoGestion)) {
      await transaction.rollback();
      return res.status(400).json({
        success: false,
        message: "El modo de gestión debe ser 'basico' o 'avanzado'.",
      });
    }

    const modoGestionFinal = modoGestion === 'basico' ? 'basico' : 'avanzado';
    const unidadAreaFinal = normalizarUnidadArea(unidadArea);

    let areaTotalFinal = null;
    let lotesBasicosACrear = [];

    if (modoGestionFinal === 'basico') {
      const areaNum = Number(areaTotal);
      if (!Number.isFinite(areaNum) || areaNum <= 0) {
        await transaction.rollback();
        return res.status(400).json({
          success: false,
          message: 'En Modo Básico debes ingresar un tamaño total de finca válido mayor a 0.',
        });
      }
      areaTotalFinal = areaNum;

      const entradaLotes =
        Array.isArray(lotesIniciales) && lotesIniciales.length > 0
          ? lotesIniciales
          : loteInicial
            ? [loteInicial]
            : [];

      if (entradaLotes.length === 0) {
        await transaction.rollback();
        return res.status(400).json({
          success: false,
          message: 'En Modo Básico debes crear al menos un lote inicial con su medida estimada.',
        });
      }

      let sumaLotesM2 = 0;
      for (const item of entradaLotes) {
        const nombreLote = typeof item?.nombre === 'string' ? item.nombre.trim() : '';
        const tipoLote = item?.tipo;
        const areaLoteNum = Number(item?.area);
        const unidadLote = normalizarUnidadArea(item?.unidad || unidadAreaFinal);

        if (!nombreLote) {
          await transaction.rollback();
          return res.status(400).json({
            success: false,
            message: 'Cada lote inicial debe tener un nombre válido.',
          });
        }
        if (!['agricultura', 'ganaderia'].includes(tipoLote)) {
          await transaction.rollback();
          return res.status(400).json({
            success: false,
            message: "El tipo de lote inicial debe ser 'agricultura' o 'ganaderia'.",
          });
        }
        if (!Number.isFinite(areaLoteNum) || areaLoteNum <= 0) {
          await transaction.rollback();
          return res.status(400).json({
            success: false,
            message: `El lote '${nombreLote}' debe tener una medida estimada mayor a 0.`,
          });
        }

        sumaLotesM2 += convertAreaToSquareMeters(areaLoteNum, unidadLote);
        lotesBasicosACrear.push({
          nombre: nombreLote,
          tipo: tipoLote,
          area: areaLoteNum,
          unidad: unidadLote,
        });
      }

      const fincaAreaM2 = convertAreaToSquareMeters(areaTotalFinal, unidadAreaFinal);
      if (sumaLotesM2 > fincaAreaM2 + 1e-3) {
        await transaction.rollback();
        return res.status(400).json({
          success: false,
          message: 'La suma de las medidas de los lotes iniciales supera el tamaño total de la finca.',
        });
      }
    } else if (poligonoPerimetro) {
      const areaM2 = calculatePolygonAreaSquareMeters(poligonoPerimetro);
      if (areaM2 > 0) {
        areaTotalFinal = convertSquareMetersToArea(areaM2, unidadAreaFinal);
      }
    }

    const listaTrabajadores = Array.isArray(trabajadoresIds)
      ? trabajadoresIds.map(Number).filter((id) => id && id !== req.usuario.id)
      : [];

    const modoFinal =
      modoEquipo === 'con_trabajadores' || listaTrabajadores.length > 0
        ? 'con_trabajadores'
        : 'solo';

    const nuevaFinca = await Finca.create(
      {
        nombre: nombre.trim(),
        ubicacion: typeof ubicacion === 'string' && ubicacion.trim() ? ubicacion.trim() : null,
        descripcion: typeof descripcion === 'string' && descripcion.trim() ? descripcion.trim() : null,
        modoEquipo: modoFinal,
        modoGestion: modoGestionFinal,
        areaTotal: areaTotalFinal,
        unidadArea: unidadAreaFinal,
        poligonoPerimetro: modoGestionFinal === 'avanzado' ? poligonoPerimetro || null : null,
        propietarioId: req.usuario.id,
      },
      { transaction }
    );

    for (const loteItem of lotesBasicosACrear) {
      const loteCreado = await Lote.create(
        {
          nombre: loteItem.nombre,
          tipo: loteItem.tipo,
          geometria: null,
          area: loteItem.area,
          unidad: loteItem.unidad,
          fincaId: nuevaFinca.id,
          creadoPorId: req.usuario.id,
        },
        { transaction }
      );

      await Registro.create(
        {
          tipo: 'lote',
          categoria: 'Creación de Lote',
          descripcion: `El usuario ${req.usuario.nombre} (Rol: administrador) creó el lote '${loteCreado.nombre}' asignado a la rama de ${loteCreado.tipo} en la finca '${nuevaFinca.nombre}'.`,
          fecha: new Date(),
          fincaId: nuevaFinca.id,
          loteId: loteCreado.id,
          registradoPorId: req.usuario.id,
        },
        { transaction }
      );
    }

    await FincaUsuario.findOrCreate({
      where: { fincaId: nuevaFinca.id, usuarioId: req.usuario.id },
      defaults: {
        rolEnFinca: 'administrador',
        activo: true,
      },
      transaction,
    });

    if (modoFinal === 'con_trabajadores' && listaTrabajadores.length > 0) {
      const usuariosValidos = await Usuario.findAll({
        where: { id: { [Op.in]: listaTrabajadores } },
        attributes: ['id'],
        transaction,
      });

      for (const u of usuariosValidos) {
        await FincaUsuario.findOrCreate({
          where: { fincaId: nuevaFinca.id, usuarioId: u.id },
          defaults: {
            rolEnFinca: 'trabajador',
            activo: true,
          },
          transaction,
        });
      }
    }

    if (!req.usuario.fincaId || establecerActiva) {
      await req.usuario.update({ fincaId: nuevaFinca.id }, { transaction });
    }

    await transaction.commit();

    res.status(201).json({
      success: true,
      message: 'Finca creada exitosamente',
      data: nuevaFinca,
    });
  } catch (error) {
    if (transaction && !transaction.finished) {
      await transaction.rollback();
    }
    res.status(400).json({
      success: false,
      message: error.message,
    });
  }
};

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

    const { nombre, ubicacion, descripcion, modoEquipo, modoGestion, areaTotal, unidadArea } = req.body;

    if (modoGestion !== undefined && modoGestion !== finca.modoGestion) {
      return res.status(400).json({
        success: false,
        message: 'El modo de gestión de una finca es permanente y no puede cambiarse después de creada.',
      });
    }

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

    if (areaTotal !== undefined || unidadArea !== undefined) {
      const unidadDestino =
        unidadArea !== undefined
          ? normalizarUnidadArea(unidadArea)
          : finca.unidadArea || 'hectareas';

      if (finca.modoGestion === 'basico') {
        const nuevoAreaNum =
          areaTotal !== undefined
            ? Number(areaTotal)
            : convertSquareMetersToArea(
                convertAreaToSquareMeters(finca.areaTotal, finca.unidadArea || 'hectareas'),
                unidadDestino
              );

        if (!Number.isFinite(nuevoAreaNum) || nuevoAreaNum <= 0) {
          return res.status(400).json({
            success: false,
            message: 'El tamaño total de la finca debe ser un número mayor a 0.',
          });
        }

        const nuevoTotalM2 = convertAreaToSquareMeters(nuevoAreaNum, unidadDestino);
        const lotesActuales = await Lote.findAll({ where: { fincaId: finca.id } });
        const ocupadoM2 = lotesActuales.reduce((acc, l) => {
          const areaLote = Number(l.area);
          if (Number.isFinite(areaLote) && areaLote > 0) {
            return acc + convertAreaToSquareMeters(areaLote, l.unidad || 'hectareas');
          }
          return acc + calculatePolygonAreaSquareMeters(l.geometria);
        }, 0);

        if (nuevoTotalM2 + 1e-3 < ocupadoM2) {
          return res.status(400).json({
            success: false,
            message:
              'El nuevo tamaño total no puede ser menor al espacio ya ocupado por los lotes registrados.',
          });
        }

        updates.areaTotal = nuevoAreaNum;
        updates.unidadArea = unidadDestino;
      } else {
        updates.unidadArea = unidadDestino;
        const perimetroM2 = finca.poligonoPerimetro
          ? calculatePolygonAreaSquareMeters(finca.poligonoPerimetro)
          : 0;
        if (perimetroM2 > 0) {
          updates.areaTotal = convertSquareMetersToArea(perimetroM2, unidadDestino);
        }
      }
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

exports.duplicarFinca = async (req, res) => {
  const transaction = await sequelize.transaction();
  try {
    if (req.usuario.tipo !== 'administrador') {
      await transaction.rollback();
      return res.status(403).json({
        success: false,
        message: 'Solo un administrador puede duplicar una finca.',
      });
    }

    const { finca, error } = await resolverFincaConAcceso(req, req.params.id);
    if (error) {
      await transaction.rollback();
      return res.status(error.status).json({ success: false, message: error.message });
    }

    const {
      nombre,
      copiarLotes = true,
      copiarEquipo = false,
    } = req.body || {};

    const nombreCopia =
      typeof nombre === 'string' && nombre.trim() ? nombre.trim() : `${finca.nombre} (Copia)`;

    const fincaCopia = await Finca.create(
      {
        nombre: nombreCopia,
        ubicacion: finca.ubicacion,
        descripcion: finca.descripcion,
        modoEquipo: copiarEquipo ? finca.modoEquipo : 'solo',
        modoGestion: finca.modoGestion || 'avanzado',
        areaTotal: finca.areaTotal,
        unidadArea: finca.unidadArea || 'hectareas',
        poligonoPerimetro: finca.poligonoPerimetro,
        propietarioId: req.usuario.id,
      },
      { transaction }
    );

    await FincaUsuario.create(
      {
        fincaId: fincaCopia.id,
        usuarioId: req.usuario.id,
        rolEnFinca: 'administrador',
        activo: true,
      },
      { transaction }
    );

    if (copiarLotes) {
      const lotesOriginales = await Lote.findAll({
        where: { fincaId: finca.id },
        transaction,
      });
      for (const lote of lotesOriginales) {
        await Lote.create(
          {
            nombre: lote.nombre,
            tipo: lote.tipo,
            geometria: lote.geometria,
            area: lote.area,
            unidad: lote.unidad || 'hectareas',
            fincaId: fincaCopia.id,
            creadoPorId: req.usuario.id,
          },
          { transaction }
        );
      }
    }

    if (copiarEquipo) {
      const miembros = await FincaUsuario.findAll({
        where: {
          fincaId: finca.id,
          activo: true,
          usuarioId: { [Op.ne]: req.usuario.id },
        },
        transaction,
      });

      for (const m of miembros) {
        await FincaUsuario.findOrCreate({
          where: { fincaId: fincaCopia.id, usuarioId: m.usuarioId },
          defaults: {
            rolEnFinca: m.rolEnFinca,
            activo: true,
          },
          transaction,
        });
      }
      await sincronizarModoEquipoFinca(fincaCopia, transaction);
    }

    await transaction.commit();

    res.status(201).json({
      success: true,
      message: 'Copia de la finca creada exitosamente',
      data: fincaCopia,
    });
  } catch (error) {
    if (transaction && !transaction.finished) {
      await transaction.rollback();
    }
    res.status(400).json({
      success: false,
      message: error.message,
    });
  }
};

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

    if (finca.modoGestion === 'basico') {
      return res.status(400).json({
        success: false,
        message: 'Esta finca opera en Modo Básico y no utiliza trazado de coordenadas en mapa.',
      });
    }

    const perimetroM2 = calculatePolygonAreaSquareMeters(poligonoPerimetro);
    const unidadFinca = finca.unidadArea || 'hectareas';

    await finca.update({
      poligonoPerimetro,
      ...(perimetroM2 > 0 ? { areaTotal: convertSquareMetersToArea(perimetroM2, unidadFinca) } : {}),
      ...(typeof nombre === 'string' && nombre.trim() && !/^\d+$/.test(nombre.trim())
        ? { nombre: nombre.trim() }
        : {}),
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

exports.eliminarMapaCompleto = async (req, res) => {
  const transaction = await sequelize.transaction();
  try {
    if (req.usuario.tipo !== 'administrador') {
      await transaction.rollback();
      return res.status(403).json({
        success: false,
        message: 'Solo el Administrador tiene autorización para reiniciar el mapa de la finca.',
      });
    }

    const { finca, error } = await resolverFincaConAcceso(
      req,
      req.query?.fincaId || req.body?.fincaId
    );
    if (error) {
      await transaction.rollback();
      return res.status(error.status).json({ success: false, message: error.message });
    }

    const lotes = await Lote.findAll({
      where: { fincaId: finca.id },
      transaction,
    });
    const loteIds = lotes.map((l) => l.id);

    if (loteIds.length > 0) {
      await Cultivo.update({ loteId: null }, { where: { loteId: loteIds }, transaction });
      await Ganado.update({ loteId: null }, { where: { loteId: loteIds }, transaction });
      await Lote.destroy({ where: { fincaId: finca.id }, transaction });
    }

    await finca.update({ poligonoPerimetro: null }, { transaction });

    await Registro.create(
      {
        tipo: 'mantenimiento',
        categoria: 'Reinicio de Mapa',
        descripcion: `El administrador ${req.usuario.nombre} eliminó el mapa completo (perímetro y ${loteIds.length} lotes) de la finca '${finca.nombre}' para empezar desde cero.`,
        fecha: new Date(),
        fincaId: finca.id,
        registradoPorId: req.usuario.id,
      },
      { transaction }
    );

    await transaction.commit();

    res.status(200).json({
      success: true,
      message: 'Mapa completo y lotes eliminados con éxito. Ahora puedes trazar desde cero.',
      data: finca,
    });
  } catch (error) {
    if (transaction && !transaction.finished) {
      await transaction.rollback();
    }
    res.status(400).json({
      success: false,
      message: error.message,
    });
  }
};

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

exports.toggleFavoritaFinca = async (req, res) => {
  try {
    const { finca, esPropietario, error } = await resolverFincaConAcceso(req, req.params.id);
    if (error) {
      return res.status(error.status).json({ success: false, message: error.message });
    }

    const rolDefault =
      esPropietario || req.usuario.tipo === 'administrador' ? 'administrador' : 'trabajador';

    const favoritaInicial = typeof req.body?.favorita === 'boolean' ? req.body.favorita : true;

    const [asignacion, creada] = await FincaUsuario.findOrCreate({
      where: {
        fincaId: finca.id,
        usuarioId: req.usuario.id,
      },
      defaults: {
        rolEnFinca: rolDefault,
        activo: true,
        favorita: favoritaInicial,
      },
    });

    const nuevoEstado =
      typeof req.body?.favorita === 'boolean'
        ? req.body.favorita
        : creada
          ? Boolean(asignacion.favorita)
          : !Boolean(asignacion.favorita);

    if (!creada && (Boolean(asignacion.favorita) !== nuevoEstado || !asignacion.activo)) {
      await asignacion.update({ favorita: nuevoEstado, activo: true });
    }

    res.status(200).json({
      success: true,
      message: nuevoEstado
        ? `Finca '${finca.nombre}' marcada como favorita`
        : `Finca '${finca.nombre}' quitada de favoritos`,
      data: {
        fincaId: finca.id,
        favorita: nuevoEstado,
      },
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error.message,
    });
  }
};