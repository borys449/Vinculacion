const { Lote, Usuario, Registro, Cultivo, Ganado, Finca, ConsumoLote } = require('../models');
const {
  clampAndAdaptPolygonToFincaAndLotes,
  extractPolygonCoordinates,
  calculatePolygonAreaSquareMeters,
  convertSquareMetersToArea,
  convertAreaToSquareMeters,
} = require('../utils/geoSpatial');

const UNIDADES_AREA_VALIDAS = ['metros', 'hectareas', 'kilometros'];
const normalizarUnidadArea = (unidad) =>
  UNIDADES_AREA_VALIDAS.includes(unidad) ? unidad : 'hectareas';

const obtenerAreaLoteM2 = (lote) => {
  const polyM2 = lote?.geometria ? calculatePolygonAreaSquareMeters(lote.geometria) : 0;
  if (polyM2 > 0) return polyM2;
  const areaNum = Number(lote?.area);
  if (Number.isFinite(areaNum) && areaNum > 0) {
    return convertAreaToSquareMeters(areaNum, lote.unidad || 'hectareas');
  }
  return 0;
};

const resolverFincaId = (req) => {
  const desdeReq =
    req?.query?.fincaId ??
    req?.body?.fincaId ??
    req?.headers?.['x-finca-id'];
  if (desdeReq !== undefined && desdeReq !== null && String(desdeReq).trim() !== '') {
    const parsed = Number(desdeReq);
    if (!Number.isNaN(parsed) && parsed > 0) return parsed;
  }
  return req?.usuario && req.usuario.fincaId ? Number(req.usuario.fincaId) : null;
};

const puedeGestionarRama = (usuario, tipoLote) => {
  if (usuario.tipo === 'administrador') return true;
  if (usuario.area === 'cultivos' && tipoLote === 'agricultura') return true;
  if (usuario.area === 'ganaderia' && tipoLote === 'ganaderia') return true;
  return false;
};

exports.obtenerLotes = async (req, res) => {
  try {
    const fincaId = resolverFincaId(req);
    const lotes = await Lote.findAll({
      where: fincaId ? { fincaId } : {},
      include: [
        {
          model: Usuario,
          as: 'creadoPor',
          attributes: ['id', 'nombre', 'tipo', 'area']
        },
        {
          model: Cultivo,
          as: 'cultivos',
          attributes: ['id', 'nombre', 'tipo', 'area', 'unidad', 'estado']
        },
        {
          model: Ganado,
          as: 'ganado',
          attributes: ['id', 'identificacion', 'tipo', 'raza', 'especie', 'proposito']
        }
      ],
      order: [['fechaRegistro', 'ASC']]
    });

    res.status(200).json({
      success: true,
      count: lotes.length,
      data: lotes
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error.message
    });
  }
};

exports.obtenerLote = async (req, res) => {
  try {
    const fincaId = resolverFincaId(req);
    const lote = await Lote.findOne({
      where: {
        id: req.params.id,
        ...(fincaId ? { fincaId } : {}),
      },
      include: [
        {
          model: Usuario,
          as: 'creadoPor',
          attributes: ['id', 'nombre', 'tipo', 'area']
        },
        {
          model: Cultivo,
          as: 'cultivos',
          attributes: ['id', 'nombre', 'tipo', 'area', 'unidad', 'estado']
        },
        {
          model: Ganado,
          as: 'ganado',
          attributes: ['id', 'identificacion', 'tipo', 'raza', 'especie', 'proposito']
        }
      ]
    });

    if (!lote) {
      return res.status(404).json({
        success: false,
        message: 'Lote no encontrado en esta finca'
      });
    }

    res.status(200).json({
      success: true,
      data: lote
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error.message
    });
  }
};

