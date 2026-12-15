const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const DetalleMovimiento = sequelize.define('DetalleMovimiento', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  movimientoId: {
    type: DataTypes.INTEGER, allowNull: false,
    references: { model: 'movimientos_financieros', key: 'id' }, onDelete: 'CASCADE', onUpdate: 'CASCADE'
  },
  productoId: {
    type: DataTypes.INTEGER, allowNull: true,
    references: { model: 'productos_contables', key: 'id' }, onDelete: 'RESTRICT', onUpdate: 'CASCADE'
  },
  categoriaId: {
    type: DataTypes.INTEGER, allowNull: true,
    references: { model: 'categorias_financieras', key: 'id' }, onDelete: 'RESTRICT', onUpdate: 'CASCADE'
  },
  descripcion: { type: DataTypes.STRING(250), allowNull: false },
  cantidad: { type: DataTypes.DECIMAL(14, 3), allowNull: true },
  unidad: { type: DataTypes.STRING(30), allowNull: true },
  precioUnitario: { type: DataTypes.DECIMAL(14, 4), allowNull: true },
  importeLinea: { type: DataTypes.DECIMAL(14, 2), allowNull: false }
}, { tableName: 'detalles_movimiento', timestamps: false, indexes: [{ fields: ['productoId'] }, { fields: ['categoriaId'] }] });

module.exports = DetalleMovimiento;
