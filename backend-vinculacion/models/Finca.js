const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const Finca = sequelize.define(
  'Finca',
  {
    id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true,
    },
    nombre: {
      type: DataTypes.STRING(255),
      allowNull: false,
      defaultValue: 'Finca Lodana',
    },
    ubicacion: {
      type: DataTypes.STRING(255),
      allowNull: true,
    },
    descripcion: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    modoEquipo: {
      type: DataTypes.ENUM('solo', 'con_trabajadores'),
      allowNull: false,
      defaultValue: 'solo',
    },
    modoGestion: {
      type: DataTypes.ENUM('basico', 'avanzado'),
      allowNull: false,
      defaultValue: 'avanzado',
    },
    areaTotal: {
      type: DataTypes.DECIMAL(14, 6),
      allowNull: true,
    },
    unidadArea: {
      type: DataTypes.ENUM('metros', 'hectareas', 'kilometros'),
      allowNull: false,
      defaultValue: 'hectareas',
    },
    poligonoPerimetro: {
      type: DataTypes.JSONB,
      allowNull: true,
    },
    propietarioId: {
      type: DataTypes.INTEGER,
      allowNull: true,
      references: {
        model: 'usuarios',
        key: 'id',
      },
      onDelete: 'SET NULL',
      onUpdate: 'CASCADE',
    },
  },
  {
    tableName: 'fincas',
    timestamps: true,
    createdAt: 'fechaRegistro',
    updatedAt: 'fechaActualizacion',
  }
);

module.exports = Finca;