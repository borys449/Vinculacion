jest.mock('../models', () => ({
  Ganado: { findAll: jest.fn(), findOne: jest.fn(), create: jest.fn() },
  Usuario: {},
  Registro: { create: jest.fn() },
  Lote: { findOne: jest.fn() },
}));

jest.mock('../config/database', () => ({
  sequelize: { transaction: jest.fn() },
}));

jest.mock('../utils/animalPhoto', () => ({
  saveAnimalPhoto: jest.fn(),
  getAnimalPhotoPath: jest.fn(),
  deleteAnimalPhoto: jest.fn(),
}));

jest.mock('../utils/ganaderiaUtils', () => ({
  validarRangosBiologicos: jest.fn(() => ({ errorCritico: false, advertencias: [] })),
  calcularEdadEnMeses: jest.fn(),
}));

const { Ganado, Registro, Lote } = require('../models');
const { sequelize } = require('../config/database');
const { crearAnimal, actualizarAnimal } = require('../controllers/ganadoController');
const { validationResult } = require('express-validator');
const { validateGanadoCreate } = require('../middleware/validation');
const { validarRangosBiologicos } = require('../utils/ganaderiaUtils');

const transaction = {
  commit: jest.fn(),
  rollback: jest.fn(),
  finished: null,
};

const createRequest = (overrides = {}) => ({
  body: {
    identificacion: 'LOTE-ANIMAL',
    cantidad: 3,
    tipo: 'bovino',
    especie: null,
    raza: 'Criollo',
    proposito: 'carne',
    fechaNacimiento: '2026-01-01',
    sexo: 'hembra',
    pesoInicial: 100,
    loteId: 4,
    ...overrides,
  },
  usuario: { id: 12, fincaId: 8 },
});

const createResponse = () => {
  const res = {
    status: jest.fn(),
    json: jest.fn(),
  };
  res.status.mockReturnValue(res);
  return res;
};

