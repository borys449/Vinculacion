'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    const tableName = 'finca_usuarios';
    const tableDefinition = await queryInterface.describeTable(tableName);

    if (!tableDefinition.favorita) {
      await queryInterface.addColumn(tableName, 'favorita', {
        type: Sequelize.BOOLEAN,
        allowNull: false,
        defaultValue: false,
      });
    }
  },

  async down(queryInterface) {
    const tableName = 'finca_usuarios';
    const tableDefinition = await queryInterface.describeTable(tableName);

    if (tableDefinition.favorita) {
      await queryInterface.removeColumn(tableName, 'favorita');
    }
  },
};