exports.crearLote = async (req, res) => {
  try {
    const { nombre, tipo, geometria, area, unidad } = req.body;

    if (!nombre || !tipo) {
      return res.status(400).json({
        success: false,
        message: 'Nombre y tipo de rama (agricultura/ganaderia) son obligatorios.'
      });
    }

    if (!['agricultura', 'ganaderia'].includes(tipo)) {
      return res.status(400).json({
        success: false,
        message: "El tipo de lote debe ser 'agricultura' o 'ganaderia'."
      });
    }

    if (!puedeGestionarRama(req.usuario, tipo)) {
      return res.status(403).json({
        success: false,
        message: `Acción denegada: Su rol/área (${req.usuario.area || req.usuario.tipo}) no tiene permisos para crear lotes de ${tipo}.`
      });
    }

    const fincaIdObjetivo = resolverFincaId(req);
    const finca =
      fincaIdObjetivo && Finca && typeof Finca.findByPk === 'function'
        ? await Finca.findByPk(fincaIdObjetivo)
        : null;
    const nombreFinca = finca?.nombre || null;
    const esModoBasico = finca?.modoGestion === 'basico';

    let geometriaFinal = geometria || null;
    let unidadFinal = normalizarUnidadArea(unidad || finca?.unidadArea || 'hectareas');
    let areaFinal = null;

    if (esModoBasico) {
      const areaNum = Number(area);
      if (!Number.isFinite(areaNum) || areaNum <= 0) {
        return res.status(400).json({
          success: false,
          message: 'En Modo Básico debes indicar el tamaño estimado del lote (mayor a 0).'
        });
      }

      const fincaAreaM2 = convertAreaToSquareMeters(
        finca.areaTotal,
        finca.unidadArea || 'hectareas'
      );
      const lotesExistentes = await Lote.findAll({ where: { fincaId: fincaIdObjetivo } });
      const ocupadoM2 = lotesExistentes.reduce((acc, l) => acc + obtenerAreaLoteM2(l), 0);
      const nuevoLoteM2 = convertAreaToSquareMeters(areaNum, unidadFinal);

      if (fincaAreaM2 > 0 && ocupadoM2 + nuevoLoteM2 > fincaAreaM2 + 1e-3) {
        const disponibleEnUnidadFinca = convertSquareMetersToArea(
          Math.max(0, fincaAreaM2 - ocupadoM2),
          finca.unidadArea || 'hectareas'
        );
        return res.status(400).json({
          success: false,
          message: `El lote supera el espacio disponible de la finca (${disponibleEnUnidadFinca} ${finca.unidadArea || 'hectareas'} disponibles). Amplía el tamaño de la finca o reduce el lote.`
        });
      }

      geometriaFinal = null;
      areaFinal = areaNum;
    } else {
      if (!geometria) {
        return res.status(400).json({
          success: false,
          message: 'Nombre, tipo de rama (agricultura/ganaderia) y geometría GeoJSON son obligatorios.'
        });
      }

      if (fincaIdObjetivo) {
        const fincaCoords = finca ? extractPolygonCoordinates(finca.poligonoPerimetro) : null;
        const lotesExistentes = await Lote.findAll({ where: { fincaId: fincaIdObjetivo } });

        const rawCoords = extractPolygonCoordinates(geometria);
        if (rawCoords) {
          const adaptedCoords = clampAndAdaptPolygonToFincaAndLotes(rawCoords, fincaCoords, lotesExistentes);
          geometriaFinal = {
            type: 'Feature',
            properties: (geometria && geometria.properties) || {},
            geometry: {
              type: 'Polygon',
              coordinates: [adaptedCoords]
            }
          };
        }
      }

      const areaCalculadaM2 = calculatePolygonAreaSquareMeters(geometriaFinal);
      if (areaCalculadaM2 > 0) {
        areaFinal = convertSquareMetersToArea(areaCalculadaM2, unidadFinal);
      } else if (Number.isFinite(Number(area)) && Number(area) > 0) {
        areaFinal = Number(area);
      }
    }

    const nuevoLote = await Lote.create({
      nombre,
      tipo,
      geometria: geometriaFinal,
      area: areaFinal,
      unidad: unidadFinal,
      fincaId: fincaIdObjetivo,
      creadoPorId: req.usuario.id
    });

    const rolInfo = req.usuario.tipo === 'administrador'
      ? 'Rol: administrador'
      : `Rol: ${req.usuario.tipo}, Área: ${req.usuario.area}`;

    const sufijoFinca = nombreFinca ? ` en la finca '${nombreFinca}'` : '';
    await Registro.create({
      tipo: 'lote',
      categoria: 'Creación de Lote',
      descripcion: `El usuario ${req.usuario.nombre} (${rolInfo}) creó el lote '${nuevoLote.nombre}' asignado a la rama de ${nuevoLote.tipo}${sufijoFinca}.`,
      fecha: new Date(),
      fincaId: fincaIdObjetivo,
      loteId: nuevoLote.id,
      registradoPorId: req.usuario.id
    });

    res.status(201).json({
      success: true,
      message: 'Lote creado exitosamente y registrado en la bitácora',
      data: nuevoLote
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error.message
    });
  }
};

