<<<<<<< HEAD
const Usuario = require('./Usuario');
const Cultivo = require('./Cultivo');
const Ganado = require('./Ganado');
const Registro = require('./Registro');
const Finca = require('./Finca');
const Lote = require('./Lote');
const FincaUsuario = require('./FincaUsuario');
const Producto = require('./Producto');
const CicloProductivo = require('./CicloProductivo');
const CicloAnimal = require('./CicloAnimal');
const CategoriaFinanciera = require('./CategoriaFinanciera');
const MovimientoFinanciero = require('./MovimientoFinanciero');
const DetalleMovimiento = require('./DetalleMovimiento');
const AsignacionFinanciera = require('./AsignacionFinanciera');
const EventoProduccion = require('./EventoProduccion');
const ProductoInventario = require('./ProductoInventario');
const MovimientoInventario = require('./MovimientoInventario');
const DetalleInventario = require('./DetalleInventario');
const { sequelize } = require('../config/database');

// Relaciones Finca - Usuario
Finca.hasMany(Usuario, { foreignKey: 'fincaId', as: 'usuarios' });
Usuario.belongsTo(Finca, { foreignKey: 'fincaId', as: 'finca' });

Finca.belongsTo(Usuario, { foreignKey: 'propietarioId', as: 'propietario' });
Usuario.hasMany(Finca, { foreignKey: 'propietarioId', as: 'fincasPropiedad' });

// Membresías para administrar varias fincas por usuario.
Finca.belongsToMany(Usuario, {
  through: FincaUsuario,
  foreignKey: 'fincaId',
  otherKey: 'usuarioId',
  as: 'miembros',
});
Usuario.belongsToMany(Finca, {
  through: FincaUsuario,
  foreignKey: 'usuarioId',
  otherKey: 'fincaId',
  as: 'fincasAsignadas',
});
Finca.hasMany(FincaUsuario, { foreignKey: 'fincaId', as: 'asignaciones' });
FincaUsuario.belongsTo(Finca, { foreignKey: 'fincaId', as: 'finca' });
Usuario.hasMany(FincaUsuario, { foreignKey: 'usuarioId', as: 'asignacionesFinca' });
FincaUsuario.belongsTo(Usuario, { foreignKey: 'usuarioId', as: 'usuario' });

// Relaciones Finca - Lotes
Finca.hasMany(Lote, { foreignKey: 'fincaId', as: 'lotes' });
Lote.belongsTo(Finca, { foreignKey: 'fincaId', as: 'finca' });

// Relaciones Usuario - Lotes (autoría de lotes)
Usuario.hasMany(Lote, { foreignKey: 'creadoPorId', as: 'lotesCreados' });
Lote.belongsTo(Usuario, { foreignKey: 'creadoPorId', as: 'creadoPor' });

// Relaciones Lote - Cultivo (amarrado obligatorio)
Lote.hasMany(Cultivo, { foreignKey: 'loteId', as: 'cultivos' });
Cultivo.belongsTo(Lote, { foreignKey: 'loteId', as: 'lote' });

// Relaciones Lote - Ganado (amarrado obligatorio)
Lote.hasMany(Ganado, { foreignKey: 'loteId', as: 'ganado' });
Ganado.belongsTo(Lote, { foreignKey: 'loteId', as: 'lote' });

// Relaciones Finca - Cultivos / Ganado / Registros (Multi-tenancy)
Finca.hasMany(Cultivo, { foreignKey: 'fincaId', as: 'cultivos' });
Cultivo.belongsTo(Finca, { foreignKey: 'fincaId', as: 'finca' });

Finca.hasMany(Ganado, { foreignKey: 'fincaId', as: 'ganados' });
Ganado.belongsTo(Finca, { foreignKey: 'fincaId', as: 'finca' });

Finca.hasMany(Registro, { foreignKey: 'fincaId', as: 'registros' });
Registro.belongsTo(Finca, { foreignKey: 'fincaId', as: 'finca' });

// Relaciones Usuario -> Cultivos / Ganado / Registros
Usuario.hasMany(Cultivo, { foreignKey: 'responsableId', as: 'cultivos' });
Cultivo.belongsTo(Usuario, { foreignKey: 'responsableId', as: 'responsable' });

