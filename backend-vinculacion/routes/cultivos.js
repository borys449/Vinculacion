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
  agregarImagenCultivo,
  obtenerArchivoImagen,
} = require('../controllers/cultivoImagenController');

router.use(protect);
router.use(autorizarArea('cultivos'));

router.get('/imagenes/:imagenId/archivo', obtenerArchivoImagen);
router.get('/:id/imagenes', obtenerImagenesCultivo);
router.post('/:id/imagenes', uploadCultivoImage, agregarImagenCultivo);

router
  .route('/')
  .get(obtenerCultivos)
  .post(validateCultivo, validate, crearCultivo);

router
  .route('/:id')
  .get(validateId, validate, obtenerCultivo)
  .put([validateId, ...validateCultivo], validate, actualizarCultivo)
  .delete(validateId, validate, eliminarCultivo);

module.exports = router;
