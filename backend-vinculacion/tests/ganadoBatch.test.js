jest.mock('../models', () => ({
  Ganado: { findAll: jest.fn(), create: jest.fn() },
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
  calcularProduccionLechera: jest.fn(),
  calcularEdadEnMeses: jest.fn(),
}));

const { Ganado, Registro, Lote } = require('../models');
const { sequelize } = require('../config/database');
const { crearAnimal } = require('../controllers/ganadoController');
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
    Ganado.findAll.mockResolvedValue([]);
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
    'crea un registro independiente por cada animal %s y conserva los datos de especie',
    async (tipo) => {
      const req = createRequest({
        tipo,
        especie: tipo === 'avicola' || tipo === 'oviparo' ? 'gallina' : null,
      });
      const res = createResponse();

      await crearAnimal(req, res);

      expect(Ganado.create).toHaveBeenCalledTimes(3);
      expect(Ganado.create.mock.calls.map(([animal]) => animal.identificacion)).toEqual([
        'LOTE-ANIMAL-001',
        'LOTE-ANIMAL-002',
        'LOTE-ANIMAL-003',
      ]);
      expect(Ganado.create.mock.calls.every(([animal]) => animal.tipo === tipo)).toBe(true);
      expect(Registro.create).toHaveBeenCalledTimes(3);
      expect(transaction.commit).toHaveBeenCalledTimes(1);
      expect(res.status).toHaveBeenCalledWith(201);
      expect(res.json.mock.calls[0][0]).toMatchObject({
        cantidadRegistrada: 3,
        data: { identificacion: 'LOTE-ANIMAL-001' },
      });
    }
  );

  test('mantiene la identificación y respuesta individual cuando no se envía cantidad', async () => {
    const req = createRequest({ cantidad: undefined, identificacion: 'ANIMAL-001' });
    const res = createResponse();

    await crearAnimal(req, res);

    expect(Ganado.create).toHaveBeenCalledTimes(1);
    expect(Ganado.create.mock.calls[0][0].identificacion).toBe('ANIMAL-001');
    expect(res.status).toHaveBeenCalledWith(201);
    expect(res.json.mock.calls[0][0].message).toBe('Animal registrado exitosamente');
  });

  test('crea animales sin sexo ni pesos individuales al registrar por lote', async () => {
    const req = createRequest({
      cantidad: 4,
      sexo: undefined,
      pesoInicial: 800,
      pesoActual: 900,
    });
    const res = createResponse();

    await crearAnimal(req, res);

    expect(Ganado.create.mock.calls.every(([animal]) => animal.sexo === null)).toBe(true);
    expect(Ganado.create.mock.calls.every(([animal]) =>
      animal.pesoInicial === null && animal.pesoActual === null
    )).toBe(true);
    expect(validarRangosBiologicos).toHaveBeenCalledTimes(2);
    expect(validarRangosBiologicos.mock.calls.map(([data]) => data.sexo)).toEqual(['macho', 'hembra']);
    expect(validarRangosBiologicos.mock.calls.every(([data]) => data.peso === undefined)).toBe(true);
    expect(res.status).toHaveBeenCalledWith(201);
  });

  test('rechaza identificaciones de lote ya existentes sin crear animales', async () => {
    Ganado.findAll.mockResolvedValue([{ identificacion: 'LOTE-ANIMAL-002' }]);
    const res = createResponse();

    await crearAnimal(createRequest(), res);

    expect(Ganado.create).not.toHaveBeenCalled();
    expect(transaction.rollback).toHaveBeenCalledTimes(1);
    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json.mock.calls[0][0].message).toContain('LOTE-ANIMAL-002');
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
});
