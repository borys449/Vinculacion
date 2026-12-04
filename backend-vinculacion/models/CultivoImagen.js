const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const CultivoImagen = sequelize.define('CultivoImagen', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  titulo: { type: DataTypes.STRING(150), allowNull: false, validate: { notEmpty: true, len: [1, 150] } },
  descripcion: { type: DataTypes.TEXT, allowNull: false, defaultValue: '' },
  etapa: {
    type: DataTypes.ENUM('siembra', 'crecimiento', 'cosecha'),
    allowNull: false,
    defaultValue: 'siembra',
  },
  archivo: { type: DataTypes.STRING(255), allowNull: false },
  mimeType: { type: DataTypes.STRING(50), allowNull: false },
  tamano: { type: DataTypes.INTEGER, allowNull: false },
  cultivoId: {
    type: DataTypes.INTEGER,
    allowNull: false,
    references: { model: 'cultivos', key: 'id' },
    onDelete: 'CASCADE',
    onUpdate: 'CASCADE',
  },
  fincaId: {
    type: DataTypes.INTEGER,
    allowNull: true,
    references: { model: 'fincas', key: 'id' },
    onDelete: 'CASCADE',
    onUpdate: 'CASCADE',
  },
  subidoPorId: {
    type: DataTypes.INTEGER,
    allowNull: false,
    references: { model: 'usuarios', key: 'id' },
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
  },
}, {
  tableName: 'cultivo_imagenes',
  timestamps: true,
  createdAt: 'fechaRegistro',
  updatedAt: false,
});

module.exports = CultivoImagen;
