module.exports = {
  up: async (queryInterface) => {
    await queryInterface.sequelize.query(`
      DO $$
      BEGIN
        IF EXISTS (SELECT 1 FROM pg_type WHERE typname = 'enum_ganado_proposito') THEN
          ALTER TYPE "enum_ganado_proposito" ADD VALUE IF NOT EXISTS 'lana';
        END IF;
      END$$;
    `);
  },

  down: async () => {
    // PostgreSQL no permite eliminar un valor de ENUM sin recrear el tipo y migrar sus datos.
  },
};
