'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    const tableName = 'usuarios';
    const tableDefinition = await queryInterface.describeTable(tableName);

    if (tableDefinition.fincaId) {
      await queryInterface.changeColumn(tableName, 'fincaId', {
        type: Sequelize.INTEGER,
        allowNull: true,
        references: {
          model: 'fincas',
          key: 'id',
        },
        onUpdate: 'CASCADE',
        onDelete: 'SET NULL',
      });
    }
  },

  async down(queryInterface, Sequelize) {
    const tableName = 'usuarios';
    const tableDefinition = await queryInterface.describeTable(tableName);

    if (tableDefinition.fincaId) {
      await queryInterface.changeColumn(tableName, 'fincaId', {
        type: Sequelize.INTEGER,
        allowNull: false,
      });
    }
  },
};