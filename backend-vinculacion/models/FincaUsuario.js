const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const FincaUsuario = sequelize.define(
  'FincaUsuario',
  {
    id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true,
    },
    fincaId: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: {
        model: 'fincas',
        key: 'id',
      },
      onDelete: 'CASCADE',
      onUpdate: 'CASCADE',
    },
    usuarioId: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: {
        model: 'usuarios',
        key: 'id',
      },
      onDelete: 'CASCADE',
      onUpdate: 'CASCADE',
    },
    rolEnFinca: {
      type: DataTypes.ENUM('administrador', 'trabajador'),
      allowNull: false,
      defaultValue: 'trabajador',
    },
    activo: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true,
    },
    favorita: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    },
    fechaRegistro: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW,
    },
    fechaActualizacion: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW,
    },
  },
  {
    tableName: 'finca_usuarios',
    timestamps: true,
    createdAt: 'fechaAsignacion',
    updatedAt: 'fechaActualizacion',
  }
);

module.exports = FincaUsuario;