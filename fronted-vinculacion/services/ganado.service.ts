import api from '@/lib/axios';
import { getFincaActivaId } from '@/utils/fincaActiva';

export interface Ganado {
  id: number;
  identificacion: string;
  cantidad: number;
  tipo: 'bovino' | 'porcino' | 'ovino' | 'caprino' | 'avicola' | 'oviparo' | 'otro';
  especie?: 'gallina' | 'pato' | 'pavo' | 'codorniz' | 'ganso' | null;
  raza?: string | null;
  proposito?: 'leche' | 'huevos' | 'carne' | 'lana' | 'doble_proposito' | 'reproduccion' | null;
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
  fincaId?: number | null;
  lote?: {
    id: number;
    nombre: string;
    tipo: 'agricultura' | 'ganaderia';
  } | null;
  activo: boolean;
  fechaRegistro: string;
  evaluacionBiologica?: {
    edadMeses: number | null;
    advertencias: string[];
  };
}

export type GanadoFormData = Omit<
  Ganado,
  'id' | 'responsableId' | 'responsable' | 'fechaRegistro' | 'evaluacionBiologica'
>;

export type CrearGanadoFormData = GanadoFormData;

interface ApiResponse<T> {
  success: boolean;
  data: T;
  count?: number;
  message?: string;
  advertenciasBiologicas?: string[];
}

export const ganadoService = {
  getAll: async (params?: {
    search?: string;
    estado?: string;
    tipo?: string;
    proposito?: string;
    fincaId?: number | string | null;
  }) => {
    const activeFincaId = params?.fincaId ?? getFincaActivaId();
    const queryParams = {
      ...(params || {}),
      ...(activeFincaId ? { fincaId: Number(activeFincaId) } : {}),
    };
    const response = await api.get<ApiResponse<Ganado[]>>('/ganado', {
      params: queryParams,
    });
    return response.data;
  },

  getById: async (id: number, fincaId?: number | string | null) => {
    const activeFincaId = fincaId ?? getFincaActivaId();
    const response = await api.get<ApiResponse<Ganado>>(`/ganado/${id}`, {
      params: activeFincaId ? { fincaId: Number(activeFincaId) } : undefined,
    });
    return response.data;
  },

  create: async (
    data: CrearGanadoFormData,
    foto?: File | null,
    fincaId?: number | string | null
  ) => {
    const activeFincaId = fincaId ?? data.fincaId ?? getFincaActivaId();
    const payload = {
      ...data,
      ...(activeFincaId ? { fincaId: Number(activeFincaId) } : {}),
    };
    const body = foto ? createAnimalFormData(payload, foto) : payload;
    const response = await api.post<
      ApiResponse<Ganado> & {
        cantidadRegistrada?: number;
      }
    >('/ganado', body, foto ? { headers: { 'Content-Type': 'multipart/form-data' } } : undefined);
    return response.data;
  },

  update: async (
    id: number,
    data: Partial<GanadoFormData>,
    foto?: File | null,
    fincaId?: number | string | null
  ) => {
    const activeFincaId = fincaId ?? data.fincaId ?? getFincaActivaId();
    const payload = {
      ...data,
      ...(activeFincaId ? { fincaId: Number(activeFincaId) } : {}),
    };
    const body = foto ? createAnimalFormData(payload, foto) : payload;
    const response = await api.put<ApiResponse<Ganado>>(
      `/ganado/${id}`,
      body,
      foto ? { headers: { 'Content-Type': 'multipart/form-data' } } : undefined
    );
    return response.data;
  },

  getPhoto: async (id: number): Promise<Blob> => {
    const response = await api.get(`/ganado/${id}/foto`, { responseType: 'blob' });
    return response.data;
  },

  delete: async (id: number, fincaId?: number | string | null) => {
    const activeFincaId = fincaId ?? getFincaActivaId();
    const response = await api.delete(`/ganado/${id}`, {
      params: activeFincaId ? { fincaId: Number(activeFincaId) } : undefined,
    });
    return response.data;
  },
};

function createAnimalFormData(data: object, foto: File) {
  const formData = new FormData();
  formData.append('data', JSON.stringify(data));
  formData.append('foto', foto);
  return formData;
}