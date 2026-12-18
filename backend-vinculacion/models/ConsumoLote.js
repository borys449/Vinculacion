const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const ConsumoLote = sequelize.define('ConsumoLote', {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true,
  },
  fincaId: {
    type: DataTypes.INTEGER,
    allowNull: false,
  },
  loteId: {
    type: DataTypes.INTEGER,
    allowNull: true,
  },
  loteNombreSnapshot: {
    type: DataTypes.STRING(255),
    allowNull: false,
  },
  ganadoId: {
    type: DataTypes.INTEGER,
    allowNull: true,
  },
  productoInventarioId: {
    type: DataTypes.INTEGER,
    allowNull: false,
  },
  productoNombreSnapshot: {
    type: DataTypes.STRING(160),
    allowNull: false,
  },
  categoriaSnapshot: {
    type: DataTypes.STRING(40),
    allowNull: true,
  },
  unidadSnapshot: {
    type: DataTypes.STRING(30),
    allowNull: false,
  },
  movimientoInventarioId: {
    type: DataTypes.INTEGER,
    allowNull: false,
    unique: true,
  },
  operacionId: {
    type: DataTypes.STRING(100),
    allowNull: true,
  },
  fecha: {
    type: DataTypes.DATEONLY,
    allowNull: false,
  },
  cantidad: {
    type: DataTypes.DECIMAL(14, 3),
    allowNull: false,
    validate: {
      min: 0.001,
    },
  },
  costoUnitario: {
    type: DataTypes.DECIMAL(14, 4),
    allowNull: false,
    defaultValue: 0,
  },
  costoTotal: {
    type: DataTypes.DECIMAL(14, 2),
    allowNull: false,
    defaultValue: 0,
  },
  observaciones: {
    type: DataTypes.STRING(500),
    allowNull: true,
  },
  registradoPorId: {
    type: DataTypes.INTEGER,
    allowNull: false,
  },
}, {
  tableName: 'consumos_lote',
  timestamps: true,
  createdAt: 'fechaRegistro',
  updatedAt: 'fechaActualizacion',
  indexes: [
    { fields: ['fincaId', 'loteId', 'fecha'] },
    { fields: ['fincaId', 'productoInventarioId'] },
    { unique: true, fields: ['movimientoInventarioId'] },
  ],
});

module.exports = ConsumoLote;
