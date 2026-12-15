module.exports = {
  up: async (queryInterface, Sequelize) => {
    const tables = (await queryInterface.showAllTables()).map((t) =>
      typeof t === 'string' ? t : t.tableName
    );

    if (!tables.includes('finca_usuarios')) {
      await queryInterface.createTable('finca_usuarios', {
        id: {
          type: Sequelize.INTEGER,
          primaryKey: true,
          autoIncrement: true,
          allowNull: false,
        },
        fincaId: {
          type: Sequelize.INTEGER,
          allowNull: false,
          references: {
            model: 'fincas',
            key: 'id',
          },
          onDelete: 'CASCADE',
          onUpdate: 'CASCADE',
        },
        usuarioId: {
          type: Sequelize.INTEGER,
          allowNull: false,
          references: {
            model: 'usuarios',
            key: 'id',
          },
          onDelete: 'CASCADE',
          onUpdate: 'CASCADE',
        },
        rolEnFinca: {
          type: Sequelize.ENUM('administrador', 'trabajador'),
          allowNull: false,
          defaultValue: 'trabajador',
        },
        activo: {
          type: Sequelize.BOOLEAN,
          allowNull: false,
          defaultValue: true,
        },
        fechaAsignacion: {
          type: Sequelize.DATE,
          allowNull: false,
          defaultValue: Sequelize.NOW,
        },
      });

      await queryInterface.addIndex('finca_usuarios', ['fincaId', 'usuarioId'], {
        unique: true,
        name: 'finca_usuarios_finca_usuario_unique',
      });
    }
  },

  down: async (queryInterface) => {
    const tables = (await queryInterface.showAllTables()).map((t) =>
      typeof t === 'string' ? t : t.tableName
    );

    if (tables.includes('finca_usuarios')) {
      await queryInterface.dropTable('finca_usuarios');
    }

    await queryInterface.sequelize.query(`
      DROP TYPE IF EXISTS "enum_finca_usuarios_rolEnFinca";
    `);
  },
};