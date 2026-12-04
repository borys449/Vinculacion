module.exports = {
  up: async (queryInterface) => {
    await queryInterface.sequelize.query(`
      DO $$
      BEGIN
        IF EXISTS (SELECT 1 FROM pg_type WHERE typname = 'enum_ganado_tipo') THEN
          ALTER TYPE "enum_ganado_tipo" ADD VALUE IF NOT EXISTS 'avicola';
        END IF;
      END$$;
    `);

    await queryInterface.sequelize.query(`
      UPDATE "ganado"
      SET "tipo" = 'avicola'
      WHERE "tipo" = 'oviparo';
    `);
  },

  down: async () => {
    // No se revierten los valores para evitar confundir registros avícolas previos.
  },
};
