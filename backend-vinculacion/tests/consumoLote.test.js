const { Op: mockOp } = require('sequelize');

// Estado en memoria para simular inventario compartido, lotes y consumos con transacciones reales
let mockState;

function resetState() {
  mockState = {
    fincas: [{ id: 1, propietarioId: 10, nombre: 'Finca Demo' }],
    lotes: [
      { id: 1, fincaId: 1, nombre: 'Lote 1', tipo: 'ganaderia' },
      { id: 2, fincaId: 1, nombre: 'Lote 2', tipo: 'ganaderia' },
      { id: 3, fincaId: 1, nombre: 'Lote Agrícola', tipo: 'agricultura' },
    ],
    ganados: [
      { id: 101, fincaId: 1, loteId: 1, identificacion: 'BOV-001', tipo: 'bovino', cantidad: 12 },
      { id: 102, fincaId: 1, loteId: 2, identificacion: 'BOV-002', tipo: 'bovino', cantidad: 8 },
    ],
    productos: [
      { id: 10, fincaId: 1, nombre: 'Balanceado', categoria: 'alimento', unidad: 'kg', activo: true },
      { id: 11, fincaId: 1, nombre: 'Vitaminas', categoria: 'veterinaria', unidad: 'unidades', activo: true },
      { id: 12, fincaId: 1, nombre: 'Agua', categoria: 'otro', unidad: 'litros', activo: true },
    ],
    movimientos: [
      { id: 1, fincaId: 1, tipo: 'compra', fecha: '2026-12-01' },
    ],
    detalles: [
      { id: 1, movimientoId: 1, productoInventarioId: 10, cantidad: '100.000', unidad: 'kg', precioUnitario: '1.0000', importeLinea: '100.00' },
      { id: 2, movimientoId: 1, productoInventarioId: 11, cantidad: '20.000', unidad: 'unidades', precioUnitario: '2.5000', importeLinea: '50.00' },
      { id: 3, movimientoId: 1, productoInventarioId: 12, cantidad: '200.000', unidad: 'litros', precioUnitario: '0.1000', importeLinea: '20.00' },
    ],
    consumos: [],
    nextMovimientoId: 2,
    nextDetalleId: 4,
    nextConsumoId: 1,
  };
}

jest.mock('../models', () => {
  const clone = (obj) => JSON.parse(JSON.stringify(obj));

  const wrapModel = (row) => ({
    ...clone(row),
    toJSON() {
      return clone(row);
    },
  });

  const sequelize = {
    transaction: jest.fn(async (cb) => {
      const snapshot = clone(mockState);
      const tx = { LOCK: { UPDATE: 'UPDATE' } };
      try {
        return await cb(tx);
      } catch (err) {
        mockState = snapshot;
        throw err;
      }
    }),
  };

  return {
    sequelize,
    Finca: {
      findByPk: jest.fn(async (id) => mockState.fincas.find((f) => f.id === Number(id)) || null),
    },
    FincaUsuario: {
      findOne: jest.fn(async () => null),
    },
    Lote: {
      findOne: jest.fn(async ({ where }) => {
        return (
          mockState.lotes.find(
            (l) => l.id === Number(where.id) && l.fincaId === Number(where.fincaId)
          ) || null
        );
      }),
    },
    Ganado: {
      findOne: jest.fn(async ({ where }) => {
        return (
          mockState.ganados.find(
            (g) => g.id === Number(where.id) && g.fincaId === Number(where.fincaId)
          ) || null
        );
      }),
    },
    ProductoInventario: {
      findOne: jest.fn(async ({ where }) => {
        const found = mockState.productos.find(
          (p) =>
            p.id === Number(where.id) &&
            p.fincaId === Number(where.fincaId) &&
            (where.activo === undefined || p.activo === where.activo)
        );
        return found ? wrapModel(found) : null;
      }),
      findAll: jest.fn(async ({ where }) => {
        return mockState.productos
          .filter(
            (p) =>
              p.fincaId === Number(where.fincaId) &&
              (where.activo === undefined || p.activo === where.activo) &&
              (where.id === undefined || p.id === Number(where.id))
          )
          .map(wrapModel);
      }),
    },
    MovimientoInventario: {
      create: jest.fn(async (values) => {
        const created = { id: mockState.nextMovimientoId++, ...values };
        mockState.movimientos.push(created);
        return created;
      }),
    },
    DetalleInventario: {
      findAll: jest.fn(async ({ where, include } = {}) => {
        const movWhere = include?.[0]?.where || {};
        const tiposPermitidos = movWhere.tipo?.[mockOp.in] || (movWhere.tipo ? [movWhere.tipo] : null);
        return mockState.detalles
          .map((d) => {
            const mov = mockState.movimientos.find((m) => m.id === Number(d.movimientoId));
            return { ...d, movimiento: mov };
          })
          .filter((d) => {
            if (where?.productoInventarioId && Number(d.productoInventarioId) !== Number(where.productoInventarioId)) {
              return false;
            }
            if (movWhere.fincaId && Number(d.movimiento?.fincaId) !== Number(movWhere.fincaId)) {
              return false;
            }
            if (tiposPermitidos && !tiposPermitidos.includes(d.movimiento?.tipo)) {
              return false;
            }
            return true;
          });
      }),
      create: jest.fn(async (values) => {
        const created = { id: mockState.nextDetalleId++, ...values };
        mockState.detalles.push(created);
        return created;
      }),
    },
    ConsumoLote: {
      findOne: jest.fn(async ({ where }) => {
        return (
          mockState.consumos.find(
            (c) =>
              c.fincaId === Number(where.fincaId) &&
              where.operacionId &&
              c.operacionId === where.operacionId
          ) || null
        );
      }),
      findAll: jest.fn(async ({ where }) => {
        return mockState.consumos
          .filter((c) => c.fincaId === Number(where.fincaId))
          .map((c) => ({
            ...c,
            lote: mockState.lotes.find((l) => l.id === Number(c.loteId)) || null,
            ganado: mockState.ganados.find((g) => g.id === Number(c.ganadoId)) || null,
            productoInventario: mockState.productos.find((p) => p.id === Number(c.productoInventarioId)) || null,
            registradoPor: { id: c.registradoPorId, nombre: 'Admin' },
          }))
          .sort((a, b) => (a.fecha < b.fecha ? 1 : a.fecha > b.fecha ? -1 : b.id - a.id));
      }),
      findByPk: jest.fn(async (id) => {
        const c = mockState.consumos.find((item) => item.id === Number(id));
        if (!c) return null;
        return {
          ...c,
          lote: mockState.lotes.find((l) => l.id === Number(c.loteId)) || null,
          ganado: mockState.ganados.find((g) => g.id === Number(c.ganadoId)) || null,
          productoInventario: mockState.productos.find((p) => p.id === Number(c.productoInventarioId)) || null,
          registradoPor: { id: c.registradoPorId, nombre: 'Admin' },
        };
      }),
      create: jest.fn(async (values) => {
        if (
          values.operacionId &&
          mockState.consumos.some(
            (c) => c.fincaId === values.fincaId && c.operacionId === values.operacionId
          )
        ) {
          const err = new Error('Duplicate');
          err.name = 'SequelizeUniqueConstraintError';
          throw err;
        }
        const created = { id: mockState.nextConsumoId++, ...values };
        mockState.consumos.push(created);
        return created;
      }),
    },
    Usuario: {},
  };
});

