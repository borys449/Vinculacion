const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

module.exports = sequelize.define('ProductoInventario', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  fincaId: { type: DataTypes.INTEGER, allowNull: false },
  nombre: { type: DataTypes.STRING(160), allowNull: false },
  categoria: { type: DataTypes.ENUM('semillas', 'fertilizantes', 'plaguicidas', 'alimento', 'veterinaria', 'herramientas', 'otro'), allowNull: false },
  unidad: { type: DataTypes.STRING(30), allowNull: false },
  activo: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
}, { tableName: 'productos_inventario', timestamps: true, createdAt: 'fechaRegistro', updatedAt: 'fechaActualizacion', indexes: [{ unique: true, fields: ['fincaId', 'categoria', 'nombre'] }] });
