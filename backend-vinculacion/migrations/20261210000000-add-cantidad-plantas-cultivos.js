module.exports = {
  up: async (queryInterface, Sequelize) => {
    const tables = (await queryInterface.showAllTables()).map((table) => typeof table === 'string' ? table : table.tableName);
    if (!tables.includes('cultivos')) return;

    const columns = await queryInterface.describeTable('cultivos');
    if (!columns.cantidadPlantas) {
      await queryInterface.addColumn('cultivos', 'cantidadPlantas', {
        type: Sequelize.INTEGER,
        allowNull: true,
      });
    }
  },

  down: async (queryInterface) => {
    const tables = (await queryInterface.showAllTables()).map((table) => typeof table === 'string' ? table : table.tableName);
    if (!tables.includes('cultivos')) return;

    const columns = await queryInterface.describeTable('cultivos');
    if (columns.cantidadPlantas) await queryInterface.removeColumn('cultivos', 'cantidadPlantas');
  },
};
