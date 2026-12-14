module.exports = {
  up: async (queryInterface, Sequelize) => {
    const sequelize = queryInterface.sequelize;

    await sequelize.transaction(async (transaction) => {
      await queryInterface.addColumn('ganado', 'cantidad', {
        type: Sequelize.INTEGER,
        allowNull: false,
        defaultValue: 1,
      }, { transaction });

      await sequelize.query(`
        CREATE TEMPORARY TABLE "_ganado_cohortes" ON COMMIT DROP AS
        WITH numerados AS (
          SELECT
            *,
            ROW_NUMBER() OVER (
              PARTITION BY
                "fincaId", "loteId", "responsableId", "tipo", "especie", "raza",
                "proposito", "fechaNacimiento", "sexo", "estadoSalud", "estado",
                "observaciones", "foto", "activo"
              ORDER BY "id"
            ) AS "numeroEnCohorte"
          FROM "ganado"
        )
        SELECT
          "id" AS "idOriginal",
          MIN("id") OVER (
            PARTITION BY
              "fincaId", "loteId", "responsableId", "tipo", "especie", "raza",
              "proposito", "fechaNacimiento", "sexo", "estadoSalud", "estado",
              "observaciones", "foto", "activo", FLOOR(("numeroEnCohorte" - 1) / 1000)
          ) AS "idGrupo",
          COUNT(*) OVER (
            PARTITION BY
              "fincaId", "loteId", "responsableId", "tipo", "especie", "raza",
              "proposito", "fechaNacimiento", "sexo", "estadoSalud", "estado",
              "observaciones", "foto", "activo", FLOOR(("numeroEnCohorte" - 1) / 1000)
          )::INTEGER AS "cantidad",
          AVG("pesoInicial") OVER (
            PARTITION BY
              "fincaId", "loteId", "responsableId", "tipo", "especie", "raza",
              "proposito", "fechaNacimiento", "sexo", "estadoSalud", "estado",
              "observaciones", "foto", "activo", FLOOR(("numeroEnCohorte" - 1) / 1000)
          ) AS "pesoInicialPromedio",
          AVG("pesoActual") OVER (
            PARTITION BY
              "fincaId", "loteId", "responsableId", "tipo", "especie", "raza",
              "proposito", "fechaNacimiento", "sexo", "estadoSalud", "estado",
              "observaciones", "foto", "activo", FLOOR(("numeroEnCohorte" - 1) / 1000)
          ) AS "pesoActualPromedio",
          AVG("produccionEstimadaDiaria") OVER (
            PARTITION BY
              "fincaId", "loteId", "responsableId", "tipo", "especie", "raza",
              "proposito", "fechaNacimiento", "sexo", "estadoSalud", "estado",
              "observaciones", "foto", "activo", FLOOR(("numeroEnCohorte" - 1) / 1000)
          ) AS "produccionEstimadaPromedio"
        FROM numerados;

        UPDATE "ganado" AS g
        SET "cantidad" = cohortes."cantidad",
            "pesoInicial" = cohortes."pesoInicialPromedio",
            "pesoActual" = cohortes."pesoActualPromedio",
            "produccionEstimadaDiaria" = cohortes."produccionEstimadaPromedio"
        FROM "_ganado_cohortes" AS cohortes
        WHERE g."id" = cohortes."idGrupo";

        UPDATE "registros" AS r
        SET "ganadoId" = cohortes."idGrupo"
        FROM "_ganado_cohortes" AS cohortes
        WHERE r."ganadoId" = cohortes."idOriginal"
          AND cohortes."idOriginal" <> cohortes."idGrupo";

        DELETE FROM "ganado" AS g
        USING "_ganado_cohortes" AS cohortes
        WHERE g."id" = cohortes."idOriginal"
          AND cohortes."idOriginal" <> cohortes."idGrupo";

        ALTER TABLE "ganado"
        ADD CONSTRAINT "ganado_cantidad_positive" CHECK ("cantidad" > 0);
      `, { transaction });
    });
  },

  down: async () => {
    throw new Error('No se puede deshacer la consolidación sin recrear los registros individuales originales.');
  },
};
