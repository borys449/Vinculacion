const express = require('express');
const router = express.Router();
const { protect, autorizarArea } = require('../middleware/auth');
const { obtenerInventarios, obtenerMovimientosInventario, crearMovimientoInventario } = require('../controllers/inventarioController');

router.use(protect, autorizarArea('cultivos', 'ganaderia'));
router.get('/', obtenerInventarios);
router.get('/movimientos', obtenerMovimientosInventario);
router.post('/movimientos', crearMovimientoInventario);

module.exports = router;
