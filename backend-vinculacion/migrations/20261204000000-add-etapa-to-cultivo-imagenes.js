module.exports = {
  up: async (queryInterface, Sequelize) => {
    const tables = await queryInterface.showAllTables();
    if (!tables.includes('cultivo_imagenes')) return;

    const columns = await queryInterface.describeTable('cultivo_imagenes');
    if (!columns.etapa) {
      await queryInterface.addColumn('cultivo_imagenes', 'etapa', {
        type: Sequelize.ENUM('siembra', 'crecimiento', 'cosecha'),
        allowNull: false,
        defaultValue: 'siembra',
      });
    }
  },

  down: async (queryInterface) => {
    const tables = await queryInterface.showAllTables();
    if (!tables.includes('cultivo_imagenes')) return;
    const columns = await queryInterface.describeTable('cultivo_imagenes');
    if (columns.etapa) await queryInterface.removeColumn('cultivo_imagenes', 'etapa');
  },
};
