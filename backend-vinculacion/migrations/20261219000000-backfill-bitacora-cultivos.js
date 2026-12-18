'use strict';

module.exports = {
  async up(queryInterface) {
    const tables = (await queryInterface.showAllTables()).map((item) => typeof item === 'string' ? item : item.tableName);
    if (!tables.includes('cultivos') || !tables.includes('registros')) return;

    const columnasRegistro = await queryInterface.describeTable('registros');
    if (!columnasRegistro.cosechaId) return;

    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.sequelize.query(`
        INSERT INTO registros (
          tipo, categoria, descripcion, fecha, "cultivoId", "fincaId", "loteId",
          "registradoPorId", "fechaRegistro"
        )
        SELECT
          'cultivo', 'Creación de Cultivo',
          'Registro inicial del cultivo ' || c.nombre || ' en el lote ' || COALESCE(l.nombre, 'sin lote') ||
            '. Fecha de siembra: ' || c."fechaSiembra"::text || '.',
          COALESCE(c."fechaRegistro", c."fechaSiembra"::timestamp), c.id, c."fincaId", c."loteId",
          c."responsableId", COALESCE(c."fechaRegistro", c."fechaSiembra"::timestamp)
        FROM cultivos c
        LEFT JOIN lotes l ON l.id = c."loteId"
        WHERE NOT EXISTS (
          SELECT 1 FROM registros r
          WHERE r."cultivoId" = c.id AND r.categoria = 'Creación de Cultivo'
        )
      `, { transaction });

      if (tables.includes('cosechas_cultivo')) {
        await queryInterface.sequelize.query(`
          INSERT INTO registros (
            tipo, categoria, descripcion, fecha, "cultivoId", "cosechaId", "fincaId", "loteId",
            "registradoPorId", "fechaRegistro"
          )
          SELECT
            'cultivo', 'Inicio de cosecha',
            'Se inició una cosecha del cultivo ' || c.nombre || '.',
            cc."fechaInicio"::timestamp, cc."cultivoId", cc.id, cc."fincaId", c."loteId",
            cc."registradoPorId", COALESCE(cc."fechaRegistro", cc."fechaInicio"::timestamp)
          FROM cosechas_cultivo cc
          INNER JOIN cultivos c ON c.id = cc."cultivoId"
          WHERE NOT EXISTS (
            SELECT 1 FROM registros r
            WHERE r."cosechaId" = cc.id AND r.categoria = 'Inicio de cosecha'
          )
        `, { transaction });

        await queryInterface.sequelize.query(`
          INSERT INTO registros (
            tipo, categoria, descripcion, fecha, cantidad, observaciones,
            "cultivoId", "cosechaId", "fincaId", "loteId", "registradoPorId", "fechaRegistro"
          )
          SELECT
            'cultivo', 'Cosecha culminada',
            'Se culminó una cosecha del cultivo ' || c.nombre || '. Rendimiento: ' ||
              COALESCE(cc.rendimiento::text, 'sin registrar') || ' ' || COALESCE(cc."unidadRendimiento", '') || '.',
            COALESCE(cc."fechaCulminacion"::timestamp, cc."fechaRegistro"),
            cc.rendimiento,
            cc.observaciones, cc."cultivoId", cc.id, cc."fincaId", c."loteId",
            cc."registradoPorId", COALESCE(cc."fechaCulminacion"::timestamp, cc."fechaRegistro")
          FROM cosechas_cultivo cc
          INNER JOIN cultivos c ON c.id = cc."cultivoId"
          WHERE cc.estado IN ('culminada', 'pendiente_cierre')
            AND NOT EXISTS (
              SELECT 1 FROM registros r
              WHERE r."cosechaId" = cc.id AND r.categoria = 'Cosecha culminada'
            )
        `, { transaction });
      }
    });
  },

  async down() {
    // No se borran eventos auditables creados durante la migración.
  },
};
