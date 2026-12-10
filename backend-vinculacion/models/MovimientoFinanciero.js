const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const MovimientoFinanciero = sequelize.define('MovimientoFinanciero', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  fincaId: {
    type: DataTypes.INTEGER, allowNull: false,
    references: { model: 'fincas', key: 'id' }, onDelete: 'CASCADE', onUpdate: 'CASCADE'
  },
  direccion: { type: DataTypes.ENUM('ingreso', 'egreso'), allowNull: false },
  fechaOperacion: { type: DataTypes.DATEONLY, allowNull: false },
  descripcion: { type: DataTypes.STRING(500), allowNull: true },
  moneda: { type: DataTypes.STRING(3), allowNull: false, defaultValue: 'USD' },
  importeTotal: { type: DataTypes.DECIMAL(14, 2), allowNull: false, defaultValue: 0 },
  estado: { type: DataTypes.ENUM('registrado', 'anulado'), allowNull: false, defaultValue: 'registrado' },
  contraparte: { type: DataTypes.STRING(180), allowNull: true },
  comprobante: { type: DataTypes.STRING(100), allowNull: true },
  registradoPorId: {
    type: DataTypes.INTEGER, allowNull: false,
    references: { model: 'usuarios', key: 'id' }, onDelete: 'RESTRICT', onUpdate: 'CASCADE'
  },
  anuladoPorId: {
    type: DataTypes.INTEGER, allowNull: true,
    references: { model: 'usuarios', key: 'id' }, onDelete: 'SET NULL', onUpdate: 'CASCADE'
  },
  motivoAnulacion: { type: DataTypes.TEXT, allowNull: true }
}, {
  tableName: 'movimientos_financieros',
  timestamps: true,
  createdAt: 'fechaRegistro',
  updatedAt: 'fechaActualizacion',
  indexes: [{ fields: ['fincaId', 'fechaOperacion'] }, { fields: ['fincaId', 'estado'] }]
});

module.exports = MovimientoFinanciero;
