module.exports = {
  up: async (queryInterface, Sequelize) => {
    const fincasTable = await queryInterface.describeTable('fincas');

    if (!fincasTable.modoGestion) {
      await queryInterface.addColumn('fincas', 'modoGestion', {
        type: Sequelize.ENUM('basico', 'avanzado'),
        allowNull: false,
        defaultValue: 'avanzado',
      });
    }

    if (!fincasTable.areaTotal) {
      await queryInterface.addColumn('fincas', 'areaTotal', {
        type: Sequelize.DECIMAL(14, 6),
        allowNull: true,
      });
    }

    if (!fincasTable.unidadArea) {
      await queryInterface.addColumn('fincas', 'unidadArea', {
        type: Sequelize.ENUM('metros', 'hectareas', 'kilometros'),
        allowNull: false,
        defaultValue: 'hectareas',
      });
    }

    const lotesTable = await queryInterface.describeTable('lotes');

    if (lotesTable.geometria && lotesTable.geometria.allowNull === false) {
      await queryInterface.changeColumn('lotes', 'geometria', {
        type: Sequelize.JSONB,
        allowNull: true,
      });
    }

    if (!lotesTable.area) {
      await queryInterface.addColumn('lotes', 'area', {
        type: Sequelize.DECIMAL(14, 6),
        allowNull: true,
      });
    }

    if (!lotesTable.unidad) {
      await queryInterface.addColumn('lotes', 'unidad', {
        type: Sequelize.ENUM('metros', 'hectareas', 'kilometros'),
        allowNull: false,
        defaultValue: 'hectareas',
      });
    }
  },

  down: async (queryInterface, Sequelize) => {
    const fincasTable = await queryInterface.describeTable('fincas');
    if (fincasTable.unidadArea) await queryInterface.removeColumn('fincas', 'unidadArea');
    if (fincasTable.areaTotal) await queryInterface.removeColumn('fincas', 'areaTotal');
    if (fincasTable.modoGestion) await queryInterface.removeColumn('fincas', 'modoGestion');

    const lotesTable = await queryInterface.describeTable('lotes');
    if (lotesTable.unidad) await queryInterface.removeColumn('lotes', 'unidad');
    if (lotesTable.area) await queryInterface.removeColumn('lotes', 'area');
    if (lotesTable.geometria) {
      await queryInterface.changeColumn('lotes', 'geometria', {
        type: Sequelize.JSONB,
        allowNull: false,
      });
    }
  },
};