Usuario.hasMany(Ganado, { foreignKey: 'responsableId', as: 'ganado' });
Ganado.belongsTo(Usuario, { foreignKey: 'responsableId', as: 'responsable' });

Usuario.hasMany(Registro, { foreignKey: 'registradoPorId', as: 'registros' });
Registro.belongsTo(Usuario, { foreignKey: 'registradoPorId', as: 'registradoPor' });

// Cultivo -> Registros
Cultivo.hasMany(Registro, { foreignKey: 'cultivoId', as: 'registros' });
Registro.belongsTo(Cultivo, { foreignKey: 'cultivoId', as: 'cultivo' });

// Ganado -> Registros
Ganado.hasMany(Registro, { foreignKey: 'ganadoId', as: 'registros' });
Registro.belongsTo(Ganado, { foreignKey: 'ganadoId', as: 'ganado' });

// Lote -> Registros (Bitácora de acciones sobre lotes)
Lote.hasMany(Registro, { foreignKey: 'loteId', as: 'registros' });
Registro.belongsTo(Lote, { foreignKey: 'loteId', as: 'lote' });

// Contabilidad de gestión por finca, producto y ciclo productivo
Finca.hasMany(Producto, { foreignKey: 'fincaId', as: 'productosContables' });
Producto.belongsTo(Finca, { foreignKey: 'fincaId', as: 'finca' });

Finca.hasMany(CicloProductivo, { foreignKey: 'fincaId', as: 'ciclosProductivos' });
CicloProductivo.belongsTo(Finca, { foreignKey: 'fincaId', as: 'finca' });
Producto.hasMany(CicloProductivo, { foreignKey: 'productoId', as: 'ciclos' });
CicloProductivo.belongsTo(Producto, { foreignKey: 'productoId', as: 'producto' });
Lote.hasMany(CicloProductivo, { foreignKey: 'loteId', as: 'ciclosProductivos' });
CicloProductivo.belongsTo(Lote, { foreignKey: 'loteId', as: 'lote' });

CicloProductivo.belongsToMany(Ganado, { through: CicloAnimal, foreignKey: 'cicloId', otherKey: 'ganadoId', as: 'animales' });
Ganado.belongsToMany(CicloProductivo, { through: CicloAnimal, foreignKey: 'ganadoId', otherKey: 'cicloId', as: 'ciclosProductivos' });

Finca.hasMany(CategoriaFinanciera, { foreignKey: 'fincaId', as: 'categoriasFinancieras' });
CategoriaFinanciera.belongsTo(Finca, { foreignKey: 'fincaId', as: 'finca' });
Finca.hasMany(MovimientoFinanciero, { foreignKey: 'fincaId', as: 'movimientosFinancieros' });
MovimientoFinanciero.belongsTo(Finca, { foreignKey: 'fincaId', as: 'finca' });
Usuario.hasMany(MovimientoFinanciero, { foreignKey: 'registradoPorId', as: 'movimientosFinancierosRegistrados' });
MovimientoFinanciero.belongsTo(Usuario, { foreignKey: 'registradoPorId', as: 'registradoPor' });
MovimientoFinanciero.belongsTo(Usuario, { foreignKey: 'anuladoPorId', as: 'anuladoPor' });
MovimientoFinanciero.hasMany(DetalleMovimiento, { foreignKey: 'movimientoId', as: 'detalles' });
DetalleMovimiento.belongsTo(MovimientoFinanciero, { foreignKey: 'movimientoId', as: 'movimiento' });
Producto.hasMany(DetalleMovimiento, { foreignKey: 'productoId', as: 'detallesFinancieros' });
DetalleMovimiento.belongsTo(Producto, { foreignKey: 'productoId', as: 'producto' });
CategoriaFinanciera.hasMany(DetalleMovimiento, { foreignKey: 'categoriaId', as: 'detalles' });
DetalleMovimiento.belongsTo(CategoriaFinanciera, { foreignKey: 'categoriaId', as: 'categoria' });
DetalleMovimiento.hasMany(AsignacionFinanciera, { foreignKey: 'detalleMovimientoId', as: 'asignaciones' });
AsignacionFinanciera.belongsTo(DetalleMovimiento, { foreignKey: 'detalleMovimientoId', as: 'detalle' });
CicloProductivo.hasMany(AsignacionFinanciera, { foreignKey: 'cicloId', as: 'asignacionesFinancieras' });
AsignacionFinanciera.belongsTo(CicloProductivo, { foreignKey: 'cicloId', as: 'ciclo' });
Ganado.hasMany(AsignacionFinanciera, { foreignKey: 'ganadoId', as: 'asignacionesFinancieras' });
AsignacionFinanciera.belongsTo(Ganado, { foreignKey: 'ganadoId', as: 'animal' });

