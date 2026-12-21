const cleanText = (value, max = 1000) => String(value || '').trim().slice(0, max);
const money = (value) => Math.max(0, Number(Number(value || 0).toFixed(2)));
const unidadContable = (value) => ['kg', 'toneladas', 'litros', 'unidades', 'metros', 'hectareas', 'otro'].includes(String(value || '').toLowerCase()) ? String(value).toLowerCase() : (value ? 'otro' : null);

module.exports = {
  up: async (queryInterface, Sequelize) => {
    const tables = (await queryInterface.showAllTables()).map((table) => typeof table === 'string' ? table : table.tableName);
    if (!tables.includes('cosechas_cultivo') || !tables.includes('registros')) return;

    const transaction = await queryInterface.sequelize.transaction();
    try {
      const cosechaColumns = await queryInterface.describeTable('cosechas_cultivo');
      const nuevosCampos = {
        costosAcumulados: { type: Sequelize.DECIMAL(14, 2), allowNull: true },
        ingresosAcumulados: { type: Sequelize.DECIMAL(14, 2), allowNull: true },
        gananciaNetaAcumulada: { type: Sequelize.DECIMAL(14, 2), allowNull: true },
        fechaCierreEconomico: { type: Sequelize.DATE, allowNull: true },
      };
      for (const [campo, definicion] of Object.entries(nuevosCampos)) {
        if (!cosechaColumns[campo]) await queryInterface.addColumn('cosechas_cultivo', campo, definicion, { transaction });
      }
      const registroColumns = await queryInterface.describeTable('registros', { transaction });
      if (!registroColumns.cosechaId) {
        await queryInterface.addColumn('registros', 'cosechaId', {
          type: Sequelize.INTEGER,
          allowNull: true,
          references: { model: 'cosechas_cultivo', key: 'id' },
          onDelete: 'SET NULL',
          onUpdate: 'CASCADE',
        }, { transaction });
      }

      const [cosechas] = await queryInterface.sequelize.query(`
        SELECT cc.*, c.nombre AS "cultivoNombre", c."loteId" AS "cultivoLoteId"
        FROM cosechas_cultivo cc
        INNER JOIN cultivos c ON c.id = cc."cultivoId"
        ORDER BY cc."cultivoId", cc."fechaCulminacion" NULLS LAST, cc."fechaInicio", cc.id
      `, { transaction });
      const [registros] = await queryInterface.sequelize.query(`
        SELECT id, "cosechaId", "cultivoId", "loteId", "fincaId", "registradoPorId", fecha, "fechaRegistro", costo, ingresos, categoria
        FROM registros
      `, { transaction });

      const registrosPorCosecha = new Map();
      const registrosPorCultivo = new Map();
      for (const registro of registros) {
        if (registro.cosechaId) {
          const lista = registrosPorCosecha.get(Number(registro.cosechaId)) || [];
          lista.push(registro);
          registrosPorCosecha.set(Number(registro.cosechaId), lista);
        }
        if (registro.cultivoId) {
          const lista = registrosPorCultivo.get(Number(registro.cultivoId)) || [];
          lista.push(registro);
          registrosPorCultivo.set(Number(registro.cultivoId), lista);
        }
      }

      const synthetic = [];
      const acumuladosPorCultivo = new Map();
      for (const cosecha of cosechas) {
        const cultivoId = Number(cosecha.cultivoId);
        const cosechaId = Number(cosecha.id);
        const registrosCosecha = registrosPorCosecha.get(cosechaId) || [];
        const productos = Array.isArray(cosecha.productos) ? cosecha.productos : [];
        const costosProductos = productos.reduce((suma, producto) => suma + money(producto.costo), 0);
        const costosYaEnLibro = registrosCosecha.filter((registro) => registro.categoria !== 'Cierre económico de cosecha').reduce((suma, registro) => suma + money(registro.costo), 0);
        const fechaEvento = cosecha.fechaCulminacion || cosecha.fechaInicio || new Date().toISOString().slice(0, 10);
        const existeAjusteCostoMigrado = registrosPorCultivo.get(cultivoId)?.some((registro) => registro.categoria === 'Ajuste histórico de costos de cosecha');

        for (const producto of (existeAjusteCostoMigrado ? [] : productos)) {
          const nombre = cleanText(producto.nombre, 150) || 'Insumo agrícola';
          const yaMigrado = registrosPorCultivo.get(cultivoId)?.some((registro) =>
            registro.categoria === nombre
            && money(registro.costo) === money(producto.costo)
            && Number(registro.cantidad || 0) === Number(producto.cantidad || 0)
            && String(registro.fecha).slice(0, 10) === String(producto.fecha || fechaEvento).slice(0, 10),
          );
          if (yaMigrado) continue;
          synthetic.push({
            tipo: 'cultivo',
            categoria: nombre.slice(0, 255),
            descripcion: cleanText(`Producto histórico (${producto.tipo || 'otro'}) aplicado al cultivo ${cosecha.cultivoNombre}.`, 1000),
            fecha: producto.fecha || fechaEvento,
            cantidad: money(producto.cantidad),
            unidad: unidadContable(producto.unidad),
            costo: money(producto.costo),
            ingresos: 0,
            observaciones: cleanText(producto.observaciones, 1000) || null,
            cultivoId,
            cosechaId: null,
            ganadoId: null,
            loteId: cosecha.cultivoLoteId || null,
            fincaId: cosecha.fincaId || null,
            registradoPorId: cosecha.registradoPorId,
            fechaRegistro: cosecha.fechaRegistro || new Date(),
          });
        }

        const ajusteCostos = money(Number(cosecha.costos || 0) - costosProductos - costosYaEnLibro);
        const ajusteCostoYaMigrado = existeAjusteCostoMigrado;
        if (ajusteCostos > 0 && !ajusteCostoYaMigrado) {
          synthetic.push({
            tipo: 'cultivo',
            categoria: 'Ajuste histórico de costos de cosecha',
            descripcion: cleanText(`Costos históricos no desglosados de la cosecha del cultivo ${cosecha.cultivoNombre}.`, 1000),
            fecha: fechaEvento,
            cantidad: 0,
            unidad: null,
            costo: ajusteCostos,
            ingresos: 0,
            observaciones: 'Migrado desde el total de costos de la cosecha para conservar el balance contable.',
            cultivoId,
            cosechaId: null,
            ganadoId: null,
            loteId: cosecha.cultivoLoteId || null,
            fincaId: cosecha.fincaId || null,
            registradoPorId: cosecha.registradoPorId,
            fechaRegistro: cosecha.fechaRegistro || new Date(),
          });
        }

        let acumulado = acumuladosPorCultivo.get(cultivoId) || { costos: 0, ingresos: 0 };
        if (cosecha.estado === 'culminada') {
          const ingresoVinculado = registrosCosecha.find((registro) => registro.categoria === 'Cierre económico de cosecha');
          const ingresoDuplicado = registrosPorCultivo.get(cultivoId)?.some((registro) => registro.categoria === 'Ajuste histórico de ingresos de cosecha' && money(registro.ingresos) === money(cosecha.ingresos) && String(registro.fecha).slice(0, 10) === String(fechaEvento).slice(0, 10));
          const ingresosEnLibro = registrosCosecha.reduce((suma, registro) => suma + money(registro.ingresos), 0);
          const ingresosPendientesDeMigrar = ingresoVinculado || ingresoDuplicado
            ? 0
            : money(Number(cosecha.ingresos || 0) - ingresosEnLibro);
          if (ingresosPendientesDeMigrar > 0) {
            synthetic.push({
              tipo: 'cultivo',
              categoria: 'Ajuste histórico de ingresos de cosecha',
              descripcion: cleanText(`Ingreso histórico registrado al cerrar la cosecha del cultivo ${cosecha.cultivoNombre}.`, 1000),
              fecha: fechaEvento,
              cantidad: money(cosecha.rendimiento),
              unidad: unidadContable(cosecha.unidadRendimiento),
              costo: 0,
              ingresos: ingresosPendientesDeMigrar,
              observaciones: 'Migrado desde el total de ingresos de la cosecha para conservar el balance contable.',
              cultivoId,
              cosechaId: null,
              ganadoId: null,
              loteId: cosecha.cultivoLoteId || null,
              fincaId: cosecha.fincaId || null,
              registradoPorId: cosecha.registradoPorId,
              fechaRegistro: cosecha.fechaRegistro || new Date(),
            });
          }
          acumulado = {
            costos: money(acumulado.costos + Number(cosecha.costos || 0)),
            ingresos: money(acumulado.ingresos + Number(cosecha.ingresos || 0)),
          };
          const costosHastaCierre = money(registrosPorCultivo.get(cultivoId)
            ?.filter((registro) => registro.categoria !== 'Cierre económico de cosecha' && new Date(registro.fechaRegistro || registro.fecha) <= new Date(`${fechaEvento}T23:59:59`))
            .reduce((suma, registro) => suma + money(registro.costo), 0) || 0);
          const snapshotCostos = Math.max(acumulado.costos, costosHastaCierre);
          acumulado.costos = snapshotCostos;
          await queryInterface.bulkUpdate('cosechas_cultivo', {
            costosAcumulados: snapshotCostos,
            ingresosAcumulados: acumulado.ingresos,
            gananciaNetaAcumulada: money(acumulado.ingresos - acumulado.costos),
            fechaCierreEconomico: cosecha.fechaCulminacion || cosecha.fechaRegistro || new Date(),
          }, { id: cosechaId }, { transaction });
        }
        acumuladosPorCultivo.set(cultivoId, acumulado);
      }

      if (synthetic.length) await queryInterface.bulkInsert('registros', synthetic, { transaction });

      const indicesCosechas = await queryInterface.showIndex('cosechas_cultivo', { transaction });
      if (indicesCosechas.some((index) => index.name === 'cosechas_unica_en_curso')) {
        await queryInterface.removeIndex('cosechas_cultivo', 'cosechas_unica_en_curso', { transaction });
      }
      if (!indicesCosechas.some((index) => index.name === 'cosechas_unica_abierta')) {
        await queryInterface.sequelize.query(`
          CREATE UNIQUE INDEX cosechas_unica_abierta ON cosechas_cultivo ("cultivoId")
          WHERE estado IN ('en_curso', 'pendiente_cierre')
        `, { transaction });
      }
      await queryInterface.sequelize.query(`
        CREATE UNIQUE INDEX IF NOT EXISTS registros_un_ingreso_por_cierre_cosecha
        ON registros ("cosechaId")
        WHERE "cosechaId" IS NOT NULL AND categoria = 'Cierre económico de cosecha'
      `, { transaction });

      await transaction.commit();
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  },

  down: async (queryInterface) => {
    const tables = (await queryInterface.showAllTables()).map((table) => typeof table === 'string' ? table : table.tableName);
    if (!tables.includes('cosechas_cultivo')) return;
    await queryInterface.sequelize.query('DROP INDEX IF EXISTS registros_un_ingreso_por_cierre_cosecha');
    await queryInterface.sequelize.query('DROP INDEX IF EXISTS cosechas_unica_abierta');
    const indices = await queryInterface.showIndex('cosechas_cultivo');
    if (!indices.some((index) => index.name === 'cosechas_unica_en_curso')) {
      await queryInterface.addIndex('cosechas_cultivo', ['cultivoId'], {
        name: 'cosechas_unica_en_curso',
        unique: true,
        where: { estado: 'en_curso' },
      });
    }
    const columns = await queryInterface.describeTable('cosechas_cultivo');
    for (const column of ['fechaCierreEconomico', 'gananciaNetaAcumulada', 'ingresosAcumulados', 'costosAcumulados']) {
      if (columns[column]) await queryInterface.removeColumn('cosechas_cultivo', column);
    }
    // Los asientos históricos migrados permanecen en registros para no borrar información contable auditada.
  },
};
