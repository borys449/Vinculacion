module.exports = {
  up: async (queryInterface, Sequelize) => {
    const tables = (await queryInterface.showAllTables()).map((table) => typeof table === 'string' ? table : table.tableName);
    if (!tables.includes('cultivos')) return;
    const cultivoColumns = await queryInterface.describeTable('cultivos');
    if (!cultivoColumns.tipoCosecha) {
      await queryInterface.addColumn('cultivos', 'tipoCosecha', {
        type: Sequelize.STRING(20),
        allowNull: false,
        defaultValue: 'unica',
      });
    }
    const columnasCultivo = await queryInterface.describeTable('cultivos');
    if (!columnasCultivo.nombreNormalizado) {
      await queryInterface.addColumn('cultivos', 'nombreNormalizado', {
        type: Sequelize.STRING(255),
        allowNull: false,
        defaultValue: '',
      });
      await queryInterface.sequelize.query(`UPDATE cultivos SET "nombreNormalizado" = lower(trim(regexp_replace(translate("nombre", 'áéíóúÁÉÍÓÚñÑ', 'aeiouAEIOUnN'), '\\s+', ' ', 'g')))`);
    }
    await queryInterface.sequelize.query(`UPDATE cultivos SET "nombreNormalizado" = lower(trim(regexp_replace(translate("nombre", 'áéíóúÁÉÍÓÚñÑ', 'aeiouAEIOUnN'), '\\s+', ' ', 'g'))) WHERE "nombreNormalizado" = ''`);
    const indiceNormalizado = await queryInterface.showIndex('cultivos');
    if (!indiceNormalizado.some((index) => index.name === 'cultivos_nombre_normalizado_finca')) {
      await queryInterface.addIndex('cultivos', ['fincaId', 'nombreNormalizado'], { name: 'cultivos_nombre_normalizado_finca' });
    }
    await queryInterface.changeColumn('cultivos', 'ubicacion', {
      type: Sequelize.STRING(255),
      allowNull: true,
      defaultValue: '',
    });
    if (!tables.includes('cosechas_cultivo')) {
      await queryInterface.createTable('cosechas_cultivo', {
        id: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true, allowNull: false },
        estado: { type: Sequelize.STRING(20), allowNull: false, defaultValue: 'en_curso' },
        fechaInicio: { type: Sequelize.DATEONLY, allowNull: false },
        fechaCulminacion: { type: Sequelize.DATEONLY, allowNull: true },
        rendimiento: { type: Sequelize.DECIMAL(12, 2), allowNull: true },
        unidadRendimiento: { type: Sequelize.STRING(50), allowNull: true },
        ingresos: { type: Sequelize.DECIMAL(12, 2), allowNull: true },
        costos: { type: Sequelize.DECIMAL(12, 2), allowNull: true },
        gananciaNeta: { type: Sequelize.DECIMAL(12, 2), allowNull: true },
        productos: { type: Sequelize.JSONB, allowNull: false, defaultValue: [] },
        observaciones: { type: Sequelize.TEXT, allowNull: true },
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
        registradoPorId: {
          type: Sequelize.INTEGER,
          allowNull: false,
          references: { model: 'usuarios', key: 'id' },
          onDelete: 'RESTRICT',
          onUpdate: 'CASCADE',
        },
        fechaRegistro: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.NOW },
      });
    }
    const cosechaColumns = await queryInterface.describeTable('cosechas_cultivo');
    if (!cosechaColumns.productos) {
      await queryInterface.addColumn('cosechas_cultivo', 'productos', {
        type: Sequelize.JSONB,
        allowNull: false,
        defaultValue: [],
      });
    }
    const indices = await queryInterface.showIndex('cosechas_cultivo');
    if (!indices.some((index) => index.name === 'cosechas_unica_en_curso')) {
      await queryInterface.addIndex('cosechas_cultivo', ['cultivoId'], {
        name: 'cosechas_unica_en_curso',
        unique: true,
        where: { estado: 'en_curso' },
      });
    }

    const registroColumns = await queryInterface.describeTable('registros');
    if (!registroColumns.cosechaId) {
      await queryInterface.addColumn('registros', 'cosechaId', {
        type: Sequelize.INTEGER,
        allowNull: true,
        references: { model: 'cosechas_cultivo', key: 'id' },
        onDelete: 'SET NULL',
        onUpdate: 'CASCADE',
      });
    }
  },

  down: async (queryInterface) => {
    const registroColumns = await queryInterface.describeTable('registros');
    if (registroColumns.cosechaId) await queryInterface.removeColumn('registros', 'cosechaId');
    const tables = (await queryInterface.showAllTables()).map((table) => typeof table === 'string' ? table : table.tableName);
    if (tables.includes('cosechas_cultivo')) await queryInterface.dropTable('cosechas_cultivo');
    const tables = (await queryInterface.showAllTables()).map((table) => typeof table === 'string' ? table : table.tableName);
    if (tables.includes('cultivos')) {
      const cultivoColumns = await queryInterface.describeTable('cultivos');
      const indices = await queryInterface.showIndex('cultivos');
      if (indices.some((index) => index.name === 'cultivos_nombre_normalizado_finca')) {
      await queryInterface.removeIndex('cultivos', 'cultivos_nombre_normalizado_finca');
      }
      if (cultivoColumns.nombreNormalizado) await queryInterface.removeColumn('cultivos', 'nombreNormalizado');
      if (cultivoColumns.tipoCosecha) await queryInterface.removeColumn('cultivos', 'tipoCosecha');
    }
  },
};