const {
  obtenerConsumosLote,
  registrarConsumoLote,
} = require('../controllers/consumoLoteController');

function createRes() {
  const res = {
    status: jest.fn(),
    json: jest.fn(),
  };
  res.status.mockReturnValue(res);
  return res;
}

function createReq({ body = {}, query = {}, params = {}, usuario = { id: 10, fincaId: 1 } } = {}) {
  return { body, query, params, headers: {}, usuario };
}

describe('Control de gastos y consumo de inventario por lote ganadero', () => {
  beforeEach(() => {
    resetState();
    jest.clearAllMocks();
  });

  test('descuenta inventario compartido entre múltiples lotes y calcula costos individuales y acumulados', async () => {
    // 1. Lote 1 consume 15 kg de Balanceado ($1/kg => $15)
    const res1 = createRes();
    await registrarConsumoLote(
      createReq({
        body: {
          loteId: 1,
          productoInventarioId: 10,
          fecha: '2026-12-17',
          cantidad: 15,
          observaciones: 'Ración mañana',
          operacionId: 'op-1',
        },
      }),
      res1
    );

    expect(res1.status).toHaveBeenCalledWith(201);
    expect(res1.json.mock.calls[0][0].data).toMatchObject({
      loteId: 1,
      productoInventarioId: 10,
      cantidad: 15,
      costoUnitario: 1,
      costoTotal: 15,
    });
    expect(res1.json.mock.calls[0][0].productoActualizado.existencia).toBe(85);

    // 2. Lote 2 consume 10 kg del MISMO Balanceado compartido ($1/kg => $10, restante 75 kg)
    const res2 = createRes();
    await registrarConsumoLote(
      createReq({
        body: {
          loteId: 2,
          productoInventarioId: 10,
          fecha: '2026-12-17',
          cantidad: 10,
          operacionId: 'op-2',
        },
      }),
      res2
    );

    expect(res2.status).toHaveBeenCalledWith(201);
    expect(res2.json.mock.calls[0][0].productoActualizado.existencia).toBe(75);

    // 3. Lote 1 consume además 4 unidades de Vitaminas ($2.50/u => $10)
    const res3 = createRes();
    await registrarConsumoLote(
      createReq({
        body: {
          loteId: 1,
          productoInventarioId: 11,
          fecha: '2026-12-17',
          cantidad: 4,
          operacionId: 'op-3',
        },
      }),
      res3
    );

    expect(res3.status).toHaveBeenCalledWith(201);
    expect(res3.json.mock.calls[0][0].data.costoTotal).toBe(10);
    expect(res3.json.mock.calls[0][0].productoActualizado.existencia).toBe(16);

    // 4. Consultar historial y resumen de Lote 1 (gasto acumulado = $15 + $10 = $25)
    const resGet = createRes();
    await obtenerConsumosLote(createReq({ query: { loteId: '1' } }), resGet);

    expect(resGet.status).toHaveBeenCalledWith(200);
    const payload = resGet.json.mock.calls[0][0].data;
    expect(payload.consumos).toHaveLength(2);
    expect(payload.resumen.gastoAcumulado).toBe(25);
    expect(payload.resumen.productosResumen).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ nombre: 'Balanceado', cantidadTotal: 15, costoTotal: 15 }),
        expect.objectContaining({ nombre: 'Vitaminas', cantidadTotal: 4, costoTotal: 10 }),
      ])
    );

    const balanceado = payload.productosInventario.find((p) => p.id === 10);
    const vitaminas = payload.productosInventario.find((p) => p.id === 11);
    const agua = payload.productosInventario.find((p) => p.id === 12);
    expect(balanceado.existencia).toBe(75);
    expect(vitaminas.existencia).toBe(16);
    expect(agua.existencia).toBe(200);
  });

  test('rechaza cantidades iguales o menores a cero sin alterar inventario', async () => {
    for (const badQty of [0, -5, 'abc', null]) {
      const res = createRes();
      await registrarConsumoLote(
        createReq({
          body: {
            loteId: 1,
            productoInventarioId: 10,
            fecha: '2026-12-17',
            cantidad: badQty,
          },
        }),
        res
      );
      expect(res.status).toHaveBeenCalledWith(400);
    }
    expect(mockState.consumos).toHaveLength(0);
    expect(mockState.movimientos).toHaveLength(1);
  });

  test('rechaza consumo mayor al stock disponible y hace rollback sin descontar inventario', async () => {
    const res = createRes();
    await registrarConsumoLote(
      createReq({
        body: {
          loteId: 1,
          productoInventarioId: 11,
          fecha: '2026-12-17',
          cantidad: 25, // solo hay 20 unidades
        },
      }),
      res
    );

    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json.mock.calls[0][0].message).toContain('Stock insuficiente');
    expect(mockState.consumos).toHaveLength(0);
    expect(mockState.movimientos).toHaveLength(1);
  });

  test('rechaza productos inexistentes y lotes no ganaderos', async () => {
    const resProd = createRes();
    await registrarConsumoLote(
      createReq({
        body: {
          loteId: 1,
          productoInventarioId: 999,
          fecha: '2026-12-17',
          cantidad: 5,
        },
      }),
      resProd
    );
    expect(resProd.status).toHaveBeenCalledWith(404);

    const resLote = createRes();
    await registrarConsumoLote(
      createReq({
        body: {
          loteId: 3, // agricultura
          productoInventarioId: 10,
          fecha: '2026-12-17',
          cantidad: 5,
        },
      }),
      resLote
    );
    expect(resLote.status).toHaveBeenCalledWith(400);
    expect(mockState.consumos).toHaveLength(0);
  });

  test('evita doble descuento cuando se reenvía el mismo operacionId', async () => {
    const body = {
      loteId: 1,
      productoInventarioId: 10,
      fecha: '2026-12-17',
      cantidad: 15,
      operacionId: 'op-unica-123',
    };

    const res1 = createRes();
    await registrarConsumoLote(createReq({ body }), res1);
    expect(res1.status).toHaveBeenCalledWith(201);

    const res2 = createRes();
    await registrarConsumoLote(createReq({ body }), res2);
    expect(res2.status).toHaveBeenCalledWith(409);
    expect(mockState.consumos).toHaveLength(1);
    expect(mockState.detalles.filter((d) => d.productoInventarioId === 10)).toHaveLength(2);
  });

  test('conserva cantidades exactas y redondea sin pérdida de 0.01 en casos límite como 19.995', async () => {
    mockState.productos.push({
      id: 13,
      fincaId: 1,
      nombre: 'Sal mineral',
      categoria: 'alimento',
      unidad: 'kg',
      activo: true,
    });
    mockState.detalles.push({
      id: 4,
      movimientoId: 1,
      productoInventarioId: 13,
      cantidad: '40.000',
      unidad: 'kg',
      precioUnitario: '0.9998',
      importeLinea: '39.99',
    });

    // 20 * (39.99 / 40) = 19.995 => debe redondear a 20.00 (no a 19.99)
    const res = createRes();
    await registrarConsumoLote(
      createReq({
        body: {
          loteId: 1,
          productoInventarioId: 13,
          fecha: '2026-12-17',
          cantidad: 20,
          operacionId: 'op-rounding-20',
        },
      }),
      res
    );

    expect(res.status).toHaveBeenCalledWith(201);
    expect(res.json.mock.calls[0][0].data).toMatchObject({
      cantidad: 20,
      costoTotal: 20,
    });
  });
});
