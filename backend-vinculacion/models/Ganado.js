const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const Ganado = sequelize.define('Ganado', {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true
  },
  identificacion: {
    type: DataTypes.STRING(255),
    allowNull: false,
    unique: true,
    validate: {
      notEmpty: true,
      len: [1, 255]
    }
  },
  tipo: {
    type: DataTypes.ENUM('bovino', 'porcino', 'ovino', 'caprino', 'avicola', 'oviparo', 'otro'),
    allowNull: false,
    validate: {
      notEmpty: true
    }
  },
  raza: {
    type: DataTypes.STRING(255),
    allowNull: true,
    validate: {
      len: [0, 255]
    }
  },
  especie: {
    type: DataTypes.STRING(50),
    allowNull: true
  },
  proposito: {
    type: DataTypes.ENUM('leche', 'huevos', 'carne', 'lana', 'doble_proposito', 'reproduccion'),
    allowNull: true
  },
  produccionEstimadaDiaria: {
    type: DataTypes.DECIMAL(10, 2),
    allowNull: true,
    defaultValue: 0.0,
    validate: {
      min: 0
    }
  },
  fechaNacimiento: {
    type: DataTypes.DATEONLY,
    allowNull: false,
    validate: {
      notEmpty: true
    }
  },
  sexo: {
    type: DataTypes.ENUM('macho', 'hembra'),
    allowNull: false,
    validate: {
      notEmpty: true
    }
  },
  pesoInicial: {
    type: DataTypes.DECIMAL(10, 2),
    allowNull: true,
    validate: {
      min: 0
    }
  },
  pesoActual: {
    type: DataTypes.DECIMAL(10, 2),
    allowNull: true,
    validate: {
      min: 0
    }
  },
  estadoSalud: {
    type: DataTypes.ENUM('sano', 'en_recuperacion', 'enfermo'),
    defaultValue: 'sano'
  },
  estado: {
    type: DataTypes.ENUM('activo', 'inactivo', 'vendido', 'enfermo', 'gestacion', 'fallecido'),
    defaultValue: 'activo',
    allowNull: false
  },
  observaciones: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  foto: {
    type: DataTypes.STRING(255),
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
  activo: {
    type: DataTypes.BOOLEAN,
    defaultValue: true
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
  tableName: 'ganado',
  timestamps: true,
  createdAt: 'fechaRegistro',
  updatedAt: false
});

module.exports = Ganado;
