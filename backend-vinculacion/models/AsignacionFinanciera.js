const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const AsignacionFinanciera = sequelize.define('AsignacionFinanciera', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  detalleMovimientoId: {
    type: DataTypes.INTEGER, allowNull: false,
    references: { model: 'detalles_movimiento', key: 'id' }, onDelete: 'CASCADE', onUpdate: 'CASCADE'
  },
  cicloId: {
    type: DataTypes.INTEGER, allowNull: false,
    references: { model: 'ciclos_productivos', key: 'id' }, onDelete: 'RESTRICT', onUpdate: 'CASCADE'
  },
  ganadoId: {
    type: DataTypes.INTEGER, allowNull: true,
    references: { model: 'ganado', key: 'id' }, onDelete: 'SET NULL', onUpdate: 'CASCADE'
  },
  importeAsignado: { type: DataTypes.DECIMAL(14, 2), allowNull: false },
  cantidadAsignada: { type: DataTypes.DECIMAL(14, 3), allowNull: true },
  tipoCosto: { type: DataTypes.ENUM('directo', 'indirecto'), allowNull: true }
}, { tableName: 'asignaciones_financieras', timestamps: false, indexes: [{ fields: ['cicloId'] }, { fields: ['ganadoId'] }] });

module.exports = AsignacionFinanciera;
