module.exports = {
  up: async (queryInterface, Sequelize) => {
    // 1. Detalles rápidos y modo de equipo en la tabla 'fincas'
    const fincasTable = await queryInterface.describeTable('fincas');

    if (!fincasTable.ubicacion) {
      await queryInterface.addColumn('fincas', 'ubicacion', {
        type: Sequelize.STRING(255),
        allowNull: true,
      });
    }

    if (!fincasTable.descripcion) {
      await queryInterface.addColumn('fincas', 'descripcion', {
        type: Sequelize.TEXT,
        allowNull: true,
      });
    }

    if (!fincasTable.modoEquipo) {
      await queryInterface.addColumn('fincas', 'modoEquipo', {
        type: Sequelize.ENUM('solo', 'con_trabajadores'),
        allowNull: false,
        defaultValue: 'solo',
      });
    }

    // 2. Alinear columnas y defaults en 'finca_usuarios'
    const tables = (await queryInterface.showAllTables()).map((t) =>
      typeof t === 'string' ? t : t.tableName
    );

    if (tables.includes('finca_usuarios')) {
      const fuTable = await queryInterface.describeTable('finca_usuarios');

      if (!fuTable.id) {
        await queryInterface.addColumn('finca_usuarios', 'id', {
          type: Sequelize.INTEGER,
          autoIncrement: true,
          allowNull: false,
        });
      }

      if (!fuTable.rolEnFinca) {
        await queryInterface.addColumn('finca_usuarios', 'rolEnFinca', {
          type: Sequelize.ENUM('administrador', 'trabajador'),
          allowNull: false,
          defaultValue: 'trabajador',
        });
      }

      if (!fuTable.activo) {
        await queryInterface.addColumn('finca_usuarios', 'activo', {
          type: Sequelize.BOOLEAN,
          allowNull: false,
          defaultValue: true,
        });
      }

      if (!fuTable.fechaAsignacion) {
        await queryInterface.addColumn('finca_usuarios', 'fechaAsignacion', {
          type: Sequelize.DATE,
          allowNull: false,
          defaultValue: Sequelize.NOW,
        });
      }

      if (fuTable.fechaRegistro) {
        await queryInterface.changeColumn('finca_usuarios', 'fechaRegistro', {
          type: Sequelize.DATE,
          allowNull: false,
          defaultValue: Sequelize.NOW,
        });
      }

      if (fuTable.fechaActualizacion) {
        await queryInterface.changeColumn('finca_usuarios', 'fechaActualizacion', {
          type: Sequelize.DATE,
          allowNull: true,
          defaultValue: Sequelize.NOW,
        });
      }
    }
  },

  down: async (queryInterface, Sequelize) => {
    const tables = (await queryInterface.showAllTables()).map((t) =>
      typeof t === 'string' ? t : t.tableName
    );

    if (tables.includes('finca_usuarios')) {
      const fuTable = await queryInterface.describeTable('finca_usuarios');

      if (fuTable.fechaActualizacion) {
        await queryInterface.changeColumn('finca_usuarios', 'fechaActualizacion', {
          type: Sequelize.DATE,
          allowNull: true,
          defaultValue: null,
        });
      }

      if (fuTable.fechaRegistro) {
        await queryInterface.changeColumn('finca_usuarios', 'fechaRegistro', {
          type: Sequelize.DATE,
          allowNull: false,
          defaultValue: null,
        });
      }

      if (fuTable.fechaAsignacion) await queryInterface.removeColumn('finca_usuarios', 'fechaAsignacion');
      if (fuTable.activo) await queryInterface.removeColumn('finca_usuarios', 'activo');
      if (fuTable.rolEnFinca) await queryInterface.removeColumn('finca_usuarios', 'rolEnFinca');
      if (fuTable.id) await queryInterface.removeColumn('finca_usuarios', 'id');
    }

    const fincasTable = await queryInterface.describeTable('fincas');
    if (fincasTable.modoEquipo) await queryInterface.removeColumn('fincas', 'modoEquipo');
    if (fincasTable.descripcion) await queryInterface.removeColumn('fincas', 'descripcion');
    if (fincasTable.ubicacion) await queryInterface.removeColumn('fincas', 'ubicacion');

    await queryInterface.sequelize.query(`
      DROP TYPE IF EXISTS "enum_fincas_modoEquipo";
      DROP TYPE IF EXISTS "enum_finca_usuarios_rolEnFinca";
    `);
  },
};