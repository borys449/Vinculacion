import api from '@/lib/axios';

export interface Ganado {
  id: number;
  identificacion: string;
  tipo: 'bovino' | 'porcino' | 'ovino' | 'caprino' | 'avicola' | 'oviparo' | 'otro';
  especie?: 'gallina' | 'pato' | 'pavo' | 'codorniz' | 'ganso' | null;
  raza?: string | null;
  proposito?: 'leche' | 'huevos' | 'carne' | 'lana' | 'doble_proposito' | 'reproduccion' | null;
  produccionEstimadaDiaria?: number | null;
  fechaNacimiento: string;
  sexo: 'macho' | 'hembra' | null;
  pesoInicial?: number | null;
  pesoActual?: number | null;
  estadoSalud: 'sano' | 'en_recuperacion' | 'enfermo';
  estado: 'activo' | 'inactivo' | 'vendido' | 'enfermo' | 'gestacion' | 'fallecido';
  observaciones?: string | null;
  foto?: string | null;
  responsableId: number;
  responsable?: {
    id: number;
    nombre: string;
    email?: string;
  } | null;
  loteId?: number | null;
  lote?: {
    id: number;
    nombre: string;
    tipo: 'agricultura' | 'ganaderia';
  } | null;
  activo: boolean;
  fechaRegistro: string;
  produccionLechera?: ProduccionLecheraStats;
  evaluacionBiologica?: {
    edadMeses: number | null;
    advertencias: string[];
  };
}

export interface ProduccionLecheraStats {
  ganadoId: number;
  identificacion: string;
  raza?: string;
  proposito?: string;
  produccionEstimadaDiaria: number;
  produccionMensualEstimada: number;
  tieneRegistros: boolean;
  esEstimado: boolean;
  diasConRegistro: number;
  produccionHoy: number;
  promedioDiarioReal: number;
  totalMensualReal: number;
  promedioDiarioCalculado: number;
  totalMensualCalculado: number;
  proyeccionMensual: number;
  registrosMes?: RegistroLechero[];
}

export interface RegistroLechero {
  id: number;
  fecha: string;
  cantidad: number;
  descripcion?: string | null;
  observaciones?: string | null;
}

export interface ResumenControlLechero {
  produccionHoy: number;
  promedioDiario: number;
  totalMes: number;
  totalBovinos: number;
  bovinosConRegistros: number;
  ultimosRegistros: RegistroLechero[];
  detallesPorAnimal: ProduccionLecheraStats[];
}

export type GanadoFormData = Omit<
  Ganado,
  'id' | 'responsableId' | 'responsable' | 'fechaRegistro' | 'produccionLechera' | 'evaluacionBiologica'
>;

export type CrearGanadoFormData = Omit<GanadoFormData, 'sexo'> & {
  cantidad: number;
  sexo?: Ganado['sexo'];
};

interface ApiResponse<T> {
  success: boolean;
  data: T;
  count?: number;
  message?: string;
  advertenciasBiologicas?: string[];
}

export const ganadoService = {
  getAll: async (params?: { search?: string; estado?: string; tipo?: string; proposito?: string }) => {
    const response = await api.get<ApiResponse<Ganado[]>>('/ganado', { params });
    return response.data;
  },

  getById: async (id: number) => {
    const response = await api.get<ApiResponse<Ganado>>(`/ganado/${id}`);
    return response.data;
  },

  create: async (data: CrearGanadoFormData, foto?: File | null) => {
    const body = foto ? createAnimalFormData(data, foto) : data;
    const response = await api.post<ApiResponse<Ganado> & {
      animales?: Ganado[];
      cantidadRegistrada?: number;
    }>('/ganado', body, foto ? { headers: { 'Content-Type': 'multipart/form-data' } } : undefined);
    return response.data;
  },

  update: async (id: number, data: Partial<GanadoFormData>, foto?: File | null) => {
    const body = foto ? createAnimalFormData(data, foto) : data;
    const response = await api.put<ApiResponse<Ganado>>(`/ganado/${id}`, body, foto ? { headers: { 'Content-Type': 'multipart/form-data' } } : undefined);
    return response.data;
  },

  getPhoto: async (id: number): Promise<Blob> => {
    const response = await api.get(`/ganado/${id}/foto`, { responseType: 'blob' });
    return response.data;
  },

  delete: async (id: number) => {
    const response = await api.delete(`/ganado/${id}`);
    return response.data;
  },

  getControlLechero: async (id: number) => {
    const response = await api.get<ApiResponse<ProduccionLecheraStats>>(`/ganado/${id}/control-lechero`);
    return response.data;
  },

  getResumenControlLechero: async () => {
    const response = await api.get<ApiResponse<ResumenControlLechero>>('/ganado/control-lechero/resumen');
    return response.data;
  },

  registrarOrdenio: async (
    id: number,
    data: { cantidad: number; fecha?: string; sesion?: string; observaciones?: string }
  ) => {
    const response = await api.post(`/ganado/${id}/ordenio`, data);
    return response.data;
  },
};

function createAnimalFormData(data: object, foto: File) {
  const formData = new FormData();
  formData.append('data', JSON.stringify(data));
  formData.append('foto', foto);
  return formData;
}
