<<<<<<< HEAD
module.exports = {
  up: async (queryInterface, Sequelize) => {
    const sequelize = queryInterface.sequelize;

    await sequelize.transaction(async (transaction) => {
      const columnasGanado = await queryInterface.describeTable('ganado', { transaction });
      if (!columnasGanado.cantidad) {
        await queryInterface.addColumn('ganado', 'cantidad', {
          type: Sequelize.INTEGER,
          allowNull: false,
          defaultValue: 1,
        }, { transaction });
      }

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

        -- La rama contable crea estas relaciones antes de esta migración.
        -- Reasignarlas antes de borrar animales evita perder ciclos y vínculos contables.
        DO $$
        BEGIN
          IF to_regclass('public.ciclos_animales') IS NOT NULL THEN
            WITH mapeos AS (
              SELECT ca."id", ca."cicloId", cohortes."idGrupo",
                ROW_NUMBER() OVER (PARTITION BY ca."cicloId", cohortes."idGrupo" ORDER BY ca."id") AS "orden"
              FROM "ciclos_animales" AS ca
              JOIN "_ganado_cohortes" AS cohortes ON ca."ganadoId" = cohortes."idOriginal"
            )
            DELETE FROM "ciclos_animales" AS ca
            USING mapeos
            WHERE ca."id" = mapeos."id" AND mapeos."orden" > 1;

            UPDATE "ciclos_animales" AS ca
            SET "ganadoId" = cohortes."idGrupo"
            FROM "_ganado_cohortes" AS cohortes
            WHERE ca."ganadoId" = cohortes."idOriginal"
              AND cohortes."idOriginal" <> cohortes."idGrupo";
          END IF;

          IF to_regclass('public.asignaciones_financieras') IS NOT NULL THEN
            UPDATE "asignaciones_financieras" AS af
            SET "ganadoId" = cohortes."idGrupo"
            FROM "_ganado_cohortes" AS cohortes
            WHERE af."ganadoId" = cohortes."idOriginal"
              AND cohortes."idOriginal" <> cohortes."idGrupo";
          END IF;

          IF to_regclass('public.eventos_produccion') IS NOT NULL THEN
            UPDATE "eventos_produccion" AS ep
            SET "ganadoId" = cohortes."idGrupo"
            FROM "_ganado_cohortes" AS cohortes
            WHERE ep."ganadoId" = cohortes."idOriginal"
              AND cohortes."idOriginal" <> cohortes."idGrupo";
          END IF;
        END;
        $$;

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
=======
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
>>>>>>> 05e741b515430e6cda6f87856e242a4234a7f878
