'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    const tables = (await queryInterface.showAllTables()).map((item) => typeof item === 'string' ? item : item.tableName);
    if (tables.includes('detalles_inventario')) {
      const columns = await queryInterface.describeTable('detalles_inventario');
      if (!columns.cosechaDestinoId) {
        await queryInterface.addColumn('detalles_inventario', 'cosechaDestinoId', {
          type: Sequelize.INTEGER,
          allowNull: true,
          references: { model: 'cosechas_cultivo', key: 'id' },
          onDelete: 'SET NULL',
          onUpdate: 'CASCADE',
        });
      }
    }
    // Los registros con el estado legado pending_cierre se interpretan como
    // culminados por la API. No se altera el historial almacenado.
  },

  async down(queryInterface) {
    const tables = (await queryInterface.showAllTables()).map((item) => typeof item === 'string' ? item : item.tableName);
    if (tables.includes('detalles_inventario')) {
      const columns = await queryInterface.describeTable('detalles_inventario');
      if (columns.cosechaDestinoId) await queryInterface.removeColumn('detalles_inventario', 'cosechaDestinoId');
    }
    // Los estados culminados se conservan: no se puede reconstruir si antes
    // estaban pendientes sin guardar una marca adicional.
  },
};