exports.actualizarLote = async (req, res) => {
  try {
    const fincaIdReq = resolverFincaId(req);
    let lote = await Lote.findOne({
      where: {
        id: req.params.id,
        ...(fincaIdReq ? { fincaId: fincaIdReq } : {}),
      }
    });

    if (!lote && req.usuario.tipo === 'administrador') {
      lote = await Lote.findByPk(req.params.id);
    }

    if (!lote) {
      return res.status(404).json({
        success: false,
        message: 'Lote no encontrado'
      });
    }

    if (!puedeGestionarRama(req.usuario, lote.tipo)) {
      return res.status(403).json({
        success: false,
        message: `Acción denegada: Solo los operadores de la rama ${lote.tipo} o el Administrador pueden modificar este lote.`
      });
    }

    if (req.body.tipo && req.body.tipo !== lote.tipo && !puedeGestionarRama(req.usuario, req.body.tipo)) {
      return res.status(403).json({
        success: false,
        message: `No tiene permiso para cambiar el lote a la rama ${req.body.tipo}.`
      });
    }

    const fincaIdEfectivo = lote.fincaId || fincaIdReq || req.usuario.fincaId;
    let nombreFinca = null;

    if (fincaIdEfectivo && Finca && typeof Finca.findByPk === 'function') {
      const finca = await Finca.findByPk(fincaIdEfectivo);
      nombreFinca = finca?.nombre || null;

      if (finca?.modoGestion === 'basico') {
        const unidadAnterior = normalizarUnidadArea(lote.unidad || finca.unidadArea || 'hectareas');
        const unidadObjetivo = normalizarUnidadArea(
          req.body.unidad || unidadAnterior
        );
        const areaAnteriorNum = Number(lote.area);
        const areaObjetivo =
          req.body.area !== undefined
            ? Number(req.body.area)
            : Number.isFinite(areaAnteriorNum) && areaAnteriorNum > 0
              ? convertSquareMetersToArea(
                  convertAreaToSquareMeters(areaAnteriorNum, unidadAnterior),
                  unidadObjetivo
                )
              : NaN;

        if (!Number.isFinite(areaObjetivo) || areaObjetivo <= 0) {
          return res.status(400).json({
            success: false,
            message: 'En Modo Básico la medida estimada del lote debe ser mayor a 0.'
          });
        }

        const fincaAreaM2 = convertAreaToSquareMeters(
          finca.areaTotal,
          finca.unidadArea || 'hectareas'
        );
        const lotesExistentes = await Lote.findAll({ where: { fincaId: fincaIdEfectivo } });
        const ocupadoOtrosM2 = lotesExistentes
          .filter((item) => Number(item.id) !== Number(lote.id))
          .reduce((acc, item) => acc + obtenerAreaLoteM2(item), 0);
        const nuevoLoteM2 = convertAreaToSquareMeters(areaObjetivo, unidadObjetivo);

        if (fincaAreaM2 > 0 && ocupadoOtrosM2 + nuevoLoteM2 > fincaAreaM2 + 1e-3) {
          return res.status(400).json({
            success: false,
            message: 'La actualización supera el espacio disponible de la finca. Amplía la finca o reduce el lote.'
          });
        }

        req.body.area = areaObjetivo;
        req.body.unidad = unidadObjetivo;
        delete req.body.geometria;
      } else if (req.body.geometria) {
        const fincaCoords = finca ? extractPolygonCoordinates(finca.poligonoPerimetro) : null;
        const lotesExistentes = await Lote.findAll({ where: { fincaId: fincaIdEfectivo } });
        const rawCoords = extractPolygonCoordinates(req.body.geometria);
        if (rawCoords) {
          const adaptedCoords = clampAndAdaptPolygonToFincaAndLotes(rawCoords, fincaCoords, lotesExistentes, lote.id);
          req.body.geometria = {
            type: 'Feature',
            properties: (req.body.geometria && req.body.geometria.properties) || {},
            geometry: {
              type: 'Polygon',
              coordinates: [adaptedCoords]
            }
          };
        }
        const unidadDest = normalizarUnidadArea(
          req.body.unidad || lote.unidad || finca?.unidadArea || 'hectareas'
        );
        const areaCalcM2 = calculatePolygonAreaSquareMeters(req.body.geometria);
        if (areaCalcM2 > 0) {
          req.body.area = convertSquareMetersToArea(areaCalcM2, unidadDest);
          req.body.unidad = unidadDest;
        }
      } else if (req.body.unidad !== undefined) {
        const unidadDest = normalizarUnidadArea(req.body.unidad);
        const baseM2 = obtenerAreaLoteM2(lote);
        if (baseM2 > 0) {
          req.body.area = convertSquareMetersToArea(baseM2, unidadDest);
        }
        req.body.unidad = unidadDest;
      }
    }

    const datosAnteriores = `${lote.nombre} (${lote.tipo})`;
    await lote.update(req.body);
    await lote.reload();

    const rolInfo = req.usuario.tipo === 'administrador'
      ? 'Rol: administrador'
      : `Rol: ${req.usuario.tipo}, Área: ${req.usuario.area}`;

    const sufijoFinca = nombreFinca ? ` en la finca '${nombreFinca}'` : '';
    await Registro.create({
      tipo: 'lote',
      categoria: 'Actualización de Lote',
      descripcion: `El usuario ${req.usuario.nombre} (${rolInfo}) actualizó el lote '${lote.nombre}' (${lote.tipo})${sufijoFinca}. Estado previo: ${datosAnteriores}.`,
      fecha: new Date(),
      fincaId: fincaIdEfectivo,
      loteId: lote.id,
      registradoPorId: req.usuario.id
    });

    res.status(200).json({
      success: true,
      message: 'Lote actualizado exitosamente y registrado en bitácora',
      data: lote
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error.message
    });
  }
};

