'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    const now = Sequelize.literal('CURRENT_TIMESTAMP');
    await queryInterface.createTable('productos_inventario', {
      id: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true, allowNull: false },
      fincaId: { type: Sequelize.INTEGER, allowNull: false, references: { model: 'fincas', key: 'id' }, onDelete: 'CASCADE', onUpdate: 'CASCADE' },
      nombre: { type: Sequelize.STRING(160), allowNull: false },
      categoria: { type: Sequelize.ENUM('semillas', 'fertilizantes', 'plaguicidas', 'alimento', 'veterinaria', 'herramientas', 'otro'), allowNull: false },
      unidad: { type: Sequelize.STRING(30), allowNull: false },
      activo: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: true },
      fechaRegistro: { type: Sequelize.DATE, allowNull: false, defaultValue: now },
      fechaActualizacion: { type: Sequelize.DATE, allowNull: false, defaultValue: now },
    });
    await queryInterface.addIndex('productos_inventario', ['fincaId', 'categoria', 'nombre'], { unique: true, name: 'producto_inventario_finca_nombre_uq' });

    await queryInterface.createTable('movimientos_inventario', {
      id: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true, allowNull: false },
      fincaId: { type: Sequelize.INTEGER, allowNull: false, references: { model: 'fincas', key: 'id' }, onDelete: 'CASCADE', onUpdate: 'CASCADE' },
      tipo: { type: Sequelize.ENUM('compra', 'venta'), allowNull: false },
      fecha: { type: Sequelize.DATEONLY, allowNull: false },
      contraparte: { type: Sequelize.STRING(180), allowNull: true },
      comprobante: { type: Sequelize.STRING(100), allowNull: true },
      descripcion: { type: Sequelize.STRING(500), allowNull: true },
      importeTotal: { type: Sequelize.DECIMAL(14, 2), allowNull: false, defaultValue: 0 },
      registradoPorId: { type: Sequelize.INTEGER, allowNull: false, references: { model: 'usuarios', key: 'id' }, onDelete: 'RESTRICT', onUpdate: 'CASCADE' },
      fechaRegistro: { type: Sequelize.DATE, allowNull: false, defaultValue: now },
      fechaActualizacion: { type: Sequelize.DATE, allowNull: false, defaultValue: now },
    });
    await queryInterface.addIndex('movimientos_inventario', ['fincaId', 'tipo', 'fecha'], { name: 'movimientos_inventario_finca_fecha_idx' });

    await queryInterface.createTable('detalles_inventario', {
      id: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true, allowNull: false },
      movimientoId: { type: Sequelize.INTEGER, allowNull: false, references: { model: 'movimientos_inventario', key: 'id' }, onDelete: 'CASCADE', onUpdate: 'CASCADE' },
      productoInventarioId: { type: Sequelize.INTEGER, allowNull: true, references: { model: 'productos_inventario', key: 'id' }, onDelete: 'RESTRICT', onUpdate: 'CASCADE' },
      registroProduccionId: { type: Sequelize.INTEGER, allowNull: true, references: { model: 'registros', key: 'id' }, onDelete: 'RESTRICT', onUpdate: 'CASCADE' },
      ganadoId: { type: Sequelize.INTEGER, allowNull: true, references: { model: 'ganado', key: 'id' }, onDelete: 'RESTRICT', onUpdate: 'CASCADE' },
      cultivoDestinoId: { type: Sequelize.INTEGER, allowNull: true, references: { model: 'cultivos', key: 'id' }, onDelete: 'SET NULL', onUpdate: 'CASCADE' },
      ganadoDestinoId: { type: Sequelize.INTEGER, allowNull: true, references: { model: 'ganado', key: 'id' }, onDelete: 'SET NULL', onUpdate: 'CASCADE' },
      nombreSnapshot: { type: Sequelize.STRING(180), allowNull: false },
      categoriaSnapshot: { type: Sequelize.STRING(40), allowNull: true },
      cantidad: { type: Sequelize.DECIMAL(14, 3), allowNull: false },
      unidad: { type: Sequelize.STRING(30), allowNull: false },
      precioUnitario: { type: Sequelize.DECIMAL(14, 4), allowNull: false },
      importeLinea: { type: Sequelize.DECIMAL(14, 2), allowNull: false },
    });
    await queryInterface.addIndex('detalles_inventario', ['productoInventarioId'], { name: 'detalles_inventario_producto_idx' });
    await queryInterface.addIndex('detalles_inventario', ['registroProduccionId'], { name: 'detalles_inventario_produccion_idx' });
    await queryInterface.addIndex('detalles_inventario', ['ganadoId'], { name: 'detalles_inventario_ganado_idx' });
  },

  async down(queryInterface) {
    await queryInterface.dropTable('detalles_inventario');
    await queryInterface.dropTable('movimientos_inventario');
    await queryInterface.dropTable('productos_inventario');
    for (const name of ['enum_movimientos_inventario_tipo', 'enum_productos_inventario_categoria']) {
      await queryInterface.sequelize.query(`DROP TYPE IF EXISTS "${name}";`);
    }
  },
};
