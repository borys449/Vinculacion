const { validationResult } = require('express-validator');
const {
  validateGanadoCreate,
  validateGanadoUpdate,
} = require('../middleware/validation');
const { validarRangosBiologicos } = require('../utils/ganaderiaUtils');

const fechaHaceMeses = (meses) => {
  const fecha = new Date();
  fecha.setDate(1);
  fecha.setMonth(fecha.getMonth() - meses);
  return fecha.toISOString().slice(0, 10);
};

const validateOvino = async (method, proposito, raza) => {
  const req = {
    method,
    body: {
      identificacion: 'OVI-001',
      tipo: 'ovino',
      proposito,
      raza,
      fechaNacimiento: '2026-01-01',
      sexo: 'hembra',
      estado: 'activo',
    },
  };
  const validators = method === 'PUT' ? validateGanadoUpdate : validateGanadoCreate;
  await Promise.all(validators.map((validation) => validation.run(req)));
  return validationResult(req).array();
};

describe('Registro y validación biológica ovina', () => {
  test.each([
    ['carne', 'Dorper'],
    ['lana', 'Merino'],
    ['leche', 'East Friesian (Frisona del Este)'],
    ['doble_proposito', 'Manchega'],
    ['reproduccion', 'Texel'],
    ['lana', 'Criollo / Mestizo'],
  ])('acepta propósito %s con raza %s', async (proposito, raza) => {
    await expect(validateOvino('POST', proposito, raza)).resolves.toHaveLength(0);
  });

  test('rechaza una raza no asociada al propósito al crear', async () => {
    const errors = await validateOvino('POST', 'lana', 'Dorper');
    expect(errors.some((error) => error.msg.includes('no corresponde'))).toBe(true);
  });

  test('conserva razas ovinas antiguas al editar', async () => {
    await expect(
      validateOvino('PUT', 'carne', 'Raza regional registrada')
    ).resolves.toHaveLength(0);
  });

  test('diferencia Cordero, Borrega, Oveja y Carnero', () => {
    expect(validarRangosBiologicos({
      tipo: 'ovino',
      sexo: 'hembra',
      fechaNacimiento: fechaHaceMeses(3),
    }).etapa).toBe('Cordero');
    expect(validarRangosBiologicos({
      tipo: 'ovino',
      sexo: 'hembra',
      fechaNacimiento: fechaHaceMeses(8),
    }).etapa).toBe('Borrega');
    expect(validarRangosBiologicos({
      tipo: 'ovino',
      sexo: 'hembra',
      fechaNacimiento: fechaHaceMeses(18),
    }).etapa).toBe('Oveja');
    expect(validarRangosBiologicos({
      tipo: 'ovino',
      sexo: 'macho',
      fechaNacimiento: fechaHaceMeses(18),
    }).etapa).toBe('Carnero');
  });

  test('alerta peso elevado según sexo sin bloquear el registro', () => {
    const oveja = validarRangosBiologicos({
      tipo: 'ovino',
      sexo: 'hembra',
      fechaNacimiento: fechaHaceMeses(18),
      peso: 140,
    });
    const carnero = validarRangosBiologicos({
      tipo: 'ovino',
      sexo: 'macho',
      fechaNacimiento: fechaHaceMeses(18),
      peso: 100,
    });

    expect(oveja.advertencias[0]).toContain('Peso elevado');
    expect(oveja.errorCritico).toBeUndefined();
    expect(carnero.advertencias).toHaveLength(0);
  });

  test('da recomendaciones para reproducción y lana', () => {
    const reproduccion = validarRangosBiologicos({
      tipo: 'ovino',
      sexo: 'hembra',
      proposito: 'reproduccion',
      fechaNacimiento: fechaHaceMeses(7),
    });
    const lana = validarRangosBiologicos({
      tipo: 'ovino',
      sexo: 'macho',
      proposito: 'lana',
      raza: 'Merino',
      fechaNacimiento: fechaHaceMeses(6),
    });
    const criolloLana = validarRangosBiologicos({
      tipo: 'ovino',
      sexo: 'macho',
      proposito: 'lana',
      raza: 'Criollo / Mestizo',
      fechaNacimiento: fechaHaceMeses(6),
    });

    expect(reproduccion.advertencias.join(' ')).toContain('8-12 meses');
    expect(lana.advertencias.join(' ')).toContain('Desarrollo del vellón');
    expect(criolloLana.advertencias.join(' ')).toContain('no todos producen lana comercial');
  });
});
