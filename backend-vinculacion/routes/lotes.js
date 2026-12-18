const express = require('express');
const router = express.Router();
const { protect, autorizarArea } = require('../middleware/auth');
const {
  obtenerLotes,
  obtenerLote,
  crearLote,
  actualizarLote,
  eliminarLote
} = require('../controllers/loteController');
const {
  obtenerConsumosLote,
  registrarConsumoLote,
} = require('../controllers/consumoLoteController');

router.use(protect);

router.route('/')
  .get(obtenerLotes)
  .post(crearLote);

router.route('/:loteId/consumos')
  .get(autorizarArea('ganaderia'), obtenerConsumosLote)
  .post(autorizarArea('ganaderia'), registrarConsumoLote);

router.route('/:id')
  .get(obtenerLote)
  .put(actualizarLote)
  .delete(eliminarLote);

module.exports = router;
