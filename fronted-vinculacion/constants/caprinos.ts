export type PropositoCaprino =
  | 'leche'
  | 'carne'
  | 'doble_proposito'
  | 'reproduccion';

export const PROPOSITOS_CAPRINO = [
  { value: 'leche', label: 'Producción de leche' },
  { value: 'carne', label: 'Producción de carne' },
  { value: 'doble_proposito', label: 'Doble propósito (leche y carne)' },
  { value: 'reproduccion', label: 'Reproducción y mejoramiento genético' },
] as const;

const CRIOLLO = 'Criollo / Mestizo';
const OTRA_RAZA = 'Otra raza caprina';

export const RAZAS_POR_PROPOSITO_CAPRINO: Record<PropositoCaprino, string[]> = {
  leche: [
    'Saanen',
    'Alpina Francesa',
    'Toggenburg',
    'LaMancha',
    'Murciano-Granadina',
    'Nubia / Anglo-Nubian',
    CRIOLLO,
  ],
  carne: ['Boer', 'Kiko', 'Española', 'Savanna', 'Criolla de carne', CRIOLLO],
  doble_proposito: ['Anglo-Nubian', 'Criolla', 'Alpina', CRIOLLO],
  reproduccion: [
    'Saanen',
    'Alpina Francesa',
    'Boer',
    'Anglo-Nubian',
    'Toggenburg',
    'Kiko',
    OTRA_RAZA,
    CRIOLLO,
  ],
};

export const TODAS_LAS_RAZAS_CAPRINAS = Array.from(
  new Set(Object.values(RAZAS_POR_PROPOSITO_CAPRINO).flat())
);

export type EtapaCaprina =
  | 'Cabrito lactante'
  | 'Cabrito en crecimiento'
  | 'Animal joven'
  | 'Adulto';

export interface AlertaBiologicaCaprina {
  tipo: 'advertencia' | 'info';
  mensaje: string;
}

export interface EvaluacionCaprina {
  edadMeses: number | null;
  etapa: EtapaCaprina | '';
  alertas: AlertaBiologicaCaprina[];
}

const PESOS_ORIENTATIVOS: Record<
  EtapaCaprina,
  {
    hembra: [number, number];
    macho: [number, number];
    alertaBajaHembra: number;
    alertaBajaMacho: number;
    alertaAltaHembra: number;
    alertaAltaMacho: number;
  }
> = {
  'Cabrito lactante': {
    hembra: [2, 4],
    macho: [2.5, 5],
    alertaBajaHembra: 1.5,
    alertaBajaMacho: 1.5,
    alertaAltaHembra: 6,
    alertaAltaMacho: 7,
  },
  'Cabrito en crecimiento': {
    hembra: [5, 15],
    macho: [6, 18],
    alertaBajaHembra: 3,
    alertaBajaMacho: 4,
    alertaAltaHembra: 20,
    alertaAltaMacho: 24,
  },
  'Animal joven': {
    hembra: [12, 40],
    macho: [15, 50],
    alertaBajaHembra: 8,
    alertaBajaMacho: 10,
    alertaAltaHembra: 55,
    alertaAltaMacho: 70,
  },
  Adulto: {
    hembra: [30, 70],
    macho: [40, 100],
    alertaBajaHembra: 25,
    alertaBajaMacho: 30,
    alertaAltaHembra: 100,
    alertaAltaMacho: 130,
  },
};

export const EDAD_INICIO_REPRODUCCION_CAPRINA_MESES = {
  pubertadDesde: 8,
  edadRecomendadaDesde: 10,
  edadRecomendadaHasta: 12,
} as const;

function calcularEdadCaprinaMeses(fechaNacimiento: string): number | null {
  if (!fechaNacimiento) return null;
  const nacimiento = new Date(`${fechaNacimiento.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(nacimiento.getTime()) || nacimiento > new Date()) return null;

  const hoy = new Date();
  let meses =
    (hoy.getFullYear() - nacimiento.getFullYear()) * 12 +
    (hoy.getMonth() - nacimiento.getMonth());
  if (hoy.getDate() < nacimiento.getDate()) meses -= 1;
  return Math.max(0, meses);
}

export function validarPesoEdadCaprino(params: {
  fechaNacimiento: string;
  sexo: 'macho' | 'hembra';
  peso: number | null | undefined;
  proposito?: PropositoCaprino | '';
}): EvaluacionCaprina {
  const edadMeses = calcularEdadCaprinaMeses(params.fechaNacimiento);
  if (edadMeses === null) return { edadMeses: null, etapa: '', alertas: [] };

  const etapa: EtapaCaprina =
    edadMeses <= 1
      ? 'Cabrito lactante'
      : edadMeses <= 3
        ? 'Cabrito en crecimiento'
        : edadMeses <= 11
          ? 'Animal joven'
          : 'Adulto';
  const alertas: AlertaBiologicaCaprina[] = [];
  const rangos = PESOS_ORIENTATIVOS[etapa];
  const rangoSexo = params.sexo === 'hembra' ? rangos.hembra : rangos.macho;

  if (params.peso !== null && params.peso !== undefined && Number.isFinite(params.peso) && params.peso > 0) {
    const min = params.sexo === 'hembra' ? rangos.alertaBajaHembra : rangos.alertaBajaMacho;
    const max = params.sexo === 'hembra' ? rangos.alertaAltaHembra : rangos.alertaAltaMacho;
    if (params.peso < min) {
      alertas.push({
        tipo: 'advertencia',
        mensaje: `Peso bajo orientativo para ${params.sexo === 'hembra' ? 'una cabra' : 'un macho'} de ${edadMeses} meses: ${params.peso} kg. Rango habitual de referencia: ${rangoSexo[0]}-${rangoSexo[1]} kg; consulte condición corporal, raza y alimentación.`,
      });
    } else if (params.peso > max) {
      alertas.push({
        tipo: 'advertencia',
        mensaje: `Peso elevado orientativo para ${params.sexo === 'hembra' ? 'una cabra' : 'un macho'} de ${edadMeses} meses: ${params.peso} kg. Rango habitual de referencia: ${rangoSexo[0]}-${rangoSexo[1]} kg; considere la variación por raza y sistema.`,
      });
    }
  }

  if (
    params.proposito === 'reproduccion' &&
    edadMeses < EDAD_INICIO_REPRODUCCION_CAPRINA_MESES.edadRecomendadaHasta
  ) {
    const recomendacionEdad =
      edadMeses < EDAD_INICIO_REPRODUCCION_CAPRINA_MESES.edadRecomendadaDesde
        ? `La pubertad puede iniciar aproximadamente desde los ${EDAD_INICIO_REPRODUCCION_CAPRINA_MESES.pubertadDesde} meses; generalmente se espera hasta los ${EDAD_INICIO_REPRODUCCION_CAPRINA_MESES.edadRecomendadaDesde}-${EDAD_INICIO_REPRODUCCION_CAPRINA_MESES.edadRecomendadaHasta} meses.`
        : 'Está en el rango de edad habitual para el primer servicio.';
    alertas.push({
      tipo: 'info',
      mensaje: `Desarrollo reproductivo: ${recomendacionEdad} Confirme además una condición corporal adecuada y que alcance aproximadamente el 60-70% del peso adulto de su raza.`,
    });
  }

  if (params.proposito === 'leche' && params.sexo === 'hembra' && edadMeses >= 12) {
    alertas.push({
      tipo: 'info',
      mensaje: 'Cabra adulta de propósito lechero: la condición corporal y el peso pueden variar durante gestación y lactancia.',
    });
  }

  return { edadMeses, etapa, alertas };
}
