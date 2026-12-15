const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

module.exports = sequelize.define('MovimientoInventario', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  fincaId: { type: DataTypes.INTEGER, allowNull: false },
  tipo: { type: DataTypes.ENUM('compra', 'venta'), allowNull: false },
  fecha: { type: DataTypes.DATEONLY, allowNull: false },
  contraparte: { type: DataTypes.STRING(180), allowNull: true },
  comprobante: { type: DataTypes.STRING(100), allowNull: true },
  descripcion: { type: DataTypes.STRING(500), allowNull: true },
  importeTotal: { type: DataTypes.DECIMAL(14, 2), allowNull: false, defaultValue: 0 },
  registradoPorId: { type: DataTypes.INTEGER, allowNull: false },
}, { tableName: 'movimientos_inventario', timestamps: true, createdAt: 'fechaRegistro', updatedAt: 'fechaActualizacion', indexes: [{ fields: ['fincaId', 'tipo', 'fecha'] }] });
