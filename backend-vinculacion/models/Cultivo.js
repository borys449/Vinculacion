const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const Cultivo = sequelize.define('Cultivo', {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true
  },
  nombre: {
    type: DataTypes.STRING(255),
    allowNull: false,
    validate: {
      notEmpty: true,
      len: [1, 255]
    }
  },
  nombreNormalizado: {
    type: DataTypes.STRING(255),
    allowNull: false,
    defaultValue: '',
  },
  portadaImagenId: {
    type: DataTypes.INTEGER,
    allowNull: true,
  },
  tipo: {
    type: DataTypes.ENUM('vegetal', 'frutal', 'cereal', 'hortaliza', 'leguminosa', 'otro'),
    allowNull: false,
    validate: {
      notEmpty: true
    }
  },
  area: {
    type: DataTypes.DECIMAL(14, 6),
    allowNull: false,
    validate: {
      min: 0,
      notEmpty: true
    }
  },
  unidad: {
    type: DataTypes.ENUM('metros', 'hectareas', 'kilometros'),
    allowNull: false,
    defaultValue: 'hectareas'
  },
  ubicacion: {
    type: DataTypes.STRING(255),
    allowNull: true,
    defaultValue: '',
    validate: {
      notEmpty: true,
      len: [1, 255]
    }
  },
  fechaSiembra: {
    type: DataTypes.DATEONLY,
    allowNull: false,
    validate: {
      notEmpty: true
    }
  },
  fechaCosechaEstimada: {
    type: DataTypes.DATEONLY,
    allowNull: true
  },
  cantidadPlantas: {
    type: DataTypes.INTEGER,
    allowNull: true,
    validate: { min: 0 },
  },
  estado: {
    type: DataTypes.ENUM('siembra', 'crecimiento', 'floracion', 'cosecha', 'completado'),
    defaultValue: 'siembra'
  },
  tipoCosecha: {
    type: DataTypes.STRING(20),
    allowNull: false,
    defaultValue: 'unica',
    validate: { isIn: [['unica', 'multiple']] },
  },
  rendimiento: {
    type: DataTypes.DECIMAL(10, 2),
    allowNull: true,
    validate: {
      min: 0
    }
  },
  observaciones: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  responsableId: {
    type: DataTypes.INTEGER,
    allowNull: false,
    references: {
      model: 'usuarios',
      key: 'id'
    },
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE'
  },
  fincaId: {
    type: DataTypes.INTEGER,
    allowNull: true,
    references: {
      model: 'fincas',
      key: 'id'
    },
    onDelete: 'CASCADE',
    onUpdate: 'CASCADE'
  },
  variedad: {
    type: DataTypes.STRING(255),
    allowNull: true
  },
  loteId: {
    type: DataTypes.INTEGER,
    allowNull: true,
    references: {
      model: 'lotes',
      key: 'id'
    },
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE'
  }
}, {
  tableName: 'cultivos',
  timestamps: true,
  createdAt: 'fechaRegistro',
  updatedAt: false
});

module.exports = Cultivo;
