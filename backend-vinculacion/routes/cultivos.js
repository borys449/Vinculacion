const express = require('express');
const router = express.Router();
const { protect, autorizarArea } = require('../middleware/auth');
const {
  validateCultivo,
  validateId,
  validate,
} = require('../middleware/validation');
const {
  obtenerCultivos,
  obtenerCultivo,
  crearCultivo,
  actualizarCultivo,
  eliminarCultivo,
} = require('../controllers/cultivoController');
const uploadCultivoImage = require('../middleware/cultivoImageUpload');
const {
  obtenerImagenesCultivo,
  seleccionarPortadaCultivo,
  agregarImagenCultivo,
  obtenerArchivoImagen,
} = require('../controllers/cultivoImagenController');
const {
  obtenerHistorialCosechas,
  obtenerCosechasCultivo,
  registrarCosecha,
  actualizarCosecha,
  solicitarCierreCosecha,
  confirmarCierreCosecha,
} = require('../controllers/cosechaController');

router.use(protect);
router.use(autorizarArea('cultivos'));

router.get('/historial-cosechas', obtenerHistorialCosechas);
router.put('/cosechas/:cosechaId/solicitar-cierre', solicitarCierreCosecha);
router.put('/cosechas/:cosechaId/confirmar-cierre', confirmarCierreCosecha);
router.put('/cosechas/:cosechaId', actualizarCosecha);
router.get('/imagenes/:imagenId/archivo', obtenerArchivoImagen);
router.get('/:id/imagenes', obtenerImagenesCultivo);
router.put('/:id/portada', seleccionarPortadaCultivo);
router.post('/:id/imagenes', uploadCultivoImage, agregarImagenCultivo);
router.get('/:id/cosechas', obtenerCosechasCultivo);
router.post('/:id/cosechas', registrarCosecha);

router
  .route('/')
  .get(obtenerCultivos)
  .post(validateCultivo, validate, crearCultivo);

router
  .route('/:id')
  .get(validateId, validate, obtenerCultivo)
  .put(validateId, validate, actualizarCultivo)
  .delete(validateId, validate, eliminarCultivo);

module.exports = router;