exports.eliminarLote = async (req, res) => {
  try {
    const fincaIdReq = resolverFincaId(req);
    let lote = await Lote.findOne({
      where: {
        id: req.params.id,
        ...(fincaIdReq ? { fincaId: fincaIdReq } : {}),
      }
    });

    if (!lote && req.usuario.tipo === 'administrador') {
      lote = await Lote.findByPk(req.params.id);
    }

    if (!lote) {
      return res.status(404).json({
        success: false,
        message: 'Lote no encontrado'
      });
    }

    if (!puedeGestionarRama(req.usuario, lote.tipo)) {
      return res.status(403).json({
        success: false,
        message: `Acción denegada: Solo los operadores de la rama ${lote.tipo} o el Administrador pueden eliminar este lote.`
      });
    }

    const nombreLote = lote.nombre;
    const tipoLote = lote.tipo;
    const idLote = lote.id;
    const fincaIdEfectivo = lote.fincaId || fincaIdReq || req.usuario.fincaId;
    let nombreFinca = null;
    if (fincaIdEfectivo && Finca && typeof Finca.findByPk === 'function') {
      try {
        const finca = await Finca.findByPk(fincaIdEfectivo);
        nombreFinca = finca?.nombre || null;
      } catch (e) {}
    }

    if (Cultivo && typeof Cultivo.update === 'function') {
      try {
        await Cultivo.update({ loteId: null }, { where: { loteId: idLote } });
      } catch (e) {
        console.warn('Aviso al desvincular cultivos del lote:', e.message);
      }
    }

    if (Ganado && typeof Ganado.update === 'function') {
      try {
        await Ganado.update({ loteId: null }, { where: { loteId: idLote } });
      } catch (e) {
        console.warn('Aviso al desvincular ganado del lote:', e.message);
      }
    }

    if (Registro && typeof Registro.update === 'function') {
      try {
        await Registro.update({ loteId: null }, { where: { loteId: idLote } });
      } catch (e) {
        console.warn('Aviso al desvincular registros del lote:', e.message);
      }
    }

    if (ConsumoLote && typeof ConsumoLote.update === 'function') {
      try {
        await ConsumoLote.update({ loteId: null }, { where: { loteId: idLote } });
      } catch (e) {
        console.warn('Aviso al desvincular consumos del lote:', e.message);
      }
    }

    await lote.destroy();

    const rolInfo = req.usuario.tipo === 'administrador'
      ? 'Rol: administrador'
      : `Rol: ${req.usuario.tipo}, Área: ${req.usuario.area}`;

    const sufijoFinca = nombreFinca ? ` en la finca '${nombreFinca}'` : '';
    await Registro.create({
      tipo: 'lote',
      categoria: 'Eliminación de Lote',
      descripcion: `El usuario ${req.usuario.nombre} (${rolInfo}) eliminó el lote '${nombreLote}' de la rama ${tipoLote}${sufijoFinca}.`,
      fecha: new Date(),
      fincaId: fincaIdEfectivo,
      registradoPorId: req.usuario.id
    });

    res.status(200).json({
      success: true,
      message: 'Lote eliminado exitosamente y registrado en bitácora',
      data: {}
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error.message
    });
  }
};
