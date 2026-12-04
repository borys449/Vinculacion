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

const validarRegistroCaprino = async (proposito, raza) => {
  const req = {
    body: {
      identificacion: 'CAP-001',
      tipo: 'caprino',
      proposito,
      raza,
      fechaNacimiento: '2026-01-01',
      sexo: 'hembra',
      estado: 'activo',
    },
  };
  await Promise.all(validateGanadoCreate.map((validation) => validation.run(req)));
  return validationResult(req).array();
};

const validarActualizacionCaprino = async (proposito, raza) => {
  const req = {
    method: 'PUT',
    body: {
      identificacion: 'CAP-001',
      tipo: 'caprino',
      proposito,
      raza,
      fechaNacimiento: '2026-01-01',
      sexo: 'hembra',
      estado: 'activo',
    },
  };
  await Promise.all(validateGanadoUpdate.map((validation) => validation.run(req)));
  return validationResult(req).array();
};

describe('Registro y validación biológica caprina', () => {
  test.each([
    ['leche', 'Saanen'],
    ['carne', 'Boer'],
    ['doble_proposito', 'Anglo-Nubian'],
    ['reproduccion', 'Otra raza caprina'],
    ['carne', 'Criollo / Mestizo'],
  ])('acepta propósito %s con raza %s', async (proposito, raza) => {
    await expect(validarRegistroCaprino(proposito, raza)).resolves.toHaveLength(0);
  });

  test('rechaza una raza que no corresponde al propósito caprino', async () => {
    const errors = await validarRegistroCaprino('leche', 'Boer');
    expect(errors.some((error) => error.msg.includes('no corresponde'))).toBe(true);
  });

  test('permite editar razas caprinas antiguas aunque no estén en el nuevo catálogo', async () => {
    await expect(
      validarActualizacionCaprino('leche', 'Raza regional registrada')
    ).resolves.toHaveLength(0);
  });

  test('usa peso orientativo distinto según sexo y no bloquea registros con alertas', () => {
    const fechaNacimiento = fechaHaceMeses(12);
    const hembra = validarRangosBiologicos({
      tipo: 'caprino',
      sexo: 'hembra',
      proposito: 'leche',
      fechaNacimiento,
      peso: 20,
    });
    const macho = validarRangosBiologicos({
      tipo: 'caprino',
      sexo: 'macho',
      proposito: 'carne',
      fechaNacimiento,
      peso: 40,
    });

    expect(hembra.advertencias).toHaveLength(2);
    expect(hembra.advertencias[0]).toContain('Peso bajo orientativo');
    expect(hembra.errorCritico).toBeUndefined();
    expect(macho.advertencias).toHaveLength(0);
  });

  test('orienta sobre inicio reproductivo incluso sin peso registrado', () => {
    const evaluacion = validarRangosBiologicos({
      tipo: 'caprino',
      sexo: 'hembra',
      proposito: 'reproduccion',
      fechaNacimiento: fechaHaceMeses(6),
    });

    expect(evaluacion.etapa).toBe('Animal joven');
    expect(evaluacion.advertencias.join(' ')).toContain('10-12 meses');
    expect(evaluacion.errorCritico).toBeUndefined();
  });
});
