module.exports = {
  up: async (queryInterface, Sequelize) => {
    const tables = (await queryInterface.showAllTables()).map((table) => typeof table === 'string' ? table : table.tableName);
    if (!tables.includes('cultivos')) return;
    const columnas = await queryInterface.describeTable('cultivos');
    if (columnas.portadaImagenId) return;

    const existeTablaImagenes = tables.includes('cultivo_imagenes');
    await queryInterface.addColumn('cultivos', 'portadaImagenId', {
      type: Sequelize.INTEGER,
      allowNull: true,
      ...(existeTablaImagenes ? {
        references: { model: 'cultivo_imagenes', key: 'id' },
        onDelete: 'SET NULL',
        onUpdate: 'CASCADE',
      } : {}),
    });
  },

  down: async (queryInterface) => {
    const tables = (await queryInterface.showAllTables()).map((table) => typeof table === 'string' ? table : table.tableName);
    if (!tables.includes('cultivos')) return;
    const columnas = await queryInterface.describeTable('cultivos');
    if (columnas.portadaImagenId) await queryInterface.removeColumn('cultivos', 'portadaImagenId');
  },
};