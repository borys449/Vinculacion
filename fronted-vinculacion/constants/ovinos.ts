import { AlertaBiologica, calcularEdadMeses } from './bovinos';

export type PropositoOvino =
  | 'carne'
  | 'lana'
  | 'leche'
  | 'doble_proposito'
  | 'reproduccion';

export const PROPOSITOS_OVINO = [
  { value: 'carne', label: 'Producción de carne' },
  { value: 'lana', label: 'Producción de lana' },
  { value: 'leche', label: 'Producción de leche' },
  { value: 'doble_proposito', label: 'Doble propósito (carne y lana / leche y carne)' },
  { value: 'reproduccion', label: 'Reproducción y mejoramiento genético' },
] as const;

const CRIOLLO = 'Criollo / Mestizo';
const OTRA_RAZA = 'Otra raza ovina';

export const RAZAS_POR_PROPOSITO_OVINO: Record<PropositoOvino, string[]> = {
  carne: ['Dorper', 'Suffolk', 'Hampshire Down', 'Texel', 'Ile de France', 'Katahdin', CRIOLLO],
  lana: [
    'Merino',
    'Merino Australiano',
    'Rambouillet',
    'Corriedale',
    'Lincoln',
    'Romney Marsh',
    'Polypay',
    CRIOLLO,
  ],
  leche: ['East Friesian (Frisona del Este)', 'Lacaune', 'Awassi', 'Assaf', 'Manchega', 'Churra', CRIOLLO],
  doble_proposito: ['Corriedale', 'Romney Marsh', 'Polypay', 'Manchega', 'Churra', CRIOLLO],
  reproduccion: [
    'Dorper',
    'Merino',
    'Suffolk',
    'Texel',
    'Corriedale',
    'East Friesian (Frisona del Este)',
    OTRA_RAZA,
    CRIOLLO,
  ],
};

export const RAZAS_LANERAS_OVINAS = [
  'Merino',
  'Merino Australiano',
  'Rambouillet',
  'Corriedale',
  'Lincoln',
  'Romney Marsh',
  'Polypay',
];

export const TODAS_LAS_RAZAS_OVINAS = Array.from(
  new Set(Object.values(RAZAS_POR_PROPOSITO_OVINO).flat())
);

export type EtapaOvina = 'Cordero' | 'Borrego' | 'Borrega' | 'Oveja' | 'Carnero';

export interface EvaluacionOvina {
  edadMeses: number | null;
  etapa: EtapaOvina | '';
  alertas: AlertaBiologica[];
}

const RANGOS_PESO_OVINO = {
  cordero: {
    hastaMeses: 5,
    hembra: [3, 30] as [number, number],
    macho: [3.5, 35] as [number, number],
    minimoHembra: 2,
    minimoMacho: 2,
    maximoHembra: 38,
    maximoMacho: 45,
  },
  borrego: {
    hastaMeses: 11,
    hembra: [25, 55] as [number, number],
    macho: [30, 70] as [number, number],
    minimoHembra: 18,
    minimoMacho: 22,
    maximoHembra: 70,
    maximoMacho: 90,
  },
  adulto: {
    hembra: [40, 90] as [number, number],
    macho: [60, 140] as [number, number],
    minimoHembra: 30,
    minimoMacho: 45,
    maximoHembra: 130,
    maximoMacho: 180,
  },
};

export const EDAD_INICIO_REPRODUCCION_OVINA_MESES = {
  pubertadDesde: 6,
  edadRecomendadaDesde: 8,
  edadRecomendadaHasta: 12,
} as const;

