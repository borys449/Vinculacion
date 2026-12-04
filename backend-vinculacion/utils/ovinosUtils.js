const RAZAS_POR_PROPOSITO_OVINO = {
  carne: ['Dorper', 'Suffolk', 'Hampshire Down', 'Texel', 'Ile de France', 'Katahdin', 'Criollo / Mestizo'],
  lana: [
    'Merino',
    'Merino Australiano',
    'Rambouillet',
    'Corriedale',
    'Lincoln',
    'Romney Marsh',
    'Polypay',
    'Criollo / Mestizo',
  ],
  leche: [
    'East Friesian (Frisona del Este)',
    'Lacaune',
    'Awassi',
    'Assaf',
    'Manchega',
    'Churra',
    'Criollo / Mestizo',
  ],
  doble_proposito: ['Corriedale', 'Romney Marsh', 'Polypay', 'Manchega', 'Churra', 'Criollo / Mestizo'],
  reproduccion: [
    'Dorper',
    'Merino',
    'Suffolk',
    'Texel',
    'Corriedale',
    'East Friesian (Frisona del Este)',
    'Otra raza ovina',
    'Criollo / Mestizo',
  ],
};

const RAZAS_LANERAS = new Set([
  'Merino',
  'Merino Australiano',
  'Rambouillet',
  'Corriedale',
  'Lincoln',
  'Romney Marsh',
  'Polypay',
]);

const RANGOS_PESO_OVINO = {
  cordero: {
    hastaMeses: 5,
    hembra: [3, 30],
    macho: [3.5, 35],
    minimoHembra: 2,
    minimoMacho: 2,
    maximoHembra: 38,
    maximoMacho: 45,
  },
  borrego: {
    hastaMeses: 11,
    hembra: [25, 55],
    macho: [30, 70],
    minimoHembra: 18,
    minimoMacho: 22,
    maximoHembra: 70,
    maximoMacho: 90,
  },
  adulto: {
    hembra: [40, 90],
    macho: [60, 140],
    minimoHembra: 30,
    minimoMacho: 45,
    maximoHembra: 130,
    maximoMacho: 180,
  },
};

function obtenerEtapaOvina(edadMeses, sexo) {
  if (edadMeses <= RANGOS_PESO_OVINO.cordero.hastaMeses) return 'Cordero';
  if (edadMeses <= RANGOS_PESO_OVINO.borrego.hastaMeses) {
    return sexo === 'hembra' ? 'Borrega' : 'Borrego';
  }
  return sexo === 'hembra' ? 'Oveja' : 'Carnero';
}

function validarPesoEdadOvino({ edadMeses, sexo, proposito, raza, pesoNum }) {
  const advertencias = [];
  if (edadMeses === null) return { edadMeses: null, etapa: '', advertencias };

  const esHembra = sexo === 'hembra';
  const etapa = obtenerEtapaOvina(edadMeses, sexo);
  const rango = edadMeses <= 5
    ? RANGOS_PESO_OVINO.cordero
    : edadMeses <= 11
      ? RANGOS_PESO_OVINO.borrego
      : RANGOS_PESO_OVINO.adulto;
  const rangoSexo = esHembra ? rango.hembra : rango.macho;
  const minimo = esHembra ? rango.minimoHembra : rango.minimoMacho;
  const maximo = esHembra ? rango.maximoHembra : rango.maximoMacho;
  const nombreAnimal = etapa === 'Oveja'
    ? 'una oveja'
    : etapa === 'Carnero'
      ? 'un carnero'
      : etapa === 'Borrega'
        ? 'una borrega'
        : 'un cordero';

  if (pesoNum !== undefined && pesoNum !== null && Number.isFinite(pesoNum) && pesoNum > 0) {
    if (pesoNum < minimo) {
      advertencias.push(
        `Peso bajo orientativo para ${nombreAnimal} de ${edadMeses} meses (${pesoNum.toFixed(1)} kg). Rango de referencia: ${rangoSexo[0]}-${rangoSexo[1]} kg; valore raza, alimentación y condición corporal.`
      );
    } else if (pesoNum > maximo) {
      advertencias.push(
        `Peso elevado orientativo para ${nombreAnimal} de ${edadMeses} meses (${pesoNum.toFixed(1)} kg). Rango de referencia: ${rangoSexo[0]}-${rangoSexo[1]} kg; considere la variación por raza y sistema.`
      );
    }
  }

  if (proposito === 'reproduccion' && edadMeses < 12) {
    const recomendacionEdad = edadMeses < 8
      ? 'La pubertad puede iniciar aproximadamente desde los 6 meses; generalmente se espera hasta los 8-12 meses.'
      : 'Está en el rango de edad habitual para el primer servicio.';
    advertencias.push(
      `Desarrollo reproductivo: ${recomendacionEdad} Confirme además una condición corporal adecuada y que alcance aproximadamente el 60-70% del peso adulto de su raza.`
    );
  }

  if (proposito === 'leche' && esHembra && edadMeses >= 12) {
    advertencias.push(
      'Oveja adulta de propósito lechero: la producción depende de la raza y la etapa de lactancia; el peso puede variar durante gestación y lactancia.'
    );
  }

  if (proposito === 'lana' && edadMeses <= 12) {
    advertencias.push(
      RAZAS_LANERAS.has(raza)
        ? 'Desarrollo del vellón: la fibra crece desde temprana edad; el momento de esquila depende de la raza, el clima y el manejo.'
        : 'Propósito lana seleccionado: en animales criollos o de raza no identificada, confirme calidad y rendimiento del vellón; no todos producen lana comercial.'
    );
  }

  return { edadMeses, etapa, advertencias };
}

module.exports = {
  RAZAS_POR_PROPOSITO_OVINO,
  validarPesoEdadOvino,
};
