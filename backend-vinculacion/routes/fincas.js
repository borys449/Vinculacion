const express = require('express');
const router = express.Router();
const { protect, autorizar } = require('../middleware/auth');
const { validateId, validate } = require('../middleware/validation');
const {
  listarFincas,
  crearFinca,
  actualizarDetallesFinca,
  duplicarFinca,
  eliminarFinca,
  obtenerMiFinca,
  actualizarPerimetro,
  eliminarMapaCompleto,
  obtenerUsuariosFinca,
  asignarUsuarioFinca,
  actualizarAsignacionFinca,
  toggleFavoritaFinca,
} = require('../controllers/fincaController');

router.use(protect);

router.get('/', listarFincas);
router.post('/', autorizar('administrador'), crearFinca);

router.get('/mi-finca', obtenerMiFinca);
router.put('/mi-finca/perimetro', autorizar('administrador'), actualizarPerimetro);
router.delete('/mi-finca/mapa', autorizar('administrador'), eliminarMapaCompleto);

router.patch('/:id/favorita', validateId, validate, toggleFavoritaFinca);
router.patch('/:id', validateId, validate, autorizar('administrador'), actualizarDetallesFinca);
router.post('/:id/duplicar', validateId, validate, autorizar('administrador'), duplicarFinca);
router.delete('/:id', validateId, validate, autorizar('administrador'), eliminarFinca);

router.get('/:id/usuarios', validateId, validate, autorizar('administrador'), obtenerUsuariosFinca);
router.post('/:id/usuarios', validateId, validate, autorizar('administrador'), asignarUsuarioFinca);
router.patch('/:id/usuarios/:usuarioId', autorizar('administrador'), actualizarAsignacionFinca);

module.exports = router;

