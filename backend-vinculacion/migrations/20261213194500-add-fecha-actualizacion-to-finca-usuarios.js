'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    const tableName = 'finca_usuarios';
    const tableDefinition = await queryInterface.describeTable(tableName);

    if (!tableDefinition.fechaActualizacion) {
      await queryInterface.addColumn(tableName, 'fechaActualizacion', {
        type: Sequelize.DATE,
        allowNull: true,
      });

      await queryInterface.sequelize.query(
        `UPDATE "${tableName}" SET "fechaActualizacion" = COALESCE("fechaAsignacion", "fechaRegistro", NOW()) WHERE "fechaActualizacion" IS NULL;`
      );

      await queryInterface.changeColumn(tableName, 'fechaActualizacion', {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.fn('NOW'),
      });
    }
  },

  async down(queryInterface) {
    const tableName = 'finca_usuarios';
    const tableDefinition = await queryInterface.describeTable(tableName);

    if (tableDefinition.fechaActualizacion) {
      await queryInterface.removeColumn(tableName, 'fechaActualizacion');
    }
  },
};