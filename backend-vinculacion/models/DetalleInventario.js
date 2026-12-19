const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

module.exports = sequelize.define('DetalleInventario', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  movimientoId: { type: DataTypes.INTEGER, allowNull: false },
  productoInventarioId: { type: DataTypes.INTEGER, allowNull: true },
  registroProduccionId: { type: DataTypes.INTEGER, allowNull: true },
  ganadoId: { type: DataTypes.INTEGER, allowNull: true },
  cultivoDestinoId: { type: DataTypes.INTEGER, allowNull: true },
  cosechaDestinoId: { type: DataTypes.INTEGER, allowNull: true },
  ganadoDestinoId: { type: DataTypes.INTEGER, allowNull: true },
  nombreSnapshot: { type: DataTypes.STRING(180), allowNull: false },
  categoriaSnapshot: { type: DataTypes.STRING(40), allowNull: true },
  cantidad: { type: DataTypes.DECIMAL(14, 3), allowNull: false },
  unidad: { type: DataTypes.STRING(30), allowNull: false },
  precioUnitario: { type: DataTypes.DECIMAL(14, 4), allowNull: false },
  importeLinea: { type: DataTypes.DECIMAL(14, 2), allowNull: false },
}, { tableName: 'detalles_inventario', timestamps: false, indexes: [{ fields: ['productoInventarioId'] }, { fields: ['registroProduccionId'] }, { fields: ['ganadoId'] }] });
