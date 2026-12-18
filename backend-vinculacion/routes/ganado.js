const express = require('express');
const router = express.Router();
const { protect, autorizarArea } = require('../middleware/auth');
const uploadAnimalPhoto = require('../middleware/animalPhotoUpload');
const {
  validateGanadoCreate,
  validateGanadoUpdate,
  validateId,
  validate,
} = require('../middleware/validation');
const {
  obtenerGanado,
  obtenerAnimal,
  crearAnimal,
  actualizarAnimal,
  eliminarAnimal,
  obtenerFotoAnimal,
} = require('../controllers/ganadoController');
const {
  obtenerConsumosLote,
  registrarConsumoLote,
} = require('../controllers/consumoLoteController');

router.use(protect);
router.use(autorizarArea('ganaderia'));

router
  .route('/consumos-lote')
  .get(obtenerConsumosLote)
  .post(registrarConsumoLote);

router
  .route('/')
  .get(obtenerGanado)
  .post(uploadAnimalPhoto, validateGanadoCreate, validate, crearAnimal);

router
  .route('/:id')
  .get(validateId, validate, obtenerAnimal)
  .put([validateId, uploadAnimalPhoto, ...validateGanadoUpdate], validate, actualizarAnimal)
  .delete(validateId, validate, eliminarAnimal);

router.get('/:id/foto', validateId, validate, obtenerFotoAnimal);

module.exports = router;