module.exports = {
  up: async (queryInterface) => {
    await queryInterface.sequelize.query(`
      DO $$
      BEGIN
        IF EXISTS (SELECT 1 FROM pg_type WHERE typname = 'enum_cultivos_unidad') THEN
          ALTER TYPE "enum_cultivos_unidad" ADD VALUE IF NOT EXISTS 'kilometros';
        END IF;
      END$$;
    `);

    const table = await queryInterface.describeTable('cultivos');
    if (table.area) {
      await queryInterface.sequelize.query(`
        ALTER TABLE "cultivos" ALTER COLUMN "area" TYPE NUMERIC(14, 6);
      `);
    }
  },

  down: async () => {
    // No se revierte el valor del ENUM ni la precisión para evitar truncamiento de datos existentes.
  },
};