CicloProductivo.hasMany(EventoProduccion, { foreignKey: 'cicloId', as: 'eventosProduccion' });
EventoProduccion.belongsTo(CicloProductivo, { foreignKey: 'cicloId', as: 'ciclo' });
Ganado.hasMany(EventoProduccion, { foreignKey: 'ganadoId', as: 'eventosProduccion' });
EventoProduccion.belongsTo(Ganado, { foreignKey: 'ganadoId', as: 'animal' });
Usuario.hasMany(EventoProduccion, { foreignKey: 'registradoPorId', as: 'eventosProduccionRegistrados' });
EventoProduccion.belongsTo(Usuario, { foreignKey: 'registradoPorId', as: 'registradoPor' });

// Inventarios de insumos y productos obtenidos en la finca.
Finca.hasMany(ProductoInventario, { foreignKey: 'fincaId', as: 'productosInventario' });
ProductoInventario.belongsTo(Finca, { foreignKey: 'fincaId', as: 'finca' });
Finca.hasMany(MovimientoInventario, { foreignKey: 'fincaId', as: 'movimientosInventario' });
MovimientoInventario.belongsTo(Finca, { foreignKey: 'fincaId', as: 'finca' });
Usuario.hasMany(MovimientoInventario, { foreignKey: 'registradoPorId', as: 'movimientosInventarioRegistrados' });
MovimientoInventario.belongsTo(Usuario, { foreignKey: 'registradoPorId', as: 'registradoPor' });
MovimientoInventario.hasMany(DetalleInventario, { foreignKey: 'movimientoId', as: 'detalles' });
DetalleInventario.belongsTo(MovimientoInventario, { foreignKey: 'movimientoId', as: 'movimiento' });
ProductoInventario.hasMany(DetalleInventario, { foreignKey: 'productoInventarioId', as: 'movimientos' });
DetalleInventario.belongsTo(ProductoInventario, { foreignKey: 'productoInventarioId', as: 'productoInventario' });
Registro.hasMany(DetalleInventario, { foreignKey: 'registroProduccionId', as: 'ventasInventario' });
DetalleInventario.belongsTo(Registro, { foreignKey: 'registroProduccionId', as: 'registroProduccion' });
Ganado.hasMany(DetalleInventario, { foreignKey: 'ganadoId', as: 'ventasInventario' });
DetalleInventario.belongsTo(Ganado, { foreignKey: 'ganadoId', as: 'animalVendido' });
Cultivo.hasMany(DetalleInventario, { foreignKey: 'cultivoDestinoId', as: 'consumosInventario' });
DetalleInventario.belongsTo(Cultivo, { foreignKey: 'cultivoDestinoId', as: 'cultivoDestino' });
Ganado.hasMany(DetalleInventario, { foreignKey: 'ganadoDestinoId', as: 'consumosInventario' });
DetalleInventario.belongsTo(Ganado, { foreignKey: 'ganadoDestinoId', as: 'animalDestino' });

module.exports = {
  sequelize,
  Usuario,
  Cultivo,
  Ganado,
  Registro,
  Finca,
  Lote,
  FincaUsuario,
  Producto,
  CicloProductivo,
  CicloAnimal,
  CategoriaFinanciera,
  MovimientoFinanciero,
  DetalleMovimiento,
  AsignacionFinanciera,
  EventoProduccion,
  ProductoInventario,
  MovimientoInventario,
  DetalleInventario
};
=======
const Usuario = require('./Usuario');
const Cultivo = require('./Cultivo');
const Ganado = require('./Ganado');
const Registro = require('./Registro');
const Finca = require('./Finca');
const Lote = require('./Lote');
const FincaUsuario = require('./FincaUsuario');

// Relaciones Finca - Usuario (compatibilidad existente + multi-finca / equipo)
Finca.hasMany(Usuario, { foreignKey: 'fincaId', as: 'usuarios' });
Usuario.belongsTo(Finca, { foreignKey: 'fincaId', as: 'finca' });

