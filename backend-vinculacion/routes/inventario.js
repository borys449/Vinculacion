const express = require('express');
const router = express.Router();
const { protect, autorizarArea } = require('../middleware/auth');
const { obtenerInventarios, obtenerMovimientosInventario, crearMovimientoInventario, consumirInsumoEnCultivo } = require('../controllers/inventarioController');

router.use(protect, autorizarArea('cultivos', 'agricultura', 'ganaderia'));
router.get('/', obtenerInventarios);
router.get('/movimientos', obtenerMovimientosInventario);
router.post('/movimientos', crearMovimientoInventario);
router.post('/consumos/cultivo', consumirInsumoEnCultivo);

module.exports = router;
