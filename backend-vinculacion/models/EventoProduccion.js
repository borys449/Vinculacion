const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const EventoProduccion = sequelize.define('EventoProduccion', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  cicloId: {
    type: DataTypes.INTEGER, allowNull: false,
    references: { model: 'ciclos_productivos', key: 'id' }, onDelete: 'CASCADE', onUpdate: 'CASCADE'
  },
  ganadoId: {
    type: DataTypes.INTEGER, allowNull: true,
    references: { model: 'ganado', key: 'id' }, onDelete: 'SET NULL', onUpdate: 'CASCADE'
  },
  tipo: { type: DataTypes.STRING(40), allowNull: false },
  fecha: { type: DataTypes.DATEONLY, allowNull: false },
  cantidad: { type: DataTypes.DECIMAL(14, 3), allowNull: false },
  unidad: { type: DataTypes.STRING(30), allowNull: false },
  observaciones: { type: DataTypes.TEXT, allowNull: true },
  registradoPorId: {
    type: DataTypes.INTEGER, allowNull: false,
    references: { model: 'usuarios', key: 'id' }, onDelete: 'RESTRICT', onUpdate: 'CASCADE'
  }
}, { tableName: 'eventos_produccion', timestamps: true, createdAt: 'fechaRegistro', updatedAt: false, indexes: [{ fields: ['cicloId', 'fecha'] }] });

module.exports = EventoProduccion;
