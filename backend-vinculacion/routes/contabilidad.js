const express = require('express');
const router = express.Router();
const { protect, autorizarArea } = require('../middleware/auth');
const {
  obtenerCatalogos,
  crearProducto,
  crearCiclo,
  crearCategoria,
  obtenerMovimientos,
  obtenerMovimiento,
  crearMovimiento,
  actualizarAsignaciones,
  anularMovimiento,
  obtenerReportes,
} = require('../controllers/contabilidadController');

router.use(protect, autorizarArea('cultivos', 'ganaderia'));

router.get('/catalogos', obtenerCatalogos);
router.post('/productos', crearProducto);
router.post('/ciclos', crearCiclo);
router.post('/categorias', crearCategoria);
router.get('/reportes', obtenerReportes);
router.put('/movimientos/:id/asignaciones', actualizarAsignaciones);
router.post('/movimientos/:id/anular', anularMovimiento);
router.get('/movimientos', obtenerMovimientos);
router.post('/movimientos', crearMovimiento);
router.get('/movimientos/:id', obtenerMovimiento);

module.exports = router;
