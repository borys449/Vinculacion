const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const CicloProductivo = sequelize.define('CicloProductivo', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  fincaId: {
    type: DataTypes.INTEGER, allowNull: false,
    references: { model: 'fincas', key: 'id' }, onDelete: 'CASCADE', onUpdate: 'CASCADE'
  },
  loteId: {
    type: DataTypes.INTEGER, allowNull: true,
    references: { model: 'lotes', key: 'id' }, onDelete: 'SET NULL', onUpdate: 'CASCADE'
  },
  productoId: {
    type: DataTypes.INTEGER, allowNull: false,
    references: { model: 'productos_contables', key: 'id' }, onDelete: 'RESTRICT', onUpdate: 'CASCADE'
  },
  nombre: { type: DataTypes.STRING(160), allowNull: false },
  fechaInicio: { type: DataTypes.DATEONLY, allowNull: false },
  fechaFin: { type: DataTypes.DATEONLY, allowNull: true },
  estado: { type: DataTypes.ENUM('abierto', 'cerrado', 'anulado'), allowNull: false, defaultValue: 'abierto' },
  area: { type: DataTypes.DECIMAL(12, 3), allowNull: true },
  unidadArea: { type: DataTypes.STRING(20), allowNull: true },
  observaciones: { type: DataTypes.TEXT, allowNull: true }
}, {
  tableName: 'ciclos_productivos',
  timestamps: true,
  createdAt: 'fechaRegistro',
  updatedAt: 'fechaActualizacion',
  indexes: [{ fields: ['fincaId', 'estado'] }, { fields: ['productoId', 'loteId'] }]
});

module.exports = CicloProductivo;
