'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    const now = Sequelize.literal('CURRENT_TIMESTAMP');

    await queryInterface.createTable('productos_contables', {
      id: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true, allowNull: false },
      fincaId: { type: Sequelize.INTEGER, allowNull: false, references: { model: 'fincas', key: 'id' }, onDelete: 'CASCADE', onUpdate: 'CASCADE' },
      nombre: { type: Sequelize.STRING(120), allowNull: false },
      tipo: { type: Sequelize.ENUM('agricola', 'pecuario'), allowNull: false },
      unidadBase: { type: Sequelize.STRING(30), allowNull: false, defaultValue: 'unidades' },
      activo: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: true },
      fechaRegistro: { type: Sequelize.DATE, allowNull: false, defaultValue: now },
      fechaActualizacion: { type: Sequelize.DATE, allowNull: false, defaultValue: now }
    });
    await queryInterface.addIndex('productos_contables', ['fincaId', 'tipo', 'nombre'], { unique: true, name: 'productos_finca_tipo_nombre_uq' });

    await queryInterface.createTable('ciclos_productivos', {
      id: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true, allowNull: false },
      fincaId: { type: Sequelize.INTEGER, allowNull: false, references: { model: 'fincas', key: 'id' }, onDelete: 'CASCADE', onUpdate: 'CASCADE' },
      loteId: { type: Sequelize.INTEGER, allowNull: true, references: { model: 'lotes', key: 'id' }, onDelete: 'SET NULL', onUpdate: 'CASCADE' },
      productoId: { type: Sequelize.INTEGER, allowNull: false, references: { model: 'productos_contables', key: 'id' }, onDelete: 'RESTRICT', onUpdate: 'CASCADE' },
      nombre: { type: Sequelize.STRING(160), allowNull: false },
      fechaInicio: { type: Sequelize.DATEONLY, allowNull: false },
      fechaFin: { type: Sequelize.DATEONLY, allowNull: true },
      estado: { type: Sequelize.ENUM('abierto', 'cerrado', 'anulado'), allowNull: false, defaultValue: 'abierto' },
      area: { type: Sequelize.DECIMAL(12, 3), allowNull: true },
      unidadArea: { type: Sequelize.STRING(20), allowNull: true },
      observaciones: { type: Sequelize.TEXT, allowNull: true },
      fechaRegistro: { type: Sequelize.DATE, allowNull: false, defaultValue: now },
      fechaActualizacion: { type: Sequelize.DATE, allowNull: false, defaultValue: now }
    });
    await queryInterface.addIndex('ciclos_productivos', ['fincaId', 'estado'], { name: 'ciclos_finca_estado_idx' });
    await queryInterface.addIndex('ciclos_productivos', ['productoId', 'loteId'], { name: 'ciclos_producto_lote_idx' });

    await queryInterface.createTable('ciclos_animales', {
      id: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true, allowNull: false },
      cicloId: { type: Sequelize.INTEGER, allowNull: false, references: { model: 'ciclos_productivos', key: 'id' }, onDelete: 'CASCADE', onUpdate: 'CASCADE' },
      ganadoId: { type: Sequelize.INTEGER, allowNull: false, references: { model: 'ganado', key: 'id' }, onDelete: 'CASCADE', onUpdate: 'CASCADE' },
      desde: { type: Sequelize.DATEONLY, allowNull: true },
      hasta: { type: Sequelize.DATEONLY, allowNull: true }
    });
    await queryInterface.addIndex('ciclos_animales', ['cicloId', 'ganadoId'], { unique: true, name: 'ciclos_animales_pair_uq' });

    await queryInterface.createTable('categorias_financieras', {
      id: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true, allowNull: false },
      fincaId: { type: Sequelize.INTEGER, allowNull: false, references: { model: 'fincas', key: 'id' }, onDelete: 'CASCADE', onUpdate: 'CASCADE' },
      nombre: { type: Sequelize.STRING(100), allowNull: false },
      direccion: { type: Sequelize.ENUM('ingreso', 'egreso'), allowNull: false },
      tipoCosto: { type: Sequelize.ENUM('directo', 'indirecto'), allowNull: true },
      activo: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: true },
      fechaRegistro: { type: Sequelize.DATE, allowNull: false, defaultValue: now },
      fechaActualizacion: { type: Sequelize.DATE, allowNull: false, defaultValue: now }
    });
    await queryInterface.addIndex('categorias_financieras', ['fincaId', 'direccion', 'nombre'], { unique: true, name: 'categorias_finca_direccion_nombre_uq' });

    await queryInterface.createTable('movimientos_financieros', {
      id: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true, allowNull: false },
      fincaId: { type: Sequelize.INTEGER, allowNull: false, references: { model: 'fincas', key: 'id' }, onDelete: 'CASCADE', onUpdate: 'CASCADE' },
      direccion: { type: Sequelize.ENUM('ingreso', 'egreso'), allowNull: false },
      fechaOperacion: { type: Sequelize.DATEONLY, allowNull: false },
      descripcion: { type: Sequelize.STRING(500), allowNull: true },
      moneda: { type: Sequelize.STRING(3), allowNull: false, defaultValue: 'USD' },
      importeTotal: { type: Sequelize.DECIMAL(14, 2), allowNull: false, defaultValue: 0 },
      estado: { type: Sequelize.ENUM('registrado', 'anulado'), allowNull: false, defaultValue: 'registrado' },
      contraparte: { type: Sequelize.STRING(180), allowNull: true },
      comprobante: { type: Sequelize.STRING(100), allowNull: true },
      registradoPorId: { type: Sequelize.INTEGER, allowNull: false, references: { model: 'usuarios', key: 'id' }, onDelete: 'RESTRICT', onUpdate: 'CASCADE' },
      anuladoPorId: { type: Sequelize.INTEGER, allowNull: true, references: { model: 'usuarios', key: 'id' }, onDelete: 'SET NULL', onUpdate: 'CASCADE' },
      motivoAnulacion: { type: Sequelize.TEXT, allowNull: true },
      fechaRegistro: { type: Sequelize.DATE, allowNull: false, defaultValue: now },
      fechaActualizacion: { type: Sequelize.DATE, allowNull: false, defaultValue: now }
    });
    await queryInterface.addIndex('movimientos_financieros', ['fincaId', 'fechaOperacion'], { name: 'movimientos_finca_fecha_idx' });
    await queryInterface.addIndex('movimientos_financieros', ['fincaId', 'estado'], { name: 'movimientos_finca_estado_idx' });

    await queryInterface.createTable('detalles_movimiento', {
      id: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true, allowNull: false },
      movimientoId: { type: Sequelize.INTEGER, allowNull: false, references: { model: 'movimientos_financieros', key: 'id' }, onDelete: 'CASCADE', onUpdate: 'CASCADE' },
      productoId: { type: Sequelize.INTEGER, allowNull: true, references: { model: 'productos_contables', key: 'id' }, onDelete: 'RESTRICT', onUpdate: 'CASCADE' },
      categoriaId: { type: Sequelize.INTEGER, allowNull: true, references: { model: 'categorias_financieras', key: 'id' }, onDelete: 'RESTRICT', onUpdate: 'CASCADE' },
      descripcion: { type: Sequelize.STRING(250), allowNull: false },
      cantidad: { type: Sequelize.DECIMAL(14, 3), allowNull: true },
      unidad: { type: Sequelize.STRING(30), allowNull: true },
      precioUnitario: { type: Sequelize.DECIMAL(14, 4), allowNull: true },
      importeLinea: { type: Sequelize.DECIMAL(14, 2), allowNull: false }
    });
    await queryInterface.addIndex('detalles_movimiento', ['productoId'], { name: 'detalles_producto_idx' });
    await queryInterface.addIndex('detalles_movimiento', ['categoriaId'], { name: 'detalles_categoria_idx' });

    await queryInterface.createTable('asignaciones_financieras', {
      id: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true, allowNull: false },
      detalleMovimientoId: { type: Sequelize.INTEGER, allowNull: false, references: { model: 'detalles_movimiento', key: 'id' }, onDelete: 'CASCADE', onUpdate: 'CASCADE' },
      cicloId: { type: Sequelize.INTEGER, allowNull: false, references: { model: 'ciclos_productivos', key: 'id' }, onDelete: 'RESTRICT', onUpdate: 'CASCADE' },
      ganadoId: { type: Sequelize.INTEGER, allowNull: true, references: { model: 'ganado', key: 'id' }, onDelete: 'SET NULL', onUpdate: 'CASCADE' },
      importeAsignado: { type: Sequelize.DECIMAL(14, 2), allowNull: false },
      cantidadAsignada: { type: Sequelize.DECIMAL(14, 3), allowNull: true },
      tipoCosto: { type: Sequelize.ENUM('directo', 'indirecto'), allowNull: true }
    });
    await queryInterface.addIndex('asignaciones_financieras', ['cicloId'], { name: 'asignaciones_ciclo_idx' });
    await queryInterface.addIndex('asignaciones_financieras', ['ganadoId'], { name: 'asignaciones_ganado_idx' });

    await queryInterface.createTable('eventos_produccion', {
      id: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true, allowNull: false },
      cicloId: { type: Sequelize.INTEGER, allowNull: false, references: { model: 'ciclos_productivos', key: 'id' }, onDelete: 'CASCADE', onUpdate: 'CASCADE' },
      ganadoId: { type: Sequelize.INTEGER, allowNull: true, references: { model: 'ganado', key: 'id' }, onDelete: 'SET NULL', onUpdate: 'CASCADE' },
      tipo: { type: Sequelize.STRING(40), allowNull: false },
      fecha: { type: Sequelize.DATEONLY, allowNull: false },
      cantidad: { type: Sequelize.DECIMAL(14, 3), allowNull: false },
      unidad: { type: Sequelize.STRING(30), allowNull: false },
      observaciones: { type: Sequelize.TEXT, allowNull: true },
      registradoPorId: { type: Sequelize.INTEGER, allowNull: false, references: { model: 'usuarios', key: 'id' }, onDelete: 'RESTRICT', onUpdate: 'CASCADE' },
      fechaRegistro: { type: Sequelize.DATE, allowNull: false, defaultValue: now }
    });
    await queryInterface.addIndex('eventos_produccion', ['cicloId', 'fecha'], { name: 'eventos_ciclo_fecha_idx' });
  },

  async down(queryInterface) {
    const tables = ['eventos_produccion', 'asignaciones_financieras', 'detalles_movimiento', 'movimientos_financieros', 'categorias_financieras', 'ciclos_animales', 'ciclos_productivos', 'productos_contables'];
    for (const table of tables) await queryInterface.dropTable(table);
    const enums = ['enum_asignaciones_financieras_tipoCosto', 'enum_movimientos_financieros_estado', 'enum_movimientos_financieros_direccion', 'enum_categorias_financieras_tipoCosto', 'enum_categorias_financieras_direccion', 'enum_ciclos_productivos_estado', 'enum_productos_contables_tipo'];
    for (const enumName of enums) {
      try { await queryInterface.sequelize.query(`DROP TYPE IF EXISTS "${enumName}";`); } catch (_) {}
    }
  }
};
