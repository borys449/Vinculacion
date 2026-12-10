const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const CategoriaFinanciera = sequelize.define('CategoriaFinanciera', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  fincaId: {
    type: DataTypes.INTEGER, allowNull: false,
    references: { model: 'fincas', key: 'id' }, onDelete: 'CASCADE', onUpdate: 'CASCADE'
  },
  nombre: { type: DataTypes.STRING(100), allowNull: false },
  direccion: { type: DataTypes.ENUM('ingreso', 'egreso'), allowNull: false },
  tipoCosto: { type: DataTypes.ENUM('directo', 'indirecto'), allowNull: true },
  activo: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true }
}, {
  tableName: 'categorias_financieras',
  timestamps: true,
  createdAt: 'fechaRegistro',
  updatedAt: 'fechaActualizacion',
  indexes: [{ unique: true, fields: ['fincaId', 'direccion', 'nombre'] }]
});

module.exports = CategoriaFinanciera;
