const RAZAS_POR_PROPOSITO_CAPRINO = {
  leche: [
    'Saanen',
    'Alpina Francesa',
    'Toggenburg',
    'LaMancha',
    'Murciano-Granadina',
    'Nubia / Anglo-Nubian',
    'Criollo / Mestizo',
  ],
  carne: ['Boer', 'Kiko', 'Española', 'Savanna', 'Criolla de carne', 'Criollo / Mestizo'],
  doble_proposito: ['Anglo-Nubian', 'Criolla', 'Alpina', 'Criollo / Mestizo'],
  reproduccion: [
    'Saanen',
    'Alpina Francesa',
    'Boer',
    'Anglo-Nubian',
    'Toggenburg',
    'Kiko',
    'Otra raza caprina',
    'Criollo / Mestizo',
  ],
};

const RANGOS_PESO = {
  cabritoLactante: {
    hastaMeses: 1,
    hembra: [2, 4],
    macho: [2.5, 5],
    minimoAlertaHembra: 1.5,
    minimoAlertaMacho: 1.5,
    maximoAlertaHembra: 6,
    maximoAlertaMacho: 7,
  },
  cabritoCrecimiento: {
    hastaMeses: 3,
    hembra: [5, 15],
    macho: [6, 18],
    minimoAlertaHembra: 3,
    minimoAlertaMacho: 4,
    maximoAlertaHembra: 20,
    maximoAlertaMacho: 24,
  },
  animalJoven: {
    hastaMeses: 11,
    hembra: [12, 40],
    macho: [15, 50],
    minimoAlertaHembra: 8,
    minimoAlertaMacho: 10,
    maximoAlertaHembra: 55,
    maximoAlertaMacho: 70,
  },
  adulto: {
    hastaMeses: Number.POSITIVE_INFINITY,
    hembra: [30, 70],
    macho: [40, 100],
    minimoAlertaHembra: 25,
    minimoAlertaMacho: 30,
    maximoAlertaHembra: 100,
    maximoAlertaMacho: 130,
  },
};

function obtenerEtapaCaprina(edadMeses) {
  if (edadMeses <= RANGOS_PESO.cabritoLactante.hastaMeses) return 'Cabrito lactante';
  if (edadMeses <= RANGOS_PESO.cabritoCrecimiento.hastaMeses) return 'Cabrito en crecimiento';
  if (edadMeses <= RANGOS_PESO.animalJoven.hastaMeses) return 'Animal joven';
  return 'Adulto';
}

function validarPesoEdadCaprino({ edadMeses, sexo, proposito, pesoNum }) {
  const alertas = [];
  if (edadMeses === null) return { edadMeses: null, etapa: '', advertencias: alertas };

  const etapa = obtenerEtapaCaprina(edadMeses);
  const rango = edadMeses <= 1
    ? RANGOS_PESO.cabritoLactante
    : edadMeses <= 3
      ? RANGOS_PESO.cabritoCrecimiento
      : edadMeses <= 11
        ? RANGOS_PESO.animalJoven
        : RANGOS_PESO.adulto;
  const esHembra = sexo === 'hembra';
  const rangoSexo = esHembra ? rango.hembra : rango.macho;
  const minimo = esHembra ? rango.minimoAlertaHembra : rango.minimoAlertaMacho;
  const maximo = esHembra ? rango.maximoAlertaHembra : rango.maximoAlertaMacho;

  if (pesoNum !== undefined && pesoNum !== null && Number.isFinite(pesoNum) && pesoNum > 0) {
    if (pesoNum < minimo) {
      alertas.push(
        `Peso bajo orientativo para ${esHembra ? 'una cabra' : 'un macho'} de ${edadMeses} meses (${pesoNum.toFixed(1)} kg). Rango de referencia: ${rangoSexo[0]}-${rangoSexo[1]} kg; valore raza, alimentación y condición corporal.`
      );
    } else if (pesoNum > maximo) {
      alertas.push(
        `Peso elevado orientativo para ${esHembra ? 'una cabra' : 'un macho'} de ${edadMeses} meses (${pesoNum.toFixed(1)} kg). Rango de referencia: ${rangoSexo[0]}-${rangoSexo[1]} kg; considere la variación por raza y sistema.`
      );
    }
  }

  if (proposito === 'reproduccion' && edadMeses < 12) {
    const recomendacionEdad = edadMeses < 10
      ? 'La pubertad puede iniciar aproximadamente desde los 8 meses; generalmente se espera hasta los 10-12 meses.'
      : 'Está en el rango de edad habitual para el primer servicio.';
    alertas.push(
      `Desarrollo reproductivo: ${recomendacionEdad} Confirme además una condición corporal adecuada y que alcance aproximadamente el 60-70% del peso adulto de su raza.`
    );
  }
  if (proposito === 'leche' && esHembra && edadMeses >= 12) {
    alertas.push(
      'Cabra adulta de propósito lechero: la condición corporal y el peso pueden variar durante gestación y lactancia.'
    );
  }

  return { edadMeses, etapa, advertencias: alertas };
}

module.exports = {
  RAZAS_POR_PROPOSITO_CAPRINO,
  validarPesoEdadCaprino,
};
