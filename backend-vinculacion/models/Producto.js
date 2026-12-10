const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const Producto = sequelize.define('Producto', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  fincaId: {
    type: DataTypes.INTEGER, allowNull: false,
    references: { model: 'fincas', key: 'id' }, onDelete: 'CASCADE', onUpdate: 'CASCADE'
  },
  nombre: { type: DataTypes.STRING(120), allowNull: false, validate: { notEmpty: true, len: [2, 120] } },
  tipo: { type: DataTypes.ENUM('agricola', 'pecuario'), allowNull: false },
  unidadBase: { type: DataTypes.STRING(30), allowNull: false, defaultValue: 'unidades' },
  activo: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true }
}, {
  tableName: 'productos_contables',
  timestamps: true,
  createdAt: 'fechaRegistro',
  updatedAt: 'fechaActualizacion',
  indexes: [{ unique: true, fields: ['fincaId', 'tipo', 'nombre'] }]
});

module.exports = Producto;
