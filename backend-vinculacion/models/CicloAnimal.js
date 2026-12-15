const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const CicloAnimal = sequelize.define('CicloAnimal', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  cicloId: {
    type: DataTypes.INTEGER, allowNull: false,
    references: { model: 'ciclos_productivos', key: 'id' }, onDelete: 'CASCADE', onUpdate: 'CASCADE'
  },
  ganadoId: {
    type: DataTypes.INTEGER, allowNull: false,
    references: { model: 'ganado', key: 'id' }, onDelete: 'CASCADE', onUpdate: 'CASCADE'
  },
  desde: { type: DataTypes.DATEONLY, allowNull: true },
  hasta: { type: DataTypes.DATEONLY, allowNull: true }
}, { tableName: 'ciclos_animales', timestamps: false, indexes: [{ unique: true, fields: ['cicloId', 'ganadoId'] }] });

module.exports = CicloAnimal;
