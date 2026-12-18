'use strict';

module.exports = {
  async up(queryInterface) {
    await queryInterface.sequelize.query(
      `ALTER TYPE "enum_movimientos_inventario_tipo" ADD VALUE IF NOT EXISTS 'consumo';`
    );
  },

  // PostgreSQL no permite quitar un valor de ENUM de forma segura; conservarlo
  // hace que el rollback no destruya movimientos de consumo ya registrados.
  async down() {},
};