Finca.belongsTo(Usuario, { foreignKey: 'propietarioId', as: 'propietario' });
Usuario.hasMany(Finca, { foreignKey: 'propietarioId', as: 'fincasPropiedad' });

Finca.belongsToMany(Usuario, {
  through: FincaUsuario,
  foreignKey: 'fincaId',
  otherKey: 'usuarioId',
  as: 'miembros',
});
Usuario.belongsToMany(Finca, {
  through: FincaUsuario,
  foreignKey: 'usuarioId',
  otherKey: 'fincaId',
  as: 'fincasAsignadas',
});

Finca.hasMany(FincaUsuario, { foreignKey: 'fincaId', as: 'asignaciones' });
FincaUsuario.belongsTo(Finca, { foreignKey: 'fincaId', as: 'finca' });
Usuario.hasMany(FincaUsuario, { foreignKey: 'usuarioId', as: 'asignacionesFinca' });
FincaUsuario.belongsTo(Usuario, { foreignKey: 'usuarioId', as: 'usuario' });

// Relaciones Finca - Lotes
Finca.hasMany(Lote, { foreignKey: 'fincaId', as: 'lotes' });
Lote.belongsTo(Finca, { foreignKey: 'fincaId', as: 'finca' });

// Relaciones Usuario - Lotes (autoría de lotes)
Usuario.hasMany(Lote, { foreignKey: 'creadoPorId', as: 'lotesCreados' });
Lote.belongsTo(Usuario, { foreignKey: 'creadoPorId', as: 'creadoPor' });

// Relaciones Lote - Cultivo (amarrado obligatorio)
Lote.hasMany(Cultivo, { foreignKey: 'loteId', as: 'cultivos' });
Cultivo.belongsTo(Lote, { foreignKey: 'loteId', as: 'lote' });

// Relaciones Lote - Ganado (amarrado obligatorio)
Lote.hasMany(Ganado, { foreignKey: 'loteId', as: 'ganado' });
Ganado.belongsTo(Lote, { foreignKey: 'loteId', as: 'lote' });

// Relaciones Finca - Cultivos / Ganado / Registros (Multi-tenancy)
Finca.hasMany(Cultivo, { foreignKey: 'fincaId', as: 'cultivos' });
Cultivo.belongsTo(Finca, { foreignKey: 'fincaId', as: 'finca' });

Finca.hasMany(Ganado, { foreignKey: 'fincaId', as: 'ganados' });
Ganado.belongsTo(Finca, { foreignKey: 'fincaId', as: 'finca' });

Finca.hasMany(Registro, { foreignKey: 'fincaId', as: 'registros' });
Registro.belongsTo(Finca, { foreignKey: 'fincaId', as: 'finca' });

// Relaciones Usuario -> Cultivos / Ganado / Registros
Usuario.hasMany(Cultivo, { foreignKey: 'responsableId', as: 'cultivos' });
Cultivo.belongsTo(Usuario, { foreignKey: 'responsableId', as: 'responsable' });

Usuario.hasMany(Ganado, { foreignKey: 'responsableId', as: 'ganado' });
Ganado.belongsTo(Usuario, { foreignKey: 'responsableId', as: 'responsable' });

Usuario.hasMany(Registro, { foreignKey: 'registradoPorId', as: 'registros' });
Registro.belongsTo(Usuario, { foreignKey: 'registradoPorId', as: 'registradoPor' });

// Cultivo -> Registros
Cultivo.hasMany(Registro, { foreignKey: 'cultivoId', as: 'registros' });
Registro.belongsTo(Cultivo, { foreignKey: 'cultivoId', as: 'cultivo' });

// Ganado -> Registros
Ganado.hasMany(Registro, { foreignKey: 'ganadoId', as: 'registros' });
Registro.belongsTo(Ganado, { foreignKey: 'ganadoId', as: 'ganado' });

// Lote -> Registros (Bitácora de acciones sobre lotes)
Lote.hasMany(Registro, { foreignKey: 'loteId', as: 'registros' });
Registro.belongsTo(Lote, { foreignKey: 'loteId', as: 'lote' });

module.exports = {
  Usuario,
  Cultivo,
  Ganado,
  Registro,
  Finca,
  Lote,
  FincaUsuario,
};
>>>>>>> 05e741b515430e6cda6f87856e242a4234a7f878
