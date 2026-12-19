const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const Cosecha = sequelize.define('Cosecha', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  estado: {
    type: DataTypes.STRING(20),
    allowNull: false,
    defaultValue: 'en_curso',
    validate: { isIn: [['en_curso', 'pendiente_cierre', 'culminada']] },
  },
  fechaInicio: { type: DataTypes.DATEONLY, allowNull: false },
  fechaCulminacion: { type: DataTypes.DATEONLY, allowNull: true },
  rendimiento: { type: DataTypes.DECIMAL(12, 2), allowNull: true, validate: { min: 0 } },
  unidadRendimiento: { type: DataTypes.STRING(50), allowNull: true },
  ingresos: { type: DataTypes.DECIMAL(12, 2), allowNull: true, validate: { min: 0 } },
  costos: { type: DataTypes.DECIMAL(12, 2), allowNull: true, validate: { min: 0 } },
  gananciaNeta: { type: DataTypes.DECIMAL(12, 2), allowNull: true },
  costosAcumulados: { type: DataTypes.DECIMAL(14, 2), allowNull: true },
  ingresosAcumulados: { type: DataTypes.DECIMAL(14, 2), allowNull: true },
  gananciaNetaAcumulada: { type: DataTypes.DECIMAL(14, 2), allowNull: true },
  fechaCierreEconomico: { type: DataTypes.DATE, allowNull: true },
  productos: { type: DataTypes.JSONB, allowNull: false, defaultValue: [] },
  observaciones: { type: DataTypes.TEXT, allowNull: true },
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
  registradoPorId: {
    type: DataTypes.INTEGER,
    allowNull: false,
    references: { model: 'usuarios', key: 'id' },
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
  },
}, {
  tableName: 'cosechas_cultivo',
  timestamps: true,
  createdAt: 'fechaRegistro',
  updatedAt: false,
});

module.exports = Cosecha;