describe('Registro ganadero por lote', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    transaction.finished = null;
    sequelize.transaction.mockResolvedValue(transaction);
    Ganado.findOne.mockResolvedValue(null);
    Ganado.create.mockImplementation(async (values) => ({
      ...values,
      id: Ganado.create.mock.calls.length,
      toJSON() {
        return { ...this };
      },
    }));
    Registro.create.mockResolvedValue({});
    Lote.findOne.mockResolvedValue({ id: 4, fincaId: 8, nombre: 'Potrero 1' });
  });

  test.each(['bovino', 'porcino', 'ovino', 'caprino', 'avicola', 'oviparo', 'otro'])(
    'crea un solo grupo de %s con la cantidad solicitada y conserva la especie',
    async (tipo) => {
      const req = createRequest({
        tipo,
        especie: tipo === 'avicola' || tipo === 'oviparo' ? 'gallina' : null,
      });
      const res = createResponse();

      await crearAnimal(req, res);

      expect(Ganado.create).toHaveBeenCalledTimes(1);
      expect(Ganado.create.mock.calls[0][0]).toMatchObject({
        identificacion: 'LOTE-ANIMAL',
        cantidad: 3,
        tipo,
      });
      expect(Registro.create).toHaveBeenCalledTimes(1);
      expect(transaction.commit).toHaveBeenCalledTimes(1);
      expect(res.status).toHaveBeenCalledWith(201);
      expect(res.json.mock.calls[0][0]).toMatchObject({
        cantidadRegistrada: 3,
        data: { identificacion: 'LOTE-ANIMAL', cantidad: 3 },
      });
    }
  );

  test('registra una sola fila de grupo cuando la cantidad omitida equivale a uno', async () => {
    const req = createRequest({ cantidad: undefined, identificacion: 'ANIMAL-001' });
    const res = createResponse();

    await crearAnimal(req, res);

    expect(Ganado.create).toHaveBeenCalledTimes(1);
    expect(Ganado.create.mock.calls[0][0].identificacion).toBe('ANIMAL-001');
    expect(Ganado.create.mock.calls[0][0].cantidad).toBe(1);
    expect(res.status).toHaveBeenCalledWith(201);
    expect(res.json.mock.calls[0][0].data.cantidad).toBe(1);
  });

  test('guarda el grupo sin sexo ni peso individual', async () => {
    const req = createRequest({
      cantidad: 4,
      sexo: undefined,
      pesoInicial: 800,
      pesoActual: 900,
    });
    const res = createResponse();

    await crearAnimal(req, res);

    const grupo = Ganado.create.mock.calls[0][0];
    expect(grupo.sexo).toBeNull();
    expect(grupo.cantidad).toBe(4);
    expect(grupo.pesoInicial).toBeNull();
    expect(grupo.pesoActual).toBeNull();
    expect(validarRangosBiologicos).toHaveBeenCalledTimes(2);
    expect(validarRangosBiologicos.mock.calls.map(([data]) => data.sexo)).toEqual(['macho', 'hembra']);
    expect(validarRangosBiologicos.mock.calls.every(([data]) => data.peso === undefined)).toBe(true);
    expect(res.status).toHaveBeenCalledWith(201);
  });

  test('rechaza un código de grupo duplicado sin crear otra fila', async () => {
    Ganado.findOne.mockResolvedValue({ identificacion: 'LOTE-ANIMAL' });
    const res = createResponse();

    await crearAnimal(createRequest(), res);

    expect(Ganado.create).not.toHaveBeenCalled();
    expect(transaction.rollback).toHaveBeenCalledTimes(1);
    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json.mock.calls[0][0].message).toContain('LOTE-ANIMAL');
  });

  test.each([0, 1.5, 1001])('valida que cantidad sea un entero entre 1 y 1000 (%s)', async (cantidad) => {
    const req = {
      body: {
        identificacion: 'ANIMAL-001',
        cantidad,
        tipo: 'bovino',
        proposito: 'leche',
        fechaNacimiento: '2026-01-01',
        sexo: 'hembra',
      },
    };

    await Promise.all(validateGanadoCreate.map((validation) => validation.run(req)));

    const erroresCantidad = validationResult(req).array()
      .filter((error) => error.path === 'cantidad');
    expect(erroresCantidad).toHaveLength(1);
  });

  test('acepta cantidades enteras dentro del rango', async () => {
    const req = {
      body: {
        identificacion: 'ANIMAL-001',
        cantidad: 12,
        tipo: 'bovino',
        proposito: 'leche',
        fechaNacimiento: '2026-01-01',
        sexo: 'hembra',
      },
    };

    await Promise.all(validateGanadoCreate.map((validation) => validation.run(req)));

    expect(validationResult(req).array().filter((error) => error.path === 'cantidad')).toHaveLength(0);
  });

  test('acepta el alta sin informar el sexo', async () => {
    const req = {
      body: {
        identificacion: 'ANIMAL-001',
        cantidad: 12,
        tipo: 'bovino',
        proposito: 'leche',
        fechaNacimiento: '2026-01-01',
      },
    };

    await Promise.all(validateGanadoCreate.map((validation) => validation.run(req)));

    expect(validationResult(req).array()).toHaveLength(0);
  });

  test('permite editar la cantidad del grupo sin revalidar datos biológicos individuales', async () => {
    const grupo = {
      id: 8,
      fincaId: 8,
      loteId: 4,
      identificacion: 'LOTE-ANIMAL',
      cantidad: 3,
      tipo: 'bovino',
      especie: null,
      raza: 'Criollo',
      proposito: 'carne',
      fechaNacimiento: '2026-01-01',
      sexo: 'hembra',
      estadoSalud: 'sano',
      estado: 'activo',
      update: jest.fn(async (values) => Object.assign(grupo, values)),
      reload: jest.fn(),
    };
    Ganado.findOne.mockResolvedValue(grupo);
    const req = {
      params: { id: '8' },
      body: { cantidad: 7, pesoActual: 999, responsableId: 99 },
      usuario: { id: 12, fincaId: 8 },
    };
    const res = createResponse();

    await actualizarAnimal(req, res);

    expect(grupo.update).toHaveBeenCalledWith({ cantidad: 7 });
    expect(validarRangosBiologicos).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json.mock.calls[0][0].data.cantidad).toBe(7);
  });
});
