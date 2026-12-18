const { Cultivo, CultivoImagen, Lote, Registro } = require('../models');
const { saveCultivoImage, getCultivoImagePath } = require('../utils/cultivoImage');
const fs = require('node:fs/promises');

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

const buscarCultivoPermitido = async (req, cultivoId) => {
  const where = { id: cultivoId };
  const fincaId = resolverFincaId(req);
  if (fincaId) where.fincaId = fincaId;
  const cultivo = await Cultivo.findOne({
    where,
    include: [{ model: Lote, as: 'lote', attributes: ['id', 'nombre', 'tipo'] }],
  });
  if (!cultivo || !cultivo.lote || cultivo.lote.tipo !== 'agricultura') return null;
  return cultivo;
};

exports.obtenerImagenesCultivo = async (req, res) => {
  try {
    const cultivo = await buscarCultivoPermitido(req, req.params.id);
    if (!cultivo) return res.status(404).json({ success: false, message: 'Cultivo no encontrado en esta finca' });

    const imagenes = await CultivoImagen.findAll({
      where: { cultivoId: cultivo.id },
      attributes: ['id', 'titulo', 'descripcion', 'etapa', 'mimeType', 'tamano', 'cultivoId', 'fechaRegistro'],
      order: [['fechaRegistro', 'DESC']],
    });
    res.status(200).json({ success: true, count: imagenes.length, data: imagenes });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.seleccionarPortadaCultivo = async (req, res) => {
  try {
    const cultivo = await buscarCultivoPermitido(req, req.params.id);
    if (!cultivo) return res.status(404).json({ success: false, message: 'Cultivo no encontrado en esta finca' });
    if (cultivo.estado === 'completado') return res.status(409).json({ success: false, message: 'El cultivo está completado; su álbum solo está disponible para consulta.' });
    const imagen = await CultivoImagen.findOne({ where: { id: req.body.imagenId, cultivoId: cultivo.id } });
    if (!imagen) return res.status(404).json({ success: false, message: 'La imagen no pertenece al álbum de este cultivo' });
    await cultivo.update({ portadaImagenId: imagen.id });
    await Registro.create({
      tipo: 'cultivo',
      categoria: 'Cambio de portada',
      descripcion: `Se seleccionó “${imagen.titulo}” como portada del cultivo ${cultivo.nombre}.`,
      fecha: new Date(),
      cultivoId: cultivo.id,
      fincaId: cultivo.fincaId,
      loteId: cultivo.loteId,
      registradoPorId: req.usuario.id,
    });
    res.status(200).json({ success: true, message: 'Portada del cultivo actualizada', data: { cultivoId: cultivo.id, imagenId: imagen.id } });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.agregarImagenCultivo = async (req, res) => {
  let filename;
  try {
    const cultivo = await buscarCultivoPermitido(req, req.params.id);
    if (!cultivo) return res.status(404).json({ success: false, message: 'Cultivo no encontrado en esta finca' });
    if (cultivo.estado === 'completado') return res.status(409).json({ success: false, message: 'El cultivo está completado; su álbum solo está disponible para consulta.' });

    const titulo = String(req.body.titulo || '').trim();
    const descripcion = String(req.body.descripcion || '').trim();
    const etapa = String(req.body.etapa || 'siembra').trim();
    if (!['siembra', 'crecimiento', 'cosecha'].includes(etapa)) {
      return res.status(400).json({ success: false, message: 'La etapa debe ser siembra, crecimiento o cosecha' });
    }
    if (!titulo || titulo.length > 150) {
      return res.status(400).json({ success: false, message: 'El título es obligatorio y debe tener máximo 150 caracteres' });
    }
    if (descripcion.length > 2000) {
      return res.status(400).json({ success: false, message: 'La descripción debe tener máximo 2000 caracteres' });
    }

    filename = await saveCultivoImage(req.file);
    const imagen = await CultivoImagen.create({
      titulo,
      descripcion,
      etapa,
      archivo: filename,
      mimeType: req.file.mimetype,
      tamano: req.file.size,
      cultivoId: cultivo.id,
      fincaId: cultivo.fincaId,
      subidoPorId: req.usuario.id,
    });
    if (!cultivo.portadaImagenId) await cultivo.update({ portadaImagenId: imagen.id });
    await Registro.create({
      tipo: 'cultivo',
      categoria: 'Imagen agregada al álbum',
      descripcion: `Se agregó “${imagen.titulo}” al álbum del cultivo ${cultivo.nombre} (${etapa}).`,
      fecha: new Date(),
      observaciones: descripcion || null,
      cultivoId: cultivo.id,
      fincaId: cultivo.fincaId,
      loteId: cultivo.loteId,
      registradoPorId: req.usuario.id,
    });

    res.status(201).json({
      success: true,
      message: 'Imagen agregada al álbum del cultivo',
      data: {
        id: imagen.id,
        titulo: imagen.titulo,
        descripcion: imagen.descripcion,
        etapa: imagen.etapa,
        mimeType: imagen.mimeType,
        tamano: imagen.tamano,
        cultivoId: imagen.cultivoId,
        fechaRegistro: imagen.fechaRegistro,
      },
    });
  } catch (error) {
    if (filename) {
      const filePath = getCultivoImagePath(filename);
      if (filePath) await fs.rm(filePath, { force: true }).catch(() => {});
    }
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.obtenerArchivoImagen = async (req, res) => {
  try {
    const where = { id: req.params.imagenId };
    const fincaId = resolverFincaId(req);
    if (fincaId) where.fincaId = fincaId;
    const imagen = await CultivoImagen.findOne({
      where,
      include: [{
        model: Cultivo,
        as: 'cultivo',
        required: true,
        where: fincaId ? { fincaId } : {},
        include: [{ model: Lote, as: 'lote', required: true, where: { tipo: 'agricultura' } }],
      }],
    });
    const imagePath = imagen && getCultivoImagePath(imagen.archivo);
    if (!imagePath) return res.status(404).json({ success: false, message: 'Imagen no encontrada' });

    res.set('Content-Type', imagen.mimeType);
    res.set('Cache-Control', 'private, max-age=3600');
    res.sendFile(imagePath, (error) => {
      if (error && !res.headersSent) res.status(error.statusCode || 404).json({ success: false, message: 'No se pudo cargar la imagen' });
    });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};