export function validarPesoEdadOvino(params: {
  fechaNacimiento: string;
  sexo: 'macho' | 'hembra';
  peso: number | null | undefined;
  proposito?: PropositoOvino | '';
  raza?: string;
}): EvaluacionOvina {
  const edadMeses = calcularEdadMeses(params.fechaNacimiento);
  if (edadMeses === null) return { edadMeses: null, etapa: '', alertas: [] };

  const esHembra = params.sexo === 'hembra';
  const etapa: EtapaOvina =
    edadMeses <= RANGOS_PESO_OVINO.cordero.hastaMeses
      ? 'Cordero'
      : edadMeses <= RANGOS_PESO_OVINO.borrego.hastaMeses
        ? esHembra
          ? 'Borrega'
          : 'Borrego'
        : esHembra
          ? 'Oveja'
          : 'Carnero';
  const rangos = edadMeses <= 5
    ? RANGOS_PESO_OVINO.cordero
    : edadMeses <= 11
      ? RANGOS_PESO_OVINO.borrego
      : RANGOS_PESO_OVINO.adulto;
  const rangoSexo = esHembra ? rangos.hembra : rangos.macho;
  const minimo = esHembra ? rangos.minimoHembra : rangos.minimoMacho;
  const maximo = esHembra ? rangos.maximoHembra : rangos.maximoMacho;
  const alertas: AlertaBiologica[] = [];

  if (
    params.peso !== null &&
    params.peso !== undefined &&
    Number.isFinite(params.peso) &&
    params.peso > 0
  ) {
    if (params.peso < minimo) {
      const nombreAnimal = etapa === 'Oveja'
        ? 'una oveja'
        : etapa === 'Carnero'
          ? 'un carnero'
          : etapa === 'Borrega'
            ? 'una borrega'
            : 'un cordero';
      alertas.push({
        tipo: 'advertencia',
        mensaje: `Peso bajo orientativo para ${nombreAnimal} de ${edadMeses} meses: ${params.peso} kg. Rango de referencia: ${rangoSexo[0]}-${rangoSexo[1]} kg; valore raza, alimentación y condición corporal.`,
      });
    } else if (params.peso > maximo) {
      const nombreAnimal = etapa === 'Oveja'
        ? 'una oveja'
        : etapa === 'Carnero'
          ? 'un carnero'
          : etapa === 'Borrega'
            ? 'una borrega'
            : 'un cordero';
      alertas.push({
        tipo: 'advertencia',
        mensaje: `Peso elevado orientativo para ${nombreAnimal} de ${edadMeses} meses: ${params.peso} kg. Rango de referencia: ${rangoSexo[0]}-${rangoSexo[1]} kg; considere la variación por raza y sistema.`,
      });
    }
  }

  if (
    params.proposito === 'reproduccion' &&
    edadMeses < EDAD_INICIO_REPRODUCCION_OVINA_MESES.edadRecomendadaHasta
  ) {
    const recomendacionEdad = edadMeses < EDAD_INICIO_REPRODUCCION_OVINA_MESES.edadRecomendadaDesde
      ? `La pubertad puede iniciar aproximadamente desde los ${EDAD_INICIO_REPRODUCCION_OVINA_MESES.pubertadDesde} meses; generalmente se espera hasta los ${EDAD_INICIO_REPRODUCCION_OVINA_MESES.edadRecomendadaDesde}-${EDAD_INICIO_REPRODUCCION_OVINA_MESES.edadRecomendadaHasta} meses.`
      : 'Está en el rango de edad habitual para el primer servicio.';
    alertas.push({
      tipo: 'info',
      mensaje: `Desarrollo reproductivo: ${recomendacionEdad} Confirme además una condición corporal adecuada y que alcance aproximadamente el 60-70% del peso adulto de su raza.`,
    });
  }

  if (params.proposito === 'leche' && esHembra && edadMeses >= 12) {
    alertas.push({
      tipo: 'info',
      mensaje: 'Oveja adulta de propósito lechero: la producción depende de la raza y la etapa de lactancia; el peso puede variar durante gestación y lactancia.',
    });
  }

  if (params.proposito === 'lana' && edadMeses <= 12) {
    const razaLanera = params.raza && RAZAS_LANERAS_OVINAS.includes(params.raza);
    alertas.push({
      tipo: 'info',
      mensaje: razaLanera
        ? 'Desarrollo del vellón: la fibra crece desde temprana edad; el momento de esquila depende de la raza, el clima y el manejo.'
        : 'Propósito lana seleccionado: en animales criollos o de raza no identificada, confirme calidad y rendimiento del vellón; no todos producen lana comercial.',
    });
  }

  return { edadMeses, etapa, alertas };
}
