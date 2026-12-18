'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    // Extender enum de movimientos_inventario para registrar consumos de insumos de forma idempotente
    await queryInterface.sequelize.query(
      `ALTER TYPE "enum_movimientos_inventario_tipo" ADD VALUE IF NOT EXISTS 'consumo';`
    );

    // Limpiar tabla heredada si hubiera sido migrada previamente
    await queryInterface.sequelize.query(`DROP TABLE IF EXISTS "consumos_agua";`);

    const now = Sequelize.literal('CURRENT_TIMESTAMP');
    await queryInterface.createTable('consumos_lote', {
      id: {
        type: Sequelize.INTEGER,
        primaryKey: true,
        autoIncrement: true,
        allowNull: false,
      },
      fincaId: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: 'fincas', key: 'id' },
        onDelete: 'CASCADE',
        onUpdate: 'CASCADE',
      },
      loteId: {
        type: Sequelize.INTEGER,
        allowNull: true,
        references: { model: 'lotes', key: 'id' },
        onDelete: 'SET NULL',
        onUpdate: 'CASCADE',
      },
      loteNombreSnapshot: {
        type: Sequelize.STRING(255),
        allowNull: false,
      },
      ganadoId: {
        type: Sequelize.INTEGER,
        allowNull: true,
        references: { model: 'ganado', key: 'id' },
        onDelete: 'SET NULL',
        onUpdate: 'CASCADE',
      },
      productoInventarioId: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: 'productos_inventario', key: 'id' },
        onDelete: 'RESTRICT',
        onUpdate: 'CASCADE',
      },
      productoNombreSnapshot: {
        type: Sequelize.STRING(160),
        allowNull: false,
      },
      categoriaSnapshot: {
        type: Sequelize.STRING(40),
        allowNull: true,
      },
      unidadSnapshot: {
        type: Sequelize.STRING(30),
        allowNull: false,
      },
      movimientoInventarioId: {
        type: Sequelize.INTEGER,
        allowNull: false,
        unique: true,
        references: { model: 'movimientos_inventario', key: 'id' },
        onDelete: 'RESTRICT',
        onUpdate: 'CASCADE',
      },
      operacionId: {
        type: Sequelize.STRING(100),
        allowNull: true,
      },
      fecha: {
        type: Sequelize.DATEONLY,
        allowNull: false,
      },
      cantidad: {
        type: Sequelize.DECIMAL(14, 3),
        allowNull: false,
      },
      costoUnitario: {
        type: Sequelize.DECIMAL(14, 4),
        allowNull: false,
        defaultValue: 0,
      },
      costoTotal: {
        type: Sequelize.DECIMAL(14, 2),
        allowNull: false,
        defaultValue: 0,
      },
      observaciones: {
        type: Sequelize.STRING(500),
        allowNull: true,
      },
      registradoPorId: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: 'usuarios', key: 'id' },
        onDelete: 'RESTRICT',
        onUpdate: 'CASCADE',
      },
      fechaRegistro: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: now,
      },
      fechaActualizacion: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: now,
      },
    });

    await queryInterface.sequelize.query(
      `ALTER TABLE "consumos_lote" ADD CONSTRAINT "consumos_lote_cantidad_positive" CHECK ("cantidad" > 0);`
    );
    await queryInterface.sequelize.query(
      `ALTER TABLE "consumos_lote" ADD CONSTRAINT "consumos_lote_costo_unitario_non_negative" CHECK ("costoUnitario" >= 0);`
    );
    await queryInterface.sequelize.query(
      `ALTER TABLE "consumos_lote" ADD CONSTRAINT "consumos_lote_costo_total_non_negative" CHECK ("costoTotal" >= 0);`
    );

    await queryInterface.addIndex('consumos_lote', ['fincaId', 'loteId', 'fecha'], {
      name: 'consumos_lote_finca_lote_fecha_idx',
    });

    await queryInterface.addIndex('consumos_lote', ['fincaId', 'productoInventarioId'], {
      name: 'consumos_lote_finca_producto_idx',
    });

    await queryInterface.addIndex('consumos_lote', ['movimientoInventarioId'], {
      unique: true,
      name: 'consumos_lote_movimiento_uq',
    });

    await queryInterface.sequelize.query(
      `CREATE UNIQUE INDEX "consumos_lote_finca_operacion_uq" ON "consumos_lote" ("fincaId", "operacionId") WHERE "operacionId" IS NOT NULL;`
    );
  },

  async down(queryInterface) {
    await queryInterface.dropTable('consumos_lote');
  },
};
