module.exports = {
  up: async (queryInterface, Sequelize) => {
    const tables = await queryInterface.showAllTables();
    if (tables.includes('cultivo_imagenes')) return;

    await queryInterface.createTable('cultivo_imagenes', {
      id: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true, allowNull: false },
      titulo: { type: Sequelize.STRING(150), allowNull: false },
      descripcion: { type: Sequelize.TEXT, allowNull: false, defaultValue: '' },
      archivo: { type: Sequelize.STRING(255), allowNull: false },
      mimeType: { type: Sequelize.STRING(50), allowNull: false },
      tamano: { type: Sequelize.INTEGER, allowNull: false },
      cultivoId: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: 'cultivos', key: 'id' },
        onDelete: 'CASCADE',
        onUpdate: 'CASCADE',
      },
      fincaId: {
        type: Sequelize.INTEGER,
        allowNull: true,
        references: { model: 'fincas', key: 'id' },
        onDelete: 'CASCADE',
        onUpdate: 'CASCADE',
      },
      subidoPorId: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: 'usuarios', key: 'id' },
        onDelete: 'RESTRICT',
        onUpdate: 'CASCADE',
      },
      fechaRegistro: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.NOW },
    });
    await queryInterface.addIndex('cultivo_imagenes', ['cultivoId', 'fechaRegistro']);
  },

  down: async (queryInterface) => {
    const tables = await queryInterface.showAllTables();
    if (tables.includes('cultivo_imagenes')) await queryInterface.dropTable('cultivo_imagenes');
  },
};
